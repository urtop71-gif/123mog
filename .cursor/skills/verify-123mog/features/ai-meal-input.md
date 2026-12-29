# AI meal input

AI meal input lets a signed-in user describe a meal in text or with a photo, review Gemini's draft, and save it. The box is hidden when the server has no `GEMINI_API_KEY`.

## Sub-features

- `ai-hidden` hides the describe-the-meal box when Gemini is not configured.
- `ai-analyze` sends text or a photo and shows a draft list.
- `ai-confirm` saves the confirmed draft onto the selected date and meal type.

## How to get to it (user POV)

- Open **Meal Log**.
- If the key is configured, the **Describe the meal** card sits under the meal-type picker.
- Type a sentence and/or attach a photo, choose **Read it**, then **Save this**.

## Driving it with playwright

Preconditions:

- App healthy; doctor passes; signed in as the seed user.
- Mobile viewport 390×844.
- Default verification launch unsets `GEMINI_API_KEY`. Live Gemini is allowed only when `VERIFY_ALLOW_GEMINI=1` and a key is present.

- **Open meals.** `page.getByTestId('tab-meals').click()`.
- **Check the production boundary.** If `page.getByTestId('ai-meal-input')` is absent, capture the meals page and report AI parse/save as **unverified**. Do not stub Gemini.
- **Live path (key opted in).** Fill `ai-meal-text`, click `ai-meal-analyze`, wait for `ai-meal-drafts`, click `ai-meal-confirm`, confirm `meal-history-entry`.
- **Proof.** Screenshot + ARIA snapshot of the meals page (hidden box, or drafts and saved history). If the live path ran, dump DB meals for today.

## Gotchas

- Without a key, `GET /api/meals/parse` returns `{ enabled: false }` and the component renders nothing. Absence of the box is the expected local result.
- Do not call the real Gemini API unless a key is provided and `VERIFY_ALLOW_GEMINI=1`.
- Analyze is rate-limited; a 429 is a failure, not a skip.
- Nothing is saved until **Save this**; drafts on screen are not a logged meal.
