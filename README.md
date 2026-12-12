# Dashboard Monitoring Billing

## Pengingat otomatis tenggat clear

Pengingat dikirim ke email PIC pada H-2 berdasarkan tanggal WIB, hanya untuk deal yang masih memiliki dokumen belum dikonfirmasi. Pengingat akan dikirim satu kali untuk setiap tanggal tenggat. Memperpanjang tenggat akan mengganti tanggal dan mengaktifkan kembali pengingat untuk tanggal baru.

### Setup Supabase dan Resend

1. Verifikasi alamat/domain pengirim di Resend.
2. Di Supabase Dashboard, tambahkan Edge Function Secrets berikut:
   - `RESEND_API_KEY`: API key Resend.
   - `REMINDER_FROM_EMAIL`: alamat pengirim yang sudah diverifikasi di Resend.
   - `CRON_SECRET`: token acak minimal 32 byte. Gunakan nilai yang sama untuk secret Supabase Vault di langkah berikutnya.
3. Deploy function dari root repo:

   ```sh
   supabase functions deploy send-clear-reminders --no-verify-jwt
   ```

   Function memeriksa `CRON_SECRET` sendiri. Jangan menyimpan secret atau API key di source code.
4. Di Supabase Vault, buat dua secret:
   - `clear_reminder_function_url`: `https://<project-ref>.supabase.co/functions/v1/send-clear-reminders`
   - `clear_reminder_cron_secret`: nilai yang sama dengan `CRON_SECRET`.
5. Jalankan `supabase_plan_billing_migration.sql` jika belum pernah diterapkan, lalu jalankan `supabase_monthly_plan_migration.sql`, `supabase_actual_amount_migration.sql`, dan `supabase_clear_reminder_migration.sql`. Migration reminder menambahkan tenggat, mereset penanda pengiriman saat tenggat diperpanjang, dan menjadwalkan pemeriksaan setiap jam.

Jika email gagal dikirim, fungsi tidak menandai pengingat sebagai terkirim sehingga pemeriksaan berikutnya dapat mencoba kembali. Email PIC, nama customer, nomor kontrak, tenggat, dan daftar dokumen belum lengkap akan dikirim melalui Resend.

## Plan Billing bulanan

Plan Billing disimpan dengan periode bulan (`billing_month`), sehingga input periode baru tidak menghapus atau menimpa data periode sebelumnya. Periode awal mengikuti waktu WIB (Jakarta), diperiksa setiap menit dan saat tab kembali aktif. Jika pengguna memilih bulan lain, pilihan tersebut dipertahankan. Jika bulan berganti saat formulir baru sedang diisi, aplikasi meminta pengguna memeriksa periode sebelum menyimpan. Actual Amount adalah pembayaran yang diterima pada periode plan tersebut dan dicatat manual per plan. Dashboard serta ekspor laporan mengikuti periode dan wilayah terpilih; grafik membandingkan Plan dan Actual untuk setiap wilayah selama 12 bulan.

Jalankan `supabase_plan_billing_migration.sql` terlebih dahulu jika skema plan billing belum diterapkan, lalu jalankan `supabase_monthly_plan_migration.sql` dan `supabase_actual_amount_migration.sql`. Migration bulanan memberi data lama periode bulan saat migration dijalankan; periode historis tidak dapat ditebak dari data lama. Actual Amount untuk data lama diinisialisasi ke Rp0 dan dapat diperbarui melalui edit plan.
