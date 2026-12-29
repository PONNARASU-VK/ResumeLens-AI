import { readFile, readdir } from "node:fs/promises"
import { connect, transaction } from "../src/db.mjs"
const dir = new URL("../migrations/", import.meta.url)
const db = connect(process.env.MIGRATION_DATABASE_URL || undefined)
try {
  await transaction(db, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(8216922)")
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations(name text primary key,applied_at timestamptz default now())",
    )
    for (const name of (await readdir(dir)).filter((n) => /^\d+_.*\.sql$/.test(n)).sort()) {
      if ((await client.query("SELECT name FROM schema_migrations WHERE name=$1", [name])).rowCount)
        continue
      await client.query(await readFile(new URL(name, dir), "utf8"))
      await client.query("INSERT INTO schema_migrations(name) VALUES($1)", [name])
      console.log("Applied", name)
    }
  })
  console.log("Database up to date")
} finally {
  await db.end()
}
