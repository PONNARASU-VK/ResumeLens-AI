// Start npm run dev in a second terminal first. This smoke test is local only.
import { test } from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { file, pdf } from "./documents.mjs"
import { pass } from "./sample.mjs"
test("Vite proxy remains usable after a damaged PDF and accepts a short valid one", async () => {
  const origin = "http://localhost:5173"
  const headers = { Origin: origin }
  async function call(path, method = "GET", body) {
    const form = body instanceof FormData
    const res = await fetch(origin + "/api" + path, {
      method,
      headers: { ...headers, ...(body && !form ? { "Content-Type": "application/json" } : {}) },
      body: form ? body : JSON.stringify(body),
    })
    if (res.headers.has("set-cookie")) headers.Cookie = res.headers.get("set-cookie").split(";")[0]
    const data = await res.json()
    if (data.csrf) headers["X-CSRF-Token"] = data.csrf
    return { data, status: res.status }
  }
  const initial = await call("/auth/session")
  assert.equal(initial.status, 200)
  assert.equal(initial.data.user, null)
  const created = await call("/auth/register", "POST", {
    name: "Synthetic smoke test",
    email: randomUUID() + "@example.test",
    password: pass,
  })
  assert.equal(created.status, 201)
  try {
    assert.equal((await call("/analyses", "POST", file("%PDF-unreadable"))).status, 422)
    assert.equal((await call("/ready")).status, 200)
    const valid = await call(
      "/analyses",
      "POST",
      file(await pdf("Projects\n- Built an application for 40 users.")),
    )
    assert.equal(valid.status, 201)
    assert.equal(valid.data.report.evidence.metrics, 1)
    assert.equal((await call("/overview")).data.total, 1)
  } finally {
    assert.equal((await call("/auth/account", "DELETE", { currentPassword: pass })).status, 200)
  }
})
