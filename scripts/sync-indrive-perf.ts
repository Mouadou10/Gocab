import fs from "node:fs";
import path from "node:path";
import {
  parseInDrivePerfSpreadsheet,
  syncInDrivePerfFromM2mApi,
  syncInDrivePerfRows,
} from "../src/lib/indrive-perf";
import { prisma } from "../src/lib/prisma";
import { flushTouchSyncState } from "../src/lib/sync";

/**
 * Syncs inDrive Fleet Management driver performance into InDriveDailyPerf.
 *
 * Usage:
 *   node --env-file=.env.local --import tsx scripts/sync-indrive-perf.ts --api [days]
 *   node --env-file=.env.local --import tsx scripts/sync-indrive-perf.ts --range YYYY-MM-DD YYYY-MM-DD
 *   node --env-file=.env.local --import tsx scripts/sync-indrive-perf.ts "<path_to_file>"
 */
async function main() {
  const arg = process.argv[2];

  if (arg === "--api") {
    const daysArg = Number(process.argv[3] || "7");
    const days = Number.isFinite(daysArg) ? Math.min(150, Math.max(1, Math.round(daysArg))) : 7;
    const stats = await syncInDrivePerfFromM2mApi({ days });
    console.log("SYNC STATUS: 200");
    console.log(JSON.stringify({ success: true, source: "m2m_api", days, ...stats }, null, 2));
    return;
  }

  if (arg === "--range") {
    const fromDate = (process.argv[3] || "").trim();
    const toDate = (process.argv[4] || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
      throw new Error(
        "Usage: node --env-file=.env.local --import tsx scripts/sync-indrive-perf.ts --range YYYY-MM-DD YYYY-MM-DD"
      );
    }
    const stats = await syncInDrivePerfFromM2mApi({ fromDate, toDate });
    console.log("SYNC STATUS: 200");
    console.log(JSON.stringify({ success: true, source: "m2m_api_range", fromDate, toDate, ...stats }, null, 2));
    return;
  }

  const filePath = arg;
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error(
      'Usage:\n  node --env-file=.env.local --import tsx scripts/sync-indrive-perf.ts --api [days]\n  node --env-file=.env.local --import tsx scripts/sync-indrive-perf.ts --range YYYY-MM-DD YYYY-MM-DD\n  node --env-file=.env.local --import tsx scripts/sync-indrive-perf.ts "<path_to_file>"'
    );
  }

  const buffer = fs.readFileSync(filePath);
  const fileName = path.basename(filePath);
  const file = new File([buffer], fileName);

  const parsed = await parseInDrivePerfSpreadsheet(file);
  console.log("Detected headers:", parsed.headers);
  console.log(`Raw rows: ${parsed.totalRawRows} · Parsed: ${parsed.rows.length} · Skipped: ${parsed.skippedRows}`);

  if (parsed.rows.length === 0) {
    throw new Error(`0 valid rows parsed. Inspect headers/columns of: ${filePath}`);
  }

  const stats = await syncInDrivePerfRows(parsed.rows);
  console.log("SYNC STATUS: 200");
  console.log(JSON.stringify({ success: true, source: "file", fileName, ...stats }, null, 2));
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
