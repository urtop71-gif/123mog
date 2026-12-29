# 123mog verification feature map

User-facing web UI for the diet tracker. Drive with Playwright as described in the parent skill.

## Baseline preconditions

- Launch and doctor from the skill succeeded.
- App healthy at `http://127.0.0.1:3100` (or `VERIFY_PORT`).
- Local file DB only; seed user `verify.user@example.test` / `Verify1234` exists and has finished onboarding.
- Catalog contains `Verify Rice Bowl` and `Verify Kimchi`.
- Yesterday has a lunch of Verify Rice Bowl. Today has no meals at the start of a fresh launch.
- UI language may start as Korean; journeys switch to English with `lang-toggle` and still locate controls by `data-testid`.
- `GEMINI_API_KEY` is unset unless the operator opted into a live Gemini call.

## Driving conventions

- Sign in through `/login`. Do not inject cookies.
- Mobile viewport 390×844 is required; also capture desktop 1280×800.
- On mobile, move between Dashboard / Meals / Profile with `tab-*`. On desktop, use `nav-*`.
- Prefer `data-testid`. Use ARIA labels when a test id is absent (`Toggle language`, `Previous day`).
- Dates are `yyyy-MM-dd` in the seed user's timezone (`Asia/Singapore`), not UTC ISO date splits.

## Proof and skip reporting

- Proof is screenshot + ARIA snapshot of the resulting state, plus a DB dump when the journey writes data.
- A toast alone is not proof.
- If a production boundary hides a feature (AI box without `GEMINI_API_KEY`), record **unverified** for the live model call and still prove the visible boundary (box hidden).
- If seed data lacks a precondition, fail the journey and put the reason in Gotchas. Do not skip by weakening the steps.

## Feature entry contract

Each feature file has: H1, one behavior paragraph, then exactly `Sub-features`, `How to get to it (user POV)`, `Driving it with playwright`, `Gotchas`. Driving starts with `Preconditions:` and ends with a **Proof.** bullet.

## Features

| File | User job |
| --- | --- |
| [sign-in.md](sign-in.md) | Sign in, reject a bad password, stay signed in |
| [log-a-meal.md](log-a-meal.md) | Search a food, log lunch, see it on the dashboard |
| [dashboard-targets.md](dashboard-targets.md) | See BMR / TDEE / daily calorie target |
| [copy-day-and-meal-sets.md](copy-day-and-meal-sets.md) | Copy yesterday, save a set, log the set |
| [ai-meal-input.md](ai-meal-input.md) | Describe a meal with Gemini when a key exists; otherwise confirm the box is hidden |
