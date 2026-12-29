import { once } from "node:events"
import { randomBytes } from "node:crypto"
import { readFile } from "node:fs/promises"
import { request } from "node:http"
import assert from "node:assert/strict"
import pg from "pg"
import { createApp } from "../src/app.mjs"
import { config } from "../src/config.mjs"
import { pass } from "./sample.mjs"

export async function harness() {
  const url = process.env.TEST_DATABASE_URL || config.db
  if (config.prod || !url || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname))
    throw Error("Tests require a local development database")
  const schema = "lens_test_" + randomBytes(8).toString("hex")
  const db = new pg.Pool({
    connectionString: url,
    options: "-c search_path=" + schema,
    max: config.pool,
  })
  await db.query("CREATE SCHEMA " + schema)
  const search = await db.query("SELECT current_schema()")
  assert.equal(search.rows[0].current_schema, schema)
  await db.query(await readFile(new URL("../migrations/001_core.sql", import.meta.url), "utf8"))
  config.turnstile = ""
  config.secret = randomBytes(48).toString("hex")
  const mail = new Map()
  const server = createApp(db, {
    serveClient: true,
    mailer: async (to, token) => {
      mail.set(to, token)
    },
  }).listen(0, "127.0.0.1")
  await once(server, "listening")
  const port = server.address().port
  const origin = (config.origin = "http://127.0.0.1:" + port)
  async function close() {
    await new Promise((resolve) => server.close(resolve))
    await db.query("DROP SCHEMA " + schema + " CASCADE")
    await db.end()
  }
  function agent(ip = "127.0.0.1") {
    let cookie = "",
      csrf = ""
    async function call(path, method = "GET", data, status = 200, headers = {}) {
      const multipart = data instanceof FormData
      const req = new Request(origin + "/api" + path, {
        method,
        body: data == null ? undefined : multipart ? data : JSON.stringify(data),
      })
      const body = data ? Buffer.from(await req.arrayBuffer()) : undefined
      const response = await new Promise((resolve, reject) => {
        const r = request(
          req.url,
          {
            method,
            localAddress: ip,
            headers: {
              Origin: origin,
              Cookie: cookie,
              "X-CSRF-Token": csrf,
              ...(body
                ? {
                    "Content-Type": multipart ? req.headers.get("content-type") : "application/json",
                    "Content-Length": body.length,
                  }
                : {}),
              ...headers,
            },
          },
          (res) => {
            let text = ""
            res.setEncoding("utf8")
            res.on("data", (s) => (text += s))
            res.on("error", reject)
            res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, text }))
          },
        )
        r.on("error", reject)
        r.end(body)
      })
      const raw = response.headers["set-cookie"]?.[0]
      if (raw) cookie = raw.split(";")[0]
      const obj = JSON.parse(response.text)
      if (obj.csrf) csrf = obj.csrf
      assert.equal(
        response.status,
        status,
        method + " " + path + " got " + response.status + " " + (obj.error || ""),
      )
      return { ...obj, cookieHeader: raw }
    }
    return {
      call,
      init: () => call("/auth/session"),
      register: async (email) => {
        await call("/auth/session")
        return call("/auth/register", "POST", { name: "Sample User", password: pass, email }, 201)
      },
    }
  }
  return { agent, db, close, mail, origin }
}
