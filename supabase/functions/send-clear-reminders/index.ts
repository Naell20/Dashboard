import { createClient } from "npm:@supabase/supabase-js@2";

const BILLING_DOCUMENTS = [
  { statusKey: "utj_status", label: "UTJ" },
  { statusKey: "dp_status", label: "DP" },
  { statusKey: "pelunasan_po_status", label: "PELUNASAN/PO" },
  { statusKey: "rs_status", label: "RS" },
  { statusKey: "inject_support_status", label: "INJECT SUPPORT" },
  { statusKey: "sign_pjb_bast_status", label: "SIGN PJB BAST" },
  { statusKey: "bast_status", label: "BAST" },
  { statusKey: "cetak_invoice_status", label: "CETAK INVOICE" },
  { statusKey: "penagihan_leasing_bank_status", label: "PENAGIHAN LEASING/BANK" },
  { statusKey: "ar_clear_status", label: "AR CLEAR" },
  { statusKey: "penyerahan_invoice_status", label: "PENYERAHAN INVOICE" }
] as const;

type BillingReminderRow = {
  id: number;
  contract_no: string | null;
  sas_no: string | null;
  no_po: string | null;
  customer: string | null;
  pic_email: string | null;
  clear_due_date: string;
  clear_reminder_sent_for: string | null;
  [key: string]: unknown;
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

function getJakartaDate(now = new Date()): string {
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function addCalendarDays(dateValue: string, days: number): string {
  const [year, month, day] = dateValue.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function formatDueDate(dateValue: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeZone: "Asia/Jakarta"
  }).format(new Date(`${dateValue}T00:00:00+07:00`));
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const cronSecret = Deno.env.get("CRON_SECRET");
  if (!cronSecret) {
    console.error("Missing CRON_SECRET function secret");
    return jsonResponse({ error: "Reminder function is not configured" }, 500);
  }
  if (request.headers.get("Authorization") !== `Bearer ${cronSecret}`) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  const reminderFromEmail = Deno.env.get("REMINDER_FROM_EMAIL");
  if (!supabaseUrl || !serviceRoleKey || !resendApiKey || !reminderFromEmail) {
    console.error("Missing Supabase or Resend function secrets");
    return jsonResponse({ error: "Reminder function is not configured" }, 500);
  }

  const dueDate = addCalendarDays(getJakartaDate(), 2);
  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const { data, error } = await supabase
    .from("billing_monitoring")
    .select(
      "id, contract_no, sas_no, no_po, customer, pic_email, clear_due_date, clear_reminder_sent_for, utj_status, dp_status, pelunasan_po_status, rs_status, inject_support_status, sign_pjb_bast_status, bast_status, cetak_invoice_status, penagihan_leasing_bank_status, ar_clear_status, penyerahan_invoice_status"
    )
    .eq("deal_status", "DEAL")
    .eq("clear_due_date", dueDate);

  if (error) {
    console.error("Failed to load due billing records:", error.message);
    return jsonResponse({ error: "Failed to load due billing records" }, 500);
  }

  let sent = 0;
  let skipped = 0;
  const errors: Array<{ id: number; message: string }> = [];

  for (const row of (data || []) as BillingReminderRow[]) {
    if (row.clear_reminder_sent_for === dueDate) {
      skipped++;
      continue;
    }

    const recipient = row.pic_email?.trim();
    if (!recipient || recipient === "-" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      skipped++;
      console.warn(`Skipping billing record ${row.id}: PIC email is missing or invalid`);
      continue;
    }

    const missingDocuments = BILLING_DOCUMENTS
      .filter((document) => row[document.statusKey] !== "CONFIRMED")
      .map((document) => document.label);
    if (missingDocuments.length === 0) {
      skipped++;
      continue;
    }

    const recordLabel = row.contract_no || row.sas_no || row.no_po || `Data #${row.id}`;
    const customer = row.customer || "-";
    const subject = `Pengingat dokumen billing H-2 - ${recordLabel}`;
    const message = [
      "Halo PIC,",
      "",
      "Pengingat bahwa tenggat clear dokumen billing akan jatuh dalam 2 hari.",
      `Customer: ${customer}`,
      `Contract: ${recordLabel}`,
      `Tenggat clear: ${formatDueDate(dueDate)}`,
      `Dokumen yang belum dikonfirmasi: ${missingDocuments.join(", ")}`,
      "",
      "Mohon bantuannya untuk melengkapi atau mengonfirmasi dokumen sebelum tenggat.",
      "Terima kasih."
    ].join("\n");

    try {
      const emailResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `billing-clear-${row.id}-${dueDate}`
        },
        body: JSON.stringify({
          from: reminderFromEmail,
          to: [recipient],
          subject,
          text: message
        })
      });

      if (!emailResponse.ok) {
        const providerError = await emailResponse.text();
        throw new Error(`Resend returned ${emailResponse.status}: ${providerError}`);
      }

      const { data: updatedRows, error: updateError } = await supabase
        .from("billing_monitoring")
        .update({ clear_reminder_sent_for: dueDate })
        .eq("id", row.id)
        .eq("clear_due_date", dueDate)
        .select("id");

      if (updateError || !updatedRows?.length) {
        throw new Error(updateError?.message || "Reminder sent, but its delivery state was not saved");
      }
      sent++;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown email delivery error";
      console.error(`Failed to send reminder for billing record ${row.id}:`, message);
      errors.push({ id: row.id, message });
    }
  }

  return jsonResponse({ dueDate, sent, skipped, errors }, errors.length ? 500 : 200);
});
