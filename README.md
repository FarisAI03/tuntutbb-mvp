<p align = "center">
<img width="400" height="400" alt="Brand image" src="https://github.com/user-attachments/assets/33b29842-fadf-42fc-a6f3-04b8f0618a65" />

# TuntutBB — Protect every ringgit

TuntutBB is a move-in / move-out condition checklist tool for landlords and tenants in Malaysia. It replaces ad-hoc WhatsApp photo threads with one shared, timestamped record both sides can point back to if a deposit dispute happens.

This repo is the **early-access MVP**: a real, working website (not a mockup) that landlords and tenants can actually use, built as a Wizard-of-Oz style manual verification tool — no external database required.

## What it does

1. **Terms & Conditions gate** (`terms.html`) — before anyone can submit a checklist, they review the agreement letter and an estimated damage cost schedule (e.g. RM250 for a broken door lock), and must tick "I agree" to proceed. This is stored in the browser session, not a real e-signature — a placeholder for a proper digital signature/e-stamp flow post-MVP.
2. **Move-in checklist** — landlord and tenant fill in a room-by-room condition checklist together and attach a phone photo for each item. Any item marked "Fair"/"Poor" shows a live estimated deduction, calculated from the agreed cost schedule.
3. **Move-out checklist** — the same checklist is filled in again at move-out, linked to the original move-in record.
4. **Condition report** — a standalone, landlord-only checklist type used when a unit becomes vacant, to check whether maintenance is needed before the next tenant moves in. Not linked to any tenant.
5. **Compare** — TuntutBB automatically compares move-in vs move-out condition per item, flagging what changed.
6. **History timeline** (`history.html`) — every checklist and flagged issue for a given unit, shown in chronological order, so both landlord and tenant can see exactly when an issue first appeared.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Backend | Node.js + Express | Lightweight, fast to deploy, no build step |
| Storage | Flat JSON file (`data/checklists.json`) | No database setup needed for MVP stage — every submission is one record in the array |
| Photo uploads | Multer, saved to `/uploads` | Phone camera capture via `<input type="file" capture="environment">`, stored on disk and referenced by URL in the JSON record |
| Frontend | Plain HTML/CSS/JS | No framework/build tooling — works instantly, easy for a class demo |

## Project structure

```
tuntutbb-mvp/
├── server.js              # Express app entry point
├── package.json
├── routes/
│   └── checklist.js       # API: create, list, fetch, compare, history, damage rates
├── data/
│   ├── checklists.json    # JSON "database" — all checklist records
│   └── damage-rates.json  # Cost schedule referenced by Terms & Conditions
├── uploads/                # Uploaded condition photos (gitignored, kept via .gitkeep)
└── public/                 # Frontend (served statically by Express)
    ├── index.html          # Landing page
    ├── terms.html          # Terms & Conditions + damage cost schedule (must accept before checklist)
    ├── checklist.html      # Move-in / move-out / condition-report checklist form
    ├── records.html        # List of submitted checklists + comparison view
    ├── history.html        # Chronological issue/event timeline per unit
    ├── style.css
    ├── script.js
    └── assets/logo.png
```

## How the website works

1. A user opens `checklist.html`, picks **move-in** or **move-out**, and fills in property, landlord, and tenant details.
2. For each checklist item (wall, floor, kitchen, etc.), they select a condition (Good/Fair/Poor), add a remark, and optionally attach a photo taken directly from their phone camera.
3. On submit, the frontend sends a `multipart/form-data` request to `POST /api/checklists` — text fields plus the photo files.
4. The server saves photos to `/uploads` (each given a unique filename) and appends a JSON record to `data/checklists.json`, including the photo URLs.
5. If it's a move-out checklist, it's linked to its original move-in record via `linkedRecordId`.
6. On `records.html`, users can see every submitted checklist, and click **Compare** on a move-out record to see a side-by-side condition comparison against its linked move-in record — this is what would be used as evidence if a dispute happens.

## Running it locally

Requires Node.js 18 or later.

```bash
git clone <your-repo-url>
cd tuntutbb-mvp
npm install
npm start
```

Then open `http://localhost:3000` in your browser. On your phone (same wifi network), open `http://<your-computer-ip>:3000` to test the camera capture on a real device.

## Deploying it to the internet

This app has no build step and no external database, so it deploys as-is to any Node-friendly host. Two easy free options:

### Option A — Render.com
1. Push this repo to GitHub.
2. Go to [render.com](https://render.com) → New → Web Service → connect your GitHub repo.
3. Build command: `npm install`. Start command: `npm start`.
4. Deploy — Render gives you a public URL.

### Option B — Railway.app
1. Push this repo to GitHub.
2. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub repo.
3. Railway auto-detects Node.js and runs `npm start`.

**Note:** free hosting tiers often use ephemeral disk storage, meaning uploaded photos and `checklists.json` may reset on redeploy/restart. This is fine for an MVP demo. For persistence beyond the demo stage, swap `data/checklists.json` for a real database (e.g. MongoDB Atlas free tier or PostgreSQL on Railway) — the `routes/checklist.js` file is small and isolated, so this is a contained change.

## API reference

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/checklists` | Submit a new checklist (multipart form: fields + `photos` files). `type` is `move-in`, `move-out`, or `condition-report`. Response includes `estimatedDeduction` and `needsMaintenance`. |
| `GET` | `/api/checklists` | List all checklists (optional `?propertyAddress=` filter) |
| `GET` | `/api/checklists/:id` | Get a single checklist record |
| `GET` | `/api/checklists/:id/compare` | Compare a move-out record against its linked move-in record |
| `GET` | `/api/checklists/meta/damage-rates` | Get the damage cost schedule shown on the Terms & Conditions page |
| `GET` | `/api/checklists/meta/history?propertyAddress=&unit=` | Chronological timeline of every submission and flagged issue for a unit |

**Estimated deduction logic:** any item marked "Fair" or "Poor" is looked up against `data/damage-rates.json` and added to the record's `estimatedDeduction` total. This is a reference figure only — actual deposit deductions still require landlord/tenant agreement or the tenancy agreement's terms. To change the rates, edit `data/damage-rates.json` directly.

## Roadmap beyond MVP

- Replace JSON file storage with a real database
- Email notification to both parties on submission (the original "manual email" concept, now automated)
- User accounts / auth so landlords and tenants can log in and see their own records only
- PDF export of a completed checklist for legal/tribunal use

## MVP Link Webpage
https://tuntutbb.onrender.com/
