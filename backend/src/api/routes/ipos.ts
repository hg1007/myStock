import { FastifyInstance, FastifyPluginOptions } from "fastify";
import { getIpoCalendar, getIpos, IpoStatus } from "../../services/iposService";

export async function iposRoutes(fastify: FastifyInstance, _opts: FastifyPluginOptions) {
  fastify.get<{ Querystring: { status?: string } }>("/api/ipos", async (request, reply) => {
    const statusParam = request.query.status;
    const valid: IpoStatus[] = ["upcoming", "open", "closed"];
    const status = statusParam && valid.includes(statusParam as IpoStatus) ? (statusParam as IpoStatus) : undefined;
    const list = await getIpos(status);
    return reply.send({ data: list });
  });

  fastify.get<{ Querystring: { month?: string } }>("/api/ipos/calendar", async (request, reply) => {
    const month = request.query?.month;
    if (month && !/^\d{4}-\d{2}$/.test(month)) {
      return reply.status(400).send({ error: "month must be YYYY-MM" });
    }
    const days = await getIpoCalendar(month);
    return reply.send({ month: month ?? new Date().toISOString().slice(0, 7), days });
  });
}
