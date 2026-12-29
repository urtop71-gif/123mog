#!/usr/bin/env node
/**
 * Playwright driver for verify-123mog.
 * Usage: node .cursor/skills/verify-123mog/helpers/drive.mjs <feature-id>
 * Feature ids: sign-in | log-a-meal | dashboard-targets | copy-day-and-meal-sets | ai-meal-input
 */
import { chromium } from "playwright";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SKILL_DIR, "../../..");
const RUN_DIR = path.join(SKILL_DIR, ".run");
const ARTIFACTS_DIR = path.join(SKILL_DIR, "artifacts");
const STATE_FILE = path.join(RUN_DIR, "state.env");

const EMAIL = "verify.user@example.test";
const PASSWORD = "Verify1234";
const MOBILE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };

function readState() {
  if (!fs.existsSync(STATE_FILE)) {
    throw new Error(`No state file at ${STATE_FILE}. Run launch.sh first.`);
  }
  const state = {};
  for (const line of fs.readFileSync(STATE_FILE, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) state[m[1]] = m[2];
  }
  return state;
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function observeDb(databaseUrl) {
  const result = spawnSync(
    "npx",
    ["tsx", path.join(__dirname, "observe-db.ts")],
    {
      cwd: REPO_ROOT,
      env: { ...process.env, DATABASE_URL: databaseUrl },
      encoding: "utf8",
    },
  );
  if (result.status !== 0) {
    throw new Error(`observe-db failed: ${result.stderr || result.stdout}`);
  }
  return JSON.parse(result.stdout);
}

async function capture(page, dir, name) {
  fs.mkdirSync(dir, { recursive: true });
  const shot = path.join(dir, `${name}.png`);
  const aria = path.join(dir, `${name}.aria.yml`);
  await page.screenshot({ path: shot, fullPage: false });
  const snapshot = await page.locator("body").ariaSnapshot();
  fs.writeFileSync(aria, snapshot);
  return { shot, aria };
}

async function hideDevOverlay(page) {
  // Next.js dev tools render a portal (often in shadow DOM) that intercepts
  // mobile tab clicks. Harness-only; app behavior is unchanged.
  const portal = page.locator("nextjs-portal");
  if (await portal.count()) {
    await portal.evaluateAll((nodes) => {
      for (const node of nodes) {
        node.style.pointerEvents = "none";
        const root = node.shadowRoot;
        if (root) {
          root.querySelectorAll("*").forEach((el) => {
            el.style.pointerEvents = "none";
          });
        }
      }
    });
  }
}

async function tap(page, testId) {
  await hideDevOverlay(page);
  const loc = page.getByTestId(testId);
  await loc.scrollIntoViewIfNeeded();
  try {
    await loc.click({ timeout: 5000 });
  } catch {
    // Dev overlay or the mobile tab bar can cover a control; force only then.
    await loc.click({ force: true });
  }
}

async function switchToEnglish(page) {
  const toggle = page.getByTestId("lang-toggle");
  const label = (await toggle.textContent())?.trim();
  if (label === "EN") {
    await hideDevOverlay(page);
    await toggle.click({ force: true });
    await page.waitForTimeout(200);
  }
}

async function signIn(page, baseUrl) {
  await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
  await switchToEnglish(page);
  await page.getByTestId("login-email").fill(EMAIL);
  await page.getByTestId("login-password").fill(PASSWORD);
  await tap(page, "login-submit");
  await page.waitForURL(/\/dashboard/, { timeout: 20000 });
  await page.getByTestId("dashboard-title").waitFor({ timeout: 15000 });
}

async function openMeals(page, viewport) {
  if (viewport.width < 640) {
    await tap(page, "tab-meals");
  } else {
    await tap(page, "nav-meals");
  }
  await page.getByTestId("meals-title").waitFor({ timeout: 15000 });
}

async function openDashboard(page, viewport) {
  if (viewport.width < 640) {
    await tap(page, "tab-dashboard");
  } else {
    await tap(page, "nav-dashboard");
  }
  await page.getByTestId("dashboard-title").waitFor({ timeout: 15000 });
}

async function openProfile(page, viewport) {
  if (viewport.width < 640) {
    await tap(page, "tab-profile");
  } else {
    await tap(page, "nav-profile");
  }
  await page.getByTestId("profile-title").waitFor({ timeout: 15000 });
}

async function searchAndAddRice(page) {
  await tap(page, "meal-type-lunch");
  await page.getByTestId("meals-search").fill("Verify Rice Bowl");
  const result = page.getByTestId("food-result").filter({ hasText: /Verify Rice Bowl|검증용밥/ });
  await result.first().waitFor({ timeout: 10000 });
  await hideDevOverlay(page);
  await result.first().click({ force: true });
  await page.getByTestId("selected-food").waitFor();
  await tap(page, "food-add");
  await page.getByTestId("meal-cart").waitFor();
}

async function driveSignIn(page, ctx) {
  await page.goto(`${ctx.baseUrl}/login`, { waitUntil: "networkidle" });
  await switchToEnglish(page);
  await page.getByTestId("login-email").fill(EMAIL);
  await page.getByTestId("login-password").fill("WrongPass1");
  await tap(page, "login-submit");
  await page.getByTestId("login-error").waitFor({ timeout: 10000 });
  await capture(page, ctx.evidenceDir, "01-wrong-password-mobile");

  await page.getByTestId("login-password").fill(PASSWORD);
  await tap(page, "login-submit");
  await page.waitForURL(/\/dashboard/, { timeout: 20000 });
  await page.getByTestId("dashboard-title").waitFor();
  await capture(page, ctx.evidenceDir, "02-dashboard-after-login-mobile");

  await page.reload({ waitUntil: "networkidle" });
  await page.getByTestId("dashboard-title").waitFor();
  await capture(page, ctx.evidenceDir, "03-dashboard-after-reload-mobile");

  return {
    ok: true,
    notes: "Wrong password showed an error; valid seed credentials reached the dashboard and survived reload.",
  };
}

async function driveLogMeal(page, ctx) {
  await signIn(page, ctx.baseUrl);
  await openMeals(page, MOBILE);
  await capture(page, ctx.evidenceDir, "01-meals-empty-mobile");
  await searchAndAddRice(page);
  await capture(page, ctx.evidenceDir, "02-cart-mobile");
  await tap(page, "meal-submit");
  await page.getByTestId("meal-history-entry").waitFor({ timeout: 10000 });
  await capture(page, ctx.evidenceDir, "03-history-after-log-mobile");

  await openDashboard(page, MOBILE);
  await page.getByTestId("dashboard-meal-list").waitFor({ timeout: 10000 });
  const current = await page.getByTestId("summary-calories-current").textContent();
  if (!current || Number(current) <= 0) {
    throw new Error(`Dashboard intake did not increase after logging a meal (current=${current})`);
  }
  await capture(page, ctx.evidenceDir, "04-dashboard-after-log-mobile");

  const db = observeDb(ctx.databaseUrl);
  const todayMeals = db.meals.filter((m) => m.date === db.today);
  const loggedRice = todayMeals.some((m) =>
    m.items.some((item) => item.foodNameEn === "Verify Rice Bowl" || item.foodName === "검증용밥"),
  );
  if (!loggedRice) {
    throw new Error("DB has no today meal containing Verify Rice Bowl");
  }
  fs.writeFileSync(path.join(ctx.evidenceDir, "db-after-log.json"), JSON.stringify(db, null, 2));
  return {
    ok: true,
    notes: `Logged Verify Rice Bowl for lunch. Dashboard intake=${current}. DB today meals=${todayMeals.length}.`,
    db,
  };
}

async function driveDashboardTargets(page, ctx) {
  await signIn(page, ctx.baseUrl);
  const db = observeDb(ctx.databaseUrl);
  const expected = String(Math.round(db.user.dailyTarget));
  const targetText = await page.getByTestId("summary-calories-target").textContent();
  if (!targetText || !targetText.includes(expected)) {
    throw new Error(`Dashboard calorie target ${targetText} does not include seeded dailyTarget ${expected}`);
  }
  await capture(page, ctx.evidenceDir, "01-dashboard-targets-mobile");

  await openProfile(page, MOBILE);
  await page.getByTestId("profile-targets").waitFor();
  const bmr = await page.getByTestId("profile-bmr").textContent();
  const tdee = await page.getByTestId("profile-tdee").textContent();
  const daily = await page.getByTestId("profile-daily-target").textContent();
  if (!bmr || !tdee || !daily) {
    throw new Error("Profile is missing BMR, TDEE, or daily target");
  }
  if (!daily.includes(expected)) {
    throw new Error(`Profile daily target ${daily} does not match seeded ${expected}`);
  }
  await capture(page, ctx.evidenceDir, "02-profile-targets-mobile");
  fs.writeFileSync(path.join(ctx.evidenceDir, "db-profile.json"), JSON.stringify(db.user, null, 2));
  return {
    ok: true,
    notes: `Dashboard and profile show daily target ${expected}. BMR ${bmr}, TDEE ${tdee}.`,
  };
}

async function driveCopyDayAndSets(page, ctx) {
  await signIn(page, ctx.baseUrl);
  await openMeals(page, MOBILE);

  page.once("dialog", async (dialog) => {
    await dialog.accept("Verify Lunch Set");
  });

  await tap(page, "meals-copy-day");
  await page.getByTestId("meal-history-entry").waitFor({ timeout: 10000 });
  await capture(page, ctx.evidenceDir, "01-after-copy-day-mobile");

  await tap(page, "meal-save-set");
  await page.getByTestId("meal-sets").waitFor({ timeout: 10000 });
  await capture(page, ctx.evidenceDir, "02-set-saved-mobile");

  await tap(page, "meal-type-dinner");
  await tap(page, "meal-set-log");
  await page.getByTestId("meal-history-entry").nth(1).waitFor({ timeout: 10000 });
  await capture(page, ctx.evidenceDir, "03-set-logged-dinner-mobile");

  const db = observeDb(ctx.databaseUrl);
  const today = db.meals.filter((m) => m.date === db.today);
  const lunchCopied = today.some((m) => m.mealType === "lunch");
  const dinnerFromSet = today.some((m) => m.mealType === "dinner");
  const setSaved = db.mealSets.some((s) => s.name === "Verify Lunch Set");
  if (!lunchCopied) throw new Error("Copy day did not create today's lunch");
  if (!setSaved) throw new Error("Meal set Verify Lunch Set was not saved");
  if (!dinnerFromSet) throw new Error("Logging the meal set did not create dinner");
  fs.writeFileSync(path.join(ctx.evidenceDir, "db-after-copy-sets.json"), JSON.stringify(db, null, 2));
  return {
    ok: true,
    notes: "Copied yesterday onto today, saved a meal set, and logged that set as dinner.",
  };
}

async function driveAiMealInput(page, ctx) {
  await signIn(page, ctx.baseUrl);
  await openMeals(page, MOBILE);
  const box = page.getByTestId("ai-meal-input");
  const visible = await box.isVisible().catch(() => false);
  const allowGemini = process.env.VERIFY_ALLOW_GEMINI === "1" && !!process.env.GEMINI_API_KEY;

  if (!visible) {
    await capture(page, ctx.evidenceDir, "01-ai-hidden-mobile");
    return {
      ok: true,
      unverified: true,
      notes:
        "AI meal input is hidden because GEMINI_API_KEY is unset. Parse/save against Gemini is unverified. Production already isolates Gemini behind that key.",
    };
  }

  if (!allowGemini) {
    await capture(page, ctx.evidenceDir, "01-ai-visible-no-live-call-mobile");
    return {
      ok: true,
      unverified: true,
      notes:
        "AI box is visible but VERIFY_ALLOW_GEMINI is not 1, so this run did not call Gemini. Treat parse/save as unverified.",
    };
  }

  await page.getByTestId("ai-meal-text").fill("Verify Rice Bowl 1 serving");
  await tap(page, "ai-meal-analyze");
  await page.getByTestId("ai-meal-drafts").waitFor({ timeout: 30000 });
  await capture(page, ctx.evidenceDir, "02-ai-drafts-mobile");
  await tap(page, "ai-meal-confirm");
  await page.getByTestId("meal-history-entry").waitFor({ timeout: 10000 });
  await capture(page, ctx.evidenceDir, "03-ai-saved-mobile");
  const db = observeDb(ctx.databaseUrl);
  fs.writeFileSync(path.join(ctx.evidenceDir, "db-after-ai.json"), JSON.stringify(db, null, 2));
  return { ok: true, notes: "Drove live Gemini parse and saved the confirmed draft." };
}

const FEATURES = {
  "sign-in": driveSignIn,
  "log-a-meal": driveLogMeal,
  "dashboard-targets": driveDashboardTargets,
  "copy-day-and-meal-sets": driveCopyDayAndSets,
  "ai-meal-input": driveAiMealInput,
};

async function main() {
  const feature = process.argv[2];
  if (!feature || !FEATURES[feature]) {
    console.error(`Usage: node drive.mjs <${Object.keys(FEATURES).join("|")}>`);
    process.exit(2);
  }

  const state = readState();
  const baseUrl = state.VERIFY_BASE_URL;
  const databaseUrl = state.DATABASE_URL;
  if (!databaseUrl?.startsWith("file:")) {
    throw new Error("Refusing to drive: state DATABASE_URL is not a local file: URL");
  }

  const evidenceDir = path.join(ARTIFACTS_DIR, `${feature}-${stamp()}`);
  fs.mkdirSync(evidenceDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: MOBILE,
    locale: "en-US",
  });
  const page = await context.newPage();
  await hideDevOverlay(page);
  const ctx = { baseUrl, databaseUrl, evidenceDir };

  let result;
  try {
    result = await FEATURES[feature](page, ctx);

    // Desktop pass: reopen the resulting signed-in surface so the same
    // feature is observed at a wide viewport as well as mobile.
    await page.setViewportSize(DESKTOP);
    if (feature === "sign-in") {
      await page.goto(`${baseUrl}/dashboard`, { waitUntil: "networkidle" });
    } else if (feature === "dashboard-targets") {
      await page.goto(`${baseUrl}/profile`, { waitUntil: "networkidle" });
    } else {
      await page.goto(`${baseUrl}/meals`, { waitUntil: "networkidle" });
    }
    await switchToEnglish(page);
    await capture(page, evidenceDir, "desktop");
  } catch (error) {
    await capture(page, evidenceDir, "failure").catch(() => {});
    fs.writeFileSync(
      path.join(evidenceDir, "result.json"),
      JSON.stringify({ ok: false, feature, error: String(error) }, null, 2),
    );
    throw error;
  } finally {
    await browser.close();
  }

  const payload = {
    ok: true,
    feature,
    viewportMobile: MOBILE,
    viewportDesktop: DESKTOP,
    evidenceDir,
    ...result,
  };
  fs.writeFileSync(path.join(evidenceDir, "result.json"), JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
