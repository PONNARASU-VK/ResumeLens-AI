const lessons = {
  Docker: "Build a container image for a small app and run it locally.",
  "CI/CD": "Create a workflow that runs tests on every push.",
  "Prisma ORM": "Model related tables and practice a schema migration.",
  PostgreSQL: "Design two related tables, join them and inspect a query plan.",
  SQL: "Practice joins, filtering and aggregation on a small dataset.",
  React: "Build a searchable list using state and controlled inputs.",
  "Node.js": "Write a small API endpoint with input validation.",
  Python: "Process a CSV and check the output with unit tests.",
  AWS: "Study identity permissions and storage using the AWS free training material.",
  Excel: "Summarize sample sales records in a pivot table.",
  Figma: "Prototype a short signup flow and test it with a peer.",
  Kubernetes: "Run a local cluster and practice a rolling update.",
  JavaScript: "Practice array transformations, promises and error handling.",
  TypeScript: "Add explicit types to a small JavaScript module.",
}
const format = (n) => Number(n.toFixed(2))
function intentFor(q, previous) {
  if (
    [
      "missing",
      "matched",
      "learn",
      "breakdown",
      "language",
      "format",
      "contact",
      "content",
      "sections",
      "strengths",
      "improve",
    ].includes(previous) &&
    /\b(what else|tell me more|why|how|examples?|more|explain|and then|next|how about those)\??$/.test(
      q,
    ) &&
    previous
  )
    return previous === "missing" ? "learn" : previous
  const rules = [
    ["learn", /learn|study|practice|course|upskill/],
    ["missing", /missing|lack|skill gaps?|not mentioned|absent/],
    [
      "matched",
      /match|right for|suited|skills? (?:do i have|are present)|suitab|fit (?:this|for)|qualified/,
    ],
    ["breakdown", /breakdown|calculat|explain.*score|scor(?:e|ing) formula/],
    ["strengths", /strength|well|strong|good about|positive/],
    ["language", /spell|gramma|typo|language/],
    ["format", /readab|pars|format|layout|column|table/],
    ["content", /measur|quantif|numbers|metric|achievement|project|bullets?|action verb|experience/],
    ["contact", /contact|email|phone/],
    ["sections", /missing sections|complete|education/],
    [
      "improve",
      /improv|low|deduct|los[et]|lost|points?|weak|section|reach|increase|better|boost|recommend|priority|suggest|advice|score|fix/,
    ],
  ]
  return rules.find(([, test]) => test.test(q))?.[0] || "unknown"
}
export function answer(r, question, previous = "") {
  if (!r)
    return {
      intent: "none",
      text: "Analyze a resume first. Then I can explain its score and suggest specific changes.",
    }
  const q = question.toLowerCase().trim()
  const intent = /missing sections|sections? (?:are )?missing/.test(q)
    ? "sections"
    : intentFor(q, previous)
  const { categories, jobMatch: j, evidence: e } = r
  const cat = (key) => categories.find((c) => c.key === key)
  const explain = (c) =>
    `${c.name} — ${format(c.points)}/${c.max} (${format(c.lost)} lost). ${c.reason} ${c.advice.join(" ")}`
  let text
  if (["missing", "learn", "matched"].includes(intent)) {
    if (!j.total)
      text = j.provided
        ? "I couldn’t identify requirements in this description. Try including a specific list of tools or qualifications."
        : "I need a job description to identify job-specific matches or gaps. Add one and analyze again."
    else if (intent === "matched")
      text = `You match ${j.matched.length} of ${j.total} terms (${format(j.percent)}%). ${j.matched.map((t) => t.name).join(", ") || "No terms matched."} A keyword match cannot predict selection.`
    else if (!j.missing.length)
      text =
        "All recognized job terms appear in this resume. I don’t see a specific skill gap to suggest."
    else {
      const missing = [...j.missing].sort(
        (a, b) => Number(b.priority === "required") - Number(a.priority === "required"),
      )
      text =
        `Not found in your resume — ${missing.map((t) => t.name + " (" + t.priority + ")").join(", ")}.\n\n` +
        missing
          .filter((t) => lessons[t.name])
          .slice(0, 4)
          .map((t) => t.name + " — " + lessons[t.name])
          .join("\n")
      if (intent === "learn" && !missing.some((t) => lessons[t.name]))
        text +=
          "Check the first gap against the actual role requirements. For a practical skill, try a small project and document what you did."
      text += "\nOnly add qualifications or skills you can demonstrate."
    }
  } else if (intent === "breakdown") {
    text =
      `${format(r.earned)} / ${r.possible} × 100 rounds to ${r.score}.\n` +
      categories
        .map(
          (c) => c.name + " — " + (c.points == null ? "not evaluated" : format(c.points) + "/" + c.max),
        )
        .join("\n")
  } else if (intent === "strengths")
    text = r.strengths.length
      ? "You earned full points for " + r.strengths.join(", ") + "."
      : "No category earned full points. " +
        explain(
          categories
            .filter((c) => c.points != null)
            .sort((a, b) => b.points / b.max - a.points / a.max)[0],
        )
  else if (intent === "improve") {
    const target = Number(q.match(/\b(?:[1-9]\d|100)\b/)?.[0])
    text =
      `Your score is ${r.score}/100. ` +
      (target > r.score
        ? `The gap to ${target} is ${target - r.score} displayed points. Changes need to be rescored.\n`
        : "")
    text += r.priorities.length
      ? "Focus first on these deductions.\n\n" +
        r.priorities
          .slice(0, 3)
          .map((k) => explain(cat(k)))
          .join("\n\n")
      : "There are no measured deductions. Check each claim against your actual work."
  } else if (cat(intent)) {
    const c = cat(intent)
    text = explain(c) + " " + c.limit
    if (intent === "content")
      text += `\nAction verbs earned ${format(e.actionPoints)}/15 (80% target). Results earned ${format(e.metricPoints)}/15 (40% target). Describe the action, tool and verified outcome of each project.`
  } else
    text =
      "I can explain this report, its skill matches and ways to improve. Try “Why did I lose points?” or “Which skills are missing?”"
  return { text, intent }
}
