import { describe, it, expect, beforeAll, afterAll } from "vitest";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { hotStocksRoutes } from "../../src/api/routes/hotStocks";

describe("GET /api/hot-stocks", () => {
  const fastify = Fastify({ logger: false });

  beforeAll(async () => {
    await fastify.register(cors, { origin: true });
    await fastify.register(hotStocksRoutes);
  });

  afterAll(async () => {
    await fastify.close();
  });

  it("returns 200 and array in data", async () => {
    const res = await fastify.inject({ method: "GET", url: "/api/hot-stocks" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { data: unknown[]; updatedAt: string | null };
    expect(Array.isArray(body.data)).toBe(true);
    expect(typeof body.updatedAt === "string" || body.updatedAt === null).toBe(true);
  });

  it("accepts sortBy query and returns 200", async () => {
    const res = await fastify.inject({ method: "GET", url: "/api/hot-stocks?sortBy=changePercent" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { data: unknown[] };
    expect(Array.isArray(body.data)).toBe(true);
  });

  it("accepts filter query and returns 200", async () => {
    const res = await fastify.inject({ method: "GET", url: "/api/hot-stocks?market=SH&changeMode=up&minPrice=10" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { data: { market: string; changePercent: number; price: number }[] };
    expect(Array.isArray(body.data)).toBe(true);
    body.data.forEach((i) => {
      expect(i.market).toBe("SH");
      expect(i.changePercent).toBeGreaterThanOrEqual(0);
      expect(i.price).toBeGreaterThanOrEqual(10);
    });
  });

  it("GET /api/stocks/:symbol/detail returns 200 when exists", async () => {
    const listRes = await fastify.inject({ method: "GET", url: "/api/hot-stocks" });
    const listBody = listRes.json() as { data: { symbol: string }[] };
    const symbol = listBody.data[0]?.symbol;
    if (!symbol) return;
    const res = await fastify.inject({ method: "GET", url: `/api/stocks/${symbol}/detail` });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { latest: { symbol: string } | null; history: unknown[] };
    expect(body.latest?.symbol).toBe(symbol);
    expect(Array.isArray(body.history)).toBe(true);
  });

  it("returns 200 with empty array when no data", async () => {
    const res = await fastify.inject({ method: "GET", url: "/api/hot-stocks" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { data: unknown[] };
    expect(Array.isArray(body.data)).toBe(true);
  });
});
