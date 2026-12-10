import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // Auto-discover all test files — no manual list to maintain
    include: ["tests/**/*.test.js"],
    // Test-only values. config/env.js refuses to start without a JWT_SECRET.
    env: {
      NODE_ENV: "test",
      JWT_SECRET: "test-secret-that-is-at-least-32-characters-long",
      TEST_DATABASE_URL:
        "postgres://users:users@127.0.0.1:5432/users_api_test",
    },
  },
});
