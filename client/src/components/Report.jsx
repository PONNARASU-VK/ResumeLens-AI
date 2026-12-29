import { CheckCircle2, ChevronDown, MessageCircle, Info } from "lucide-react"
import { useApp, num, stamp } from "./ui"
export function Ring({ score }) {
  return (
    <div className="ring" style={{ "--score": score + "%" }}>
      <div>
        <strong>{score}</strong>
        <span>out of 100</span>
      </div>
    </div>
  )
}
export function Terms({ match }) {
  const { total, matched, missing, percent, provided } = match
  return (
    <section className="panel stack">
      <div className="between">
        <h2>Job match</h2>
        {total > 0 && (
          <strong>
            {num(percent)}% · {matched.length}/{total} terms
          </strong>
        )}
      </div>
      {!total ? (
        <p>
          {provided
            ? "No recognized requirements. Try including a list of required skills."
            : "Add a job description to evaluate matched and missing skills."}
        </p>
      ) : (
        <>
          {[
            ["Matched skills and terms", matched, "good"],
            ["Missing skills and terms", missing, "warn"],
          ].map(([label, terms, color]) => (
            <div key={label}>
              <h3>{label}</h3>
              <div className="chips">
                {terms.length ? (
                  terms.map((t) => (
                    <span className={color} key={t.name}>
                      {t.name}
                      {t.priority !== "mentioned" ? " · " + t.priority : ""}
                    </span>
                  ))
                ) : (
                  <small>None identified</small>
                )}
              </div>
            </div>
          ))}
          <small>
            Missing terms indicate gaps in wording. Only list skills and qualifications you can
            demonstrate.
          </small>
        </>
      )}
    </section>
  )
}
export function Priorities({ report: r }) {
  return (
    <div className="panel stack">
      <h2>Priority improvements</h2>
      {r.priorities.length ? (
        r.priorities.map((k, i) => {
          const c = r.categories.find((c) => c.key === k)
          return (
            <div className="priority" key={k}>
              <span>{i + 1}</span>
              <div>
                <h3>
                  {c.name} <small>−{num(c.lost)} pts</small>
                </h3>
                <p>{c.advice[0]}</p>
              </div>
            </div>
          )
        })
      ) : (
        <p>No measured deductions. Check each claim for accuracy.</p>
      )}
    </div>
  )
}
export default function Report({ item }) {
  const { choose, showChat } = useApp(),
    r = item.report,
    e = r.evidence
  return (
    <div className="stack report">
      <section className="panel result">
        <Ring score={r.score} />
        <div className="grow">
          <small>
            {item.title} · {stamp(item.created_at)}
          </small>
          <h2>Resume readiness score</h2>
          <strong>
            {num(r.earned)} / {r.possible} × 100 = {r.score} <small>rounded · v{item.algorithm}</small>
          </strong>
          <p>Rule-based estimate. This is not an employer’s ATS score or a guarantee of selection.</p>
        </div>
        <button
          className="secondary"
          onClick={() => {
            choose(item)
            showChat(true)
          }}
        >
          <MessageCircle /> Ask assistant
        </button>
      </section>
      <Terms match={r.jobMatch} />
      <div className="columns report-grid">
        <section className="panel stack">
          <h2>Score breakdown</h2>
          <small>Expand a category to review evidence, deductions and limitations.</small>
          {r.categories.map((c) => (
            <details className="category" key={c.key}>
              <summary>
                <div className="grow">
                  <div className="between">
                    <h3>{c.name}</h3>
                    <strong>{c.points == null ? "Not evaluated" : num(c.points) + " / " + c.max}</strong>
                  </div>
                  {c.points != null && <progress max={c.max} value={c.points} />}
                </div>
                <ChevronDown />
              </summary>
              <div className="stack">
                <p>{c.reason}</p>
                {c.key === "content" && (
                  <p>
                    Action verbs · {num(e.actionRatio * 100)}% ({num(e.actionPoints)}/15, target 80%)
                    <br />
                    Measurable results · {num(e.metricRatio * 100)}% ({num(e.metricPoints)}/15, target
                    40%)
                  </p>
                )}
                <strong>
                  {c.points == null
                    ? "Excluded from total · " + c.max + " possible points"
                    : num(c.lost) + " points lost"}
                </strong>
                {c.advice.map((a) => (
                  <p key={a}>{a}</p>
                ))}
                <small>
                  <Info /> {c.limit}
                </small>
              </div>
            </details>
          ))}
        </section>
        <div className="stack">
          <Priorities report={r} />
          <section className="panel stack">
            <h2>Strengths</h2>
            {r.strengths.length ? (
              r.strengths.map((s) => (
                <div className="flex" key={s}>
                  <CheckCircle2 className="green" />
                  {s}
                </div>
              ))
            ) : (
              <p>No category received full points yet.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
