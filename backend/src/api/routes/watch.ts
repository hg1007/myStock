import { FastifyInstance, FastifyPluginOptions } from "fastify";
import { getWatches, addWatch, removeWatch, updateWatchGroup } from "../../services/watchService";
import { getNotifications } from "../../services/notificationService";
import { createWatchGroup, getWatchGroups, hasWatchGroup } from "../../services/watchGroupService";
import { DEFAULT_USER_ID } from "../../utils/config";

export async function watchRoutes(fastify: FastifyInstance, _opts: FastifyPluginOptions) {
  const userId = DEFAULT_USER_ID;

  fastify.get<{ Querystring: { group?: string } }>("/api/watch", async (request, reply) => {
    const list = await getWatches(userId);
    const group = request.query?.group?.trim();
    if (group) {
      return reply.send({ data: list.filter((i) => i.groupName === group) });
    }
    return reply.send({ data: list });
  });

  fastify.post<{
    Body: { targetSymbol: string; targetType: "stock" | "ipo"; enableIpoRemind?: boolean; groupName?: string };
  }>("/api/watch", async (request, reply) => {
    const { targetSymbol, targetType, enableIpoRemind, groupName } = request.body ?? {};
    if (!targetSymbol || !targetType) {
      return reply.status(400).send({ error: "targetSymbol and targetType required" });
    }
    if (targetType !== "stock" && targetType !== "ipo") {
      return reply.status(400).send({ error: "targetType must be stock or ipo" });
    }
    if (groupName?.trim()) {
      await createWatchGroup(userId, groupName.trim());
    }
    const item = await addWatch(userId, targetSymbol, targetType, { enableIpoRemind, groupName });
    return reply.status(201).send(item);
  });

  fastify.patch<{
    Body: { targetSymbol: string; targetType: "stock" | "ipo"; groupName: string };
  }>("/api/watch/group", async (request, reply) => {
    const { targetSymbol, targetType, groupName } = request.body ?? {};
    if (!targetSymbol || !targetType || !groupName?.trim()) {
      return reply.status(400).send({ error: "targetSymbol, targetType and groupName required" });
    }
    if (targetType !== "stock" && targetType !== "ipo") {
      return reply.status(400).send({ error: "targetType must be stock or ipo" });
    }
    const exists = await hasWatchGroup(userId, groupName.trim());
    if (!exists) {
      return reply.status(404).send({ error: "group not found" });
    }
    const updated = await updateWatchGroup(userId, targetSymbol, targetType, groupName.trim());
    if (!updated) {
      return reply.status(404).send({ error: "watch not found" });
    }
    return reply.send(updated);
  });

  fastify.delete<{ Querystring: { symbol?: string; targetType?: string } }>(
    "/api/watch",
    async (request, reply) => {
      const { symbol, targetType } = request.query ?? {};
      if (!symbol || !targetType) {
        return reply.status(400).send({ error: "symbol and targetType query required" });
      }
      if (targetType !== "stock" && targetType !== "ipo") {
        return reply.status(400).send({ error: "targetType must be stock or ipo" });
      }
      const removed = await removeWatch(userId, symbol, targetType as "stock" | "ipo");
      return reply.send({ removed });
    }
  );

  fastify.get("/api/watch/groups", async (_request, reply) => {
    const [groups, watches] = await Promise.all([getWatchGroups(userId), getWatches(userId)]);
    const counts = new Map<string, number>();
    for (const w of watches) {
      counts.set(w.groupName ?? "", (counts.get(w.groupName ?? "") ?? 0) + 1);
    }
    return reply.send({
      data: groups.map((g) => ({
        name: g.name,
        count: counts.get(g.name) ?? 0,
        createdAt: g.createdAt,
      })),
    });
  });

  fastify.post<{ Body: { name: string } }>("/api/watch/groups", async (request, reply) => {
    const name = request.body?.name?.trim();
    if (!name) {
      return reply.status(400).send({ error: "name required" });
    }
    const group = await createWatchGroup(userId, name);
    return reply.status(201).send(group);
  });

  fastify.get("/api/notifications", async (_request, reply) => {
    const list = await getNotifications(userId);
    return reply.send({ data: list });
  });
}
