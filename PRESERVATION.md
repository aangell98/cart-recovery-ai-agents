# Offline preservation and portable restore

## Public showcase

The Pages workflow builds `frontend` with `VITE_OFFLINE_DEMO=true`. This is a browser-only,
deterministic simulation using synthetic fixtures: no fetch, WebSocket, SSE, provider, webhook or
telemetry call is made. The badge says **PRESERVADO · sin red**. Select a cart, accept it for the
recovery branch, reject it for the graceful-no/post-mortem branch, or use **Reiniciar y reproducir**.
The QR panel is explanatory only; it cannot open WhatsApp or Telegram.

For a project Pages site, set `VITE_BASE_PATH=/cart-recovery-ai-agents/`; use `/` for a custom
domain or locally hosted static build.

## Local/full restore

```powershell
copy backend\.env.example backend\.env
docker compose up --build
```

Use `AI_PROVIDER=azure-openai`, `bedrock`, or `openai-compatible`. Azure local development uses
`AZURE_AUTH_MODE=development`; production must use `AZURE_AUTH_MODE=managed-identity` plus the
deployed user-assigned `AZURE_CLIENT_ID`. Bedrock relies on the ECS task or Kubernetes workload
identity; do not add long-lived AWS keys. Ollama/vLLM use `OPENAI_COMPAT_BASE_URL` and model name.

## External channels are intentionally not portable

Twilio, Meta WhatsApp Cloud API, Azure Communication Services Advanced Messaging and Telegram each
need their own account, approval/phone/channel, credentials, public HTTPS endpoint and registered
webhook. Configure the corresponding variables in `backend/.env`; do not reuse the illustrative QR
or claim that a cloud move transfers provider registration. Verify Meta's challenge, Twilio's
signature, ACS Event Grid validation and Telegram's webhook signature/secret in the target
environment before enabling each provider.

The public messaging start/session surface must be placed behind an authenticated API gateway
(APIM or equivalent) which injects `X-Recovery-Gateway-Token`; the backend enforces its matching
secret and per-client rate limit when `PUBLIC_BASE_URL` is set. Browser sockets use a short opaque
session ID plus subscription ticket, never a phone number or Telegram chat identifier.
All billable diagnosis/chat/analysis SSE endpoints require the same gateway-injected token, even
when `PUBLIC_BASE_URL` is unset; direct-browser production API access is intentionally rejected.
Set `VITE_LIVE_API` to that gateway URL, not a backend Container App or ALB. Compose is the only
safe direct path: it pins `ENVIRONMENT=development` and accepts loopback requests only; its backend
token remains in `backend/.env` and is never compiled into the frontend.

## Infrastructure

- `infra/terraform/azure`: canonical Static Web App plus Container App. `parity.tfvars.example`
  models the observed canonical SWA/shared Santander Container App arrangement; supplying a shared
  environment selects shared topology. A standalone deployment models the optional Mapfre
  SWA/backend/environment/ACR/user-assigned-identity variant. Nothing references existing resources
  by default.
- `infra/terraform/aws`: ECR, ECS/Fargate task/service, CloudWatch and an ECS task role for
  Bedrock. Supply private subnet/security-group IDs to create the service.
- `helm/cart-recovery`: generic cluster API deployment; inject non-Azure secrets through an existing
  secret. `compose.yaml` is the single-machine restore profile.

Run `terraform init -backend=false`, `terraform fmt -check`, and `terraform validate` in each
provider directory before planning. Image deployment is deliberately two-phase: provision identity
and registry first, build/push an image, then set the image input. No apply is performed here.

## Versioned exports

```powershell
.\tools\export-preservation.ps1 -Redact
.\tools\export-preservation.ps1 -StatePaths C:\private\session-state -Redact -EncryptionCertificateThumbprint <CMS-cert-thumbprint>
.\tools\restore-preservation.ps1 -Bundle .\exports\<bundle>.zip -Destination C:\restore\cart-recovery
```

Each v1 bundle contains knowledge/fixture inputs, selected state, a manifest and SHA-256 checksums.
Use `-Redact` for textual JSON/JSONL/TXT values matching common secret labels. CMS encryption is
optional and requires a recipient certificate; keep real bundles out of Git and restore only into
authorized environments.
