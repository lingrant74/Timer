# Timers — PWA with Push Notifications

A full-stack timer PWA. Add timers, get push notifications when they finish — even when the tab is closed.

## Project Structure

```
Timers/
├── backend/
│   ├── server.js        Express API + background push worker
│   ├── db.js            SQLite setup (local fallback)
│   ├── store/           SQLite or Supabase data access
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

### Backend → Render

1. Push the `backend/` folder to a GitHub repo (or a monorepo).
2. Create a new **Web Service** on [Render](https://render.com).
3. Set the build command to `npm install` and start command to `node server.js`.
4. Add environment variables in the Render dashboard:
   - `VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`
   - `VAPID_SUBJECT`
   - `FRONTEND_URL` — your Vercel/Netlify URL, e.g. `https://your-app.vercel.app`
   - `SUPABASE_URL` — `https://lvxyfzuzbofjmgowbchh.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY` — the project's service role or secret key
     (`SUPABASE_SECRET_KEY` is also accepted)
   - `PORT` — Render sets this automatically; you can omit it.

5. With Supabase configured, records, timers, and uploaded files persist in
   Postgres and private Storage buckets, so a Render persistent disk is no
   longer required. `DATABASE_PATH` is only used for local SQLite fallback
   when `SUPABASE_URL` is unset.

> **Note:** Render's free tier spins down after inactivity. The background timer checker stops while the server is asleep. Use a paid tier or a keep-alive service (e.g. UptimeRobot) if you need reliable notifications.

### Frontend → Vercel or Netlify

1. Push the `frontend/` folder to GitHub.
2. Import the repo on [Vercel](https://vercel.com) or [Netlify](https://netlify.com).
3. Set the environment variable:
   - `VITE_API_URL` = your Render backend URL, e.g. `https://timers-api.onrender.com`
4. Deploy. Vercel/Netlify will run `npm run build` automatically.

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
