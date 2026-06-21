import { prisma } from "../prisma/client";

async function main() {
  await prisma.$queryRaw`SELECT 1`;
  console.log("Supabase keepalive ping successful");
}

main()
  .catch((e) => {
    console.error("Keepalive failed:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
