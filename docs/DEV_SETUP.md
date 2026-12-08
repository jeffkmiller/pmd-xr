# Development setup

## Prerequisites

- Node.js ≥ 22.12, Python ≥ 3.10, git
- [gitleaks](https://github.com/gitleaks/gitleaks/releases) on your PATH (the commit hook refuses to run without it)
- The `tiv_pmd` library checked out locally (it is not published)

## One-time setup

```sh
TIV_PMD_PATH=/path/to/qualitative_csg/tiv_pmd_v2 ./scripts/setup.sh
```

This installs the npm workspaces (and activates the secret-scanning git hook), creates
`server/.venv`, installs the server, and installs `tiv_pmd` in editable mode — so changes
to the library are picked up immediately.

> The venv uses `--system-site-packages` so numpy/scipy/pandas come from your main Python
> rather than being reinstalled.

## Everyday commands

| Task | Command |
|---|---|
| Viewer dev server (HTTPS, hot reload, LAN) | `npm run dev` → https://localhost:5173 |
| API server for dev (port 8000; the dev viewer proxies `/api` to it) | `cd server && .venv/bin/uvicorn pmd_server.app:create_app --factory --port 8000 --reload` |
| All JS checks | `npm run check` (typecheck, lint, tests, build) |
| Server tests incl. library contract | `cd server && .venv/bin/python -m pytest` |
| Regenerate bundled samples | `cd server && .venv/bin/python make_samples.py` |
| Export a sequence file | `cd server && .venv/bin/python -m pmd_server.export C_maj A_min7 D_min7 G_dom7 -o out.json` |
| Serve everything on the LAN over HTTPS | `./scripts/serve.sh` |

## Viewing on the Meta Quest 3

WebXR only works on secure (HTTPS) pages.

**Option A — Wi-Fi (several headsets, recommended):**
1. Laptop and headsets on the same Wi-Fi network.
2. Run `./scripts/serve.sh` (or `npm run dev` for hot reload). It prints an address such as `https://192.168.1.20:8443/`.
3. In the Quest browser, open that address. Accept the certificate warning (*Advanced → Proceed*) once per headset.
4. Press **Enter VR**.

Re-run `./scripts/make-cert.sh` if the laptop's network address changes.

**Option B — USB (one headset, no certificate warning):**
1. Enable developer mode on the Quest; connect by USB; install Android platform tools (`adb`).
2. `adb reverse tcp:5173 tcp:5173` (dev server) or `adb reverse tcp:8443 tcp:8443`.
3. In the Quest browser open `https://localhost:5173/` (or `:8443`).

**In VR:** point with a controller (or your hand) and hold the trigger or grip (or pinch):
- on a plot: hold it (a quick tap selects it); on empty space: hold everything;
- while holding: move your hand towards/away from you to pull it in or push it away
  (amplified, so it can come right up to you), twist your wrist or push the thumbstick
  left/right to turn it about its middle (it stays in place), thumbstick forward/back to push/pull;
- hold the same thing with both hands to scale and turn it.

The floating panel (B or Y brings it to you; drag its title bar to move it) has the display
controls (including radial lines per slice and turning plots about their middle) plus "Bring in front of me" and "Put me inside" (enlarges the plot around you); the panel then moves aside.
Thumbstick left/right when not holding anything spins the plots about their time axis.
Hand and controller models are fetched from the WebXR input-profiles CDN, so they need an
internet connection (pointing rays work without one).

**Without a headset:** the [Immersive Web Emulator](https://github.com/meta-quest/immersive-web-emulator)
browser extension (MIT) emulates a Quest in desktop Chrome for testing XR input.

## Repository workflow

- `main`: release quality; deployed to GitHub Pages; changes arrive by pull request from `dev`.
- `dev`: integration branch (default). Feature branches start from `dev`.
- CI (typecheck, lint, tests, build, secret scan) must pass before merging.
