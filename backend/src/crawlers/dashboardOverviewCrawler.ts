import fs from "fs/promises";
import path from "path";
import { runHotStocksCrawler } from "./hotStocksCrawler";
import { runIposCrawler } from "./iposCrawler";
import { runMarketOverviewCrawler } from "./marketOverviewCrawler";
import type { HotStocksCrawlMode } from "./hotStocksCrawler";
import { getHotStocks } from "../services/hotStocksService";
import { getIpos } from "../services/iposService";
import { getAshareBreadth } from "../services/marketOverviewService";
import { getNotifications } from "../services/notificationService";
import { config } from "../utils/config";

export interface DashboardOverviewCards {
  hotTurnover: number;
  marketUp: number;
  marketDown: number;
  marketFlat: number;
  marketTotal: number;
  openIpoCount: number;
  unreadCount: number;
  avgChangePercent: number;
}

export interface DashboardOverviewSnapshot {
  takenAt: string;
  cards: DashboardOverviewCards;
}

export async function runDashboardOverviewCrawler(mode: HotStocksCrawlMode = "csi500"): Promise<DashboardOverviewSnapshot> {
  // Refresh upstream sources first, then assemble the 7 KPI cards from persisted data.
  await Promise.all([runHotStocksCrawler(mode), runIposCrawler(), runMarketOverviewCrawler()]);

  let previousSnapshot: DashboardOverviewSnapshot | null = null;
  try {
    const raw = await fs.readFile(config.dashboardOverviewPath, "utf-8");
    previousSnapshot = JSON.parse(raw) as DashboardOverviewSnapshot;
  } catch {
    previousSnapshot = null;
  }

  const [hotList, ipos, breadth, notifications] = await Promise.all([
    getHotStocks("turnover"),
    getIpos(),
    getAshareBreadth(),
    getNotifications(),
  ]);

  const hotTop = hotList.slice(0, 20);
  const hotTurnover = hotTop.reduce((sum, row) => sum + (Number.isFinite(row.turnover) ? row.turnover : 0), 0);
  const avgChangePercent =
    hotTop.length > 0
      ? hotTop.reduce((sum, row) => sum + (Number.isFinite(row.changePercent) ? row.changePercent : 0), 0) / hotTop.length
      : 0;
  const openIpoCount = ipos.filter((i) => i.status === "open").length;
  const unreadCount = notifications.filter((n) => !n.read).length;
  const previousCards = previousSnapshot?.cards;
  const usePreviousBreadth =
    breadth.source === "unavailable" && !!previousCards && (previousCards.marketTotal ?? 0) > 0;

  const snapshot: DashboardOverviewSnapshot = {
    takenAt: new Date().toISOString(),
    cards: {
      hotTurnover,
      marketUp: usePreviousBreadth ? previousCards!.marketUp : breadth.up ?? 0,
      marketDown: usePreviousBreadth ? previousCards!.marketDown : breadth.down ?? 0,
      marketFlat: usePreviousBreadth ? previousCards!.marketFlat : breadth.flat ?? 0,
      marketTotal: usePreviousBreadth ? previousCards!.marketTotal : breadth.total ?? 0,
      openIpoCount,
      unreadCount,
      avgChangePercent,
    },
  };

  await fs.mkdir(path.dirname(config.dashboardOverviewPath), { recursive: true });
  await fs.writeFile(config.dashboardOverviewPath, JSON.stringify(snapshot, null, 2), "utf-8");
  return snapshot;
}
