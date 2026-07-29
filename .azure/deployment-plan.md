# Cart Recovery Preservation Deployment Plan

**Status:** Ready for Validation

## Scope and safety
- MODIFY the isolated `preservation/offline-portable` clone only; do not deploy or contact providers.
- Public GitHub Pages build is deterministic, browser-only, and uses synthetic fixtures exclusively.
- Online FastAPI API/SSE/WebSocket contracts remain intact behind a typed transport boundary.

## Deliverables
1. Offline Live simulation: cart feed, streamed diagnosis, recommendation, recovery/decline branches, post-mortem, transcript and illustrative QR explanation, reset/replay.
2. Production adapters: Azure OpenAI/APIM with explicit production managed identity, AWS Bedrock, and OpenAI-compatible Ollama/vLLM.
3. Portable packaging: backend Docker image, Docker Compose, generic Helm, Azure/AWS Terraform parity/economy profiles, standalone/shared topology inputs.
4. Restore tooling: versioned exports with manifest, checksums, optional encryption and redaction; synthetic fixture/state export.
5. Pages assets: base-path-safe Vite config and a GitHub Pages workflow.
6. Documentation of deployment choices and external Twilio/Meta/ACS/Telegram credentials/webhooks.

## Architecture
- React transport selects remote services by default and deterministic browser transport when `VITE_OFFLINE_DEMO=true`; no silent fallback that labels a simulation as provider-connected.
- Backend uses a provider-neutral LLM protocol and deployment-time environment selection. Azure production uses `ManagedIdentityCredential` explicitly; local Azure development may use `DefaultAzureCredential`.
- Terraform has independent Azure and AWS roots with configurable topology/profile. Existing observed parity is documented as canonical SWA, shared Santander Container App, and optional Mapfre SWA/backend/environment/ACR/user-assigned-identity variant.

## Validation
- Run frontend build and backend Python syntax checks.
- Run Docker build/Compose configuration, Helm template, and Terraform fmt/validate when tools are installed; report unavailable tooling as blockers.

## Deployment
No `apply`, `azd up`, cloud login, provider webhook registration, or resource changes are in scope.

## Validation Proof

- `frontend`: `VITE_OFFLINE_DEMO=true VITE_BASE_PATH=/cart-recovery-ai-agents/ npm run build` passed (TypeScript and Vite).
- `backend`: `python -m compileall -q app` passed.
- `compose`: `docker compose config --quiet` passed. Image build is blocked because the local Docker Desktop Linux engine is not running.
- export/restore: `export-preservation.ps1 -Redact` followed by `restore-preservation.ps1` passed checksum validation for all bundle files.
- Terraform template check found no unresolved azd template variables. Terraform `v1.15.8` ran `fmt -recursive`, `init -backend=false`, and `validate` successfully for both roots; no provider authentication or deployment occurred. Helm rendering passed through `alpine/helm:3.16.4`.
- Azure CLI `2.84.0` is installed. No Azure authentication, policy lookup, plan, or resource operation was attempted.
- Static role review: the user-assigned API identity is scoped to ACR with `AcrPull`; when an external Azure OpenAI resource ID is supplied it receives only `Cognitive Services OpenAI User`. The AWS task role has only Bedrock invoke actions. No broad Contributor/Owner role is generated.

## Validation Status

Follow-up validation: frontend offline and standard builds, backend security/session unit tests, Compose configuration and image builds, Pages YAML/actionlint checks, containerized Helm rendering, Terraform format/init/validate, plaintext export/restore redaction, PowerShell 5.1 `.tfstate` namespace/redaction restore, and PowerShell 7 CMS encrypted export/restore all passed. The captured `cart-current-state` bundle was not present in this isolated clone; `tools/test-preservation.ps1 -CapturedStateBundle <path>` is the dedicated test for it.

The plan remains `Ready for Validation`; no deployment handoff is appropriate because this task explicitly excludes deployment.