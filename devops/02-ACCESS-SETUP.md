# Access Setup (Phase 0) — what YOU do vs what the agent did

## Already done ✅ (verified 2026-12-19)
| Item | Proof |
|---|---|
| GitHub CLI logged in as `moazm01`, scopes `repo, workflow`, **ADMIN** on `moazm01/MiroM01` (PUBLIC repo) | `gh auth status`, `gh repo view --json viewerPermission` |
| Docker usable without sudo | `docker ps` OK |
| CLIs installed to `~/.local/bin` by [scripts/bootstrap-tools.sh](scripts/bootstrap-tools.sh) | aws 2.44.5 · terraform 1.17.3 · cosign 3.1.7 · trivy 0.77.0 · syft 1.58.0 · gitleaks 8.30.1 · hadolint 2.17.0 · actionlint 1.7.12 · act 0.2.99 |

## YOUR steps (AWS) — ~15 min, browser + terminal

### Step 1 — Secure the root account (AWS Console, logged in as root)
1. Account menu → **Security credentials** → **Assign MFA device** (authenticator app).
2. **Billing → Credits**: note the credit amount + expiry date. Tell the agent.

### Step 2 — Create an admin IAM user for the CLI (never use root keys)
1. Console → **IAM → Users → Create user**, name `miro-devops-cli`. Do **not** tick console access.
2. Permissions → **Attach policies directly** → `AdministratorAccess`.
   (Why admin: Terraform creates VPC, ECS, ALB, IAM roles, CodeDeploy, Lambda. The **pipeline itself** will use a separate least-privilege OIDC role with no keys.)
3. Open the user → **Security credentials → Create access key** → use case **Command Line Interface (CLI)** → tick the confirmation → Create.
4. Keep that browser tab open. **Never paste the keys in chat or into any file in the repo.**

### Step 3 — Configure the CLI on this machine (your own terminal)
```bash
aws configure --profile miro
#  AWS Access Key ID:      <paste>
#  AWS Secret Access Key:  <paste>
#  Default region name:    ap-south-1
#  Default output format:  json
```
Keys are saved to `~/.aws/credentials` (outside the repo).

### Step 4 — Verify
```bash
AWS_PROFILE=miro aws sts get-caller-identity
```
✅ Expected: JSON with `"Arn": "arn:aws:iam::<12-digit-id>:user/miro-devops-cli"`.

### Step 5 — Tell the agent "AWS done"
The agent then runs (Phase 0.4–0.7): budget alarm, GitHub OIDC role, branch setup, baseline tests.

## Optional / later (agent will ask when needed)
- **Discord**: Server settings → Integrations → Webhooks → New → copy URL → `gh secret set DISCORD_WEBHOOK` (paste when prompted; never in chat).
- **Cloudflare** (preview URLs, Phase 7): free `cloudflared` quick tunnels need no account.

## Security rules
- Root account: MFA, never used for daily work.
- The CLI keys are for the agent's local Terraform/CLI only. GitHub Actions uses **OIDC** (no keys stored in GitHub).
- After the competition: deactivate the access key (IAM → user → Security credentials → Deactivate).
