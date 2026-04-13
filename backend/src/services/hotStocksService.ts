import fs from "fs/promises";
import axios from "axios";
import { config, DEFAULT_USER_ID } from "../utils/config";
import { getNotifications, type NotificationItem } from "./notificationService";
import { getWatches } from "./watchService";

export interface HotStockItem {
  symbol: string;
  name: string;
  market: string;
  price: number;
  changePercent: number;
  turnover: number;
  volume: number;
  rankMetric?: number;
  timestamp: string;
}

export interface HotStockHistoryPoint {
  symbol: string;
  price: number;
  changePercent: number;
  turnover: number;
  volume: number;
  timestamp: string;
}

export interface HotStocksFilter {
  keyword?: string;
  market?: "SH" | "SZ" | "BJ" | "ALL";
  pool?: "ALL" | "hs300" | "csi500" | "hot";
  minPrice?: number;
  maxPrice?: number;
  minTurnover?: number;
  maxTurnover?: number;
  minVolume?: number;
  maxVolume?: number;
  changeMode?: "all" | "up" | "down";
}

export interface HotStockDetail {
  latest: HotStockItem | null;
  history: HotStockHistoryPoint[];
  watch: {
    watching: boolean;
    groupName?: string;
  };
  notifications: NotificationItem[];
}

export interface StockHistoryBar {
  symbol: string;
  date: string;
  open: number;
  close: number;
  high: number;
  low: number;
  volume: number;
  turnover: number;
  changePercent: number;
}

export interface HotStocksMeta {
  source: "hs300" | "csi500" | "hot" | "fallback-hot" | "cache" | "sample";
  sourceLabel: string;
  provider: string;
  providerUrl: string;
  officialReference?: string;
  count: number;
  updatedAt: string;
}

export type SortBy = "turnover" | "changePercent" | "volume";

const EASTMONEY_STOCK_GET_URL = "https://push2.eastmoney.com/api/qt/stock/get";
const EASTMONEY_STOCK_KLINE_URL = "https://push2his.eastmoney.com/api/qt/stock/kline/get";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

function poolDataPath(pool: NonNullable<HotStocksFilter["pool"]>): string {
  if (pool === "hs300") return config.hotStocksHs300Path;
  if (pool === "csi500") return config.hotStocksCsi500Path;
  if (pool === "hot") return config.hotStocksHotPath;
  return config.hotStocksPath;
}

function poolMetaPath(pool: NonNullable<HotStocksFilter["pool"]>): string {
  if (pool === "hs300") return config.hotStocksHs300MetaPath;
  if (pool === "csi500") return config.hotStocksCsi500MetaPath;
  if (pool === "hot") return config.hotStocksHotMetaPath;
  return config.hotStocksMetaPath;
}

