# Dashboard targets

Dashboard targets lets a signed-in user see today's calorie intake against the daily target, and see BMR, TDEE, and that same daily target on the profile.

## Sub-features

- `targets-dashboard` shows intake / daily calorie target on the dashboard summary card.
- `targets-profile` shows BMR, TDEE, and daily target on the profile page.
- `targets-match` keeps the dashboard calorie target equal to the profile daily target from the seed user.

## How to get to it (user POV)

- After sign-in, the dashboard is the home view.
- Choose **Dashboard** in the nav or mobile tab.
- Choose **Profile** to see BMR, TDEE, and Daily Target.

## Driving it with playwright

Preconditions:

- App healthy; doctor passes; signed in as the seed user.
- Seed profile is complete (male, 30y, 175cm, 70kg, goal 65kg, moderate activity) so targets are computed.
- Mobile viewport 390×844.

- **Open dashboard.** After sign-in, `page.getByTestId('dashboard-title')` is visible. Read `page.getByTestId('summary-calories-target')`.
- **Open profile.** `page.getByTestId('tab-profile').click()`. `page.getByTestId('profile-targets')` is visible.
- **Read targets.** `profile-bmr`, `profile-tdee`, and `profile-daily-target` show numbers. Daily target matches the dashboard card.
- **Proof.** Save ARIA snapshot + screenshot of dashboard summary and profile targets. Record the seed user's `dailyTarget` from the DB dump.

## Gotchas

- Dashboard target text looks like `/ 2056 kcal` (rounded). Compare the rounded integer, not a raw float.
- Profile must finish loading (`profile-title`); a loading placeholder is not proof.
- Manual target override is a different path (`profile-manual-targets`); this journey checks the auto-computed seed targets.
