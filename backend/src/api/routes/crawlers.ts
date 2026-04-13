import { FastifyInstance, FastifyPluginOptions } from "fastify";
import { runHotStocksCrawler, type HotStocksCrawlMode } from "../../crawlers/hotStocksCrawler";
import { runIposCrawler } from "../../crawlers/iposCrawler";
import { runMarketOverviewCrawler } from "../../crawlers/marketOverviewCrawler";
import { getCrawlerHealth, recordCrawlerRun, type CrawlerName } from "../../services/crawlerHealthService";

interface CrawlerTask {
  name: CrawlerName;
  label: string;
  run: () => Promise<unknown>;
}

function toSeconds(ms: number) {
  return Number((ms / 1000).toFixed(2));
}

function buildSlowestModule(slowestModule: { name: CrawlerName; label: string; durationMs: number }) {
  return {
    name: slowestModule.name,
    label: slowestModule.label,
    durationMs: slowestModule.durationMs,
    durationSeconds: toSeconds(slowestModule.durationMs),
  };
}

function buildHotStocksMessage(
  mode: HotStocksCrawlMode,
  hot: { payload?: unknown } | undefined
): { message: string; warning?: string; hotStocks: { source?: string; count?: number; mode: HotStocksCrawlMode; reason?: string } } {
  const source = hot && hot.payload && typeof hot.payload === "object" ? (hot.payload as { source?: string }).source : undefined;
  const count = hot && hot.payload && typeof hot.payload === "object" ? (hot.payload as { count?: number }).count : undefined;
  const reason = hot && hot.payload && typeof hot.payload === "object" ? (hot.payload as { reason?: string }).reason : undefined;
  const sourceText =
    source === "hs300"
      ? "沪深300成分股"
      : source === "csi500"
      ? "中证500成分股"
      : source === "hot"
        ? "全市场热门池"
        : source === "fallback-hot"
          ? "全市场热门池（回退）"
          : source === "cache"
            ? "本地缓存（回退）"
          : "示例数据（兜底）";
  const modeText = mode === "hs300" ? "沪深300优先" : mode === "hot" ? "全市场热门" : "中证500优先";
  const warning =
    mode === "hs300" && source !== "hs300"
      ? reason
        ? `沪深300模式未拉取到目标数据，已自动回退（${reason}）`
        : "沪深300模式未拉取到目标数据，已自动回退"
      : mode === "csi500" && source !== "csi500"
        ? reason
          ? `中证500模式未拉取到目标数据，已自动回退（${reason}）`
          : "中证500模式未拉取到目标数据，已自动回退"
        : mode === "hot" && source !== "hot"
          ? reason
            ? `热门模式未拉取到目标数据，已自动回退（${reason}）`
            : "热门模式未拉取到目标数据，已自动回退"
          : undefined;
  const message =
    typeof count === "number"
      ? `数据抓取完成｜模式：${modeText}｜热门源：${sourceText}｜数量：${count}`
      : `数据抓取完成｜模式：${modeText}`;
  return { message, warning, hotStocks: { source, count, mode, reason } };
}

