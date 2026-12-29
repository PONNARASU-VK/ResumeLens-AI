import { connect } from "./db.mjs"
import { config } from "./config.mjs"
import { createApp } from "./app.mjs"
const pool = connect()
const server = createApp(pool, { serveClient: process.env.SERVE_CLIENT === "true" }).listen(
  config.port,
  "0.0.0.0",
  () => console.log("ResumeLens listening on port", config.port),
)
server.requestTimeout = 30000
server.headersTimeout = 15000
server.setTimeout(45000)
function shutdown() {
  const deadline = setTimeout(() => process.exit(1), 30000)
  deadline.unref()
  server.close(async () => {
    await pool.end()
    clearTimeout(deadline)
  })
}
process.once("SIGINT", shutdown)
process.once("SIGTERM", shutdown)
