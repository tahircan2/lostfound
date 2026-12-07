# lostfound: campus lost & found board on Azure + AWS

Post a found (or lost) item with a photo; the photo is tagged automatically and the board can be searched by tag.
The front end and identity live on **Azure**, the API, data and event processing on **AWS**, and the two clouds call each other.

**Live:** https://nice-dune-01df9570f.3.azurestaticapps.net · **Video:** _TODO_

## Architecture

```mermaid
flowchart LR
  U[Browser] -->|1. sign in| E[Microsoft Entra ID]
  U -->|static site| SWA[Azure Static Web Apps<br/>React + MSAL + GA4]
  U -->|2. Bearer token| APIGW[AWS API Gateway HTTP API<br/>JWT authorizer: Entra token]
  APIGW --> L1[Lambda: api]
  L1 --> DDB[(DynamoDB)]
  L1 -->|presigned POST| U
  U -->|3. upload photo| S3[(S3 private bucket)]
  S3 -->|4. ObjectCreated| L2[Lambda: processor]
  L2 --> SM[AWS Secrets Manager]
  L2 -->|5. image tags| VIS[Azure AI Vision F0]
  L2 --> DDB
  U -.->|events| GA[Google Analytics 4]
```

| Requirement | Where | Why |
|---|---|---|
| Web UI | Azure Static Web Apps (Free) | Free, global CDN, scales to zero |
| Authentication | Microsoft Entra ID | Native to the Azure side; issues the tokens the AWS API trusts |
| Backend API | API Gateway HTTP API + Lambda (Python 3.14, arm64) | JWT authorizer validates the Entra token without code |
| Database | DynamoDB on-demand | Always-free tier, no fixed cost |
| Object storage | S3, all public access blocked, TLS-only, presigned POST/GET | Private bucket; S3 enforces size and type |
| Event-driven serverless | Lambda triggered by S3 `ObjectCreated` | Non-HTTP trigger |
| Cross-cloud | Lambda → Azure AI Vision (server to server); browser uses an Azure token on the AWS API; the AWS Terraform stack reads the Azure stack's state | The clouds really talk to each other |
| Secrets | Vision key only in AWS Secrets Manager; IAM roles, no access keys; CI uses OIDC; SWA deploy token fetched per run | No secret in code, repo or plain settings |
| Analytics | GA4 events `sign_in`, `upload_photo` | Usage tracking |
| IaC | Terraform `infra/bootstrap`, `infra/azure`, `infra/aws`; remote state in S3 and Azure Storage | Everything reproducible |
| CI/CD | GitHub Actions: PR → checks + plan; main → apply + deploy | OIDC into both clouds |

## Repository

```
app/api/        HTTP API Lambda (GET/POST /items)
app/processor/  S3-triggered Lambda: Vision tags → DynamoDB
app/tests/      pytest
web/            React 19 + Vite, MSAL
infra/bootstrap state stores, CI identities (OIDC), Entra app (applied once from a laptop)
infra/azure     Static Web App, AI Vision
infra/aws       API Gateway, Lambdas, DynamoDB, S3, Secrets Manager
.github/workflows  pr.yml, deploy.yml
```

## CI/CD

- **pr.yml** (pull request): gitleaks, ruff, pytest, web build, `terraform fmt/validate/plan` for both stacks; the plan summary is posted as a PR comment. PR runs sign in with **read-only** identities (`lostfound-gh-plan` role, `id-lostfound-gh-plan` identity): unmerged code can plan but cannot change anything.
- **deploy.yml** (push to main): OIDC sign-in to AWS and Azure → `apply` azure → `apply` aws → web build with the API URL from Terraform outputs → SWA deploy token fetched for this run, masked, never stored.

## Security notes

- No long-lived cloud credentials anywhere: GitHub OIDC with trust bound to this repo's immutable subject (`owner@id/repo@id`), main branch only for deploys.
- State buckets: private, encrypted, versioned, TLS-only; Azure state account allows Entra auth only (no account keys).
- The Vision key also sits in the Azure Terraform state (plain text in the state file). Improvement: Lambda → Azure via workload identity federation, no key at all.
- Items stuck in `pending` (photo never uploaded) expire after 24 h through DynamoDB TTL; photos expire after 30 days (S3 lifecycle).

## Deploy from scratch

1. Accounts and budgets (see manual steps), `az login`, `aws login`.
2. `infra/bootstrap`: `terraform init && terraform apply` with local state, then enable `backend.tf` and `terraform init -migrate-state`.
3. Push to main: the deploy workflow applies `infra/azure`, `infra/aws` and publishes the site.
4. Teardown: `terraform destroy` in `infra/aws`, then `infra/azure`, then `infra/bootstrap`.

## Done by hand (not in Terraform)

- Azure and AWS accounts, budget alerts in both clouds
- GA4 property and Measurement ID (repo variable `GA_ID`)
- Entra test user
- GitHub: repository, branch protection on main
- First local apply of `infra/bootstrap`

## Cost

| Item | Estimate / month |
|---|---|
| SWA Free, Entra free tier, AI Vision F0 | $0 |
| Lambda, API Gateway, DynamoDB, S3 | ~$0 (free tier) |
| Secrets Manager (1 secret) | ≤ $0.40 |
| Azure Storage (state) | < $0.05 |
| **Total** | **< $1** |

Actual cost screenshots: _TODO_ (AWS Billing, Azure Cost analysis).

## Evidence

Acceptance checks with command outputs: [docs/evidence.md](docs/evidence.md).

## Contribution

Single-person project.
