ALTER TABLE public.billing_monitoring
  ADD COLUMN IF NOT EXISTS contract_no text,
  ADD COLUMN IF NOT EXISTS sas_no text,
  ADD COLUMN IF NOT EXISTS customer_code text,
  ADD COLUMN IF NOT EXISTS model text,
  ADD COLUMN IF NOT EXISTS material_number text,
  ADD COLUMN IF NOT EXISTS payment_type text,
  ADD COLUMN IF NOT EXISTS term_of_payment text,
  ADD COLUMN IF NOT EXISTS financing_company text,
  ADD COLUMN IF NOT EXISTS term_of_delivery text,
  ADD COLUMN IF NOT EXISTS unit_quantity integer,
  ADD COLUMN IF NOT EXISTS unit_price_ex_ppn numeric(18, 2),
  ADD COLUMN IF NOT EXISTS unit_price_inc_ppn numeric(18, 2),
  ADD COLUMN IF NOT EXISTS total_price_inc_ppn numeric(20, 2),
  ADD COLUMN IF NOT EXISTS deal_status text,
  ADD COLUMN IF NOT EXISTS order_region text,
  ADD COLUMN IF NOT EXISTS alokasi_status text,
  ADD COLUMN IF NOT EXISTS mutasi_status text,
  ADD COLUMN IF NOT EXISTS billing_number text,
  ADD COLUMN IF NOT EXISTS utj_url text,
  ADD COLUMN IF NOT EXISTS dp_url text,
  ADD COLUMN IF NOT EXISTS pelunasan_po_url text,
  ADD COLUMN IF NOT EXISTS rs_url text,
  ADD COLUMN IF NOT EXISTS inject_support_url text,
  ADD COLUMN IF NOT EXISTS sign_pjb_bast_url text,
  ADD COLUMN IF NOT EXISTS cetak_invoice_url text,
  ADD COLUMN IF NOT EXISTS penagihan_leasing_bank_url text,
  ADD COLUMN IF NOT EXISTS ar_clear_url text,
  ADD COLUMN IF NOT EXISTS penyerahan_invoice_url text,
  ADD COLUMN IF NOT EXISTS utj_status text NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS dp_status text NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS pelunasan_po_status text NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS rs_status text NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS inject_support_status text NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS sign_pjb_bast_status text NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS bast_status text NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS cetak_invoice_status text NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS penagihan_leasing_bank_status text NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS ar_clear_status text NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS penyerahan_invoice_status text NOT NULL DEFAULT 'PENDING';

UPDATE public.billing_monitoring
SET deal_status = CASE
  WHEN NULLIF(BTRIM(contract_no), '') IS NOT NULL
    OR po_url IS NOT NULL
    OR bast_url IS NOT NULL
    OR faktur_url IS NOT NULL
    OR utj_url IS NOT NULL
    OR dp_url IS NOT NULL
    OR pelunasan_po_url IS NOT NULL
    OR rs_url IS NOT NULL
    OR inject_support_url IS NOT NULL
    OR sign_pjb_bast_url IS NOT NULL
    OR cetak_invoice_url IS NOT NULL
    OR penagihan_leasing_bank_url IS NOT NULL
    OR ar_clear_url IS NOT NULL
    OR penyerahan_invoice_url IS NOT NULL
    THEN 'DEAL'
  ELSE 'PENDING'
END
WHERE deal_status IS NULL;

ALTER TABLE public.billing_monitoring
  ALTER COLUMN deal_status SET DEFAULT 'PENDING';

ALTER TABLE public.billing_monitoring
  ALTER COLUMN contract_no DROP NOT NULL,
  ALTER COLUMN sas_no DROP NOT NULL,
  ALTER COLUMN customer_code DROP NOT NULL,
  ALTER COLUMN payment_type DROP NOT NULL,
  ALTER COLUMN term_of_payment DROP NOT NULL,
  ALTER COLUMN financing_company DROP NOT NULL,
  ALTER COLUMN order_region DROP NOT NULL,
  ALTER COLUMN alokasi_status DROP NOT NULL,
  ALTER COLUMN mutasi_status DROP NOT NULL,
  ALTER COLUMN billing_number DROP NOT NULL;

CREATE INDEX IF NOT EXISTS billing_monitoring_contract_no_idx
  ON public.billing_monitoring (contract_no)
  WHERE contract_no IS NOT NULL;
