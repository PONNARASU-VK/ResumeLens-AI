import { fileURLToPath } from "node:url"
import { existsSync } from "node:fs"
const file = fileURLToPath(new URL("../.env", import.meta.url))
if (existsSync(file)) process.loadEnvFile(file)
const env = process.env
const prod = env.NODE_ENV === "production"
function bounded(name, value, max) {
  const n = Number(env[name] ?? value)
  if (!Number.isInteger(n) || n < (name === "TRUST_PROXY_HOPS" ? 0 : 1) || n > max)
    throw Error("Invalid " + name)
  return n
}
const origin = env.APP_ORIGIN || "http://localhost:5173"
if (
  new URL(origin).origin !== origin ||
  !/^https?:\/\//.test(origin) ||
  (prod && !origin.startsWith("https://"))
)
  throw Error("Set APP_ORIGIN to the exact frontend origin")
export const config = {
  prod,
  origin,
  port: bounded("PORT", 4000, 65535),
  proxy: bounded("TRUST_PROXY_HOPS", 0, 5),
  pool: bounded("DB_POOL_SIZE", 8, 50),
  workers: bounded("EXTRACTION_WORKERS", 1, 4),
  db: env.DATABASE_URL,
  secret: env.SESSION_SECRET,
  brevo: env.BREVO_API_KEY,
  sender: env.BREVO_SENDER_EMAIL,
  senderName: env.BREVO_SENDER_NAME || "ResumeLens AI",
  turnstile: env.TURNSTILE_SECRET_KEY,
}
