// Integration tests against REAL PostgreSQL (Docker required).
// The suite skips itself when the database is unreachable, so `npm test`
// stays green on machines without Docker — unit tests never need a DB.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { createContainer } from "../../src/container.js";
import { createPool } from "../../src/db/pool.js";
import { UsersRepository } from "../../src/repositories/users.repository.js";
import { resetTestDb } from "../setup/postgres.js";
import { fakeHash, fakeVerify, SITA, registerAs } from "../helpers.js";

// Probe once at collection time so describe.skipIf can decide.
let reachable = false;
try {
  const probe = createPool(process.env.TEST_DATABASE_URL);
  await probe.query("SELECT 1");
  await probe.end();
  reachable = true;
} catch {
  reachable = false;
}

let pool;

beforeAll(async () => {
  if (reachable) pool = await resetTestDb();
});

afterAll(async () => {
  await pool?.end();
});

describe.skipIf(!reachable)("users in PostgreSQL", () => {
  it("stores a registered user durably (survives a new connection pool)", async () => {
    const container = createContainer({
      pool,
      hashPassword: fakeHash,
      verifyPassword: fakeVerify,
    });
    const app = createApp(container);
    await registerAs(app, SITA);

    // A brand-new pool = "API restarted": the row must still be there.
    const fresh = createPool(process.env.TEST_DATABASE_URL);
    try {
      const { rows } = await fresh.query(
        "SELECT email, role FROM users WHERE lower(email) = lower($1)",
        [SITA.email],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].role).toBe("customer");
    } finally {
      await fresh.end();
    }
  });

  it("maps a duplicate-email race (unique_violation 23505) to 409 conflict", async () => {
    const repo = new UsersRepository(pool);
    const data = {
      firstName: "Race",
      lastName: "Condition",
      email: "race@example.com",
      passwordHash: "fake:x",
      role: "customer",
    };
    await repo.create(data);

    // Bypasses the service's findByEmail check — only the DB constraint catches this.
    await expect(repo.create({ ...data, firstName: "Other" })).rejects.toMatchObject({
      status: 409,
    });

    const { rows } = await pool.query(
      "SELECT count(*)::int AS n FROM users WHERE lower(email) = 'race@example.com'",
    );
    expect(rows[0].n).toBe(1);
  });

  it("rejects a role outside the CHECK constraint", async () => {
    const repo = new UsersRepository(pool);
    await expect(
      repo.create({
        firstName: "Bad",
        lastName: "Role",
        email: "badrole@example.com",
        role: "wizard",
        passwordHash: "fake:x",
      }),
    ).rejects.toMatchObject({ code: "23514" });
  });
});
