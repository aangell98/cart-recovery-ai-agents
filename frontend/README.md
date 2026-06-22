<div align="center">

<img src="public/brand-logo.svg" alt="Acme" height="40" />

# Cart Recovery · Frontend

**Highly-visual dashboard — Intro (zero-backend) + Live (Azure OpenAI) modes.**

`Vite` · `React 18` · `TypeScript` · `Tailwind CSS 3` · `lucide-react`

</div>

---

The dashboard for **Cart Recovery AI Agents**. Toggle **Intro ⇆ Live** in the header.

- **Intro** — a self-contained, high-impact visual demo (hero, live radar, recovery walkthrough,
  results, tech reveal, cinematic auto-demo). Runs with **no backend**.
- **Live** — the tool working for real: carts stream over WebSocket, the agent **diagnoses and
  converses in real time** on Azure OpenAI, and the conversation can run over a **real phone**
  (WhatsApp / Telegram). Falls back to a high-fidelity simulation if the backend is offline.

## Run

```powershell
npm install
npm run dev        # http://localhost:5173
npm run build      # production build → dist/
npm run preview    # http://localhost:4173
```

The frontend points at `http://localhost:8000` by default. Override with `VITE_LIVE_API` at build
time (see `.env.example`) to target a deployed backend.

## Branding

Everything brand-related lives in `src/brand.ts` and `public/brand-logo.svg` / `favicon.svg`.
See [`../BRANDING.md`](../BRANDING.md).
