import { describe, it, expect, beforeAll, afterAll } from "vitest";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { iposRoutes } from "../../src/api/routes/ipos";

describe("GET /api/ipos", () => {
  const fastify = Fastify({ logger: false });

  beforeAll(async () => {
    await fastify.register(cors, { origin: true });
    await fastify.register(iposRoutes);
  });

  afterAll(async () => {
    await fastify.close();
  });

  it("returns 200 and array in data", async () => {
    const res = await fastify.inject({ method: "GET", url: "/api/ipos" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { data: unknown[] };
    expect(Array.isArray(body.data)).toBe(true);
  });

  it("accepts status=upcoming and returns 200", async () => {
    const res = await fastify.inject({ method: "GET", url: "/api/ipos?status=upcoming" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { data: { status: string }[] };
    expect(Array.isArray(body.data)).toBe(true);
    body.data.forEach((item) => expect(item.status).toBe("upcoming"));
  });

  it("accepts status=open and returns 200", async () => {
    const res = await fastify.inject({ method: "GET", url: "/api/ipos?status=open" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { data: { status: string }[] };
    body.data.forEach((item) => expect(item.status).toBe("open"));
  });

  it("GET /api/ipos/calendar returns 200 and days array", async () => {
    const res = await fastify.inject({ method: "GET", url: "/api/ipos/calendar" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { month: string; days: unknown[] };
    expect(body.month).toMatch(/^\d{4}-\d{2}$/);
    expect(Array.isArray(body.days)).toBe(true);
  });
});
