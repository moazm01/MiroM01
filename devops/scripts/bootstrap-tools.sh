#!/usr/bin/env bash
# Installs the DevOps CLIs into ~/.local (no sudo). Re-runnable: skips tools already present.
set -euo pipefail
BIN="$HOME/.local/bin"; mkdir -p "$BIN"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
have() { command -v "$1" >/dev/null 2>&1; }
gh_latest() { gh api "repos/$1/releases/latest" --jq .tag_name; }

if ! have aws; then
  echo ">> aws cli v2"
  curl -fsSL https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip -o "$TMP/aws.zip"
  (cd "$TMP" && unzip -q aws.zip && ./aws/install -i "$HOME/.local/aws-cli" -b "$BIN" --update)
fi

if ! have terraform; then
  echo ">> terraform"
  V=$(curl -fsSL https://checkpoint-api.hashicorp.com/v1/check/terraform | python3 -c 'import sys,json;print(json.load(sys.stdin)["current_version"])')
  curl -fsSL "https://releases.hashicorp.com/terraform/${V}/terraform_${V}_linux_amd64.zip" -o "$TMP/tf.zip"
  unzip -qo "$TMP/tf.zip" -d "$BIN" terraform
fi

if ! have cosign; then
  echo ">> cosign"
  curl -fsSL https://github.com/sigstore/cosign/releases/latest/download/cosign-linux-amd64 -o "$BIN/cosign"; chmod +x "$BIN/cosign"
fi

if ! have trivy; then
  echo ">> trivy"
  curl -fsSL https://raw.githubusercontent.com/aquasecurity/trivy/main/contrib/install.sh | sh -s -- -b "$BIN"
fi

if ! have syft; then
  echo ">> syft"
  curl -fsSL https://raw.githubusercontent.com/anchore/syft/main/install.sh | sh -s -- -b "$BIN"
fi

if ! have gitleaks; then
  echo ">> gitleaks"
  T=$(gh_latest gitleaks/gitleaks); V=${T#v}
  curl -fsSL "https://github.com/gitleaks/gitleaks/releases/download/${T}/gitleaks_${V}_linux_x64.tar.gz" | tar -xz -C "$BIN" gitleaks
fi

if ! have hadolint; then
  echo ">> hadolint"
  curl -fsSL https://github.com/hadolint/hadolint/releases/latest/download/hadolint-Linux-x86_64 -o "$BIN/hadolint"; chmod +x "$BIN/hadolint"
fi

if ! have actionlint; then
  echo ">> actionlint"
  (cd "$TMP" && bash <(curl -fsSL https://raw.githubusercontent.com/rhysd/actionlint/main/scripts/download-actionlint.bash) && mv actionlint "$BIN/")
fi

if ! have act; then
  echo ">> act"
  curl -fsSL https://raw.githubusercontent.com/nektos/act/master/install.sh | bash -s -- -b "$BIN"
fi

echo "== versions =="
aws --version; terraform -version | head -1; cosign version 2>&1 | grep -m1 GitVersion
trivy -v | head -1; syft version | grep -m1 Version; gitleaks version
hadolint --version; actionlint -version | head -1; act --version
