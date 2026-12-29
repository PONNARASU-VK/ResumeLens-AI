import express from "express"
import helmet from "helmet"
import { fileURLToPath } from "node:url"
import { config } from "./config.mjs"
import { security, requireUser } from "./security.mjs"
import { auth } from "./routes/auth.mjs"
import { analyses } from "./routes/analyses.mjs"
import { applications } from "./routes/applications.mjs"
import { dashboard } from "./routes/dashboard.mjs"
import { resumes } from "./routes/resumes.mjs"
import { errors } from "./errors.mjs"

export function createApp(pool, { mailer, serveClient = false } = {}) {
  const app = express()
  Object.assign(app.locals, { pool, errors: 0 })
  app.set("trust proxy", config.proxy)
  app.disable("x-powered-by")
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "script-src": ["'self'", "https://challenges.cloudflare.com"],
          "frame-src": ["https://challenges.cloudflare.com"],
          "upgrade-insecure-requests": config.prod ? [] : null,
        },
      },
      strictTransportSecurity: config.prod ? undefined : false,
    }),
  )
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "private, no-store")
    if (config.prod && !req.secure && !["/health", "/ready"].includes(req.path))
      return res.status(400).json({ error: "HTTPS is required." })
    next()
  })
  app.get("/api/health", (req, res) => res.json({ ok: true }))
  app.get("/api/ready", async (req, res) => {
    try {
      await pool.query("SELECT id FROM users LIMIT 0")
      res.json({ ok: true })
    } catch {
      res.status(503).json({ ok: false, error: "Database unavailable." })
    }
  })
  security(app, pool)
  app.use("/api", express.json({ limit: "350kb" }), (req, res, next) => {
    req.body ??= {}
    next()
  })
  app.use("/api/auth", auth(pool, mailer))
  app.use("/api", requireUser, analyses(pool), dashboard(pool))
  app.use("/api/resumes", resumes(pool))
  app.use("/api/applications", applications(pool))
  app.use("/api", (req, res) => res.status(404).json({ error: "Route unavailable." }))
  if (serveClient) {
    const dist = fileURLToPath(new URL("../../client/dist/", import.meta.url))
    app.use("/assets", express.static(dist + "assets", { maxAge: "1y", immutable: true }))
    app.use(express.static(dist))
    app.get("/{*path}", (req, res) => res.sendFile(dist + "index.html"))
  }
  app.use(errors)
  return app
}
