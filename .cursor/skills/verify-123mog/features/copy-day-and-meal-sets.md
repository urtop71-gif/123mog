# Copy day and meal sets

Copy day and meal sets lets a signed-in user copy yesterday's meals onto today, save a logged meal as a named set, and log that set again as another meal.

## Sub-features

- `copy-yesterday-day` copies every meal from yesterday onto the selected date.
- `set-save` saves a logged meal as a named set after a name prompt.
- `set-log` logs a saved set onto the currently selected meal type.

## How to get to it (user POV)

- Open **Meal Log**.
- Choose **Copy all of yesterday** (or pick a date and **Copy that whole day**).
- On a logged meal, choose **Save as set**, enter a name.
- Under **My sets**, tap the set to log it for the selected meal type.

## Driving it with playwright

Preconditions:

- App healthy; doctor passes; signed in as the seed user.
- Yesterday has a lunch of Verify Rice Bowl (seeded).
- Today starts empty.
- Mobile viewport 390×844.
- Playwright must accept the set-name prompt (`Verify Lunch Set`).

- **Open meals.** `page.getByTestId('tab-meals').click()`.
- **Copy yesterday.** `page.getByTestId('meals-copy-day').click()`. Toast appears and `meal-history-entry` shows lunch.
- **Save set.** `page.getByTestId('meal-save-set').click()` and accept the prompt with `Verify Lunch Set`. `page.getByTestId('meal-sets')` lists that name.
- **Log set as dinner.** `page.getByTestId('meal-type-dinner').click()`, then `page.getByTestId('meal-set-log').click()`. History includes dinner.
- **Proof.** Save ARIA snapshot + screenshot after copy, after the set appears, and after dinner is logged. DB dump shows today's lunch, today's dinner, and meal set `Verify Lunch Set`.

## Gotchas

- Copy day writes meals immediately; copy-yesterday-meal only fills the cart. This journey uses copy day (`meals-copy-day`).
- If yesterday has no meals, the app toasts that there is nothing to copy — that is a failed precondition, not a pass.
- The set name comes from `window.prompt`; the driver must handle the dialog or save never happens.
- Logging a set uses the meal type selected *now*, not the type stored on the set.
