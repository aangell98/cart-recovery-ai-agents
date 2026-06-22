# White-label guide — rebranding Cart Recovery AI Agents

This demo ships as a **brand-agnostic preset**. The bundled brand is **`Acme`** (a generic
placeholder). To present it to a different audience or client, swap the brand in a few minutes by
editing the files below. Everything brand-related is centralized — there is no need to hunt
through components.

---

## 1. Frontend brand — `frontend/src/brand.ts`

Single source of truth for brand text and asset references shown in the dashboard:

```ts
export const BRAND = {
  bank: 'Acme',                 // Full brand / company name
  unit: 'Acme',                 // Name the agent speaks as (header subtitle)
  product: 'Recuperación Inteligente',   // Product name (header, accent split)
  productAccent: 'de Carritos',
  logoUrl: '/brand-logo.svg',   // Header / footer logo
  logoAlt: 'Acme',
  tagline: 'El agente que rescata cada cotización abandonada',
  primaryHex: '#4F46E5',        // Primary brand color (keep in sync with Tailwind)
  caseId: 'CR-01',
  caseTitle: 'Recuperación de carritos abandonados',
} as const;
```

After editing, run `cd frontend && npm run build` to validate.

> The demo UI strings are in Spanish. Sample conversation copy (the agent's scripted messages in
> Intro mode) mentions the brand inline as **“Acme”** — a project-wide search-replace of `Acme`
> updates them. The live (backend-driven) conversation uses `BRAND_NAME` (see §4).

## 2. Logo & favicon — `frontend/public/`

Replace these two files (keep the file names so no code changes are needed):

| File | What it is | Recommended size |
|---|---|---|
| `frontend/public/brand-logo.svg` | Horizontal logo in header, footer, autoplay. | viewBox ~196×48. |
| `frontend/public/favicon.svg` | Browser tab / app icon. | 64×64 square. |

If you only have a raster logo, drop it into `public/` (e.g. `brand-logo.png`) and update
`BRAND.logoUrl` in `brand.ts`.

## 3. Color palette — `frontend/tailwind.config.js` + `frontend/src/index.css`

The dashboard uses a semantic `primary` palette plus a `brand` alias. Replace the hex values to
change the dominant color (default is an indigo placeholder `#4F46E5`):

```js
primary: {
  50:  '#EEF2FF', /* … */ 500: '#4F46E5', /* main — replace */ 600: '#4338CA', /* … */ 900: '#1E1B4B',
},
```

The glow/animation effects read a CSS variable — update it too in `frontend/src/index.css`:

```css
:root { --brand: 79, 70, 229; --brand-dark: 67, 56, 202; }  /* RGB of your primary */
```

## 4. Backend brand — env var

The agent interpolates the brand name into its prompts and messages at import time. Set:

| Variable | Default | Purpose |
|---|---|---|
| `BRAND_NAME` | `Acme` | The brand the recovery agent speaks as (prompts + messages). |

Source: `backend/app/brand.py`. Changing it requires a **backend restart**. The knowledge base
used for grounding lives at `backend/app/knowledge/knowledge_base.md` — replace its contents with
your own product/coverage docs.

## 5. Architecture diagram — `tools/gen_arch_svg.py`

The diagrams (`images/architecture.svg`, `images/architecture-en.svg`) are generated from a Python
script, so they're easy to rebrand. Edit the brand tokens at the top:

```python
BRAND_NAME        = "Acme"
BRAND_MARK_LETTER = "A"
BRAND_PRIMARY     = "#4F46E5"
BRAND_PRIMARY_DARK = "#4338CA"
```

Then regenerate:

```powershell
python tools\gen_arch_svg.py
```

## 6. README & metadata

Update the top of `README.md` (logo alt, brand references) and the `<title>` in
`frontend/index.html` to match your brand.

---

## Quick rebrand checklist

1. `frontend/src/brand.ts` ← edit the `BRAND` object.
2. `frontend/public/brand-logo.svg` + `favicon.svg` ← drop in your logo.
3. `frontend/tailwind.config.js` + `frontend/src/index.css` ← replace the primary palette / `--brand`.
4. `BRAND_NAME` env var on the backend (+ swap `backend/app/knowledge/knowledge_base.md`).
5. `tools/gen_arch_svg.py` ← update tokens, run `python tools\gen_arch_svg.py`.
6. (Optional) project-wide search-replace `Acme` for the Intro demo copy.
7. `cd frontend && npm run build` to validate.
