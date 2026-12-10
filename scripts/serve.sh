#!/bin/sh
# Serve PMD-XR on the local network over HTTPS: the viewer plus the API, from one address.
# Headsets and other computers on the same Wi-Fi open the printed URL.
set -e
cd "$(dirname "$0")/.."
[ -f .certs/cert.pem ] || ./scripts/make-cert.sh
npm run build --silent # always rebuild, so the server never shows a stale viewer
PORT="${PORT:-8443}"
LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "127.0.0.1")
echo ""
echo "  PMD-XR on this machine:  https://localhost:${PORT}/"
echo "  On headsets / other PCs: https://${LAN_IP}:${PORT}/   (accept the certificate warning once per device)"
echo ""
cd server
exec .venv/bin/uvicorn pmd_server.app:create_app --factory \
  --host 0.0.0.0 --port "${PORT}" \
  --ssl-keyfile ../.certs/key.pem --ssl-certfile ../.certs/cert.pem
