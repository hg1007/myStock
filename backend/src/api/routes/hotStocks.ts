import { FastifyInstance, FastifyPluginOptions } from "fastify";
import {
  getHotStockDetail,
  getHotStocks,
  getHotStocksMeta,
  getStockHistory,
  type HotStocksFilter,
  SortBy,
} from "../../services/hotStocksService";
import { DEFAULT_USER_ID } from "../../utils/config";

function parseNumber(value?: string): number | undefined {
  if (value == null || value === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

export async function hotStocksRoutes(fastify: FastifyInstance, _opts: FastifyPluginOptions) {
  fastify.get<{
    Querystring: {
      sortBy?: string;
      keyword?: string;
      market?: string;
      pool?: string;
      minPrice?: string;
      maxPrice?: string;
      minTurnover?: string;
      maxTurnover?: string;
      minVolume?: string;
      maxVolume?: string;
      changeMode?: string;
    };
  }>("/api/hot-stocks", async (request, reply) => {
    const sortBy = (request.query.sortBy as SortBy) || "turnover";
    const valid: SortBy[] = ["turnover", "changePercent", "volume"];
    const order = valid.includes(sortBy) ? sortBy : "turnover";

    const filter: HotStocksFilter = {
      keyword: request.query.keyword,
      market:
        request.query.market === "SH" || request.query.market === "SZ" || request.query.market === "BJ"
          ? request.query.market
          : request.query.market === "ALL"
            ? "ALL"
            : undefined,
      pool:
        request.query.pool === "hs300" || request.query.pool === "csi500" || request.query.pool === "hot"
          ? request.query.pool
          : request.query.pool === "ALL"
            ? "ALL"
            : undefined,
      minPrice: parseNumber(request.query.minPrice),
      maxPrice: parseNumber(request.query.maxPrice),
      minTurnover: parseNumber(request.query.minTurnover),
      maxTurnover: parseNumber(request.query.maxTurnover),
      minVolume: parseNumber(request.query.minVolume),
      maxVolume: parseNumber(request.query.maxVolume),
      changeMode:
        request.query.changeMode === "up" || request.query.changeMode === "down" || request.query.changeMode === "all"
          ? request.query.changeMode
          : undefined,
    };

    const [list, meta] = await Promise.all([getHotStocks(order, filter), getHotStocksMeta(filter.pool ?? "ALL")]);
    return reply.send({ data: list, updatedAt: list[0]?.timestamp ?? null, meta });
  });

  fastify.get<{ Querystring: { pool?: string } }>("/api/hot-stocks/meta", async (request, reply) => {
    const pool =
      request.query.pool === "hs300" || request.query.pool === "csi500" || request.query.pool === "hot"
        ? request.query.pool
        : "ALL";
    const meta = await getHotStocksMeta(pool);
    return reply.send({ meta });
  });

  fastify.get<{ Params: { symbol: string } }>("/api/stocks/:symbol/detail", async (request, reply) => {
    const symbol = request.params.symbol?.trim();
    if (!symbol) {
      return reply.status(400).send({ error: "symbol required" });
    }
    const detail = await getHotStockDetail(symbol, DEFAULT_USER_ID);
    if (!detail.latest) {
      return reply.status(404).send({ error: "stock not found" });
    }
    return reply.send(detail);
  });

  fastify.get<{
    Params: { symbol: string };
    Querystring: { range?: string };
  }>("/api/stocks/:symbol/history", async (request, reply) => {
    const symbol = request.params.symbol?.trim();
    if (!symbol) {
      return reply.status(400).send({ error: "symbol required" });
    }
    const range =
      request.query.range === "1m" || request.query.range === "3m" || request.query.range === "6m" || request.query.range === "1y"
        ? request.query.range
        : "6m";
    const data = await getStockHistory(symbol, range);
    return reply.send({ symbol, range, data });
  });
}
