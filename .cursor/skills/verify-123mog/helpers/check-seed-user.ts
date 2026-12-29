import { PrismaClient } from "@prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { isRemoteDatabaseUrl } from "../../../../src/lib/seedGuard";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url || !url.startsWith("file:") || isRemoteDatabaseUrl(url)) {
    throw new Error(`check-seed-user requires a local file: DATABASE_URL, got ${url ?? "(unset)"}`);
  }
  const prisma = new PrismaClient({ adapter: new PrismaLibSql({ url }) });
  try {
    const n = await prisma.user.count({ where: { email: "verify.user@example.test" } });
    process.stdout.write(String(n));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
