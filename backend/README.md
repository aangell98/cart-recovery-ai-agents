<div align="center">

# Cart Recovery · Live Backend

**The real engine — Azure OpenAI in real time, streaming, governed.**

`Python` · `FastAPI` · `uvicorn` · `Azure OpenAI` · `azure-identity`

</div>

---

**FastAPI** backend that powers the **Live** mode. It talks to **Azure OpenAI** (`gpt-4o-mini`)
via `DefaultAzureCredential` (`az login`, no keys; optional AI Gateway via API Management) and
exposes the recovery agent with token-by-token **streaming**. If Azure isn't configured, every
agent **falls back to a high-fidelity mock** so the demo never breaks (`/api/health` reports
`"mode": "mock"`).

## Endpoints

| Method | Path | What it does |
|---|---|---|
| `GET`  | `/api/health` | Status, mode (`live`/`mock`), deployment, channel config. |
| `GET`  | `/api/carts` | Abandoned carts in the recovery queue. |
| `POST` | `/api/recovery/diagnose` | Abandonment diagnosis — **SSE** (reasoning + strategy JSON). |
| `POST` | `/api/recovery/chat` | Recovery conversation — **SSE** (tokens + `outcome`: `won`/`lost`/`open`). |
| `POST` | `/api/recovery/analysis` | Lost-sale **post-mortem** — SSE (reason + improvement tips). |
| `WS`   | `/ws/carts` | Live feed of abandoned carts (radar). |
| `POST` | `/api/whatsapp/start` · `/api/whatsapp/webhook` · `WS /ws/whatsapp/{id}` | WhatsApp bridge (Twilio / Meta / ACS / sim). |
| `POST` | `/api/telegram/start` · `/api/telegram/webhook` | Telegram bridge (presented as WhatsApp). |

## Run

```powershell
az login            # for Azure OpenAI (DefaultAzureCredential)
.\run.ps1           # creates venv, installs deps, runs uvicorn on :8000
```

`curl http://localhost:8000/api/health` → `"mode": "live"`. On startup the backend warms up the
AAD token + model (~15 s in the background) so the first request is fast.

## Configuration (`.env`)

See [`.env.example`](.env.example). Key vars: `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_DEPLOYMENT`,
`OPENAI_REASONING_EFFORT`, `BRAND_NAME` (the brand the agent speaks as), and the optional
WhatsApp / Telegram channel credentials.

## Structure

```
app/
  main.py            FastAPI: SSE + WebSocket endpoints + warmup
  azure_client.py    Azure OpenAI client (AAD / APIM)
  brand.py           BRAND_NAME (single source of truth)
  data_carts.py      Sample abandoned-cart data + live feed
  whatsapp.py        WhatsApp providers (Twilio / Meta / ACS / sim)
  telegram.py        Telegram bot bridge
  wa_sessions.py     Channel session bridge + WebSocket broadcast
  agents/
    llm.py           Streaming + marker splitter
    cart_agent.py    diagnose() · converse() · analyze() (+ mock fallbacks)
  knowledge/
    knowledge_base.md   Grounding docs (swap for your own)
```

> ⚠️ Conceptual demo with **fictional data**. `BRAND_NAME` defaults to the placeholder `Acme`.
