import { createApp } from "./app.js";
import { config } from "./config/env.js";
import { createPool } from "./db/pool.js";
import { migrate } from "./db/migrate.js";
import { createContainer } from "./container.js";
import { bootstrapAdmin } from "./auth/data/bootstrap-admin.js";

// Fail fast at boot (not in env.js: tests import that file without a DB).
if (!config.databaseUrl)
  throw new Error("DATABASE_URL must be set (see .env)");

const container = createContainer({ pool: createPool() });
await migrate(container.pool);
await bootstrapAdmin(container.usersService, config.admin);
const app = createApp(container);

const server = app.listen(config.port, config.host, () => {
  console.log(
    `👤 Users API on http://${config.host}:${config.port} (${config.env}, pid ${process.pid})`,
  );
  if (!container.githubClient.isConfigured)
    console.log(
      "ℹ️  GitHub login disabled (GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET not set)",
    );
});

function shutdown(signal) {
  console.log(`${signal} received — shutting down`);
  server.close(() => process.exit(0));
  server.closeIdleConnections();
  container.pool?.end().catch(() => {});
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
