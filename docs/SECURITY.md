# Security rules

This repository is **public**. Anything committed — including in history — is public.

## Never commit

- Tokens, passwords, API keys, private keys or certificates (`*.pem`, `*.key`, `.env`, …)
- Unpublished research data (e.g. the ChOrDs dataset) or audio files
- Personal email addresses: commits use the GitHub no-reply address
  (`git config user.email` in this repo)

## Layers of protection

1. **No tokens in the project at all.** GitHub access uses the `gh` command-line tool,
   whose login is stored in the macOS Keychain. Deployments use short-lived credentials
   that GitHub issues to each workflow run. Nothing in the app needs a token.
2. **Pre-commit hook** (`.githooks/pre-commit`, enabled by `npm install`): blocks
   secret-bearing file types and runs `gitleaks` on staged changes. If gitleaks is missing,
   the commit is blocked rather than allowed.
3. **`.gitignore`**: certificates, keys, `.env` files, `reference/`, private data and audio.
4. **CI secret scan**: gitleaks over the full history on every push and pull request.
5. **GitHub secret scanning and push protection** (enabled on the repository): GitHub
   rejects pushes containing recognised secrets and keeps scanning afterwards.

## Installing gitleaks

Download the release for your platform from https://github.com/gitleaks/gitleaks/releases,
check it against the published checksums, and put the `gitleaks` binary on your PATH.

## If a secret is ever committed

1. **Revoke it first** (on the issuing service). Assume it is compromised.
2. Then remove it from history (`git filter-repo`) and force-push — revocation matters more.

## Local network server

`scripts/serve.sh` listens on the local network with a self-signed certificate. It serves
the viewer and computation API only; it holds no secrets or private data. Do not expose it
to the internet.
