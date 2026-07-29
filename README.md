<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="frontend/public/brand-logo-dark.svg" />
  <img src="frontend/public/brand-logo.svg" alt="Acme" height="46" />
</picture>

# Cart Recovery AI Agents

**Agentic, omnichannel recovery of abandoned carts & quotes — governed by Microsoft.**

`React 18` · `TypeScript` · `Vite` · `Tailwind` &nbsp;•&nbsp; `FastAPI` · `Azure OpenAI` · `Microsoft Agent Framework` &nbsp;•&nbsp; `Azure Container Apps` · `Static Web Apps`

### ▶ [Live demo](https://purple-forest-08b16d503.7.azurestaticapps.net)

<sub>Brand-agnostic preset · the Intro mode runs entirely on mock data (no backend required).</sub>

</div>

---

A **white-label reference implementation** of an AI agent that detects abandoned online
purchases in real time, **diagnoses why** the customer dropped off, and **recovers the sale
through a live, omnichannel conversation** — closing the deal or gracefully accepting a "no"
with an actionable post-mortem. Built end-to-end on **Microsoft AI**, it ships brand-agnostic
(placeholder brand **“Acme”**) so it can be rebranded for any client or vertical in minutes
(see [`BRANDING.md`](BRANDING.md)).

> It first **wows visually** (the Intro mode), then proves it's **real** — the Live mode runs on
> Azure OpenAI with streaming, and the recovery conversation can happen over **real WhatsApp /
> Telegram**, mirrored live on screen.

![Reference architecture](images/architecture-en.svg)

---

## ✨ What it does

| | |
|---|---|
| 🛰️ **Live abandonment radar** | Carts stream in over **WebSocket** as customers drop off, scored by recovery probability. |
| 🧠 **Streaming diagnosis** | The agent **reasons in real time** (token-by-token, Azure OpenAI) over the journey signals: *why* did they abandon, how recoverable, best channel / timing / incentive. |
| 💬 **Omnichannel negotiation** | The agent opens the conversation and **you reply as the customer**. It handles objections (price, doubts, comparison…) **grounded in a knowledge base**, and **closes the sale** → confetti + rescued premium. |
| 🙅 **Graceful "no" + coaching** | If the customer declines, the agent accepts it elegantly and runs a **live post-mortem**: reason lost, objections, what worked, and **improvement tips** for next time. |
| 📲 **Real messaging channel** | Beyond the on-screen PC chat, the conversation can run over a **real phone**: the customer scans a QR, the AI messages them, and everything mirrors live on the dashboard. |
| 🎬 **Two modes** | **Intro** — a high-impact visual demo that runs with zero backend. **Live** — the tool working for real on Azure OpenAI. Toggle in the header. |

> If the backend is unavailable, Live mode **degrades gracefully** to a high-fidelity simulated
> engine — the demo never breaks.

## 🧠 The agents — Microsoft Agent Framework

A sequential, governed graph orchestrated by the backend:

| Agent | Role | Source |
|---|---|---|
| **Diagnose** | Detects the abandonment reason + recoverability, derives the recovery strategy (channel · timing · incentive). Grounded on the knowledge base. | `backend/app/agents/cart_agent.py` · `diagnose()` |
| **Negotiator** | Drives the omnichannel conversation, rebuts objections in real time, and **closes the sale or accepts the "no"**. | `cart_agent.py` · `converse()` |
| **Analyst** | Post-mortem of the lost sale: reason, objections, what worked, actionable coaching. | `cart_agent.py` · `analyze()` |

All three have **high-fidelity mock fallbacks**, so the experience holds up with or without Azure.

## 🏗️ Microsoft stack shown "behind the magic"