async function readHotStocks(pool: NonNullable<HotStocksFilter["pool"]> = "ALL"): Promise<HotStockItem[]> {
  const targetPath = poolDataPath(pool);
  try {
    const raw = await fs.readFile(targetPath, "utf-8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

async function readHotStocksHistory(): Promise<HotStockHistoryPoint[]> {
  try {
    const raw = await fs.readFile(config.hotStocksHistoryPath, "utf-8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

export async function getHotStocksMeta(pool: NonNullable<HotStocksFilter["pool"]> = "ALL"): Promise<HotStocksMeta | null> {
  const targetPath = poolMetaPath(pool);
  try {
    const raw = await fs.readFile(targetPath, "utf-8");
    const data = JSON.parse(raw) as Partial<HotStocksMeta>;
    if (!data || typeof data !== "object") return null;
    if (!data.source || !data.sourceLabel || !data.provider || !data.updatedAt) return null;
    return {
      source: data.source as HotStocksMeta["source"],
      sourceLabel: String(data.sourceLabel),
      provider: String(data.provider),
      providerUrl: String(data.providerUrl ?? ""),
      officialReference: data.officialReference ? String(data.officialReference) : undefined,
      count: Number(data.count ?? 0),
      updatedAt: String(data.updatedAt),
    };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

function applyFilters(list: HotStockItem[], filters?: HotStocksFilter): HotStockItem[] {
  if (!filters) return list;
  return list.filter((item) => {
    if (filters.market && filters.market !== "ALL" && item.market !== filters.market) return false;
    if (filters.keyword) {
      const kw = filters.keyword.trim().toLowerCase();
      if (kw && !item.symbol.toLowerCase().includes(kw) && !item.name.toLowerCase().includes(kw)) return false;
    }
    if (filters.minPrice != null && item.price < filters.minPrice) return false;
    if (filters.maxPrice != null && item.price > filters.maxPrice) return false;
    if (filters.minTurnover != null && item.turnover < filters.minTurnover) return false;
    if (filters.maxTurnover != null && item.turnover > filters.maxTurnover) return false;
    if (filters.minVolume != null && item.volume < filters.minVolume) return false;
    if (filters.maxVolume != null && item.volume > filters.maxVolume) return false;
    if (filters.changeMode === "up" && item.changePercent < 0) return false;
    if (filters.changeMode === "down" && item.changePercent >= 0) return false;
    return true;
  });
}

function isExactSymbolKeyword(keyword?: string): string | null {
  const normalized = keyword?.trim();
  if (!normalized) return null;
  return /^\d{6}$/.test(normalized) ? normalized : null;
}

function secIdFromSymbol(symbol: string): string | null {
  if (/^(60|68)\d{4}$/.test(symbol)) return `1.${symbol}`;
  if (/^(00|30|92)\d{4}$/.test(symbol)) return `0.${symbol}`;
  return null;
}

function marketFromSymbol(symbol: string): "SH" | "SZ" | "BJ" {
  if (/^(60|68)\d{4}$/.test(symbol)) return "SH";
  if (/^92\d{4}$/.test(symbol)) return "BJ";
  return "SZ";
}

async function fetchExactStock(symbol: string): Promise<HotStockItem | null> {
  const secid = secIdFromSymbol(symbol);
  if (!secid) return null;
  try {
    type StockGetData = {
      f43?: number;
      f57?: string;
      f58?: string;
      f170?: number;
      f47?: number;
      f48?: number;
    };
    const { data: res } = await axios.get<{ data?: StockGetData }>(EASTMONEY_STOCK_GET_URL, {
      params: {
        secid,
        fields: "f43,f57,f58,f170,f47,f48",
      },
      headers: { "User-Agent": UA, Referer: "https://quote.eastmoney.com/" },
      timeout: 10000,
    });

    const d = res?.data;
    if (!d?.f57 || !d.f58) return null;
    const price = Number(d.f43) / 100;
    const changePercent = Number(d.f170) / 100;
    const volume = Number(d.f47);
    const turnover = Number(d.f48);
    if (!Number.isFinite(price) || price <= 0) return null;

    return {
      symbol: String(d.f57).trim(),
      name: String(d.f58).trim(),
      market: marketFromSymbol(String(d.f57).trim()),
      price,
      changePercent: Number.isFinite(changePercent) ? changePercent : 0,
      turnover: Number.isFinite(turnover) ? turnover : 0,
      volume: Number.isFinite(volume) ? volume : 0,
      timestamp: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function getHotStocks(sortBy: SortBy = "turnover", filters?: HotStocksFilter): Promise<HotStockItem[]> {
  const pool = filters?.pool ?? "ALL";
  const rawList = await readHotStocks(pool);
  const list = applyFilters(rawList, filters);
  const sorted = [...list].sort((a, b) => {
    if (sortBy === "turnover") return (b.turnover ?? 0) - (a.turnover ?? 0);
    if (sortBy === "changePercent") return (b.changePercent ?? 0) - (a.changePercent ?? 0);
    if (sortBy === "volume") return (b.volume ?? 0) - (a.volume ?? 0);
    return 0;
  });

  const exact = isExactSymbolKeyword(filters?.keyword);
  if (exact && !sorted.some((i) => i.symbol === exact)) {
    const remote = await fetchExactStock(exact);
    if (remote) {
      const matched = applyFilters([remote], filters).length > 0;
      if (matched) sorted.unshift(remote);
    }
  }

  return sorted;
}

export async function getHotStockDetail(symbol: string, userId: string = DEFAULT_USER_ID): Promise<HotStockDetail> {
  const normalized = symbol.trim();
  const [stocks, history, watches, notifications] = await Promise.all([
    readHotStocks(),
    readHotStocksHistory(),
    getWatches(userId),
    getNotifications(userId),
  ]);

  let latest = stocks.find((i) => i.symbol === normalized) ?? null;
  if (!latest) {
    latest = await fetchExactStock(normalized);
  }

  const watchItem = watches.find((w) => w.targetType === "stock" && w.targetSymbol === normalized);
  const stockNotifications = notifications
    .filter((n) => n.targetType === "stock" && n.targetSymbol === normalized)
    .slice(0, 20);

  const stockHistory = history
    .filter((h) => h.symbol === normalized)
    .sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1))
    .slice(-48);

  return {
    latest,
    history: stockHistory,
    watch: {
      watching: !!watchItem,
      groupName: watchItem?.groupName,
    },
    notifications: stockNotifications,
  };
}

function rangeToLimit(range: "1m" | "3m" | "6m" | "1y"): number {
  if (range === "1m") return 30;
  if (range === "3m") return 90;
  if (range === "6m") return 180;
  return 365;
}

function parseKlineRow(symbol: string, row: string): StockHistoryBar | null {
  const parts = row.split(",");
  if (parts.length < 7) return null;
  const date = String(parts[0] ?? "").trim();
  const open = Number(parts[1] ?? 0);
  const close = Number(parts[2] ?? 0);
  const high = Number(parts[3] ?? 0);
  const low = Number(parts[4] ?? 0);
  const volume = Number(parts[5] ?? 0);
  const turnover = Number(parts[6] ?? 0);
  if (!date || !Number.isFinite(close) || close <= 0) return null;
  const changePercent = Number.isFinite(open) && open > 0 ? ((close - open) / open) * 100 : 0;
  return {
    symbol,
    date,
    open: Number.isFinite(open) ? open : close,
    close,
    high: Number.isFinite(high) ? high : close,
    low: Number.isFinite(low) ? low : close,
    volume: Number.isFinite(volume) ? volume : 0,
    turnover: Number.isFinite(turnover) ? turnover : 0,
    changePercent,
  };
}

export async function getStockHistory(
  symbol: string,
  range: "1m" | "3m" | "6m" | "1y" = "6m"
): Promise<StockHistoryBar[]> {
  const normalized = symbol.trim();
  const secid = secIdFromSymbol(normalized);
  if (!secid) return [];

  try {
    const { data: res } = await axios.get<{ data?: { klines?: string[] } }>(EASTMONEY_STOCK_KLINE_URL, {
      params: {
        secid,
        klt: 101,
        fqt: 1,
        lmt: rangeToLimit(range),
        end: "20500101",
        fields1: "f1,f2,f3,f4,f5,f6",
        fields2: "f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61",
      },
      headers: { "User-Agent": UA, Referer: "https://quote.eastmoney.com/" },
      timeout: 15000,
    });

    const rows = res?.data?.klines ?? [];
    return rows
      .map((row) => parseKlineRow(normalized, row))
      .filter((item): item is StockHistoryBar => !!item)
      .sort((a, b) => (a.date < b.date ? -1 : 1));
  } catch {
    const fallback = (await readHotStocksHistory())
      .filter((p) => p.symbol === normalized)
      .map<StockHistoryBar>((p) => ({
        symbol: normalized,
        date: p.timestamp.slice(0, 10),
        open: p.price,
        close: p.price,
        high: p.price,
        low: p.price,
        volume: p.volume,
        turnover: p.turnover,
        changePercent: p.changePercent,
      }));
    return fallback.sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-rangeToLimit(range));
  }
}
