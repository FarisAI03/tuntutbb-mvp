<p align ="center"> 
    <img width="327" height="327" alt="Brand image" src="https://github.com/user-attachments/assets/2e271b54-3fbd-4926-8a51-f18ec3520f1d" />

# TuntutBB — Protect every ringgit

TuntutBB is a move-in / move-out condition checklist tool for landlords and tenants in Malaysia. It replaces ad-hoc WhatsApp photo threads with one shared, timestamped record both sides can point back to if a deposit dispute happens.

This repo is the **early-access MVP**: a real, working website (not a mockup) that landlords and tenants can actually use, built as a Wizard-of-Oz style manual verification tool — no external database required.

## What it does

1. **Move-in checklist** — landlord and tenant fill in a room-by-room condition checklist together and attach a phone photo for each item.
2. **Move-out checklist** — the same checklist is filled in again at move-out, linked to the original move-in record.
3. **Compare** — TuntutBB automatically compares move-in vs move-out condition per item, flagging what changed.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Backend | Node.js + Express | Lightweight, fast to deploy, no build step |
| Storage | Flat JSON file (`data/checklists.json`) | No database setup needed for MVP stage — every submission is one record in the array |
| Photo uploads | Multer, saved to `/uploads` | Phone camera capture via `<input type="file" capture="environment">`, stored on disk and referenced by URL in the JSON record |
| Frontend | Plain HTML/CSS/JS | No framework/build tooling — works instantly, easy for a class demo |

## Project structure

```
tuntutbb-mvp/P
├── server.js              # Express app entry point
├── package.json
├── routes/
│   └── checklist.js       # API: create, list, fetch, compare checklists
├── data/
│   └── checklists.json    # JSON "database" — all checklist records
├── uploads/                # Uploaded condition photos (gitignored, kept via .gitkeep)
└── public/                 # Frontend (served statically by Express)
    ├── index.html          # Landing page
    ├── checklist.html      # Move-in / move-out checklist form
    ├── records.html        # List of submitted checklists + comparison view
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
| `POST` | `/api/checklists` | Submit a new checklist (multipart form: fields + `photos` files) |
| `GET` | `/api/checklists` | List all checklists (optional `?propertyAddress=` filter) |
| `GET` | `/api/checklists/:id` | Get a single checklist record |
| `GET` | `/api/checklists/:id/compare` | Compare a move-out record against its linked move-in record |

## Roadmap beyond MVP

- Replace JSON file storage with a real database
- Email notification to both parties on submission (the original "manual email" concept, now automated)
- User accounts/auth so landlords and tenants can log in and see their own records only
- PDF export of a completed checklist for legal/tribunal use

## Website MVP Demo Link
https://tuntutbb-mvp.onrender.com
