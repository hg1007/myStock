import { describe, it, expect, beforeAll, afterAll } from "vitest";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { watchRoutes } from "../../src/api/routes/watch";

describe("Watch API", () => {
  const fastify = Fastify({ logger: false });

  beforeAll(async () => {
    await fastify.register(cors, { origin: true });
    await fastify.register(watchRoutes);
  });

  afterAll(async () => {
    await fastify.close();
  });

  it("GET /api/watch returns 200 and array", async () => {
    const res = await fastify.inject({ method: "GET", url: "/api/watch" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { data: unknown[] };
    expect(Array.isArray(body.data)).toBe(true);
  });

  it("POST /api/watch adds watch and returns 201", async () => {
    const res = await fastify.inject({
      method: "POST",
      url: "/api/watch",
      payload: { targetSymbol: "301TEST", targetType: "ipo", enableIpoRemind: true },
    });
    expect(res.statusCode).toBe(201);
    const item = res.json() as { targetSymbol: string; targetType: string };
    expect(item.targetSymbol).toBe("301TEST");
    expect(item.targetType).toBe("ipo");
  });

  it("GET /api/notifications returns 200 and array", async () => {
    const res = await fastify.inject({ method: "GET", url: "/api/notifications" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { data: unknown[] };
    expect(Array.isArray(body.data)).toBe(true);
  });

  it("GET /api/watch/groups returns 200 and array", async () => {
    const res = await fastify.inject({ method: "GET", url: "/api/watch/groups" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { data: unknown[] };
    expect(Array.isArray(body.data)).toBe(true);
  });

  it("POST /api/watch/groups creates group", async () => {
    const res = await fastify.inject({
      method: "POST",
      url: "/api/watch/groups",
      payload: { name: "短线观察" },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { name: string };
    expect(body.name).toBe("短线观察");
  });

  it("PATCH /api/watch/group moves watch to group", async () => {
    await fastify.inject({
      method: "POST",
      url: "/api/watch",
      payload: { targetSymbol: "600000", targetType: "stock" },
    });
    await fastify.inject({
      method: "POST",
      url: "/api/watch/groups",
      payload: { name: "价值投资" },
    });
    const res = await fastify.inject({
      method: "PATCH",
      url: "/api/watch/group",
      payload: { targetSymbol: "600000", targetType: "stock", groupName: "价值投资" },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { groupName: string };
    expect(body.groupName).toBe("价值投资");
  });

  it("POST /api/watch without body returns 400", async () => {
    const res = await fastify.inject({
      method: "POST",
      url: "/api/watch",
      payload: {},
    });
    expect(res.statusCode).toBe(400);
  });

  it("DELETE /api/watch without query returns 400", async () => {
    const res = await fastify.inject({ method: "DELETE", url: "/api/watch" });
    expect(res.statusCode).toBe(400);
  });
});
