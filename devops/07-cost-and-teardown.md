# Cost Control & Teardown Playbook

**Credits remaining:** `$96.85` (~1 year left, account `119826413226`, `us-east-1`).
**Safety net:** `$10/mo` AWS Budget alarm `miro-m01-monthly-10usd` (alerts at 50% / 80% actual & 100% forecasted to `moazmuhammad196@gmail.com`).

## Approximate Hourly / Monthly Rates (`us-east-1`)
| Resource | Est. Cost | Notes |
|---|---|---|
| **VPC, Subnets, IGW, SGs** | `$0.00` | Free |
| **NAT Gateway** | **`$0.00` (avoided!)** | Saves `~$33/mo` — ECS tasks use public subnets + locked-down SG (ALB-only ingress) |
| **EKS Control Plane** | **`$0.00` (avoided!)** | Saves `~$73/mo` — ECS Fargate has free control plane + native CodeDeploy blue/green |
| **ALB** | `~$0.0225/hr` (`~$16/mo`) | Only billable when prod stack is applied |
| **ECS Fargate (web + api, 0.25 vCPU / 0.5 GB each)** | `~$0.02/hr` (`~$14/mo`) | During 20% canary overlap, briefly 2 web + 1 api (`~$0.03/hr`) |
| **ECR (3 repos, lifecycle keep 15)** | `< $0.50/mo` | Bootstrap persistent stack |
| **S3 tfstate (versioned, encrypted)** | `< $0.05/mo` | Bootstrap persistent stack |
| **CloudWatch Logs (7-day retention) + 4 Alarms** | `< $0.50/mo` | Free tier covers most |
| **Lambda (smoke hook + notifier)** | `$0.00` | Free tier (1M req/mo) |
| **On-prem Runner, Staging, Grafana** | `$0.00` | Runs on own hardware |

> **Demo-day rule:** `apply` ~2 hours before demo, `destroy` immediately after → total prod spend per session is **~$0.10–$0.30**.

## Commands
```bash
# Bring prod UP
AWS_PROFILE=miro terraform -chdir=devops/infra/prod apply -auto-approve -var-file=terraform.tfvars.example

# Tear prod DOWN (leaves bootstrap S3 state, ECR, OIDC intact)
AWS_PROFILE=miro terraform -chdir=devops/infra/prod destroy -auto-approve -var-file=terraform.tfvars.example

# Verify zero billable prod resources remain
AWS_PROFILE=miro aws resourcegroupstaggingapi get-resources --tag-filters Key=project,Values=miro-m01 --query 'ResourceTagMappingList[].ResourceARN' --output table
```

## Post-competition full cleanup
1. Destroy `devops/infra/prod` (command above).
2. Deactivate IAM user `miro-devops-cli` access key in AWS Console.
3. Optional: empty ECR/S3 and destroy `devops/infra/bootstrap` if you no longer need the pipeline.
