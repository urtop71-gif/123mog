/**
 * Read-only dump of the verification user's meals for side-effect proof.
 */
import { PrismaClient } from "@prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { isRemoteDatabaseUrl } from "../../../../src/lib/seedGuard";
import { toLocalDateKey } from "../../../../src/lib/dates";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url || !url.startsWith("file:") || isRemoteDatabaseUrl(url)) {
    throw new Error(`observe-db requires a local file: DATABASE_URL, got ${url ?? "(unset)"}`);
  }
  const prisma = new PrismaClient({ adapter: new PrismaLibSql({ url }) });
  try {
    const user = await prisma.user.findUnique({
      where: { email: "verify.user@example.test" },
      select: {
        id: true,
        email: true,
        dailyTarget: true,
        bmr: true,
        tdee: true,
        timezone: true,
      },
    });
    if (!user) throw new Error("seed user missing");
    const meals = await prisma.meal.findMany({
      where: { userId: user.id },
      include: { items: { include: { food: { select: { name: true, nameEn: true } } } } },
      orderBy: { date: "asc" },
    });
    const sets = await prisma.mealSet.findMany({
      where: { userId: user.id },
      include: { items: true },
    });
    const tz = user.timezone || "Asia/Singapore";
    console.log(
      JSON.stringify(
        {
          user,
          today: toLocalDateKey(new Date(), tz),
          meals: meals.map((meal) => ({
            id: meal.id,
            mealType: meal.mealType,
            date: toLocalDateKey(meal.date, tz),
            items: meal.items.map((item) => ({
              foodName: item.food.name,
              foodNameEn: item.food.nameEn,
              quantity: item.quantity,
              unitName: item.unitName,
              totalCalories: item.totalCalories,
            })),
          })),
          mealSets: sets.map((set) => ({
            id: set.id,
            name: set.name,
            itemCount: set.items.length,
          })),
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
