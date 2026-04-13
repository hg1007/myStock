import Fastify from "fastify";
import cors from "@fastify/cors";
import { hotStocksRoutes } from "./routes/hotStocks";
import { iposRoutes } from "./routes/ipos";
import { watchRoutes } from "./routes/watch";
import { crawlersRoutes } from "./routes/crawlers";
import { marketRoutes } from "./routes/market";
import { dashboardOverviewRoutes } from "./routes/dashboardOverview";
import { runReminderCheck } from "../services/reminderService";

const fastify = Fastify({ logger: true });

fastify.register(cors, {
  origin: true,
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
});

fastify.setErrorHandler((err, _request, reply) => {
  fastify.log.error(err);
  reply.status(err.statusCode ?? 500).send({
    error: err.message ?? "Internal Server Error",
  });
});

fastify.get("/health", async () => ({ status: "ok" }));

fastify.register(hotStocksRoutes);
fastify.register(iposRoutes);
fastify.register(watchRoutes);
fastify.register(crawlersRoutes);
fastify.register(marketRoutes);
fastify.register(dashboardOverviewRoutes);

const port = Number(process.env.PORT) || 3000;

setInterval(() => {
  runReminderCheck().catch((err) => fastify.log.error(err, "reminder check"));
}, 60 * 1000);

fastify
  .listen({ port, host: "0.0.0.0" })
  .then(() => {
    fastify.log.info(`Server listening on port ${port}`);
  })
  .catch((err) => {
    fastify.log.error(err);
    process.exit(1);
  });
