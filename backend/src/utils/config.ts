import path from "path";

const dataDir = path.join(process.cwd(), "data");

function readPositiveInt(key: string, fallback: number): number {
  const raw = process.env[key];
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export const config = {
  port: Number(process.env.PORT) || 3000,
  dataDir,
  hotStocksPath: path.join(dataDir, "hot-stocks.json"),
  hotStocksMetaPath: path.join(dataDir, "hot-stocks-meta.json"),
  hotStocksHistoryPath: path.join(dataDir, "hot-stocks-history.json"),
  hotStocksHs300Path: path.join(dataDir, "hot-stocks-hs300.json"),
  hotStocksCsi500Path: path.join(dataDir, "hot-stocks-csi500.json"),
  hotStocksHotPath: path.join(dataDir, "hot-stocks-hot.json"),
  hotStocksHs300MetaPath: path.join(dataDir, "hot-stocks-hs300-meta.json"),
  hotStocksCsi500MetaPath: path.join(dataDir, "hot-stocks-csi500-meta.json"),
  hotStocksHotMetaPath: path.join(dataDir, "hot-stocks-hot-meta.json"),
  iposPath: path.join(dataDir, "ipos.json"),
  watchListPath: path.join(dataDir, "watch-list.json"),
  watchGroupsPath: path.join(dataDir, "watch-groups.json"),
  notificationsPath: path.join(dataDir, "notifications.json"),
  marketOverviewPath: path.join(dataDir, "market-overview.json"),
  dashboardOverviewPath: path.join(dataDir, "dashboard-overview.json"),
  commodityHistoryPath: path.join(dataDir, "commodity-history.json"),
  crawlerHealthPath: path.join(dataDir, "crawler-health.json"),
  hs300MinCount: readPositiveInt("HS300_MIN_COUNT", 260),
  csi500MinCount: readPositiveInt("CSI500_MIN_COUNT", 400),
  hotMinCount: readPositiveInt("HOT_MIN_COUNT", 80),
};

export const DEFAULT_USER_ID = "default";
