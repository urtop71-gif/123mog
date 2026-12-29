# Sign in

Sign in lets a returning user open 123mog with email and password, see an error when the password is wrong, land on the dashboard when credentials match, and stay signed in after a reload.

## Sub-features

- `signin-open` opens the login form from `/login` or the home Login link.
- `signin-reject` shows an error for a wrong password and stays on the login page.
- `signin-success` accepts the seed user and opens the dashboard.
- `signin-persist` keeps the dashboard after reload.

## How to get to it (user POV)

- Open `/login`.
- From `/`, choose the Login link.
- After Log out, the app returns to `/login`.

## Driving it with playwright

Preconditions:

- App healthy at `http://127.0.0.1:3100`; doctor passes.
- Seed user `verify.user@example.test` exists.
- Browser starts signed out, mobile viewport 390×844.

- **Open login.** `page.goto('/login')`. `page.getByTestId('login-email')` is visible. Switch language with `page.getByTestId('lang-toggle')` if the toggle reads `EN`.
- **Reject bad password.** Fill email `verify.user@example.test`, password `WrongPass1`, click `page.getByTestId('login-submit')`. `page.getByTestId('login-error')` appears.
- **Sign in.** Fill password `Verify1234`, click submit. URL matches `/dashboard` and `page.getByTestId('dashboard-title')` is visible.
- **Confirm persistence.** `page.reload()`. Dashboard title is still visible (not bounced to login).
- **Proof.** Save ARIA snapshot + screenshot under `artifacts/sign-in-*/`, including the error state and the signed-in dashboard. Capture desktop too.

## Gotchas

- Default UI language is Korean; test ids stay stable either way.
- A successful click without `/dashboard` is not proof — wait for `dashboard-title`.
- Rate limiting allows 10 login attempts per email per 10 minutes; do not hammer wrong passwords.
