import express from "express";
import path from "node:path";
import {
  collectDefaultMetrics,
  Counter,
  Histogram,
  Registry,
} from "@prometheus-io/client";
import { log } from "./logger.js";
import authRoutes from "./routes/auth.js";
import vaultRoutes from "./routes/vault.js";

// Instrumenta as requisições e disponibiliza métricas Prometheus em /metrics.
const app = express();
const metrics = new Registry();

// Inclui métricas padrão do processo Node.js, como CPU e memória.
collectDefaultMetrics({ register: metrics });

const httpRequests = new Counter({
  name: "http_requests_total",
  help: "Total number of completed HTTP requests.",
  labelNames: ["method", "route", "status_code"],
  registers: [metrics],
});
const httpRequestDuration = new Histogram({
  name: "http_request_duration_seconds",
  help: "Duration of completed HTTP requests in seconds.",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [metrics],
});

app.use((req, res, next) => {
  // Não contabiliza a própria coleta para evitar distorcer o tráfego medido.
  if (req.path === "/metrics") {
    next();
    return;
  }

  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    const durationSeconds =
      Number(process.hrtime.bigint() - startedAt) / 1_000_000_000;
    // Usa padrões de rota para evitar labels com IDs ou caminhos arbitrários.
    const route = req.route
      ? `${req.baseUrl}${req.route.path}`
      : req.path.startsWith("/api/")
        ? "unmatched"
        : "static";
    const labels = {
      method: req.method,
      route,
      status_code: String(res.statusCode),
    };

    httpRequests.inc(labels);
    httpRequestDuration.observe(labels, durationSeconds);
    log(
      res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
      "HTTP request completed",
      {
        ...labels,
        duration_ms: Number((durationSeconds * 1000).toFixed(3)),
      },
    );
  });
  next();
});
app.use(express.json());

app.get("/metrics", async (_req, res) => {
  res.set("Content-Type", metrics.contentType);
  res.end(await metrics.metrics());
});
app.use("/api/auth", authRoutes);
app.use("/api/senhas", vaultRoutes);
app.use(express.static(path.join(process.cwd(), "src"))); // serve o front

export default app;