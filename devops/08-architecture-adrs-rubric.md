# Architecture, ADRs, DevOps Roles & Competition Rubric Map

## 1. Hybrid Cloud Architecture

```mermaid
flowchart TB
  subgraph ONPREM["On-Prem / Private ($0 AWS cost)"]
    R["Self-hosted Runner (miro-onprem-staging)"]
    STG["Docker Compose Staging (:3200) + Nginx"]
    PRV["Ephemeral PR Previews (pr-N :4000+N)"]
    MON["Prometheus (:9090) + Grafana (:3001)"]
    R --> STG
    R --> PRV
    MON -->|scrape /metrics| STG
  end

  subgraph GH["GitHub (SCM + CI)"]
    REPO["moazm01/MiroM01 (protected main)"]
    GHA["GitHub Actions (pr-gate, release, infra, preview, rollback)"]
    REPO --> GHA
  end

  subgraph AWS["AWS Public Cloud (us-east-1, Terraform-managed)"]
    OIDC["IAM OIDC Roles (zero static keys)"]
    ECR["Amazon ECR (IMMUTABLE, scan-on-push, Cosign .sig/.att)"]
    ALB["ALB :80 (80/20 sticky) + :8080 (test)"]
    WEB_B["ECS Fargate web-blue"]
    WEB_G["ECS Fargate web-green"]
    API["ECS Fargate api (SQLite single-writer)"]
    CD["CodeDeploy Canary20Percent"]
    HOOK["Lambda smoke-hook"]
    CW["CloudWatch Alarms + Dashboard"]
    EB["EventBridge -> Lambda notifier"]
    ALB --> WEB_B
    ALB --> WEB_G
    ALB --> API
    CD --> ALB
    CD --> HOOK
    CW --> CD
    CD --> EB
    CW --> EB
  end

  GHA -->|OIDC JWT| OIDC
  GHA -->|push by digest| ECR
  ECR -->|pull by digest| STG
  ECR -->|pull by digest| WEB_B
  ECR -->|pull by digest| WEB_G
```

## 2. Release Pipeline Flow

```mermaid
flowchart LR
  A[PR opened] --> B[lint + test + security + docker-build]
  B -->|red| X[Merge blocked - enforce_admins]
  B -->|green| P[Ephemeral PR preview]
  B -->|merge main| C[Build once + Trivy + Syft + Cosign]
  C --> D[ECR immutable digest]
  D --> E[On-prem staging + smoke.sh]
  E -->|fail| R1[Auto-restore .env.prev]
  E -->|pass| F[Manual prod env gate]
  F --> G[Cosign verify + Lambda :8080 hook]
  G -->|fail| R2[Stop at 0% users]
  G -->|pass| H[80/20 sticky canary bake]
  H -->|alarm / rollback.sh| R3[Auto-revert to blue]
  H -->|clean| I[100% green + retain blue 5m]
```

## 3. Architecture Decision Records (ADRs)

| ADR | Decision | Why (trade-off) | Rejected alternative |
|---|---|---|---|
| **ADR-01** | **ECS Fargate over EKS** | Zero control-plane cost (`$0` vs `~$73/mo`), zero node patching, native CodeDeploy blue/green + canary. | EKS (wastes limited `$96.85` credits), EC2 (OS patching). |
| **ADR-02** | **GitHub Actions + OIDC over Jenkins** | Native to repo, pipeline-as-code YAML, free public minutes, zero static AWS keys via `AssumeRoleWithWebIdentity`. | Jenkins (needs server, credentials, maintenance). |
| **ADR-03** | **No NAT Gateway** | Saves `~$33/mo`; tasks sit in public subnets with chained Security Groups (ALB-only ingress). Trade-off documented honestly. | NAT Gateway (`$33/mo` kills budget). |
| **ADR-04** | **Single-writer SQLite API + stateless Web Canary** | Preserves local-first MiroM01 SQLite workflow with zero data divergence during 80/20 web reverts. Roadmap: Supabase Postgres / RDS for multi-writer API canarying. | EFS + SQLite WAL (corrupts DB), forced immediate DB rewrite (low leverage under short deadline). |
| **ADR-05** | **Hybrid On-Prem Staging, Previews & Grafana** | Real hybrid architecture aligning with MiroM01's local-first identity while cutting non-prod AWS cost to `$0`. | Per-PR AWS Fargate stacks (slow & expensive). |

