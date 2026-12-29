import { test } from "node:test"
import assert from "node:assert/strict"
import { analyze, measurable } from "../src/analyzer.mjs"
import { resume, job } from "./sample.mjs"
const points = (r, key) => r.categories.find((c) => c.key === key).points
test("strong fresher resume, exact 80% and 40% thresholds", () => {
  const r = analyze(resume)
  assert.equal(r.evidence.count, 5)
  assert.equal(r.evidence.actionRatio, 0.8)
  assert.equal(r.evidence.metricRatio, 0.4)
  assert.equal(points(r, "content"), 30)
  assert.equal(points(r, "sections"), 10)
  assert.equal(r.score, 100)
})
test("weak resume with missing sections and zero bullets", () => {
  const r = analyze("A student who enjoys programming.")
  assert.equal(points(r, "content"), 0)
  assert.equal(points(r, "sections"), 0)
  assert.equal(r.evidence.actionRatio, 0)
  assert.ok(r.score < 40)
})
test("no description rescales 56/70 to 80 and ignores target title", () => {
  const r = analyze(
    resume.split("Education")[0] +
      "\nProjects\n- Built a tool for teachers.\n- Developed a web page using React.\n- Maintained the repository for our team.\n- Managed our project documentation.\n- Created an issue tracker using React.",
    "",
    "Docker",
  )
  assert.equal(r.possible, 70)
  assert.equal(points(r, "job"), null)
  assert.equal(r.score, Math.round((r.earned / 70) * 100))
  const example = analyze("Projects\n- Built a managment system for 40 users.")
  assert.equal(example.possible, 70)
  assert.equal(example.earned, 56)
  assert.equal(example.score, 80)
})
test("case insensitive aliases and repeated skills count only once", () => {
  const r = analyze(resume + " Node.JS React react NodeJs", job + " Nodejs NODE.JS postgres")
  assert.equal(r.jobMatch.total, 6)
  assert.equal(r.jobMatch.matched.length, 3)
  assert.equal(points(r, "job"), 15)
  assert.equal(r.possible, 100)
  assert.equal(r.jobMatch.missing[0].priority, "preferred")
})
test("Java is distinct from JavaScript, SQL from PostgreSQL, and Node.js from JS", () => {
  assert.deepEqual(analyze("JavaScript PostgreSQL", "Java SQL").jobMatch.matched, [])
  assert.equal(analyze("Node.js", "JS").jobMatch.matched.length, 0)
})
test("unrecognized description discloses the limitation", () => {
  const r = analyze(resume, "We seek a great candidate who enjoys working here.")
  assert.equal(r.jobMatch.provided, true)
  assert.equal(r.possible, 70)
  assert.match(r.categories[0].reason, /No recognizable/)
})
test("linear below thresholds and duplicates don't increase bullet count", () => {
  const r = analyze(
    "Projects\n- Implemented 15 database tables.\n- Helped team with research.\n- Assisted with product design.\n- Worked on the website.\n- Assisted with product design.",
  )
  assert.equal(r.evidence.count, 4)
  assert.equal(r.evidence.actionPoints, (15 * 0.25) / 0.8)
  assert.equal(r.evidence.metricPoints, (15 * 0.25) / 0.4)
})
test("wrapped bullets and unrelated lists", () => {
  const r = analyze(
    "Personal projects\n• Reduced loading time\nby 30%.\n• Completed 58 automated tests.\nCertifications\n- Earned 50 certificates.\nLanguages\n- Tamil and Hindi",
  )
  assert.equal(r.evidence.count, 2)
  assert.equal(r.evidence.metrics, 2)
})
test("numbers require achievement context", () => {
  for (const line of [
    "Built a tool in 2024",
    "Managed work from 2021–2024",
    "Tested +1 202 555 0188",
    "Updated React v2.3.0",
    "Deployed at 654321",
    "Built report 77",
    "Implemented version 12",
    "Joined on 12/10/2021",
  ])
    assert.equal(measurable(line), false, line)
  for (const line of [
    "Reduced loading time by 30%.",
    "Implemented 15 database tables.",
    "Completed 58 automated tests.",
    "Supported 50 concurrent users.",
    "Developed a roadmap containing 250 coding problems.",
  ])
    assert.equal(measurable(line), true, line)
})
test("dates and postal codes are not telephone numbers", () => {
  for (const text of [
    "2020-2024",
    "2020 - 2024",
    "1999-04-17",
    "Postal 560020",
    "2020.03.22",
    "Call 123",
  ])
    assert.equal(points(analyze(text), "contact"), 0)
  for (const text of ["+91 98765 43210", "+44 7911 123456", "Phone: 2125550101", "(202) 555-0172"])
    assert.equal(points(analyze(text), "contact"), 2)
})
test("empty text rejected, no NaN and scores bounded", () => {
  assert.throws(() => analyze("  "))
  for (const doc of ["---", "A", "!!!!", "React ".repeat(5000), resume]) {
    for (const jd of ["", job, "React React"]) {
      const r = analyze(doc, jd)
      assert.ok(r.score >= 0 && r.score <= 100)
      assert.ok(r.categories.every((c) => c.points === null || (c.points >= 0 && c.lost >= 0)))
    }
  }
})
test("rule-based language and formatting disclose uncertainty", () => {
  const r = analyze("Experiance with the the company\n-------")
  assert.deepEqual(r.typos, ["experiance"])
  assert.ok(points(r, "language") < 4)
  assert.equal(points(r, "format"), 16)
  assert.match(r.categories[2].limit, /unverified/)
})

test("unusual headings, required versus preferred, Unicode and bad email", () => {
  const text =
    "Résumé of Zoë\nzoe@company..test\nCore competencies: React JS, CSS\nAcademic background\nUniversity\nSelected projects\n● Built a dashboard for 50 users."
  const r = analyze(text, "Must have:\nReact.js, Java\nPreferred:\nAWS and CI / CD")
  assert.equal(points(r, "sections"), 10)
  assert.equal(points(r, "contact"), 0)
  assert.equal(r.jobMatch.matched[0].priority, "required")
  assert.deepEqual(
    r.jobMatch.missing.map((t) => t.priority),
    ["required", "preferred", "preferred"],
  )
})
