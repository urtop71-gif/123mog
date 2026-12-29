---
name: verify-123mog
description: Launch 123mog locally, doctor the instance, and drive the diet-tracker web UI with Playwright (desktop and mobile) to prove sign-in, meal logging, dashboard targets, copy-day/meal sets, and AI meal input. Use before opening a PR or whenever a change needs runtime proof rather than a code read.
---

# Verify 123mog

123mog is a Next.js diet/calorie tracker. The primary surface is the **web UI** (App Router pages at `/`, `/login`, `/dashboard`, `/meals`, `/profile`). Secondary surfaces: JSON APIs under `/api/*`, NextAuth credentials, optional Gemini parse. Drive the UI the way a user would. Use APIs and the local DB only as side-effect checks.

This skill is the runtime proof path. Reading components is not verification.

Maintenance: run `/maintain-verification-skill` (pstack) when routes, labels, seed data, or launch commands change so this map stays honest.

## Isolation

One verification instance per checkout. Default port **3100**, data under `.cursor/skills/verify-123mog/.run/`. Launch refuses if that port is taken or a previous pid is still alive. Do not double-drive a shared instance. A second checkout may set `VERIFY_PORT` to a free port.

Never point verification at Turso or any remote `DATABASE_URL`. Helpers refuse `libsql:`, `http(s):`, and Turso-looking URLs. Launch **overrides** `DATABASE_URL` to a fresh local file.

Do not call Gemini unless `VERIFY_ALLOW_GEMINI=1` **and** `GEMINI_API_KEY` is already in the environment. Default launch unsets the key so the AI box stays hidden.

## Launch

From the repo root:

```bash
.cursor/skills/verify-123mog/helpers/launch.sh
```

What it does:

1. Refuses a remote DB URL and refuses to start if port 3100 (or `VERIFY_PORT`) is busy.
2. Creates a fresh `.run/verify.db`.
3. `npx prisma migrate deploy` against that file.
4. Seeds fake user `verify.user@example.test` / `Verify1234` (onboarded, timezone `Asia/Singapore`), foods `Verify Rice Bowl` / `Verify Kimchi`, and **yesterday's lunch**. Today starts empty.
5. Starts `npx next dev --hostname 127.0.0.1 --port 3100` with local `NEXTAUTH_SECRET` / `NEXTAUTH_URL`.
6. Waits until `GET /login` returns HTML containing `data-testid="login-email"` (usable, not just a listening process).

Ready line: `Ready: http://127.0.0.1:3100`.

If `node_modules` is missing, run `npm install` first. If Playwright browsers are missing: `npx playwright install chromium`.

Teardown is **Cleanup**, not an ad-hoc `kill`.

## Doctor

Read-only. Run after launch, before drive:

```bash
.cursor/skills/verify-123mog/helpers/doctor.sh
```

Passes only when: state file exists, DB URL is `file:`, pid is alive, the port is listening, `/login` is usable, `/api/auth/session` returns JSON, and the seed user exists. Exit non-zero means do not drive.

## Drive

Harness: Playwright Chromium. Prefer `data-testid`, then ARIA role/label. Do not use coordinates or tab order.

Default drive uses a **mobile viewport 390×844** (bottom tabs `tab-meals`, `tab-dashboard`, `tab-profile`) and then a **desktop 1280×800** capture. Desktop nav handles: `nav-meals`, `nav-dashboard`, `nav-profile`. Language defaults to Korean; the driver clicks `lang-toggle` to English so visible labels match the feature map. Handles themselves are language-independent.

The Playwright helper disables pointer events on the Next.js dev overlay (`nextjs-portal`) so mobile tabs stay clickable. That is harness-only.

```bash
node .cursor/skills/verify-123mog/helpers/drive.mjs sign-in
node .cursor/skills/verify-123mog/helpers/drive.mjs log-a-meal
node .cursor/skills/verify-123mog/helpers/drive.mjs dashboard-targets
node .cursor/skills/verify-123mog/helpers/drive.mjs copy-day-and-meal-sets
node .cursor/skills/verify-123mog/helpers/drive.mjs ai-meal-input
```

Follow the matching file under `features/` for the user journey. Sign in through the login form (`login-email`, `login-password`, `login-submit`). Do not mint a session cookie by hand.

Seed credentials (fake, local only): `verify.user@example.test` / `Verify1234`.

## Evidence

Each drive writes a new directory:

`.cursor/skills/verify-123mog/artifacts/<feature>-<timestamp>/`

Capture:

- Full-page screenshots (`*.png`) of the action and the resulting state, mobile and desktop.
- ARIA snapshots (`*.aria.yml`) of `body`.
- DB side effects (`db-*.json`) from `helpers/observe-db.ts` when the journey writes meals or sets.
- `result.json` with pass/fail notes.

Exercise the real user path. Do not treat a toast alone as proof — reopen history or the dashboard. Mocks are not used. Gemini is a production boundary: without a key the box is hidden; report AI parse as **unverified** rather than stubbing the model.

Copy the evidence paths into the PR. Artifacts survive cleanup.

## Cleanup

```bash
.cursor/skills/verify-123mog/helpers/cleanup.sh
```

Stops **only** the pid recorded in `.run/next.pid` (and that pid's children). Never `killall node` or kill by process name. Removes `.run/` (DB, logs, pid). **Never deletes** `artifacts/`. After cleanup, confirm the evidence files are still on disk.

## Helpers

All helpers are executable. Invoke them from the repo root as shown above.

| Helper | Role |
| --- | --- |
| `helpers/launch.sh` | Fresh DB, migrate, seed, start Next, wait until login is usable |
| `helpers/doctor.sh` | Read-only health of *this* instance |
| `helpers/drive.mjs` | Playwright journeys listed in Drive |
| `helpers/observe-db.ts` | Read-only meal/set dump for the seed user |
| `helpers/check-seed-user.ts` | Read-only seed-user existence check (called by doctor) |
| `helpers/cleanup.sh` | Stop the recorded pid, keep artifacts |
| `helpers/seed.ts` | Fake user + foods (called by launch) |
| `helpers/common.sh` | Shared paths and remote-DB guard |

DB observe without driving:

```bash
DATABASE_URL="file:$PWD/.cursor/skills/verify-123mog/.run/verify.db" npx tsx .cursor/skills/verify-123mog/helpers/observe-db.ts
```

## Feature map

See [features/README.md](features/README.md). Drive every feature the change touches. If a precondition is missing, the journey fails; do not weaken it.
