import { FastifyInstance, FastifyPluginOptions } from "fastify";
import { getAshareBreadth, getMarketOverview } from "../../services/marketOverviewService";

export async function marketRoutes(fastify: FastifyInstance, _opts: FastifyPluginOptions) {
  fastify.get("/api/market-overview", async (_request, reply) => {
    const snapshot = await getMarketOverview();
    if (!snapshot) {
      return reply.status(404).send({ error: "no snapshot" });
    }
    return reply.send({ data: snapshot });
  });

  fastify.get("/api/market-overview/breadth", async (_request, reply) => {
    const breadth = await getAshareBreadth();
    return reply.send({ data: breadth });
  });
}
