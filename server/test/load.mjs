import { harness } from "./support.mjs"
import { pass, job, resume } from "./sample.mjs"
import { file, pdf, docx } from "./documents.mjs"
import bcrypt from "bcrypt"
import { performance } from "node:perf_hooks"
import { availableParallelism } from "node:os"

const env = await harness()
const clients = Array.from({ length: 50 }, (_, i) => ({
  api: env.agent("127.0.0." + (i + 1)),
  email: "user" + i + "@example.test",
  i,
}))
const samples = [],
  errors = []
function summary(list) {
  const times = list.map((x) => x.ms).sort((a, b) => a - b)
  const success = list.filter((x) => x.ok).length
  const fixed = (n) => +n.toFixed(2)
  return {
    success,
    failed: list.length - success,
    avgMs: fixed(times.reduce((a, b) => a + b, 0) / times.length),
    medianMs: fixed(
      (times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 2,
    ),
    p95Ms: fixed(times[Math.ceil(0.95 * times.length) - 1]),
  }
}
async function wave(name, fn) {
  await Promise.all(
    clients.map(async (c) => {
      const t = performance.now()
      let ok = true
      try {
        await fn(c)
      } catch (e) {
        ok = false
        errors.push([name, e.message])
      }
      samples.push({ name, ms: performance.now() - t, ok })
    }),
  )
}
try {
  const hash = await bcrypt.hash(pass, 12)
  await env.db.query(
    "INSERT INTO users(name,email,password_hash) SELECT 'Sample',unnest($1::text[]),$2",
    [clients.map((c) => c.email), hash],
  )
  const files = [await pdf(), await docx()]
  const initial = process.memoryUsage().rss
  const cpu = process.cpuUsage()
  const t = performance.now()
  await wave("session", (c) => c.api.init())
  await wave("login", (c) => c.api.call("/auth/login", "POST", { email: c.email, password: pass }))
  await wave("dashboard", (c) => c.api.call("/overview"))
  await wave("analysis", async (c) => {
    const data =
      c.i < 4
        ? c.i % 2
          ? file(
              files[1],
              "cv.docx",
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
          : file(files[0])
        : { text: resume }
    const inputs = { job, title: "Engineer", save: "true", name: "Resume " + c.i }
    if (data instanceof FormData) for (const [k, v] of Object.entries(inputs)) data.set(k, v)
    else Object.assign(data, inputs)
    c.report = await c.api.call("/analyses", "POST", data, 201)
  })
  await wave("chat", (c) =>
    c.api.call("/chat", "POST", { question: "How can I improve my score?", analysisId: c.report.id }),
  )
  await wave("application", (c) =>
    c.api.call(
      "/applications",
      "POST",
      {
        title: "Engineer",
        company: "Example",
        status: "Applied",
        version_id: c.report.version_id,
        analysis_id: c.report.id,
      },
      201,
    ),
  )
  await wave("history", (c) => c.api.call("/analyses?sort=high"))
  await wave("jobs", (c) => c.api.call("/applications?filter=Applied"))
  await wave("refresh", (c) => c.api.call("/overview"))
  await wave("logout", (c) => c.api.call("/auth/logout", "POST"))
  const used = process.cpuUsage(cpu)
  console.log(
    JSON.stringify(
      {
        node: process.version,
        cpus: availableParallelism(),
        durationSeconds: (performance.now() - t) / 1000,
        initialRSSMiB: initial / 1048576,
        peakRSSMiB: process.resourceUsage().maxRSS / 1024,
        cpuSeconds: (used.user + used.system) / 1e6,
        ...summary(samples),
        waves: Object.fromEntries(
          [...new Set(samples.map((x) => x.name))].map((name) => [
            name,
            summary(samples.filter((x) => x.name === name)),
          ]),
        ),
        errors: errors.slice(0, 3),
      },
      null,
      2,
    ),
  )
  if (errors.length) process.exitCode = 1
} finally {
  await env.close()
}
