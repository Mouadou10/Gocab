import fs from "node:fs";
import path from "node:path";
import { parseInDrivePerfSpreadsheet, syncInDrivePerfRows } from "../src/lib/indrive-perf";
import { prisma } from "../src/lib/prisma";
import { flushTouchSyncState } from "../src/lib/sync";

/**
 * Syncs an exported inDrive Fleet Management (inFleet) driver performance report (.csv / .xlsx)
 * into the InDriveDailyPerf table in GoCab CRM.
 *
 * Usage:
 *   node --env-file=.env.local --import tsx scripts/sync-indrive-perf.ts "<path_to_file>"
 */
async function main() {
  const filePath = process.argv[2];
  if (!filePath || !fs.existsSync(filePath)) {
    console.error('Usage: node --env-file=.env.local --import tsx scripts/sync-indrive-perf.ts "<path_to_file>"');
    process.exit(1);
  }

  const buffer = fs.readFileSync(filePath);
  const fileName = path.basename(filePath);
  const file = new File([buffer], fileName);

  const parsed = await parseInDrivePerfSpreadsheet(file);
  console.log("Detected headers:", parsed.headers);
  console.log(`Raw rows: ${parsed.totalRawRows} · Parsed: ${parsed.rows.length} · Skipped: ${parsed.skippedRows}`);

  if (parsed.rows.length === 0) {
    console.error("ERROR: 0 valid rows parsed. Inspect headers/columns of:", filePath);
    process.exit(2);
  }

  const stats = await syncInDrivePerfRows(parsed.rows);
  console.log("SYNC STATUS: 200");
  console.log(JSON.stringify({ success: true, fileName, ...stats }, null, 2));
}

let exitCode = 0;
main()
  .catch((err) => {
    exitCode = 1;
    console.error("sync-indrive-perf failed:", err);
  })
  .finally(async () => {
    await flushTouchSyncState().catch(() => {});
    await prisma.$disconnect().catch(() => {});
    process.exit(exitCode);
  });
