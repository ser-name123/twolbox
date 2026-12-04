// Full database backup → one timestamped JSON file under backups/.
// Reads every table through Prisma (no pg_dump needed). Re-run any time:
//   npx tsx scripts/backup-db.ts
// Restore with: npx tsx scripts/restore-db.ts backups/<file>.json  (see that script).
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/client/client";

// Use the pooled runtime URL (what the app connects with — the direct/session host is flaky here);
// fall back to DIRECT_URL.
const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!connectionString) throw new Error("Neither DATABASE_URL nor DIRECT_URL is set");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

// BigInt (Event.id) isn't valid JSON; Prisma Decimal serialises via its own toJSON (a string).
const replacer = (_key: string, value: unknown) =>
  typeof value === "bigint" ? value.toString() : value;

async function main() {
  // Sequential (not Promise.all) so a fresh pooler connection isn't hit by 7 queries at once.
  const groups = await prisma.group.findMany({ orderBy: { createdAt: "asc" } });
  const products = await prisma.product.findMany({ orderBy: { code: "asc" } });
  const quotes = await prisma.quote.findMany({ orderBy: { createdAt: "asc" } });
  const dailyCounters = await prisma.dailyCounter.findMany({ orderBy: { dateKey: "asc" } });
  const changeLogs = await prisma.changeLog.findMany({ orderBy: { ts: "asc" } });
  const events = await prisma.event.findMany({ orderBy: { id: "asc" } });
  const settings = await prisma.setting.findMany({ orderBy: { key: "asc" } });

  const data = {
    _meta: {
      app: "twolbox-quote-maker",
      takenAt: new Date().toISOString(),
      counts: {
        groups: groups.length,
        products: products.length,
        quotes: quotes.length,
        dailyCounters: dailyCounters.length,
        changeLogs: changeLogs.length,
        events: events.length,
        settings: settings.length,
      },
    },
    groups,
    products,
    quotes,
    dailyCounters,
    changeLogs,
    events,
    settings,
  };

  const dir = join(process.cwd(), "backups");
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = join(dir, `twolbox-backup-${stamp}.json`);
  writeFileSync(file, JSON.stringify(data, replacer, 2), "utf8");

  console.log("Backup written to:", file);
  console.table(data._meta.counts);
}

main()
  .catch((e) => {
    console.error("Backup failed:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
