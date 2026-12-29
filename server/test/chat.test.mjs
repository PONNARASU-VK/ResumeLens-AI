import { test } from "node:test"
import assert from "node:assert/strict"
import { answer } from "../src/chatbot.mjs"
import { analyze } from "../src/analyzer.mjs"
import { resume, job } from "./sample.mjs"
const r = analyze(resume, job)
test("missing terms and follow-up use actual job", () => {
  const a = answer(r, "Which skills are missing?")
  assert.match(a.text, /Docker/)
  assert.doesNotMatch(a.text, /JavaScript/)
  const b = answer(r, "Tell me more", a.intent)
  assert.equal(b.intent, "learn")
  assert.match(b.text, /workflow/)
})
test("matched skills exclude missing terms", () => {
  const a = answer(r, "Is my resume suitable for this job?")
  assert.match(a.text, /Node.js/)
  assert.doesNotMatch(a.text, /Docker/)
})
test("breakdown and improvement advice use actual deductions", () => {
  assert.match(answer(r, "Explain my score breakdown").text, /15\/30/)
  assert.match(answer(r, "How can I reach 90?").text, /15 lost/)
  assert.match(answer(r, "Do I have enough measurable achievements?").text, /15\/15/)
  assert.match(answer(r, "What are my strengths?").text, /Contact information/)
})
test("no report, no job, unsupported prompts", () => {
  assert.match(answer(null, "missing skills").text, /Analyze/)
  assert.match(answer(analyze(resume), "Which skills are missing?").text, /need a job description/)
  assert.equal(answer(r, "How is the weather?").intent, "unknown")
})
test("different reports produce different advice", () => {
  const a = answer(analyze(resume, "Docker"), "skills missing?")
  const b = answer(analyze(resume, "Python"), "skills missing?")
  assert.match(a.text, /Docker/)
  assert.doesNotMatch(b.text, /Docker/)
  assert.match(b.text, /Python/)
})
