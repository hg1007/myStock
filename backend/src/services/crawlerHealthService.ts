import fs from "fs/promises";
import path from "path";
import { config } from "../utils/config";

export type CrawlerName = "hotStocks" | "ipos" | "marketOverview";
export type CrawlerStatus = "ok" | "error";

export interface CrawlerHealthItem {
  name: CrawlerName;
  label: string;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastDurationMs: number | null;
  lastStatus: CrawlerStatus | null;
  lastError: string | null;
  successCount: number;
  failureCount: number;
}

export interface CrawlerHealthSnapshot {
  updatedAt: string;
  items: CrawlerHealthItem[];
}

const CRAWLER_DEFS: Record<CrawlerName, string> = {
  hotStocks: "热门股票",
  ipos: "新股打新",
  marketOverview: "市场总览",
};

function createDefaultItem(name: CrawlerName): CrawlerHealthItem {
  return {
    name,
    label: CRAWLER_DEFS[name],
    lastRunAt: null,
    lastSuccessAt: null,
    lastDurationMs: null,
    lastStatus: null,
    lastError: null,
    successCount: 0,
    failureCount: 0,
  };
}

function emptySnapshot(): CrawlerHealthSnapshot {
  return {
    updatedAt: new Date().toISOString(),
    items: (Object.keys(CRAWLER_DEFS) as CrawlerName[]).map((name) => createDefaultItem(name)),
  };
}

async function readHealth(): Promise<CrawlerHealthSnapshot> {
  try {
    const raw = await fs.readFile(config.crawlerHealthPath, "utf-8");
    const data = JSON.parse(raw) as Partial<CrawlerHealthSnapshot>;
    if (!data || !Array.isArray(data.items)) return emptySnapshot();
    const merged = emptySnapshot();
    const byName = new Map(data.items.map((i) => [i.name, i]));
    merged.items = merged.items.map((item) => ({ ...item, ...(byName.get(item.name) ?? {}) }));
    merged.updatedAt = typeof data.updatedAt === "string" ? data.updatedAt : merged.updatedAt;
    return merged;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return emptySnapshot();
    throw e;
  }
}

async function writeHealth(snapshot: CrawlerHealthSnapshot): Promise<void> {
  await fs.mkdir(path.dirname(config.crawlerHealthPath), { recursive: true });
  await fs.writeFile(config.crawlerHealthPath, JSON.stringify(snapshot, null, 2), "utf-8");
}

export async function getCrawlerHealth(): Promise<CrawlerHealthSnapshot> {
  const snapshot = await readHealth();
  snapshot.updatedAt = new Date().toISOString();
  return snapshot;
}

export async function recordCrawlerRun(
  name: CrawlerName,
  status: CrawlerStatus,
  durationMs: number,
  errorMessage?: string
): Promise<void> {
  const snapshot = await readHealth();
  const idx = snapshot.items.findIndex((i) => i.name === name);
  if (idx < 0) return;
  const now = new Date().toISOString();
  const current = snapshot.items[idx];
  const next: CrawlerHealthItem = {
    ...current,
    lastRunAt: now,
    lastDurationMs: durationMs,
    lastStatus: status,
    lastError: status === "error" ? errorMessage ?? "unknown error" : null,
    lastSuccessAt: status === "ok" ? now : current.lastSuccessAt,
    successCount: status === "ok" ? current.successCount + 1 : current.successCount,
    failureCount: status === "error" ? current.failureCount + 1 : current.failureCount,
  };
  snapshot.items[idx] = next;
  snapshot.updatedAt = now;
  await writeHealth(snapshot);
}

