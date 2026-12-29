import { Link } from "react-router-dom"
import {
  ScanLine,
  Files,
  ChartNoAxesCombined,
  BriefcaseBusiness,
  ArrowRight,
  TrendingUp,
  Award,
} from "lucide-react"
import { useData } from "../api"
import { useApp, Data, Heading, Empty, AnalysisLink, date, statuses } from "../components/ui"
import { Priorities, Ring } from "../components/Report"
function Trend({ items }) {
  if (items.length < 2)
    return (
      <Empty title="Your trend starts here" icon={TrendingUp}>
        <p>Complete two analyses to see changes in your score.</p>
      </Empty>
    )
  const points = items.map(({ score }, i) => [10 + (i * 480) / (items.length - 1), 155 - score * 1.4])
  return (
    <div className="trend">
      <svg
        viewBox="0 0 500 170"
        role="img"
        aria-label={"Scores from oldest to latest: " + items.map((i) => i.score).join(", ")}
      >
        <defs>
          <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#6358ec" stopOpacity=".24" />
            <stop offset="1" stopColor="#6358ec" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[15, 50, 85, 120, 155].map((y) => (
          <line key={y} stroke="#e1e6f2" strokeDasharray="4 4" x1="10" x2="490" y1={y} y2={y} />
        ))}
        <polygon points={"10,155 " + points.join(" ") + " 490,155"} fill="url(#fill)" />
        <polyline
          points={points.join(" ")}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {points.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="5" fill="var(--primary)" stroke="white" strokeWidth="2">
            <title>
              {date(items[i].created_at)} · {items[i].score}
            </title>
          </circle>
        ))}
      </svg>
      <div className="between">
        <small>
          {date(items[0].created_at)} · {items[0].score}
        </small>
        <small>
          {date(items.at(-1).created_at)} · {items.at(-1).score}
        </small>
      </div>
    </div>
  )
}
export default function Overview() {
  const { user, revision } = useApp()
  const state = useData("/overview", revision)
  return (
    <>
      <Heading
        title={"Welcome, " + user.name.split(" ")[0]}
        sub="Here’s your career readiness overview."
      >
        <Link className="primary" to="/analyze">
          <ScanLine /> Analyze resume
        </Link>
      </Heading>
      <Data state={state}>
        {(d) => {
          const jobs = d.statuses.reduce((n, s) => n + s.count, 0),
            last = d.recent[0]
          return (
            <div className="stack">
              <div className="stats">
                {[
                  ["Total analyses", d.total, ChartNoAxesCombined, "history"],
                  ["Highest score", d.highest, Award, "history"],
                  ["Average score", d.average, TrendingUp, "history"],
                  ["Saved resumes", d.saved, Files, "resumes"],
                  ["Applications", jobs, BriefcaseBusiness, "applications"],
                ].map(([label, n, Icon, path]) => (
                  <Link className="panel stat" key={label} to={"/" + path}>
                    <span className="square">
                      <Icon />
                    </span>
                    <strong>{n ?? "—"}</strong>
                    <small>{label}</small>
                  </Link>
                ))}
              </div>
              <div className="columns">
                <div className="panel stack">
                  <h2>Latest readiness score</h2>
                  {last ? (
                    <div className="latest">
                      <Ring score={last.score} />
                      <Link to={"/history/" + last.id}>
                        {last.title} <ArrowRight />
                      </Link>
                      <small>{date(last.created_at)} · Rule-based estimate</small>
                    </div>
                  ) : (
                    <Empty title="No resume analyzed yet" icon={ScanLine}>
                      <p>Upload a resume or paste its text to get your first score.</p>
                      <Link to="/analyze">
                        Start analysis <ArrowRight />
                      </Link>
                    </Empty>
                  )}
                </div>
                <div className="panel stack">
                  <h2>Score over time</h2>
                  <Trend items={d.trend} />
                  {d.trend.length > 1 && (
                    <small>
                      Last {d.trend.length} analyses. Job descriptions and scoring versions can affect
                      comparisons.
                    </small>
                  )}
                </div>
              </div>
              <div className="columns">
                <section className="panel">
                  <div className="between">
                    <h2>Recent analyses</h2>
                    <Link to="/history">View all</Link>
                  </div>
                  {d.recent.length ? (
                    d.recent.map((item) => <AnalysisLink key={item.id} item={item} />)
                  ) : (
                    <p className="pad">Reports will appear here after analysis.</p>
                  )}
                </section>
                <section className="panel stack">
                  <h2>Applications by status</h2>
                  {jobs ? (
                    statuses.map((s) => (
                      <div className="status-bar" key={s}>
                        {s}
                        <progress
                          max={jobs}
                          value={d.statuses.find((x) => x.status === s)?.count || 0}
                        />
                        <strong>{d.statuses.find((x) => x.status === s)?.count || 0}</strong>
                      </div>
                    ))
                  ) : (
                    <p>Track an application to see your status breakdown.</p>
                  )}
                </section>
                {last && <Priorities report={last} />}
                <section className="panel">
                  <div className="between">
                    <h2>Recent application activity</h2>
                    <Link to="/applications">View all</Link>
                  </div>
                  {d.activity.length ? (
                    d.activity.map((a) => (
                      <Link className="record" key={a.id} to={"/applications?open=" + a.id}>
                        <span className="grow">
                          {a.title}
                          <small>
                            {a.company} · {date(a.updated_at)}
                          </small>
                        </span>
                        <span className="badge">{a.status}</span>
                      </Link>
                    ))
                  ) : (
                    <p className="pad">You haven’t added any applications yet.</p>
                  )}
                </section>
              </div>
            </div>
          )
        }}
      </Data>
    </>
  )
}
