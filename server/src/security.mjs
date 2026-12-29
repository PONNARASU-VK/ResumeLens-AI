import session from "express-session"
import pgSession from "connect-pg-simple"
import { randomBytes, timingSafeEqual } from "node:crypto"
import { rateLimit } from "express-rate-limit"
import { config } from "./config.mjs"
import { fail } from "./validation.mjs"
export const random = () => randomBytes(32).toString("hex")
export const cookieName = config.prod ? "__Host-lens" : "lens"
export const limit = (max, windowMs = 60_000, byUser = false) =>
  rateLimit({
    windowMs,
    limit: max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many requests. Wait a moment before trying again." },
    ...(byUser ? { keyGenerator: (req) => req.user.id } : {}),
  })
export function security(app, pool) {
  if (!config.secret || config.secret.length < 32)
    throw Error("Set a strong SESSION_SECRET (32+ characters)")
  const Store = pgSession(session)
  app.use(
    "/api",
    limit(480),
    session({
      name: cookieName,
      secret: config.secret,
      store: new Store({
        pool,
        pruneSessionInterval: 900,
        errorLog: () => console.error("Session store unavailable"),
      }),
      resave: false,
      saveUninitialized: false,
      rolling: false,
      cookie: { secure: config.prod, httpOnly: true, sameSite: "lax", path: "/", maxAge: 8 * 3600000 },
    }),
  )
  app.use("/api", (req, res, next) => {
    if (!["GET", "HEAD"].includes(req.method)) {
      const token = req.get("X-CSRF-Token") || ""
      if (
        req.get("Origin") !== config.origin ||
        !req.session.csrf ||
        !/^([a-f0-9]{64})$/.test(token) ||
        !timingSafeEqual(Buffer.from(req.session.csrf), Buffer.from(token))
      )
        fail(403, "Session check failed. Refresh the page and try again.")
    }
    next()
  })
}
export async function current(req) {
  const { uid, version, until } = req.session
  if (!uid || !(until > Date.now())) return null
  const result = await req.app.locals.pool.query(
    "SELECT id,name,email,role FROM users WHERE id=$1 AND auth_version=$2",
    [uid, version],
  )
  return result.rows[0] || null
}
export async function requireUser(req, res, next) {
  req.user = await current(req)
  if (!req.user) fail(401, "Sign in again to continue.")
  next()
}
export async function challenge(token) {
  if (!config.turnstile) return
  if (typeof token !== "string" || !token || token.length > 2048) fail(400, "Complete the bot check.")
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret: config.turnstile, response: token }),
    signal: AbortSignal.timeout(8000),
  })
  const data = await response.json()
  if (!data.success || data.hostname !== new URL(config.origin).hostname)
    fail(400, "Bot check failed. Please try again.")
}
