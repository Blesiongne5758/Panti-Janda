#!/bin/bash
# ============================================================
# PANTI JANDA - VPS Storage Setup Script
# Target   : instabox.sh VPS
# Provider : MinIO (S3-compatible, self-hosted)
# SSH      : ssh -p 2222 ibssh_ze3tkhifegna7s3yzdqmo5ymzm@ssh.instabox.sh
# ============================================================
# Jalankan dengan:
#   ssh -p 2222 ibssh_ze3tkhifegna7s3yzdqmo5ymzm@ssh.instabox.sh 'bash -s' < instabox-storage-setup.sh
# ============================================================

set -e

# ── Konfigurasi (ganti sesuai kebutuhan) ──────────────────────
MINIO_ROOT_USER="pantijanda_admin"
MINIO_ROOT_PASSWORD="PantiJanda@Storage2024!"   # Ganti dengan password kuat
MINIO_DATA_DIR="$HOME/minio-data"
MINIO_PORT=9000
MINIO_CONSOLE_PORT=9001
PUBLIC_BUCKET="pj-public"
PRIVATE_BUCKET="pj-private"

# Access key untuk webapp (buat user terpisah, bukan root)
WEBAPP_ACCESS_KEY="pj_webapp_key"
WEBAPP_SECRET_KEY="pj_webapp_secret_$(date +%s | sha256sum | head -c 24)"

echo "========================================"
echo " PANTI JANDA - MinIO Storage Setup"
echo "========================================"

# ── 1. Download MinIO ──────────────────────────────────────────
echo "[1/7] Mengunduh MinIO..."
mkdir -p "$HOME/bin" "$MINIO_DATA_DIR/public" "$MINIO_DATA_DIR/private"

# Deteksi arsitektur
ARCH=$(uname -m)
if [ "$ARCH" = "x86_64" ]; then
  MINIO_URL="https://dl.min.io/server/minio/release/linux-amd64/minio"
  MC_URL="https://dl.min.io/client/mc/release/linux-amd64/mc"
elif [ "$ARCH" = "aarch64" ]; then
  MINIO_URL="https://dl.min.io/server/minio/release/linux-arm64/minio"
  MC_URL="https://dl.min.io/client/mc/release/linux-arm64/mc"
else
  echo "Arsitektur $ARCH tidak didukung."
  exit 1
fi

curl -sL "$MINIO_URL" -o "$HOME/bin/minio"
curl -sL "$MC_URL" -o "$HOME/bin/mc"
chmod +x "$HOME/bin/minio" "$HOME/bin/mc"
export PATH="$HOME/bin:$PATH"

echo "✓ MinIO $(minio --version | head -1)"

# ── 2. Buat file konfigurasi environment ──────────────────────
echo "[2/7] Membuat konfigurasi MinIO..."
cat > "$HOME/.minio.env" <<EOF
MINIO_ROOT_USER=${MINIO_ROOT_USER}
MINIO_ROOT_PASSWORD=${MINIO_ROOT_PASSWORD}
MINIO_VOLUMES=${MINIO_DATA_DIR}
MINIO_OPTS="--address :${MINIO_PORT} --console-address :${MINIO_CONSOLE_PORT}"
# Aktifkan jika pakai domain + HTTPS:
# MINIO_SERVER_URL=https://storage.pantijanda.my.id
# MINIO_BROWSER_REDIRECT_URL=https://storage.pantijanda.my.id:9001
EOF
chmod 600 "$HOME/.minio.env"
echo "✓ Konfigurasi disimpan di ~/.minio.env"

# ── 3. Buat systemd user service (atau script start manual) ───
echo "[3/7] Membuat skrip startup MinIO..."

# Cek apakah systemd --user tersedia
if systemctl --user status > /dev/null 2>&1; then
  mkdir -p "$HOME/.config/systemd/user"
  cat > "$HOME/.config/systemd/user/minio.service" <<EOF
[Unit]
Description=MinIO Object Storage
After=network.target

