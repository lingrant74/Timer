# Timers — PWA with Push Notifications

A full-stack timer PWA. Add timers, get push notifications when they finish — even when the tab is closed.

## Architecture & operations

This section is the hosting and configuration map for developers and AI agents. It contains no secrets.

### Production stack

| Layer | Where it runs | Details |
| --- | --- | --- |
| Frontend | Netlify | React PWA in `frontend/` |
| Backend | Render web service `Timer` | `srv-d90ujqpo3t8c73cipff0`, [https://timer-4wuf.onrender.com](https://timer-4wuf.onrender.com), region `oregon`, free plan. Auto-deploys from `main` with `rootDir: backend`. Build: `npm install`. Start: `node server.js`. |
| Database & files | Supabase project `timers` | Project ref `lvxyfzuzbofjmgowbchh`, region `us-west-2`, URL [https://lvxyfzuzbofjmgowbchh.supabase.co](https://lvxyfzuzbofjmgowbchh.supabase.co), free tier. |

Production data lives in Supabase, not on the Render filesystem. Render's free web services use an ephemeral filesystem, so a local SQLite file would be wiped on restart, redeploy, or spin-down.

**Postgres tables** (lowercase `snake_case`; RLS enabled on all six tables, with no public policies). The backend talks to them server-side with the service role or secret key:

- `subscriptions`
- `timers`
- `record_columns`
- `records`
- `images`
- `record_media`

**Private Storage buckets**

- `record-media` — 15 MB object limit
- `images` — 7 MB object limit

The frontend keeps the same REST API (`/api/timers`, `/api/records`, `/api/record-columns`, `/api/record-media`, `/api/images`, `/api/subscribe`, and related routes). It never talks to Supabase directly.

### Storage mode

The backend chooses a store at startup:

- **Supabase mode:** `SUPABASE_URL` is set, and either `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY` is set. Data goes to Postgres; uploaded binaries go to the private Storage buckets.
- **SQLite mode (local dev):** `SUPABASE_URL` is unset. The backend uses `better-sqlite3` at `DATABASE_PATH`, or `backend/timers.db` if that variable is unset.

If `SUPABASE_URL` is set without a service role or secret key, the backend refuses to start. After this backend is deployed, both `SUPABASE_URL` and a secret key must be set on the Render service; otherwise production would fall back to ephemeral SQLite.

On Supabase startup, any `record_media` row with `available = true` and `data_staging` bytes is uploaded to the `record-media` bucket at `storage_path`, verified, and then `data_staging` is cleared. The same upload also runs lazily on `GET /api/record-media/:id`. Rows with `available = false` (including the missing 3334 PDF) return HTTP 404.

### Backend environment variables

Set these in `backend/.env` for local work, or in the Render dashboard for production. Never commit real values.

| Variable | Required | Purpose |
| --- | --- | --- |
| `VAPID_PUBLIC_KEY` | Yes | Web Push public key. Also returned by `GET /api/subscriptions/public-key`. |
| `VAPID_PRIVATE_KEY` | Yes | Web Push private key. Secret. |
| `VAPID_SUBJECT` | No | Contact URL for Web Push. Defaults to `mailto:admin@example.com`. |
| `FRONTEND_URL` | No | CORS origin. Defaults to `*`. |
| `PORT` | No | HTTP port. Defaults to `3001`. Render sets this automatically. The server listens on `0.0.0.0`. |
| `SUPABASE_URL` | Production | `https://lvxyfzuzbofjmgowbchh.supabase.co`. When set, the backend uses Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | Production, unless `SUPABASE_SECRET_KEY` is set | Supabase secret from Dashboard → Settings → API Keys. Secret. |
| `SUPABASE_SECRET_KEY` | Alternative to the service role key | Newer `sb_secret_...` key. Secret. |
| `DATABASE_PATH` | SQLite mode only | SQLite file path. Defaults to `backend/timers.db`. Ignored in Supabase mode. |
| `NODE_VERSION` | Render | Optional Render Node runtime pin. Not read by application code. |

Frontend production builds need `VITE_API_URL=https://timer-4wuf.onrender.com`. Local Vite dev can leave it unset and use the `/api` proxy to `http://localhost:3001`.

### Notes for developers and AI agents

- Render's free tier has an ephemeral filesystem. That previously reset SQLite on container restart, which is why production runs on Supabase.
- Never commit `backend/timers.db`, `backend/timers.db-shm`, `backend/timers.db-wal`, any `.env` file, API keys, VAPID keys, or Supabase secret keys.
- Always back up live data before pushing breaking backend or schema changes to `main`.
- Render free services spin down after inactivity, which pauses the background timer and reminder checks until the next request wakes the service.

## Project Structure

```
Timers/
├── backend/
│   ├── server.js        Express API + background push worker
│   ├── db.js            SQLite setup (local fallback)
│   ├── store/           SQLite or Supabase data access
│   ├── test/            API tests for SQLite and mocked Supabase
│   ├── .env             Your secrets (create from .env.example)
│   └── .env.example
└── frontend/
    ├── public/
    │   ├── sw.js        Service worker (receives push, shows notification)
    │   ├── manifest.json
    │   ├── icon-192.png  Add your own icons here
    │   └── icon-512.png
    ├── src/
    │   ├── main.jsx
    │   ├── App.jsx
    │   ├── api.js                      Backend fetch helpers
    │   ├── usePushNotifications.js     SW registration + subscribe logic
    │   ├── index.css
    │   └── components/
    │       ├── AddTimerForm.jsx        h/m/s form
    │       ├── TimerCard.jsx           Live countdown
    │       └── InstallInstructions.jsx iOS install guide
    ├── index.html
    ├── vite.config.js
    ├── .env                            Create from .env.example
    └── .env.example
```

---

## Local Setup

### 1. Generate VAPID keys (run once)

VAPID keys let your backend prove to Google/Mozilla push services that notifications come from you.

```bash
cd backend
npx web-push generate-vapid-keys
```

Copy the output — you'll need it in the next step.

### 2. Configure environment variables

```bash
# Backend
cd backend
cp .env.example .env
# Edit .env: paste your VAPID keys and set FRONTEND_URL=http://localhost:5173
# Leave SUPABASE_URL unset to keep using local SQLite.

# Frontend
cd ../frontend
cp .env.example .env
# .env already defaults to http://localhost:3001 for local dev — no changes needed
```

### 3. Install dependencies

```bash
cd backend  && npm install
cd ../frontend && npm install
```

Backend tests: `cd backend && npm test`.

### 4. Run the app

Open two terminals:

```bash
# Terminal 1 — backend
cd backend
npm run server

# Terminal 2 — frontend
cd frontend
npm run dev
```

Open **http://localhost:5173**.

---

## Using the App

1. Click **Enable Notifications** and allow when the browser asks.
2. Fill in a timer name and duration, then tap **Start Timer**.
3. The backend checks every 5 seconds for expired timers and sends a push notification.
4. You'll receive the notification even if the tab is closed.

---

## iPhone / iOS

Push notifications on iOS require the app to be installed to the Home Screen.

> The app shows these steps automatically when opened on an iPhone.

1. Open the app in **Safari** (not Chrome or Firefox — they can't install PWAs on iOS).
2. Tap the **Share** button (⬆).
3. Choose **Add to Home Screen**.
4. Open the app from your **Home Screen**.
5. Tap **Enable Notifications**.

Requires iOS 16.4+.

---

## Deploying to Production

Production hosting details are in [Architecture & operations](#architecture--operations). The live services already exist; use this section when changing deploy settings.

### Backend → Render

The production service is Render web service `Timer` (`srv-d90ujqpo3t8c73cipff0`), root directory `backend`, auto-deploy from `main`.

1. Build command: `npm install`. Start command: `node server.js`.
2. Set these Render environment variables (never commit the secret values):
   - `VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`
   - `VAPID_SUBJECT`
   - `FRONTEND_URL` — the Netlify frontend origin
   - `SUPABASE_URL` — `https://lvxyfzuzbofjmgowbchh.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY` — the project's service role or secret key
     (`SUPABASE_SECRET_KEY` is also accepted)
   - `PORT` — Render sets this automatically; you can omit it.
3. With those Supabase variables set, timers, records, and uploaded files persist in Postgres and private Storage. A Render persistent disk is not used. `DATABASE_PATH` is only for local SQLite when `SUPABASE_URL` is unset.

### Frontend → Netlify

1. The React PWA in `frontend/` is deployed to Netlify.
2. Set `VITE_API_URL=https://timer-4wuf.onrender.com`.
3. Netlify runs `npm run build` automatically.

---

## How It Works

```
Browser                        Backend
  │                               │
  │── POST /api/subscribe ────────▶  Stores push subscription in SQLite or Supabase
  │                               │
  │── POST /api/timers ───────────▶  Stores timer with endTime = now + duration
  │                               │
  │                          [every 5s]
  │                               │  SELECT expired timers
  │                               │  webpush.sendNotification()
  │                               │  UPDATE timers SET completed = 1
  │                               │
  │◀── push event ────────────────│  Browser push infrastructure delivers it
  │                               │
[sw.js]                           │
  │  showNotification()           │
  ▼                               │
User sees notification (even with tab closed)
```
# Timer


## Mobile UI (ui-redesign branch)

The frontend uses an iOS-style design system with no new dependencies:

- `src/index.css` holds the tokens (type scale, light/dark colors, spacing, radii, glass, motion) and all component styles. It respects Dynamic Type (`-apple-system-body`), `prefers-color-scheme`, `prefers-reduced-motion`, `prefers-reduced-transparency` and `prefers-contrast`.
- `src/ui/` holds the reusable pieces: `primitives.jsx` (Button, GlassButton, NavBar, ListGroup/Row, Sheet, Menu, SwipeRow, Segmented, EmptyState, Banner, Spinner), `Icon.jsx` (SF Symbol–style SVG icons), `toast.jsx` and `haptics.js`.
- Records open in a bottom sheet (`RecordDetailSheet`), rows swipe left to delete, and the leading circle toggles Paid. Edits still only reach the server when you tap Save.
- Screens wider than 900px keep the spreadsheet table.

## UI redesign: Liquid Glass (branch `ui-redesign`)

The frontend uses an iOS 26–style Liquid Glass design system in `frontend/src/ui/glass/`. Glass is used only on controls and navigation (tab bar, toolbars, buttons, segmented controls, sheets, menus). Content is never wrapped in glass cards.

**Libraries chosen**
- simple-liquid-glass 6.0.0 (MIT) provides the optics: refraction, rounded refractive edges, specular rim, and material presets. Every surface is set to `renderer="webgl"` and sits inside one `<LiquidGlassScene>` (`App.jsx`). The scene takes an HTML snapshot of the page, and each lens refracts that snapshot. On iOS Safari, Safari, and Firefox this is the library's native path. If WebGL is unavailable, the library falls back to a frosted CSS backdrop-filter material, and our CSS adds a tint so text stays legible. Panels draw on demand only, with no continuous render loop, and off-screen panels pause.
- [motion](https://motion.dev) 15.0.1 (MIT) handles springs, the tab-bar droplet and search morph (`layoutId`), sheet drag-to-dismiss, menus, rolling timer digits, and `MotionConfig reducedMotion="user"`.

**Studied, not installed**
- Fluid Kit (@fluidkit/react 2.0.0, MIT): we adopted its spring values and context-menu "lift" pattern in `tokens.js`. Installing it would duplicate Motion.
- liquid-glass-react 1.1.1 (MIT): requires React 19, and its refraction is Chromium-only.
- vaul 1.1.2 (MIT): its repo says it is unmaintained, and Motion drag already covers our sheets.

**Accessibility:** the app follows the system Reduce Motion and Reduce Transparency settings. It also has an in-app Settings → Appearance → Reduce Transparency switch that replaces glass with solid materials.
