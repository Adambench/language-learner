#!/usr/bin/env bash
# Run once, on your own computer. It makes the key that signs the app, stores it in your
# repository's secrets, and starts the first release build. The key never goes into git.
# Needs: openssl, and the GitHub tool "gh" signed in (gh auth login).
set -euo pipefail
repo="${1:-Adambench/language-learner}"
dir="$HOME/.config/language-learner/android-release"
command -v gh >/dev/null || { echo "Install the GitHub tool first: https://cli.github.com"; exit 1; }
gh auth status >/dev/null 2>&1 || { echo "Sign in first with: gh auth login"; exit 1; }

umask 077
mkdir -p "$dir"
if [ ! -f "$dir/release.p12" ]; then
  openssl rand -hex 24 > "$dir/password"
  openssl req -x509 -newkey rsa:4096 -sha256 -days 10000 -nodes -subj "/CN=Lughah" \
    -keyout "$dir/key.pem" -out "$dir/cert.pem" 2>/dev/null
  openssl pkcs12 -export -inkey "$dir/key.pem" -in "$dir/cert.pem" -name lughah \
    -out "$dir/release.p12" -passout "file:$dir/password"
  rm "$dir/key.pem" "$dir/cert.pem"
fi

base64 < "$dir/release.p12" | tr -d '\n' | gh secret set ANDROID_KEYSTORE_BASE64 --repo "$repo"
gh secret set ANDROID_KEYSTORE_PASSWORD --repo "$repo" < "$dir/password"
gh secret set ANDROID_KEY_PASSWORD --repo "$repo" < "$dir/password"
printf 'lughah' | gh secret set ANDROID_KEY_ALIAS --repo "$repo"
gh workflow run android.yml --repo "$repo"

echo
echo "Done. A release is building now. It takes about five minutes."
echo "Keep a copy of $dir somewhere safe: without it, new versions cannot install over the old app."
