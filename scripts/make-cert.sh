#!/bin/sh
# Create a self-signed HTTPS certificate for serving PMD-XR on the local network.
# WebXR (and so the Quest browser's "Enter VR") only works on secure (HTTPS) pages.
# Output goes to .certs/ (git-ignored, never committed). Re-run if your LAN IP changes.
set -e
cd "$(dirname "$0")/.."
mkdir -p .certs
LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "127.0.0.1")
SAN="DNS:localhost,IP:127.0.0.1,IP:${LAN_IP}"
openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 365 \
  -keyout .certs/key.pem -out .certs/cert.pem \
  -subj "/CN=pmd-xr local" -addext "subjectAltName=${SAN}" 2>/dev/null
chmod 600 .certs/key.pem
echo "Certificate created for ${SAN} (valid 365 days) in .certs/"