export async function crawlersRoutes(fastify: FastifyInstance, _opts: FastifyPluginOptions) {
  async function runTasks(tasks: CrawlerTask[]) {
    const results = await Promise.all(
      tasks.map(async (task) => {
        const start = Date.now();
        try {
          const payload = await task.run();
          const durationMs = Date.now() - start;
          await recordCrawlerRun(task.name, "ok", durationMs);
          return { name: task.name, label: task.label, ok: true, durationMs, payload };
        } catch (err) {
          const durationMs = Date.now() - start;
          const message = err instanceof Error ? err.message : "unknown error";
          await recordCrawlerRun(task.name, "error", durationMs, message);
          return { name: task.name, label: task.label, ok: false, durationMs, error: message };
        }
      })
    );

    const timings = results.reduce<Record<CrawlerName, number>>(
      (acc, item) => {
        acc[item.name] = item.durationMs;
        return acc;
      },
      { hotStocks: 0, ipos: 0, marketOverview: 0 }
    );
    const timingsSeconds = {
      hotStocks: toSeconds(timings.hotStocks),
      ipos: toSeconds(timings.ipos),
      marketOverview: toSeconds(timings.marketOverview),
    };
    const totalDurationMs = results.reduce((sum, item) => sum + item.durationMs, 0);
    const totalDurationSeconds = toSeconds(totalDurationMs);
    const slowestModule = results.reduce((max, item) => (item.durationMs > max.durationMs ? item : max), results[0]);
    const detailResults = results.map((item) => ({ ...item, durationSeconds: toSeconds(item.durationMs) }));
    return {
      detailResults,
      timings,
      timingsSeconds,
      totalDurationMs,
      totalDurationSeconds,
      slowestModule,
    };
  }

  fastify.post<{ Body: { hotStocksMode?: HotStocksCrawlMode } }>("/api/crawlers/run", async (request, reply) => {
    const requestMode = request.body?.hotStocksMode;
    const mode: HotStocksCrawlMode =
      requestMode === "hs300" || requestMode === "hot" || requestMode === "csi500" ? requestMode : "csi500";

    const tasks: CrawlerTask[] = [
      { name: "hotStocks", label: "热门股票", run: () => runHotStocksCrawler(mode) },
      { name: "ipos", label: "新股打新", run: runIposCrawler },
      { name: "marketOverview", label: "市场总览", run: runMarketOverviewCrawler },
    ];

    const { detailResults, timings, timingsSeconds, totalDurationMs, totalDurationSeconds, slowestModule } = await runTasks(tasks);

    const failed = detailResults.filter((i) => !i.ok);
    if (failed.length > 0) {
      return reply.status(500).send({
        ok: false,
        error: "部分抓取失败",
        details: detailResults,
        timings,
        timingsSeconds,
        totalDurationMs,
        totalDurationSeconds,
        slowestModule: buildSlowestModule(slowestModule),
      });
    }

    const hot = detailResults.find((r) => r.name === "hotStocks" && r.ok);
    const hotMessage = buildHotStocksMessage(mode, hot);

    return reply.send({
      ok: true,
      message: hotMessage.message,
      warning: hotMessage.warning,
      details: detailResults,
      timings,
      timingsSeconds,
      totalDurationMs,
      totalDurationSeconds,
      slowestModule: buildSlowestModule(slowestModule),
      hotStocks: hotMessage.hotStocks,
    });
  });

  fastify.post<{ Body: { hotStocksMode?: HotStocksCrawlMode } }>("/api/crawlers/run/hot-stocks", async (request, reply) => {
    const requestMode = request.body?.hotStocksMode;
    const mode: HotStocksCrawlMode =
      requestMode === "hs300" || requestMode === "hot" || requestMode === "csi500" ? requestMode : "csi500";
    const tasks: CrawlerTask[] = [{ name: "hotStocks", label: "热门股票", run: () => runHotStocksCrawler(mode) }];
    const { detailResults, timings, timingsSeconds, totalDurationMs, totalDurationSeconds, slowestModule } = await runTasks(tasks);
    const failed = detailResults.filter((i) => !i.ok);
    if (failed.length > 0) {
      return reply.status(500).send({
        ok: false,
        error: "热门股票抓取失败",
        details: detailResults,
        timings,
        timingsSeconds,
        totalDurationMs,
        totalDurationSeconds,
        slowestModule: buildSlowestModule(slowestModule),
      });
    }
    const hot = detailResults.find((r) => r.name === "hotStocks" && r.ok);
    const hotMessage = buildHotStocksMessage(mode, hot);
    return reply.send({
      ok: true,
      message: hotMessage.message,
      warning: hotMessage.warning,
      details: detailResults,
      timings,
      timingsSeconds,
      totalDurationMs,
      totalDurationSeconds,
      slowestModule: buildSlowestModule(slowestModule),
      hotStocks: hotMessage.hotStocks,
    });
  });

  fastify.post("/api/crawlers/run/ipos", async (_request, reply) => {
    const tasks: CrawlerTask[] = [{ name: "ipos", label: "新股打新", run: runIposCrawler }];
    const { detailResults, timings, timingsSeconds, totalDurationMs, totalDurationSeconds, slowestModule } = await runTasks(tasks);
    const failed = detailResults.filter((i) => !i.ok);
    if (failed.length > 0) {
      return reply.status(500).send({
        ok: false,
        error: "新股打新抓取失败",
        details: detailResults,
        timings,
        timingsSeconds,
        totalDurationMs,
        totalDurationSeconds,
        slowestModule: buildSlowestModule(slowestModule),
      });
    }
    return reply.send({
      ok: true,
      message: "新股打新抓取完成",
      details: detailResults,
      timings,
      timingsSeconds,
      totalDurationMs,
      totalDurationSeconds,
      slowestModule: buildSlowestModule(slowestModule),
    });
  });

  fastify.post("/api/crawlers/run/market-overview", async (_request, reply) => {
    const tasks: CrawlerTask[] = [{ name: "marketOverview", label: "市场总览", run: runMarketOverviewCrawler }];
    const { detailResults, timings, timingsSeconds, totalDurationMs, totalDurationSeconds, slowestModule } = await runTasks(tasks);
    const failed = detailResults.filter((i) => !i.ok);
    if (failed.length > 0) {
      return reply.status(500).send({
        ok: false,
        error: "市场总览抓取失败",
        details: detailResults,
        timings,
        timingsSeconds,
        totalDurationMs,
        totalDurationSeconds,
        slowestModule: buildSlowestModule(slowestModule),
      });
    }
    return reply.send({
      ok: true,
      message: "市场总览（全量）抓取完成",
      details: detailResults,
      timings,
      timingsSeconds,
      totalDurationMs,
      totalDurationSeconds,
      slowestModule: buildSlowestModule(slowestModule),
    });
  });

  fastify.get("/api/crawlers/health", async (_request, reply) => {
    const health = await getCrawlerHealth();
    return reply.send(health);
  });
}