[Service]
Type=simple
EnvironmentFile=${HOME}/.minio.env
ExecStart=${HOME}/bin/minio server \${MINIO_VOLUMES} \${MINIO_OPTS}
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
EOF
  systemctl --user daemon-reload
  systemctl --user enable minio
  systemctl --user start minio
  echo "✓ MinIO service aktif via systemd"
else
  # Fallback: gunakan screen/nohup
  cat > "$HOME/start-minio.sh" <<EOF
#!/bin/bash
source ~/.minio.env
nohup ${HOME}/bin/minio server ${MINIO_DATA_DIR} \
  --address :${MINIO_PORT} \
  --console-address :${MINIO_CONSOLE_PORT} \
  > ${HOME}/minio.log 2>&1 &
echo "MinIO PID: \$!"
echo \$! > ${HOME}/minio.pid
EOF
  chmod +x "$HOME/start-minio.sh"
  
  # Start MinIO sekarang
  export MINIO_ROOT_USER MINIO_ROOT_PASSWORD
  nohup "$HOME/bin/minio" server "$MINIO_DATA_DIR" \
    --address ":${MINIO_PORT}" \
    --console-address ":${MINIO_CONSOLE_PORT}" \
    > "$HOME/minio.log" 2>&1 &
  echo $! > "$HOME/minio.pid"
  echo "✓ MinIO berjalan (PID: $(cat $HOME/minio.pid))"
fi

# Tunggu MinIO siap
echo "[4/7] Menunggu MinIO siap..."
for i in $(seq 1 15); do
  if curl -sf "http://localhost:${MINIO_PORT}/minio/health/live" > /dev/null 2>&1; then
    echo "✓ MinIO merespons"
    break
  fi
  sleep 2
done

# ── 4. Konfigurasi via mc (MinIO Client) ─────────────────────
echo "[5/7] Mengkonfigurasi bucket & akses..."
export PATH="$HOME/bin:$PATH"
export MINIO_ROOT_USER MINIO_ROOT_PASSWORD

mc alias set local "http://localhost:${MINIO_PORT}" \
  "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" --api S3v4 --quiet

# Buat bucket public & private
mc mb --ignore-existing "local/${PUBLIC_BUCKET}"
mc mb --ignore-existing "local/${PRIVATE_BUCKET}"

# Set policy public untuk bucket publik (read-only tanpa auth)
mc anonymous set download "local/${PUBLIC_BUCKET}"

# Buat service account untuk webapp (bukan root)
mc admin user add local "$WEBAPP_ACCESS_KEY" "$WEBAPP_SECRET_KEY" 2>/dev/null || true

# Buat policy akses untuk webapp user
cat > /tmp/pj-webapp-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject","s3:PutObject","s3:DeleteObject","s3:GetObjectAcl"],
      "Resource": ["arn:aws:s3:::${PUBLIC_BUCKET}/*"]
    },
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject","s3:PutObject","s3:DeleteObject"],
      "Resource": ["arn:aws:s3:::${PRIVATE_BUCKET}/*"]
    },
    {
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": ["arn:aws:s3:::${PUBLIC_BUCKET}","arn:aws:s3:::${PRIVATE_BUCKET}"]
    }
  ]
}
EOF

mc admin policy create local pj-webapp /tmp/pj-webapp-policy.json 2>/dev/null || \
  mc admin policy add    local pj-webapp /tmp/pj-webapp-policy.json 2>/dev/null || true
mc admin policy attach local pj-webapp --user "$WEBAPP_ACCESS_KEY" 2>/dev/null || \
  mc admin policy set   local pj-webapp user="$WEBAPP_ACCESS_KEY" 2>/dev/null || true
rm -f /tmp/pj-webapp-policy.json

echo "✓ Bucket '${PUBLIC_BUCKET}' (public read)"
echo "✓ Bucket '${PRIVATE_BUCKET}' (private)"
echo "✓ Service account '${WEBAPP_ACCESS_KEY}' dibuat"

