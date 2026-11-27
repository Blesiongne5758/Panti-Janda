# 🗄️ Parameter & Konfigurasi Storage VPS instabox.sh (MinIO S3-Compatible)

Semua proses setup storage replika di VPS instabox.sh **telah selesai dan aktif**.

---

## 📌 Status & Kredensial Live Storage

| Parameter | Nilai Live |
|---|---|
| **Storage Engine** | MinIO Object Storage (S3-Compatible) |
| **Status Service** | Active & Running (Docker `--restart unless-stopped`) |
| **S3 Endpoint (Public HTTPS)** | `https://9000-agrbvwdbsiz5z62zxxvox3idhy.instabox.tech` |
| **Public Bucket** | `pj-public` (Foto Feed, Profil, Media Publik) |
| **Private Bucket** | `pj-private` (Dokumen KTP/Verifikasi, Chat Attachments) |
| **CDN / Public File Base URL** | `https://9000-agrbvwdbsiz5z62zxxvox3idhy.instabox.tech/pj-public` |
| **Region** | `us-east-1` |
| **Webapp Access Key ID** | `pj_webapp` |
| **Webapp Secret Access Key** | `pjWbSecret2026_x87a9b2c` |
| **Admin Web Console** | `https://9001-agrbvwdbsiz5z62zxxvox3idhy.instabox.tech` |
| **Admin Root User** | `pantijanda_admin` |
| **Admin Root Password** | `PantiJanda@VPS2024!` |

---

## 🛠️ Yang Telah Dikerjakan Otomatis:

1. **VPS instabox.sh:**
   - MinIO Object Storage berjalan via container Docker terisolasi dan persisten di `/data/home/minio-data`.
   - Port 9000 (S3 API) & 9001 (Web Console) dipublikasikan dengan HTTPS resmi via `instabox-port publish`.
   - Bucket `pj-public` dibuat dengan download policy anonim publik.
   - Bucket `pj-private` dibuat untuk file sensitif berizin khusus.
   - User service `pj_webapp` dibuat dengan hak akses read-write ke kedua bucket.
   - Uji coba upload dan unduh via HTTPS publik telah berhasil diverifikasi.

2. **Webapp / Edge Functions (`functions/handler.mjs`):**
   - Default provider storage telah dialihkan ke `"minio"`.
   - Handler `storage.presignedUpload` telah dilengkapi dengan AWS Signature V4 generator langsung ke endpoint VPS instabox.sh.
   - Tidak ada lagi traffic media (foto, video, avatar) yang melewati atau membebani kuota egress Supabase Storage.

---

## 🚀 Cara Akses & Manajemen:

### 1. Buka Web Console MinIO
Buka browser dan kunjungi:
👉 **`https://9001-agrbvwdbsiz5z62zxxvox3idhy.instabox.tech`**
- Username: `pantijanda_admin`
- Password: `PantiJanda@VPS2024!`

Di sini Anda bisa melihat semua file yang diupload pengguna, membuat bucket baru, melihat ukuran file, dll.

### 2. Cek Status Service via SSH
```bash
ssh -p 2222 ibssh_ze3tkhifegna7s3yzdqmo5ymzm@ssh.instabox.sh "docker ps"
```

### 3. Deploy Edge Function ke Supabase (Jika Perlu Update Remote)
```bash
cd c:\Agrid\Panti-Janda
supabase functions deploy --project-ref ivvaglofgvfjfgfuecbe
```
