import { requestJson, trackedFetch } from "./httpClient";

export interface CrawlerHealthItem {
  name: "hotStocks" | "ipos" | "marketOverview";
  label: string;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastDurationMs: number | null;
  lastStatus: "ok" | "error" | null;
  lastError: string | null;
  successCount: number;
  failureCount: number;
}

export interface CrawlerHealthSnapshot {
  updatedAt: string;
  items: CrawlerHealthItem[];
}

export async function runCrawlers(
  hotStocksMode: "hs300" | "csi500" | "hot" = "csi500"
): Promise<{
  ok: boolean;
  message?: string;
  warning?: string;
  error?: string;
  hotStocks?: {
    source?: "hs300" | "csi500" | "hot" | "fallback-hot" | "cache" | "sample";
    count?: number;
    mode?: "hs300" | "csi500" | "hot";
    reason?: string;
  };
}> {
  const res = await trackedFetch("/api/crawlers/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hotStocksMode }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: data.error ?? "抓取失败" };
  return { ok: true, message: data.message ?? "数据抓取完成", warning: data.warning, hotStocks: data.hotStocks };
}

export async function runHotStocksCrawler(
  hotStocksMode: "hs300" | "csi500" | "hot" = "csi500"
): Promise<{
  ok: boolean;
  message?: string;
  warning?: string;
  error?: string;
  hotStocks?: {
    source?: "hs300" | "csi500" | "hot" | "fallback-hot" | "cache" | "sample";
    count?: number;
    mode?: "hs300" | "csi500" | "hot";
    reason?: string;
  };
}> {
  const res = await trackedFetch("/api/crawlers/run/hot-stocks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hotStocksMode }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: data.error ?? "热门股票抓取失败" };
  return { ok: true, message: data.message ?? "热门股票抓取完成", warning: data.warning, hotStocks: data.hotStocks };
}

export async function runIposCrawler(): Promise<{
  ok: boolean;
  message?: string;
  error?: string;
}> {
  const res = await trackedFetch("/api/crawlers/run/ipos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: data.error ?? "新股打新抓取失败" };
  return { ok: true, message: data.message ?? "新股打新抓取完成" };
}

export async function runMarketOverviewCrawler(): Promise<{
  ok: boolean;
  message?: string;
  error?: string;
}> {
  const res = await trackedFetch("/api/crawlers/run/market-overview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: data.error ?? "市场总览抓取失败" };
  return { ok: true, message: data.message ?? "市场总览抓取完成" };
}

export async function fetchCrawlerHealth(): Promise<CrawlerHealthSnapshot> {
  return requestJson<CrawlerHealthSnapshot>("/api/crawlers/health");
}