# ── 5. Setup Nginx reverse proxy (jika tersedia) ─────────────
echo "[6/7] Cek Nginx..."
if command -v nginx > /dev/null 2>&1; then
  NGINX_CONF="/etc/nginx/sites-available/minio"
  if [ -d /etc/nginx/sites-available ] && [ -w /etc/nginx/sites-available ]; then
    cat > "$NGINX_CONF" <<'EOF'
server {
    listen 80;
    server_name storage.pantijanda.my.id;

    # Redirect ke HTTPS jika pakai SSL
    # return 301 https://$host$request_uri;

    location / {
        proxy_pass http://localhost:9000;
        proxy_set_header Host $http_host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        client_max_body_size 50m;
        proxy_read_timeout 300;
        proxy_connect_timeout 300;
        proxy_send_timeout 300;
    }
}
EOF
    ln -sf "$NGINX_CONF" /etc/nginx/sites-enabled/minio 2>/dev/null || true
    nginx -t && nginx -s reload 2>/dev/null || true
    echo "✓ Nginx proxy dikonfigurasi"
  else
    echo "⚠ Nginx ada tapi tidak ada akses tulis ke sites-available, skip."
  fi
else
  echo "⚠ Nginx tidak terinstall, MinIO hanya akses via port ${MINIO_PORT}"
fi

# ── 6. Simpan kredensial output ───────────────────────────────
echo "[7/7] Menyimpan kredensial..."
cat > "$HOME/minio-credentials.txt" <<EOF
# ============================================
# MinIO Credentials - PANTI JANDA VPS
# Generated: $(date)
# ============================================

# MinIO Endpoint (internal)
MINIO_ENDPOINT=http://localhost:${MINIO_PORT}

# MinIO Endpoint (external - ganti dengan IP/domain VPS Anda)
# Dapatkan IP VPS: curl -4 ifconfig.me
MINIO_ENDPOINT_PUBLIC=http://$(curl -4s ifconfig.me 2>/dev/null || echo "YOUR_VPS_IP"):${MINIO_PORT}

# Root credentials (hanya untuk admin console)
MINIO_ROOT_USER=${MINIO_ROOT_USER}
MINIO_ROOT_PASSWORD=${MINIO_ROOT_PASSWORD}
MINIO_CONSOLE_URL=http://$(curl -4s ifconfig.me 2>/dev/null || echo "YOUR_VPS_IP"):${MINIO_CONSOLE_PORT}

# Webapp service account credentials
# Gunakan ini di APP_SETTINGS storage handler:
S3_ACCESS_KEY_ID=${WEBAPP_ACCESS_KEY}
S3_SECRET_ACCESS_KEY=${WEBAPP_SECRET_KEY}
S3_PUBLIC_BUCKET=${PUBLIC_BUCKET}
S3_PRIVATE_BUCKET=${PRIVATE_BUCKET}
S3_REGION=us-east-1
S3_ENDPOINT=http://$(curl -4s ifconfig.me 2>/dev/null || echo "YOUR_VPS_IP"):${MINIO_PORT}

# CDN URL untuk file publik (sama dengan endpoint publik + bucket)
CDN_PUBLIC_URL=http://$(curl -4s ifconfig.me 2>/dev/null || echo "YOUR_VPS_IP"):${MINIO_PORT}/${PUBLIC_BUCKET}
EOF
chmod 600 "$HOME/minio-credentials.txt"

echo ""
echo "========================================"
echo " ✅ SETUP SELESAI!"
echo "========================================"
echo ""
cat "$HOME/minio-credentials.txt"
echo ""
echo "📌 Langkah selanjutnya:"
echo "   1. Catat kredensial di atas"
echo "   2. Update APP_SETTINGS.storage di handler.mjs"
echo "   3. Set environment variables di Supabase Edge Functions"
echo "   4. Lihat panduan lengkap: STORAGE_MIGRATION.md"
echo ""
echo "🔑 Admin Console: http://$(curl -4s ifconfig.me 2>/dev/null || echo "YOUR_VPS_IP"):${MINIO_CONSOLE_PORT}"
