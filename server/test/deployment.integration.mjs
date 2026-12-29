import { test } from "node:test"
import assert from "node:assert/strict"
import { config } from "../src/config.mjs"
import { harness } from "./support.mjs"

test("proxy, secure cookies, challenge and recovery delivery with local test doubles", async () => {
  const env = await harness()
  const original = globalThis.fetch
  try {
    config.prod = true
    config.turnstile = "dummy"
    const { createApp } = await import("../src/app.mjs")
    const { once } = await import("node:events")
    config.proxy = 1
    config.brevo = "test-key"
    config.sender = "mail@example.test"
    const server = createApp(env.db).listen(0, "127.0.0.1")
    await once(server, "listening")
    try {
      const base = "http://127.0.0.1:" + server.address().port + "/api/"
      config.origin = "https://app.example.test"
      assert.equal((await original(base + "auth/session")).status, 400)
      const headers = {
        "X-Forwarded-Proto": "https",
        Origin: config.origin,
        "Content-Type": "application/json",
      }
      const start = await original(base + "auth/session", { headers })
      const cookie = start.headers.get("set-cookie")
      assert.match(cookie, /Secure/)
      assert.match(cookie, /HttpOnly/)
      headers.Cookie = cookie.split(";")[0]
      headers["X-CSRF-Token"] = (await start.json()).csrf
      let sent = false
      globalThis.fetch = async (url, { body }) => {
        if (url.includes("turnstile"))
          return Response.json({
            success: body.get("response") === "accepted",
            hostname: "app.example.test",
          })
        assert.equal(url, "https://api.brevo.com/v3/smtp/email")
        assert.match(
          JSON.parse(body).textContent,
          /https:\/\/app.example.test\/reset-password#[0-9a-f]{64}/,
        )
        sent = true
        return Response.json({ ok: true })
      }
      const post = (path, data) =>
        original(base + "auth/" + path, { method: "POST", body: JSON.stringify(data), headers })
      const credentials = { email: "demo@example.test", password: "example-test-938!", name: "Sample" }
      assert.equal((await post("register", { ...credentials, turnstile: "bad" })).status, 400)
      const response = await post("register", { ...credentials, turnstile: "accepted" })
      assert.equal(response.status, 201)
      headers.Cookie = response.headers.get("set-cookie").split(";")[0]
      headers["X-CSRF-Token"] = (await response.json()).csrf
      assert.equal((await post("forgot-password", { email: credentials.email })).status, 200)
      assert.equal(sent, true)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  } finally {
    globalThis.fetch = original
    await env.close()
  }
})
