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
5. Jalankan `supabase_plan_billing_migration.sql` jika belum pernah diterapkan, lalu jalankan `supabase_monthly_plan_migration.sql`, `supabase_actual_amount_migration.sql`, `monitoring AR.sql`, dan `supabase_clear_reminder_migration.sql`. Migration AR membuat tabel invoice per unit dan ledger pembayaran bertahap, mengaktifkan kebijakan baca untuk aplikasi, serta fungsi database menolak pembayaran yang melebihi sisa piutang. Migration reminder menambahkan tenggat, mereset penanda pengiriman saat tenggat diperpanjang, dan menjadwalkan pemeriksaan setiap jam.

Jika email gagal dikirim, fungsi tidak menandai pengingat sebagai terkirim sehingga pemeriksaan berikutnya dapat mencoba kembali. Email PIC, nama customer, nomor kontrak, tenggat, dan daftar dokumen belum lengkap akan dikirim melalui Resend.

## Plan Billing bulanan

Plan Billing disimpan dengan periode bulan (`billing_month`), sehingga input periode baru tidak menghapus atau menimpa data periode sebelumnya. Periode awal mengikuti waktu WIB (Jakarta), diperiksa setiap menit dan saat tab kembali aktif. Jika pengguna memilih bulan lain, pilihan tersebut dipertahankan. Jika bulan berganti saat formulir baru sedang diisi, aplikasi meminta pengguna memeriksa periode sebelum menyimpan. Actual Amount pada dashboard adalah nilai invoice yang terbit pada bulan tersebut. Setiap invoice dicatat untuk satu unit dengan satu nomor billing tetap; pembayaran bertahap dicatat terpisah di menu Monitoring AR dan mengurangi sisa piutang tanpa membuat nomor billing baru. Aging dihitung dari tanggal invoice ke tanggal WIB hari ini dalam bucket 0–30, 31–60, 61–90, dan lebih dari 90 hari.

Jalankan `supabase_plan_billing_migration.sql` terlebih dahulu jika skema plan billing belum diterapkan, lalu jalankan `supabase_monthly_plan_migration.sql`, `supabase_actual_amount_migration.sql`, dan `monitoring AR.sql`. Migration bulanan memberi data lama periode bulan saat migration dijalankan; periode historis tidak dapat ditebak dari data lama. Nilai `actual_amount` dan `billing_number` lama tetap tersimpan, tetapi tidak dipindahkan ke Monitoring AR karena tanggal invoice dan riwayat pembayaran historis tidak tersedia. Mulai catat invoice dan pembayaran baru melalui menu Monitoring AR. Jika tabel `billing_monitoring` menggunakan Row Level Security, pastikan policy yang sesuai mengizinkan pembacaan dan pencatatan invoice serta eksekusi fungsi pembayaran bagi role aplikasi.
