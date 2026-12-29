import { matchJob } from "./keywords.mjs"
export const VERSION = "2.2.0"
const verb =
  /^(?:accelerated|achieved|administered|analyzed|analysed|architected|authored|automated|built|collaborated|completed|conducted|configured|coordinated|created|cut|decreased|delivered|deployed|designed|developed|directed|documented|drove|eliminated|enabled|engineered|established|evaluated|expanded|fixed|generated|grew|handled|identified|implemented|improved|increased|integrated|introduced|launched|led|maintained|managed|mentored|migrated|monitored|optimized|optimised|organized|organised|owned|partnered|performed|planned|prepared|processed|produced|programmed|published|raised|reduced|refactored|released|researched|resolved|reviewed|scaled|saved|secured|shipped|simplified|solved|spearheaded|streamlined|supported|tested|trained|translated|updated|upgraded|validated|visualized|wrote|build|create|develop|design|lead|manage|maintain|support|test|implement|deliver|optimize|provide|provided)\b/i
const marker = /^(?:[•·●▪◦◆▶➢‣✔]|[-*–—]\s+|\d{1,2}[.)]\s+)\s*/
const sections = {
  skills:
    /^(?:(?:key|core|technical|professional|relevant|hard|soft|programming|computer|additional|it) )*(?:skills?(?: (?:and|&) (?:tools|technologies|abilities|competencies|expertise|interests))?|technologies|competencies|expertise|technical proficiencies|technical proficiency|tech stack|toolkit|tools and technologies|skills? summary)$/,
  education:
    /^(?:academic|educational|education)(?: (?:background|history|qualifications?|details|profile|and certifications|& training))?$|^academics$|^qualifications$/,
  experience:
    /^(?:(?:work|professional|relevant|industry|employment|practical|volunteer|internship|career|research|technical) )*(?:experiences?|history|internships?|employment|work history|experience (?:&|and) projects)$/,
  projects:
    /^(?:(?:key|technical|personal|selected|major|university|academic|relevant|software|notable|independent|side|college|recent|engineering|open source|professional) )*projects?(?: (?:experience|portfolio|highlights|work|details))?$/,
  other:
    /^(?:(?:professional|personal|technical|spoken|extra curricular) )?(?:certificates?|certifications?|languages?|references?|interests?|hobbies|summary|objective|profile|activities|courses|coursework|training|achievements|awards|publications|honors|volunteering|contact|additional information|leadership|strengths|declaration)(?: .*?)?$/,
}
function heading(line) {
  if (line.length > 65) return
  const normal = line
    .toLowerCase()
    .replace(/[#*:_–—-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  return Object.keys(sections).find((key) => sections[key].test(normal))
}
function inspect(lines) {
  const found = new Set(),
    bullets = []
  let section,
    active = false
  for (let line of lines) {
    const first = line.split(":", 1)[0]
    const key = heading(first)
    if (key) {
      section = key
      active = false
      if (line.length === first.length || !line.slice(first.length + 1).trim()) continue
      line = line.slice(first.length + 1).trim()
    }
    if (/\p{L}/u.test(line) && section) found.add(section)
    if (section !== "experience" && section !== "projects") continue
    const content = line.replace(marker, "").trim()
    if (
      marker.test(line) ||
      verb.test(content) ||
      /^(?:responsible for|worked on|helped|assisted|involved in|participated in|was |tasked with)/i.test(
        content,
      )
    ) {
      bullets.push(content)
      active = true
    } else if (
      active &&
      (/^[a-z\d(]/.test(content) || !/[.!?]$/.test(bullets.at(-1))) &&
      !/^(?:[A-Z][a-z]+ \d{4}|(?:19|20)\d{2}|tech stack|technologies|tools:)/i.test(content)
    ) {
      bullets[bullets.length - 1] += " " + content
    } else active = false
  }
  return {
    sections: [...found].filter((k) => k !== "other"),
    bullets: [
      ...new Set(
        bullets.filter(
          (b) =>
            (b.match(/\p{L}+/gu) || []).length >= 3 &&
            !/^(?:phone|email|certified|certification|language|stack|skills|technologies)\b/i.test(b),
        ),
      ),
    ],
  }
}
export function measurable(line) {
  const clean = line.replace(
    /\b(?:version\s*|v)\d+(?:\.\d+)*|\b\d+(?:\.\d+){2,}|\b(?:19|20)\d{2}\b|\b\d{1,2}[\/-]\d{1,2}(?:[\/-]\d+)?\b/gi,
    " ",
  )
  if (
    !verb.test(clean) &&
    !/\b(?:by|to|resulting|serving|reaching|saving|covering|containing|supported|processing|supporting|growth|reduction|users?|revenue|improvement|increase|decrease)\b/i.test(
      clean,
    )
  )
    return false
  return /(?:^|[^\w.+-])(?:[$€£₹]\d+(?:[.,]\d+)*[km]?|\d+(?:[.,]\d+)*\+?\s*(?:%|[x×]\b|(?:[km]\s+)?(?:(?:automated|unit|integration|concurrent|active|daily|monthly|weekly|new|coding|database|rest|api|unique|paying|production|web|customer|support|client|business) ){0,3}(?:users?|customers?|clients?|students?|people|members?|engineers?|teams?|employees?|participants?|projects?|features?|tables?|queries|records?|rows?|tests?|test cases?|problems?|issues?|bugs?|tickets?|services?|microservices?|apis?|endpoints?|applications?|apps?|pages?|components?|modules?|systems?|sites?|websites?|servers?|dashboards?|reports?|campaigns?|workflows?|processes|requests?|transactions?|downloads?|orders?|sales|leads?|visitors?|views?|devices?|products?|deployments?|files?|messages?|solutions?|hours?|hrs?|minutes?|seconds?|ms|days?|weeks?|gb|mb|percent|dollars?|usd)\b))/i.test(
    clean,
  )
}
function validPhone(lines) {
  return lines.some((line, i) => {
    if (i > 7 && !/phone|mobile|tel|contact/i.test(line)) return false
    const candidates =
      line
        .replace(/[\s().-]{5,}/g, "|")
        .replace(/\b(?:19|20)\d{2}\s*[-–—/]\s*(?:(?:19|20)\d{2}|present)\b/g, "")
        .match(/(?<![\w.])\+?\d?[\s(.-]*\d(?:[\s().-]*\d){6,14}(?!\w)/g) || []
    return candidates.some((s) => {
      const n = s.replace(/\D/g, "")
      return (
        n.length >= 9 &&
        n.length <= 15 &&
        !/^(\d)\1+$/.test(n) &&
        !/(?:\d{4}[-.]\d\d[-.]\d\d|\d\d[-.]\d\d[-.]\d{4})/.test(s) &&
        (s.trim().startsWith("+") ||
          /phone|mobile|tel|contact/i.test(line) ||
          (n.length === 10 && line.trim() === s.trim()) ||
          /\d[ ).-]+\d{3,4}[ .-]\d{3,4}/.test(s) ||
          (/\d{10}(?=\s*(?:[|•]|$))/.test(line) && /@|\|/.test(line)))
      )
    })
  })
}
function category(key, name, max, points, reason, advice, limit) {
  return {
    key,
    name,
    max,
    points,
    lost: points == null ? null : max - points,
    reason,
    advice: advice.filter(Boolean),
    limit,
  }
}
export function analyze(raw, job = "", title = "", source = { kind: "text" }) {
  if (typeof raw !== "string" || !raw.trim()) throw new Error("Empty resume")
  const text = raw.normalize("NFKC").replace(/\r\n?/g, "\n")
  const lines = text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
  const { sections: found, bullets } = inspect(lines)
  const jobMatch = matchJob(text, job, title)
  const { matched, missing, total } = jobMatch
  const match = category(
    "job",
    "Job description match",
    30,
    total ? (30 * matched.length) / total : null,
    total
      ? `${matched.length} of ${total} distinct terms found. Each term counts once.`
      : jobMatch.provided
        ? "No recognizable requirements in this description. Match excluded."
        : "No job description supplied. Match not evaluated.",
    missing.length
      ? [
          `If supported by your work, show where you used ${missing
            .slice()
            .sort((a, b) => Number(b.priority === "required") - Number(a.priority === "required"))
            .slice(0, 5)
            .map((t) => t.name)
            .join(", ")}. Leave out skills you cannot demonstrate.`,
        ]
      : [],
    "A curated vocabulary detects terms and priority cues. A mention doesn’t prove proficiency or eligibility.",
  )
  const count = bullets.length,
    actions = bullets.filter((b) => verb.test(b)).length,
    metrics = bullets.filter(measurable).length
  const actionRatio = actions / (count || 1),
    metricRatio = metrics / (count || 1)
  const actionPoints = 15 * Math.min(actionRatio / 0.8, 1),
    metricPoints = 15 * Math.min(metricRatio / 0.4, 1)
  const content = category(
    "content",
    "Content and achievements",
    30,
    actionPoints + metricPoints,
    `${count} distinct project or experience bullets. ${actions} start with action verbs and ${metrics} contain measurable outcomes.`,
    count
      ? [
          actionPoints < 15 &&
            `Start ${Math.ceil(count * 0.8) - actions} more bullet(s) with a precise verb such as “Built” or “Improved”.`,
          metricPoints < 15 &&
            `Quantify ${Math.ceil(count * 0.4) - metrics} more bullet(s) if you have evidence, such as verified test counts, time saved or users supported.`,
        ]
      : [
          "Under Projects or Experience, add a separate bullet for each contribution. Describe what you did and the outcome.",
        ],
    "Rules infer bullets and measurement context under recognized headings. Numbers cannot be verified.",
  )
  const issues = [
    [
      (text.match(/[�\u0000-\u0008\uE000-\uF8FF]/g) || []).length > 2,
      "Replace unreadable characters or export a fresh text PDF.",
    ],
    [lines.some((l) => l.length > 210), "Split lines over 210 characters into shorter bullets."],
    [
      /(?:[\p{L}] ){5}\p{L}/u.test(text) || /\p{L}-\n\p{Ll}/u.test(text),
      "Repair words split across lines or spaced out letter by letter.",
    ],
    [
      /[~*=_|#•-]{6,}/.test(text) || text.replace(/[\p{L}\p{N}\s]/gu, "").length > text.length * 0.24,
      "Reduce decorative separators and symbol runs.",
    ],
    [
      lines.filter((l) => /\S(?:\t| {5,})\S/.test(l)).length >= 3 ||
        source.gaps >= 5 ||
        lines.filter((l) => l.length < 3).length > lines.length * 0.4,
      "Review text flow in a plain-text export. Large gaps or fragments can mix unrelated lines.",
    ],
  ]
    .filter(([bad]) => bad)
    .map(([, tip]) => tip)
  const formatting = category(
    "format",
    "Parseability and formatting",
    20,
    20 - issues.length * 4,
    `${lines.length} nonempty lines. ${issues.length} of 5 text checks flagged (4 points each).` +
      (source.kind === "pdf"
        ? ` ${source.pages} PDF page(s), ${source.gaps} wide gaps.`
        : source.kind === "docx"
          ? ` ${source.tables} Word table(s) detected.`
          : ""),
    issues,
    "Fonts, columns, visual alignment, table layout and original reading order are unverified. No points depend on unverified layout.",
  )
  const skills = found.includes("skills"),
    education = found.includes("education"),
    experience = found.includes("projects") || found.includes("experience")
  const sections = category(
    "sections",
    "Section completeness",
    10,
    4 * skills + 3 * education + 3 * experience,
    `Skills ${skills ? 4 : 0}/4 · Education ${education ? 3 : 0}/3 · Experience or projects ${experience ? 3 : 0}/3.`,
    [
      !skills && "Group your relevant tools under Skills.",
      !education && "Include an Education heading and your program or training.",
      !experience && "Add Projects or Experience with contributions. Academic projects count.",
    ],
    "Only recognized headings with content count. A summary is optional.",
  )
  const words = text.split(/\s+/).length
  const typos = [
    ...new Set(
      text
        .toLowerCase()
        .match(
          /\b(?:teh|recieve|acheived|responsibile|managment|developement|devoloped|experiance|expereince|sucessful|succesfully|sucessfully|implimented|improvment|profesional|optimzed|knowlege|langauge|enviroment|proficientcy|communcation|maintanance|collaberated|develope|desgined)\b/g,
        ) || [],
    ),
  ]
  const repeated = text.match(/\b([a-z]{2,25})\s+\1\b/i)?.[1]
  const phrases = new Map()
  for (const l of lines) {
    const start = l.replace(marker, "").toLowerCase().split(/\s+/).slice(0, 3).join(" ")
    if (start.split(" ").length === 3) phrases.set(start, (phrases.get(start) || 0) + 1)
  }
  const languageIssues = [
    typos.length && "Check possible misspellings — " + typos.join(", ") + ".",
    repeated && "Remove an adjacent repeated word.",
    [...phrases.values()].some((n) => n >= 3) &&
      "Vary a three-word opening repeated at least three times.",
    words < 100
      ? "Expand short descriptions with relevant contributions."
      : words > 1100
        ? "Trim less relevant details to stay under 1,100 words."
        : null,
    lines.some((l) => l.split(/\s+/).length > 48) &&
      "Break lines over 48 words into focused statements.",
  ].filter(Boolean)
  const language = category(
    "language",
    "Language and readability",
    5,
    5 - languageIssues.length,
    `${words} words. ${languageIssues.length} language flags (1 point each).`,
    languageIssues,
    "A small English typo list and repetition rules cannot guarantee grammatical accuracy.",
  )
  const email = text
      .split(/[\s|,;<>]+/)
      .some((token) =>
        /^[a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(
          token,
        ),
      ),
    phone = validPhone(lines)
  const contact = category(
    "contact",
    "Contact information",
    5,
    3 * email + 2 * phone,
    `Email ${email ? 3 : 0}/3 · Phone ${phone ? 2 : 0}/2.`,
    [
      !email && "Add a professional email address.",
      !phone && "Add a phone number with a country code near the top.",
    ],
    "These are format checks only. Contact details are not verified.",
  )
  const categories = [match, content, formatting, sections, language, contact]
  const earned = categories.reduce((n, c) => n + (c.points ?? 0), 0),
    possible = total ? 100 : 70
  const priorities = categories
    .filter((c) => c.lost > 0)
    .sort((a, b) => b.lost - a.lost)
    .map((c) => c.key)
  return {
    score: Math.round((earned / possible) * 100),
    earned,
    possible,
    algorithm: VERSION,
    categories,
    priorities,
    strengths: categories.filter((c) => c.lost === 0).map((c) => c.name),
    jobMatch,
    found,
    typos,
    source,
    evidence: { count, actions, metrics, actionRatio, metricRatio, actionPoints, metricPoints },
  }
}
