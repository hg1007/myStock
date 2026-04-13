import { FastifyInstance, FastifyPluginOptions } from "fastify";
import { getDashboardOverview } from "../../services/dashboardOverviewService";
import { runDashboardOverviewCrawler } from "../../crawlers/dashboardOverviewCrawler";
import type { HotStocksCrawlMode } from "../../crawlers/hotStocksCrawler";

export async function dashboardOverviewRoutes(fastify: FastifyInstance, _opts: FastifyPluginOptions) {
  fastify.get("/api/dashboard-overview", async (_request, reply) => {
    const snapshot = await getDashboardOverview();
    if (!snapshot) {
      return reply.status(404).send({ error: "no snapshot" });
    }
    return reply.send({ data: snapshot });
  });

  fastify.post<{ Body: { hotStocksMode?: HotStocksCrawlMode } }>("/api/dashboard-overview/crawl", async (request, reply) => {
    try {
      const requestMode = request.body?.hotStocksMode;
      const mode: HotStocksCrawlMode =
        requestMode === "hs300" || requestMode === "hot" || requestMode === "csi500" ? requestMode : "csi500";

      const snapshot = await runDashboardOverviewCrawler(mode);
      return reply.send({
        ok: true,
        message: "看板总览抓取完成",
        mode,
        data: snapshot,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "unknown error";
      return reply.status(500).send({
        ok: false,
        error: `看板总览抓取失败: ${message}`,
      });
    }
  });
}
