# Hireflow — Hiring Copilot

A recruitment workspace with a Node.js and Express API, MongoDB persistence, and a responsive browser UI.

## Run locally

1. Install Node.js 20 or later.
2. Install packages and start the app:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. `npm start` starts a local MongoDB process and saves its data in `data/mongo`, so no MongoDB account or separate installation is needed for local use. The first start downloads the MongoDB server binary. On an empty database, demo accounts and starter hiring data are created automatically. All demo accounts use password `demo1234` (`manager`, `recruiter`, `viewer`).

Set `GROQ_API_KEY` or `XAI_API_KEY` in `.env` to enable Copilot answers about candidate data and uploaded policies. `LLM_BASE_URL` and `LLM_MODEL` can override the provider defaults.

## Features

- Candidate records, search/filtering, and a six-stage hiring pipeline.
- Job management and candidate counts by role.
- CSV preview and import, with malformed and duplicate emails skipped.
- Text, Markdown, and PDF uploads for policy lookup.
- Copilot grounded in candidate records and matching policy excerpts.
- Stage changes requested in chat are proposed first and apply only after confirmation.
- Session login and role checks: viewers are read-only, recruiters can move candidates through permitted stages, and managers can delete records.

Run `npm run test:smoke` while the app is running to exercise its main API workflows. The smoke run creates temporary records and removes them afterward.

## Environment

See `.env.example` for session and optional language model settings. Set `MONGODB_URI` only if you want to use an existing local or hosted MongoDB database. Keep `.env` private and never commit API keys.

