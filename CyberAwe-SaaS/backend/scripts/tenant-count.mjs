// Prints "TENANT_COUNT=<n>". Used by docker-entrypoint.sh to decide whether a
// first-run seed is needed. Reads through the same compiled Prisma client the
// API uses, so it needs no extra dependency and respects DATABASE_URL.
import { prisma } from "../dist/config/prisma.js";

try {
  const count = await prisma.tenant.count();
  console.log(`TENANT_COUNT=${count}`);
  await prisma.$disconnect();
  process.exit(0);
} catch (error) {
  console.error("Could not count workspaces:", error instanceof Error ? error.message : error);
  process.exit(1);
}
