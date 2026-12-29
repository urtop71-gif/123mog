/**
 * Local-only verification seed. Creates a clearly fake user, two catalog
 * foods, and yesterday's lunch so copy-day has something to copy.
 * Refuses any DATABASE_URL that is not a local file: libSQL path.
 */
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { computeTargets } from "../../../../src/lib/targets";
import { addDaysToKey, parseLocalDateKey, toLocalDateKey } from "../../../../src/lib/dates";
import { isRemoteDatabaseUrl } from "../../../../src/lib/seedGuard";

const EMAIL = "verify.user@example.test";
const PASSWORD = "Verify1234";
const TIMEZONE = "Asia/Singapore";

function assertLocalFileUrl(url: string | undefined): string {
  if (!url || !url.startsWith("file:")) {
    throw new Error(`Verification seed requires a local file: DATABASE_URL, got: ${url ?? "(unset)"}`);
  }
  if (isRemoteDatabaseUrl(url)) {
    throw new Error("Verification seed refuses remote database URLs.");
  }
  return url;
}

async function main() {
  const url = assertLocalFileUrl(process.env.DATABASE_URL);
  const adapter = new PrismaLibSql({ url });
  const prisma = new PrismaClient({ adapter });

  try {
    const targets = computeTargets({
      weight: 70,
      height: 175,
      age: 30,
      gender: "male",
      activityLevel: "moderate",
      goalWeight: 65,
      healthConditions: "",
      targetsManual: false,
      bmr: null,
      tdee: null,
      dailyTarget: null,
      proteinTarget: null,
      fatTarget: null,
      carbsTarget: null,
      sodiumTarget: null,
    });

    const passwordHash = await bcrypt.hash(PASSWORD, 12);
    const user = await prisma.user.create({
      data: {
        email: EMAIL,
        password: passwordHash,
        name: "Verify User",
        age: 30,
        gender: "male",
        height: 175,
        weight: 70,
        goalWeight: 65,
        activityLevel: "moderate",
        bmr: targets.bmr,
        tdee: targets.tdee,
        dailyTarget: targets.dailyTarget,
        proteinTarget: targets.proteinTarget,
        fatTarget: targets.fatTarget,
        carbsTarget: targets.carbsTarget,
        sodiumTarget: targets.sodiumTarget,
        onboardingDone: true,
        timezone: TIMEZONE,
      },
    });

    const rice = await prisma.food.create({
      data: {
        name: "검증용밥",
        nameEn: "Verify Rice Bowl",
        category: "korean",
        subcategory: "rice",
        caloriesPer100g: 130,
        proteinPer100g: 2.5,
        fatPer100g: 0.3,
        carbsPer100g: 28,
        sodiumPer100g: 2,
        userId: null,
        isCustom: false,
        servings: {
          create: [
            { unitName: "공기", gramsPerUnit: 210 },
            { unitName: "g", gramsPerUnit: 1 },
          ],
        },
      },
    });

    await prisma.food.create({
      data: {
        name: "검증용김치",
        nameEn: "Verify Kimchi",
        category: "korean",
        subcategory: "side",
        caloriesPer100g: 30,
        proteinPer100g: 1.5,
        fatPer100g: 0.4,
        carbsPer100g: 5,
        sodiumPer100g: 600,
        userId: null,
        isCustom: false,
        servings: {
          create: [
            { unitName: "접시", gramsPerUnit: 40 },
            { unitName: "g", gramsPerUnit: 1 },
          ],
        },
      },
    });

    const today = toLocalDateKey(new Date(), TIMEZONE);
    const yesterday = addDaysToKey(today, -1);
    const grams = 210;
    await prisma.meal.create({
      data: {
        userId: user.id,
        mealType: "lunch",
        date: parseLocalDateKey(yesterday, TIMEZONE),
        items: {
          create: [
            {
              foodId: rice.id,
              quantity: 1,
              unitName: "공기",
              gramsPerUnit: 210,
              totalGrams: grams,
              totalCalories: 130 * (grams / 100),
              totalProtein: 2.5 * (grams / 100),
              totalFat: 0.3 * (grams / 100),
              totalCarbs: 28 * (grams / 100),
              totalSodium: 2 * (grams / 100),
            },
          ],
        },
      },
    });

    console.log(
      JSON.stringify(
        {
          email: EMAIL,
          userId: user.id,
          today,
          yesterday,
          dailyTarget: targets.dailyTarget,
          bmr: targets.bmr,
          tdee: targets.tdee,
          riceFoodId: rice.id,
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