Azure Functions + Event Grid (real-time detection) · **Azure AI Foundry / Microsoft Agent
Framework** · **Azure OpenAI** · Azure Communication Services (WhatsApp, email, SMS, push) ·
Azure Cosmos DB · Power BI / Fabric · Microsoft Entra ID · **Azure API Management** (AI Gateway)
· Azure Container Apps · Azure Static Web Apps · GitHub (CODEOWNERS · Eval Gate · Actions).

## 📁 Repository layout

```
cart-recovery-ai-agents/
├── frontend/        React 18 + TS + Vite + Tailwind dashboard (Intro + Live modes)
│   ├── src/brand.ts             ← single source of truth for the brand
│   └── public/brand-logo.svg    ← swappable brand logo + favicon.svg
├── backend/         FastAPI + Azure OpenAI live engine
│   └── app/agents/cart_agent.py ← diagnose / converse / analyze (+ mock fallbacks)
├── images/          Generated architecture diagrams (es + en)
├── tools/           gen_arch_svg.py — regenerates the diagrams (brand-tokenized)
└── BRANDING.md      How to rebrand everything in minutes
```

## 🚀 Quickstart

**1) Backend** (Live mode · needs `az login` for Azure OpenAI):

```powershell
cd backend
az login                         # once, for the Azure OpenAI token (no keys)
.\run.ps1                        # creates venv, installs deps, runs FastAPI on :8000
```

Check: `curl http://localhost:8000/api/health` → `"mode": "live"`.

**2) Frontend**:

```powershell
cd frontend
npm install
npm run dev                      # http://localhost:5173
npm run build                    # production build
```

Open the app, click **EN VIVO** (Live) in the header and pick a cart from the radar. Without a
backend, the **Intro** mode alone is a complete, self-contained visual demo.

## 📲 Real messaging channel (optional)

The recovery conversation can run over a **real phone**. The bundled bridge uses **Telegram**
(a 2-minute, free [@BotFather](https://t.me/BotFather) bot — no business verification) presented
in the UI as WhatsApp; the backend also speaks **WhatsApp** via Twilio / Meta / Azure
Communication Services. Set the provider env vars in `backend/.env` and expose the webhook with a
public URL (e.g. a dev tunnel). Details in [`backend/.env.example`](backend/.env.example).

```
TELEGRAM_BOT_TOKEN=...           # from @BotFather
PUBLIC_BASE_URL=https://<your-backend>   # auto-registers the webhook on startup
```

In Live mode pick the **WhatsApp real** channel → a QR appears → scan it → the AI messages you →
reply as the customer and watch it mirror on screen.

## 🎨 White-labeling

Shipped brand-agnostic. To make it yours, edit **one config file and two assets** — full guide in
[`BRANDING.md`](BRANDING.md):

- `frontend/src/brand.ts` — name, product, tagline, colors (single source of truth).
- `frontend/public/brand-logo.svg` + `favicon.svg` — drop in your logo.
- `frontend/tailwind.config.js` + `src/index.css` — primary color palette.
- `BRAND_NAME` env var on the backend — the brand the agent speaks as.
- `tools/gen_arch_svg.py` — regenerate the architecture diagram with your brand tokens.

## ☁️ Deploy

- **Frontend** → Azure **Static Web Apps** (`npm run build`, deploy `dist/`).
- **Backend** → Azure **Container Apps** (Dockerfile included; auth to Azure OpenAI via
  managed identity, no keys). Point the frontend at it with `VITE_LIVE_API` at build time.

## ♻️ Preservation and portable redeployment

[`PRESERVATION.md`](PRESERVATION.md) documents the deterministic GitHub Pages showcase, local
Compose restore, generic Helm chart, Azure/AWS Terraform profiles, provider-neutral AI settings,
external messaging credentials/webhooks, and versioned encrypted/redacted export/restore bundles.

## ⚠️ Disclaimer

Conceptual demo with **fictional data and illustrative knowledge**. Not a production product and
not affiliated with any real brand; **“Acme”** is a generic placeholder. The Microsoft product
names and logos belong to Microsoft and denote the technologies showcased.
