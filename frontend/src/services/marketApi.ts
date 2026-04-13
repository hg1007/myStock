import { requestJson } from "./httpClient";

export interface IndexQuote {
  symbol: string;
  name: string;
  market: "CN" | "US";
  price: number;
  changePercent: number;
}

export interface CommodityQuote {
  symbol: string;
  name: string;
  price: number;
  unit: string;
  changePercent: number;
}

export interface FxQuote {
  pair: string;
  rate: number;
}

export interface MarketOverviewSnapshot {
  takenAt: string;
  indices: {
    cn: IndexQuote[];
    us: IndexQuote[];
  };
  commodities: {
    gold: CommodityQuote | null;
    silver: CommodityQuote | null;
    oil: CommodityQuote | null;
  };
  fx: {
    usdCny: FxQuote | null;
  };
  breadth?: {
    market: "A";
    total: number;
    up: number;
    down: number;
    flat: number;
    source: "sina-node" | "eastmoney-clist" | "multi-source" | "unavailable";
    fetched?: number;
    providers?: Array<{
      source: "sina-node" | "eastmoney-clist";
      total: number;
      up: number;
      down: number;
      flat: number;
      fetched: number;
    }>;
    updatedAt: string;
  } | null;
}

export interface AshareBreadth {
  market: "A";
  total: number;
  up: number;
  down: number;
  flat: number;
  source: "sina-node" | "eastmoney-clist" | "multi-source" | "unavailable";
  fetched?: number;
  providers?: Array<{
    source: "sina-node" | "eastmoney-clist";
    total: number;
    up: number;
    down: number;
    flat: number;
    fetched: number;
  }>;
  updatedAt: string;
}

export async function fetchMarketOverview(): Promise<MarketOverviewSnapshot> {
  const body = await requestJson<{ data: MarketOverviewSnapshot }>("/api/market-overview");
  return body.data as MarketOverviewSnapshot;
}

export async function fetchAshareBreadth(): Promise<AshareBreadth> {
  const body = await requestJson<{ data: AshareBreadth }>("/api/market-overview/breadth");
  return body.data;
}
