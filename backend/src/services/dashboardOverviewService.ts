import fs from "fs/promises";
import { config } from "../utils/config";
import { runDashboardOverviewCrawler, type DashboardOverviewSnapshot } from "../crawlers/dashboardOverviewCrawler";

async function readSnapshot(): Promise<DashboardOverviewSnapshot | null> {
  try {
    const raw = await fs.readFile(config.dashboardOverviewPath, "utf-8");
    return JSON.parse(raw) as DashboardOverviewSnapshot;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

export async function getDashboardOverview(): Promise<DashboardOverviewSnapshot | null> {
  const snapshot = await readSnapshot();
  if (snapshot) return snapshot;
  try {
    return await runDashboardOverviewCrawler();
  } catch {
    return null;
  }
}

