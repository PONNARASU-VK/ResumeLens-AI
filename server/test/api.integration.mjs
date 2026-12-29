import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import { harness } from "./support.mjs"
import { resume, job, pass } from "./sample.mjs"
import { file, pdf, docx } from "./documents.mjs"
let env, a, b, first, second, version, application, uid
const email = "alex@example.test",
  other = "other@example.test"
before(async () => {
  env = await harness()
  a = env.agent()
  b = env.agent()
})
after(async () => await env?.close())
test("liveness, readiness, auth gate, CSRF and origin", async () => {
  await a.call("/health")
  await a.call("/ready")
  await a.call("/overview", "GET", null, 401)
  await a.init()
  await a.call("/auth/register", "POST", {}, 403, { "X-CSRF-Token": "invalid" })
  await a.call("/auth/register", "POST", {}, 403, { Origin: "https://bad.example" })
})
test("registration regenerates session, sets HttpOnly and blocks duplicates", async () => {
  const old = await a.init()
  const result = await a.register(email)
  uid = result.user.id
  assert.notEqual(old.csrf, result.csrf)
  assert.match(result.cookieHeader, /HttpOnly/)
  assert.match(result.cookieHeader, /SameSite=Lax/)
  await b.init()
  await b.call("/auth/register", "POST", { name: "Test", email, password: pass }, 409)
  await b.register(other)
  const row = (await env.db.query("SELECT password_hash FROM users WHERE id=$1", [uid])).rows[0]
  assert.match(row.password_hash, /^\$2/)
  assert.notEqual(row.password_hash, pass)
})
test("admin authorization checks the current database role", async () => {
  await a.call("/admin", "GET", null, 403)
  await env.db.query("UPDATE users SET role='admin' WHERE id=$1", [uid])
  const data = await a.call("/admin")
  assert.equal(data.users, 2)
  assert.ok(!JSON.stringify(data).includes(email))
  await env.db.query("UPDATE users SET role='user' WHERE id=$1", [uid])
})
test("new analysis stores evidence only, no resume body or email by default", async () => {
  assert.match((await a.call("/chat", "POST", { question: "why?" })).text, /Analyze/)
  first = await a.call("/analyses", "POST", { text: resume, title: "Backend", job }, 201)
  assert.equal(first.report.jobMatch.total, 6)
  assert.equal(first.version_id, null)
  assert.ok(!JSON.stringify(first).includes("alex@example.test"))
  assert.equal((await a.call("/resumes")).total, 0)
  await a.call("/analyses", "POST", { text: "" }, 400)
})
test("valid PDF under 80 characters, file name and watch messages are not used as input", async () => {
  const input = "Skills\nReact and Docker\nProjects\n- Built a dashboard for 50 users."
  const form = file(await pdf(input), "..%2Fcv.pdf")
  form.set("job", "React Docker Kubernetes")
  const r = await a.call("/analyses", "POST", form, 201)
  assert.equal(r.report.source.kind, "pdf")
  assert.equal(r.report.evidence.metrics, 1)
  assert.equal(r.report.jobMatch.matched.length, 2)
  assert.equal(
    r.report.categories.find((c) => c.key === "language").reason.split(" ")[0],
    input.split(/\s+/).length.toString(),
  )
})
test("valid DOCX numbered paragraphs retain project bullets", async () => {
  const r = await a.call(
    "/analyses",
    "POST",
    file(
      await docx(),
      "resume.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ),
    201,
  )
  assert.equal(r.report.evidence.count, 5)
  assert.equal(r.score, 100)
})
test("corrupt, scanned, encrypted, invalid MIME, fake ZIP and excessive upload fail safely", async () => {
  for (const [f, status] of [
    [file(""), 422],
    [file("junk"), 422],
    [file("%PDF-invalid"), 422],
    [file(await pdf("")), 422],
    [file(await pdf("private", true)), 422],
    [file("text", "x.html", "text/html"), 415],
    [file("text", "x.pdf", "text/plain"), 415],
    [
      file(
        "PK\x03\x04bad",
        "x.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ),
      422,
    ],
    [file(Buffer.alloc(5 * 1024 * 1024 + 1)), 413],
  ]) {
    await a.call("/analyses", "POST", f, status)
    await a.call("/ready")
  }
})
test("saved version lifecycle, SQL metacharacters and report history", async () => {
  const name = "Sample'; DROP TABLE users; --"
  second = await a.call("/analyses", "POST", { text: resume, job: "Python", save: true, name }, 201)
  const saved = (await a.call("/resumes")).items[0]
  assert.equal(saved.name, name)
  assert.equal((await a.call("/resumes?q=" + encodeURIComponent("' OR true --"))).total, 0)
  await a.call("/resumes/" + saved.id, "PATCH", { name: "Portfolio" })
  const next = await a.call(
    "/resumes/" + saved.id + "/versions",
    "POST",
    { text: resume + " New content" },
    201,
  )
  version = { ...saved, vid: next.latest.id }
  assert.equal(next.latest.version, 2)
  assert.equal(
    (await a.call("/resumes/" + saved.id + "/versions/" + next.latest.id)).body,
    resume + " New content",
  )
  const r = await a.call("/analyses", "POST", { versionId: version.vid }, 201)
  assert.equal(r.score, 100)
  assert.equal(r.report.possible, 70)
  const list = await a.call("/analyses?sort=high&filter=saved")
  assert.equal(list.total, 2)
  assert.equal(list.items[0].score, 100)
})
test("assistant switches, latest report and ownership", async () => {
  let req = { question: "Missing skills?" }
  assert.match((await a.call("/chat", "POST", req)).text, /need a job/)
  assert.match((await a.call("/chat", "POST", { ...req, analysisId: first.id })).text, /Docker/)
  assert.match((await a.call("/chat", "POST", { ...req, analysisId: second.id })).text, /Python/)
  await b.call("/chat", "POST", { ...req, analysisId: first.id }, 404)
})
test("application links, validation, update, filtering and search", async () => {
  const data = {
    title: "Engineer",
    company: "Example",
    status: "Saved",
    version_id: version.vid,
    analysis_id: second.id,
  }
  await a.call("/applications", "POST", { ...data, status: "bad" }, 400)
  await a.call("/applications", "POST", { ...data, url: "javascript:alert(1)" }, 400)
  await a.call("/applications", "POST", { ...data, deadline: "2025-02-30" }, 400)
  application = await a.call("/applications", "POST", data, 201)
  await a.call("/applications/" + application.id, "PUT", {
    ...data,
    status: "Interview",
    notes: "Round two",
  })
  assert.equal((await a.call("/applications?filter=Interview&q=example")).total, 1)
  assert.equal((await a.call("/overview")).statuses[0].status, "Interview")
})
test("other users cannot access, change or link resources", async () => {
  for (const path of [
    "/resumes/" + version.id,
    "/resumes/" + version.id + "/versions/" + version.vid,
    "/applications/" + application.id,
    "/analyses/" + first.id,
  ])
    await b.call(path, "GET", null, 404)
  await b.call("/analyses", "POST", { versionId: version.vid }, 404)
  await b.call("/resumes/" + version.id, "PATCH", { name: "other" }, 404)
  await b.call("/applications", "POST", application, 404)
  await b.call("/applications/" + application.id, "PUT", application, 404)
  await b.call("/analyses/" + first.id, "DELETE", null, 404)
  assert.equal((await b.call("/overview")).total, 0)
})
test("deleting linked records preserves unrelated records", async () => {
  await a.call("/resumes/" + version.id, "DELETE")
  await a.call("/analyses/" + second.id, "DELETE")
  await a.call("/chat", "POST", { analysisId: second.id, question: "score" }, 404)
  const row = await a.call("/applications/" + application.id)
  assert.equal(row.version_id, null)
  assert.equal(row.analysis_id, null)
  await a.call("/applications/" + application.id, "DELETE")
})
test("logout, failed login and successful sign-in", async () => {
  await a.call("/auth/logout", "POST")
  await a.call("/overview", "GET", null, 401)
  await a.init()
  await a.call("/auth/login", "POST", { email, password: "incorrecttestpassword" }, 400)
  await a.call("/auth/login", "POST", { email, password: pass })
})
test("password change invalidates all active sessions", async () => {
  const alt = env.agent()
  await alt.init()
  await alt.call("/auth/login", "POST", { email, password: pass })
  await alt.call("/auth/change-password", "POST", { currentPassword: pass, password: pass + "a" })
  await a.call("/overview", "GET", null, 401)
  await alt.call("/overview", "GET", null, 401)
})
test("recovery, expired and invalid tokens, digest storage and single use", async () => {
  await a.init()
  await a.call("/auth/forgot-password", "POST", { email })
  const old = env.mail.get(email)
  const row = (await env.db.query("SELECT * FROM reset_tokens")).rows[0]
  assert.notEqual(row.digest, old)
  await env.db.query("UPDATE reset_tokens SET expires_at=now()-interval '1 minute'")
  await a.call("/auth/reset-password", "POST", { token: old, password: pass }, 400)
  await a.call("/auth/reset-password", "POST", { token: "invalid", password: pass }, 400)
  await a.call("/auth/forgot-password", "POST", { email })
  const token = env.mail.get(email)
  await a.call("/auth/reset-password", "POST", { token, password: pass })
  await a.init()
  await a.call("/auth/reset-password", "POST", { token, password: pass }, 400)
  await a.call("/auth/login", "POST", { email, password: pass })
})
test("account deletion cascades", async () => {
  await a.call("/auth/account", "DELETE", { currentPassword: pass })
  for (const table of ["analyses", "resumes", "reset_tokens", "job_applications", "resume_versions"])
    assert.equal((await env.db.query("SELECT * FROM " + table + " WHERE user_id=$1", [uid])).rowCount, 0)
  await a.call("/overview", "GET", null, 401)
})
test("expiry and brute force limits", async () => {
  await env.db.query("UPDATE session SET expire=now()-interval '1 minute'")
  await b.call("/overview", "GET", null, 401)
  const fresh = env.agent("127.0.0.2")
  await fresh.init()
  for (let i = 0; i < 15; i++) await fresh.call("/auth/login", "POST", {}, 400)
  await fresh.call("/auth/login", "POST", {}, 429)
})
test("pagination, literal search, job filters and page bounds", async () => {
  const client = env.agent("127.0.0.3")
  await client.register("pagination@example.test")
  for (let i = 0; i < 11; i++) {
    await client.call(
      "/applications",
      "POST",
      {
        title: "Developer",
        company: "Company " + String(i).padStart(2, "0"),
        status: i === 0 ? "Offer" : "Applied",
      },
      201,
    )
    await client.call("/analyses", "POST", { text: resume, title: "Role " + i }, 201)
  }
  assert.equal((await client.call("/applications?page=2&sort=company")).items[0].company, "Company 10")
  assert.equal((await client.call("/applications?filter=Offer")).total, 1)
  assert.equal((await client.call("/analyses?page=2")).items.length, 1)
  assert.equal((await client.call("/analyses?q=Role%2010")).total, 1)
  await client.call("/applications?page=-1", "GET", null, 400)
  await client.call("/auth/account", "DELETE", { currentPassword: pass })
})
