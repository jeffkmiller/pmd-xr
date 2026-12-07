#!/bin/sh
# One-time local setup. Usage:
#   TIV_PMD_PATH=/path/to/tiv_pmd_v2 ./scripts/setup.sh
set -e
cd "$(dirname "$0")/.."

command -v gitleaks >/dev/null 2>&1 || { echo "Install gitleaks first (docs/SECURITY.md)."; exit 1; }

# Keep heavy/secret folders out of Dropbox sync if the repo lives in Dropbox.
for d in node_modules server/.venv apps/viewer/dist .certs; do
  mkdir -p "$d"
  xattr -w com.dropbox.ignored 1 "$d" 2>/dev/null || true
done

npm install            # also activates the secret-scanning git hook (.githooks)

python3 -m venv --system-site-packages server/.venv
server/.venv/bin/pip install -q -e "server[dev]"
if [ -n "${TIV_PMD_PATH}" ]; then
  server/.venv/bin/pip install -q -e "${TIV_PMD_PATH}" --no-deps
else
  echo "Note: TIV_PMD_PATH not set; the server needs tiv_pmd to compute sequences (see docs/DEV_SETUP.md)."
fi
echo "Setup complete."