## 4. DevOps Roles & SDLC Ownership

| SDLC Phase | DevOps Role | Tools Used in MiroM01 |
|---|---|---|
| **Plan** | Product / Tech Lead | `tasks/`, `devops/00-BLUEPRINT.md`, `01-EXECUTION-PLAN.md` |
| **Code** | Developer | Git trunk-based flow, `CODEOWNERS`, `.githooks/pre-commit`, PR template |
| **Build** | Build / CI Engineer | `docker buildx`, multi-stage Dockerfiles, `Makefile`, GHA caching |
| **Test** | QA / Automation Eng | `node:test`, ESLint, `tsc`, `hadolint`, `actionlint`, `smoke.sh` |
| **Secure** | DevSecOps Engineer | `gitleaks`, Dependabot, Dependency Review, Trivy, Syft SBOM, Cosign, OIDC |
| **Release / Deploy** | Release Engineer | ECR immutable digests, CodeDeploy `Canary20Percent`, Lambda `smoke-hook`, `rollback.sh`/`yml` |
| **Operate** | SRE / Platform Eng | Terraform (`network`/`alb`/`ecs`/`alarms`/`codedeploy`/`lambdas`/`dashboard`), self-healing |
| **Monitor** | Observability / SRE | `/metrics`, Prometheus, Grafana, CloudWatch alarms/dashboard, EventBridge notifier, `dora.sh` |

## 5. Competition Rubric Mapping

| Rubric Requirement | How MiroM01 Delivers It | Proof / File |
|---|---|---|
| **SaaS + Hybrid deployment** | Public AWS cloud prod + on-prem runner, staging, previews, Grafana | §1 diagram, `docker-compose.staging.yml`, `miro-onprem-staging` |
| **Virtualization & containerization** | Fargate Firecracker microVMs running 3 non-root multi-stage containers | `Dockerfile.{web,api,mcp}`, `modules/ecs/` |
| **Source control management** | Protected `main`, `enforce_admins=true`, PRs, `CODEOWNERS`, Dependabot | PR #6, PR #7 blocked ([evidence/phase2/](evidence/phase2/)) |
| **CI/CD pipeline (CLI-first)** | 5 GitHub Actions workflows driven via `gh`, `aws`, `terraform`, `cosign`, `trivy` | `.github/workflows/*.yml`, `Makefile` |
| **Infrastructure as Code** | 7 custom Terraform modules, S3 remote state + lock, drift detection (`exit 2`), clean apply/destroy | `devops/infra/`, [evidence/phase5/](evidence/phase5/) |
| **Microservices** | Natural 3-service split: `web` (Next.js), `api` (SQLite + WS), `mcp` (AI tool server) | `docker-compose.yml`, `modules/alb/` path routing |
| **Serverless computing** | Right-sized glue: `smoke-hook` Lambda, EventBridge `notifier` Lambda, Fargate compute | `modules/lambdas/`, [evidence/phase6/](evidence/phase6/) |
| **App modernization** | Local-first monolith → 3 containerized services, `/healthz`/`/readyz`/`/metrics`, cloud SaaS roadmap | `00-BLUEPRINT.md`, `app/api/health/route.ts` |
| **Operating & monitoring** | Prometheus + Grafana + CloudWatch dashboard + alarms triggering auto-rollback + DORA metrics | `devops/monitoring/`, `dora.sh`, [evidence/phase7-8/](evidence/phase7-8/) |
| **Zero-downtime & rollback** | Sticky 80/20 canary, `0` errors, manual revert `d-WIVZTU0HN`, alarm rollback `d-YG8XXD0HN`, ECS self-heal | [evidence/phase6/](evidence/phase6/) |
