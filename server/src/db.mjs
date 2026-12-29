import pg from "pg"
import { config } from "./config.mjs"
pg.types.setTypeParser(1082, (value) => value)
export function connect(url = config.db) {
  if (!url) throw Error("Set DATABASE_URL in server/.env")
  if (
    config.prod &&
    !["require", "verify-full"].includes(new URL(url).searchParams.get("sslmode")) &&
    !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)
  )
    throw Error("Use a TLS database URL with sslmode=verify-full")
  const pool = new pg.Pool({
    connectionString: url,
    max: config.pool,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 30000,
    query_timeout: 12000,
    application_name: "resumelens",
  })
  pool.on("error", () => console.error("Database connection interrupted"))
  return pool
}
export async function transaction(pool, fn) {
  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    const result = await fn(client)
    await client.query("COMMIT")
    return result
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}
