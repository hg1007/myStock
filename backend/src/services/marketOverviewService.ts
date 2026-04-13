import fs from "fs/promises";
import { config } from "../utils/config";
import type { MarketOverviewSnapshot } from "../crawlers/marketOverviewCrawler";
import { runMarketOverviewCrawler } from "../crawlers/marketOverviewCrawler";

async function readSnapshot(): Promise<MarketOverviewSnapshot | null> {
  try {
    const raw = await fs.readFile(config.marketOverviewPath, "utf-8");
    const data = JSON.parse(raw);
    return data as MarketOverviewSnapshot;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

function fallbackBreadth(): NonNullable<MarketOverviewSnapshot["breadth"]> {
  return {
    market: "A",
    total: 0,
    up: 0,
    down: 0,
    flat: 0,
    source: "unavailable",
    updatedAt: new Date().toISOString(),
  };
}

export async function getMarketOverview(): Promise<MarketOverviewSnapshot | null> {
  const snapshot = await readSnapshot();
  if (snapshot) return snapshot;
  try {
    await runMarketOverviewCrawler();
  } catch {
    return null;
  }
  return readSnapshot();
}

// Snapshot-only: breadth data is produced by crawlers and persisted to market-overview.json.
export async function getAshareBreadth(): Promise<NonNullable<MarketOverviewSnapshot["breadth"]>> {
  const snapshot = await readSnapshot();
  return snapshot?.breadth ?? fallbackBreadth();
}
