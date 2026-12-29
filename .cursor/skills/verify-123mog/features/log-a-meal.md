# Log a meal

Log a meal lets a signed-in user search the food catalog, add a serving to the cart, save lunch, and see that food on the day's history and dashboard intake.

## Sub-features

- `log-open` opens Meal Log from the meals tab, nav, dashboard Log button, or empty-state breakfast/lunch/dinner links.
- `log-search` finds `Verify Rice Bowl` by English or Korean name.
- `log-save` adds the food to the cart and submits Log Meal.
- `log-visible` shows the item in meal history and raises dashboard calories above zero.

## How to get to it (user POV)

- Choose **Meals** in the desktop nav or the mobile meals tab.
- On the dashboard, choose **+ Log** or an empty-state **+ Log lunch** link.
- On mobile, the center **+** tab opens Meal Log.

## Driving it with playwright

Preconditions:

- App healthy; doctor passes; signed in as the seed user.
- Today has no meals yet (fresh launch).
- `Verify Rice Bowl` is in the catalog.
- Mobile viewport 390×844.

- **Open meals.** `page.getByTestId('tab-meals').click()`. `page.getByTestId('meals-title')` appears.
- **Choose lunch.** `page.getByTestId('meal-type-lunch').click()`.
- **Search.** `page.getByTestId('meals-search').fill('Verify Rice Bowl')`. `page.getByTestId('food-result')` with that name appears.
- **Add serving.** Click the result, then `page.getByTestId('food-add')`. `page.getByTestId('meal-cart')` appears.
- **Save.** `page.getByTestId('meal-submit').click()`. A toast appears and `page.getByTestId('meal-history-entry')` lists the food.
- **Confirm on dashboard.** Open dashboard. `page.getByTestId('summary-calories-current')` is greater than 0 and `dashboard-meal-list` shows lunch.
- **Proof.** Save ARIA snapshot + screenshot of cart, history, and dashboard. Dump DB meals and confirm today's lunch contains Verify Rice Bowl.

## Gotchas

- Search is debounced (~300ms); wait for `food-result`, do not click immediately.
- Food display name follows UI language (`Verify Rice Bowl` in English, `검증용밥` in Korean). Search matches both.
- History on Meal Log is the proof the save stuck; a toast alone is not enough.
- The meals date field can refresh from the profile timezone after load; wait for `meals-title` before searching.
