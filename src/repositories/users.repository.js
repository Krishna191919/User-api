import { conflict } from "../utils/http-error.js";
import { fromUserRow, toUserRow } from "../db/mappers.js";

// Two parallel registers can both pass the service's findByEmail check;
// Postgres rejects the second INSERT with unique_violation (23505).
function rethrowUnique(err) {
  if (err?.code === "23505") throw conflict("Email is already registered");
  throw err;
}

export class UsersRepository {
  /** @param {import('pg').Pool} pool */
  constructor(pool) {
    this.pool = pool;
  }

  async create(data) {
    const r = toUserRow(data);
    try {
      const { rows } = await this.pool.query(
        `INSERT INTO users (
           first_name, last_name, email, phone, date_of_birth, address,
           role, password_hash, github_id, avatar
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING *`,
        [
          r.first_name,
          r.last_name,
          r.email,
          r.phone,
          r.date_of_birth,
          r.address,
          r.role,
          r.password_hash,
          r.github_id,
          r.avatar,
        ],
      );
      return fromUserRow(rows[0]);
    } catch (err) {
      rethrowUnique(err);
    }
  }

  async findById(id) {
    const { rows } = await this.pool.query(
      "SELECT * FROM users WHERE id = $1",
      [id],
    );
    return fromUserRow(rows[0]);
  }

  async findByEmail(email) {
    const { rows } = await this.pool.query(
      "SELECT * FROM users WHERE lower(email) = lower($1)",
      [email],
    );
    return fromUserRow(rows[0]);
  }

  async findByGithubId(githubId) {
    const { rows } = await this.pool.query(
      "SELECT * FROM users WHERE github_id = $1",
      [githubId],
    );
    return fromUserRow(rows[0]);
  }

  async findAll() {
    const { rows } = await this.pool.query(
      "SELECT * FROM users ORDER BY last_name ASC, first_name ASC",
    );
    return rows.map(fromUserRow);
  }

  async update(id, changes) {
    const current = await this.findById(id);
    if (!current) return null;

    const r = toUserRow({ ...current, ...changes, id });
    try {
      const { rows } = await this.pool.query(
        `UPDATE users SET
           first_name = $2,
           last_name = $3,
           email = $4,
           phone = $5,
           date_of_birth = $6,
           address = $7,
           role = $8,
           password_hash = $9,
           github_id = $10,
           avatar = $11,
           updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [
          id,
          r.first_name,
          r.last_name,
          r.email,
          r.phone,
          r.date_of_birth,
          r.address,
          r.role,
          r.password_hash,
          r.github_id,
          r.avatar,
        ],
      );
      return fromUserRow(rows[0]);
    } catch (err) {
      rethrowUnique(err);
    }
  }

  async delete(id) {
    await this.pool.query("DELETE FROM users WHERE id = $1", [id]);
  }
}
