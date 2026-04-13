import { requestJson, trackedFetch } from "./httpClient";

export interface DashboardOverviewSnapshot {
  takenAt: string;
  cards: {
    hotTurnover: number;
    marketUp: number;
    marketDown: number;
    marketFlat: number;
    marketTotal: number;
    openIpoCount: number;
    unreadCount: number;
    avgChangePercent: number;
  };
}

export async function fetchDashboardOverview(): Promise<DashboardOverviewSnapshot> {
  const body = await requestJson<{ data: DashboardOverviewSnapshot }>("/api/dashboard-overview");
  return body.data;
}

export async function crawlDashboardOverview(
  hotStocksMode: "hs300" | "csi500" | "hot" = "csi500"
): Promise<{ ok: boolean; message?: string; error?: string }> {
  const res = await trackedFetch("/api/dashboard-overview/crawl", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hotStocksMode }),
  }, {
    trackGlobalLoading: false,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: data.error ?? "看板总览抓取失败" };
  return { ok: true, message: data.message ?? "看板总览抓取完成" };
}
