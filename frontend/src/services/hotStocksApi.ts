import { requestJson } from "./httpClient";

export interface HotStockItem {
  symbol: string;
  name: string;
  market: string;
  price: number;
  changePercent: number;
  turnover: number;
  volume: number;
  timestamp?: string;
}

export interface HotStockFilter {
  keyword?: string;
  market?: "ALL" | "SH" | "SZ" | "BJ";
  pool?: "ALL" | "hs300" | "csi500" | "hot";
  changeMode?: "all" | "up" | "down";
}

export interface HotStockHistoryPoint {
  symbol: string;
  price: number;
  changePercent: number;
  turnover: number;
  volume: number;
  timestamp: string;
}

export interface StockDetailResponse {
  latest: HotStockItem | null;
  history: HotStockHistoryPoint[];
  watch: { watching: boolean; groupName?: string };
  notifications: Array<{ id: string; message: string; createdAt: string; remindKind: "1d" | "1h" }>;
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

export interface StockHistoryResponse {
  symbol: string;
  range: "1m" | "3m" | "6m" | "1y";
  data: StockHistoryBar[];
}

export interface HotStocksResponse {
  data: HotStockItem[];
  updatedAt: string | null;
  meta?: {
    source: "hs300" | "csi500" | "hot" | "fallback-hot" | "cache" | "sample";
    sourceLabel: string;
    provider: string;
    providerUrl: string;
    officialReference?: string;
    count: number;
    updatedAt: string;
  } | null;
}

function buildQuery(sortBy: "turnover" | "changePercent" | "volume", filter?: HotStockFilter): string {
  const params = new URLSearchParams();
  params.set("sortBy", sortBy);
  if (!filter) return params.toString();
  if (filter.keyword) params.set("keyword", filter.keyword);
  if (filter.market) params.set("market", filter.market);
  if (filter.pool) params.set("pool", filter.pool);
  if (filter.changeMode) params.set("changeMode", filter.changeMode);
  return params.toString();
}

export async function fetchHotStocks(
  sortBy: "turnover" | "changePercent" | "volume" = "turnover",
  filter?: HotStockFilter
): Promise<HotStocksResponse> {
  return requestJson<HotStocksResponse>(`/api/hot-stocks?${buildQuery(sortBy, filter)}`);
}

export async function fetchStockDetail(symbol: string): Promise<StockDetailResponse> {
  return requestJson<StockDetailResponse>(`/api/stocks/${encodeURIComponent(symbol)}/detail`);
}

export async function fetchStockHistory(
  symbol: string,
  range: "1m" | "3m" | "6m" | "1y" = "6m"
): Promise<StockHistoryResponse> {
  const qs = new URLSearchParams({ range }).toString();
  return requestJson<StockHistoryResponse>(`/api/stocks/${encodeURIComponent(symbol)}/history?${qs}`);
}
