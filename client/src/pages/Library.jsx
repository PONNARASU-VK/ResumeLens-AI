import { useState } from "react"
import { Link, useParams, useNavigate } from "react-router-dom"
import {
  ScanLine,
  Trash2,
  Pencil,
  Plus,
  Files,
  History,
  ArrowLeft,
  ChevronRight,
  FileText,
} from "lucide-react"
import { api, useData, useDelay } from "../api"
import {
  Data,
  Empty,
  Filters,
  Heading,
  Pager,
  Confirm,
  Modal,
  AnalysisLink,
  ErrorBox,
  useApp,
  date,
  stamp,
  Warning,
  Spin,
} from "../components/ui"
import Report from "../components/Report"
export function useList(path) {
  const { revision } = useApp()
  const [params, set] = useState({ q: "", sort: "", filter: "", page: 1 })
  const q = useDelay(params.q)
  const state = useData(path + "?" + new URLSearchParams({ ...params, q }), revision)
  return {
    ...params,
    state,
    change: (p) => set((s) => ({ ...s, ...p, page: 1 })),
    go: (page) => set((s) => ({ ...s, page })),
  }
}
function Compare({ items, close }) {
  return (
    <Modal title="Compare scores" onClose={close}>
      <div className="stack">
        <Warning items={items} />
        {items.map((r) => (
          <div key={r.id} className="comparison">
            <strong>
              {r.name ? r.name + " · v" + r.version + " · " : ""}
              {r.title}
            </strong>
            <small>
              {stamp(r.created_at)} · Algorithm {r.algorithm} · {r.job_hash ? "Job supplied" : "General"}
            </small>
            <div className="flex">
              <progress value={r.score} max="100" />
              <b>{r.score}/100</b>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  )
}
export function HistoryPage() {
  const { deleted, notify } = useApp()
  const list = useList("/analyses")
  const [remove, set] = useState(null),
    [selected, pick] = useState([]),
    [compare, show] = useState(false)
  return (
    <>
      <Heading title="Analysis history" sub="Review previous reports or select two scores to compare.">
        <button className="secondary" disabled={selected.length !== 2} onClick={() => show(true)}>
          Compare ({selected.length}/2)
        </button>
      </Heading>
      <div className="panel">
        <Filters
          list={list}
          placeholder="Search job titles or resumes"
          filters={{
            "": "All reports",
            matched: "With job description",
            general: "No job description",
            saved: "Saved resume",
          }}
          sorts={{ "": "Newest first", old: "Oldest first", high: "Highest score", low: "Lowest score" }}
        />
        <Data state={list.state}>
          {(d) => (
            <>
              {!d.items.length && (
                <Empty title="No reports found" icon={History}>
                  <Link to="/analyze">Analyze resume</Link>
                </Empty>
              )}
              {d.items.map((item) => {
                const checked = selected.some((i) => i.id === item.id)
                return (
                  <div className="history-row" key={item.id}>
                    <input
                      type="checkbox"
                      aria-label={"Compare " + item.title}
                      checked={checked}
                      disabled={!checked && selected.length === 2}
                      onChange={() =>
                        pick(checked ? selected.filter((i) => i.id !== item.id) : [...selected, item])
                      }
                    />
                    <AnalysisLink item={item} />
                    <button
                      className="icon red"
                      title="Delete report"
                      aria-label={"Delete report " + item.title}
                      onClick={() => set(item.id)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                )
              })}
              <Pager {...list} total={d.total} />
            </>
          )}
        </Data>
      </div>
      {remove && (
        <Confirm
          title="Delete analysis?"
          onClose={() => set(null)}
          action={async () => {
            await api("/analyses/" + remove, "DELETE")
            pick(selected.filter((i) => i.id !== remove))
            deleted(remove)
            notify("Report deleted")
          }}
        >
          <p>
            Its score and report will be removed permanently. Any linked resume and applications will
            remain.
          </p>
        </Confirm>
      )}
      {compare && <Compare items={selected} close={() => show(false)} />}
    </>
  )
}
export function Detail() {
  const { id } = useParams(),
    state = useData("/analyses/" + id)
  const { startVersion } = useApp()
  return (
    <>
      <Link className="back" to="/history">
        <ArrowLeft /> Analysis history
      </Link>
      <Data state={state}>
        {(item) => (
          <>
            <Heading title="Analysis report">
              {item.version_id && (
                <button
                  className="primary"
                  onClick={() =>
                    startVersion({ name: item.name }, { version: item.version, id: item.version_id })
                  }
                >
                  <ScanLine /> Re-analyze version {item.version}
                </button>
              )}
            </Heading>
            <Report item={item} />
          </>
        )}
      </Data>
    </>
  )
}
export function Resumes() {
  const list = useList("/resumes"),
    nav = useNavigate(),
    { busy, setDraft, notify } = useApp()
  function add() {
    if (busy) return notify("Wait for your analysis to finish.")
    setDraft((d) => ({
      ...d,
      mode: d.mode === "version" ? "file" : d.mode,
      save: true,
      resumeId: "",
      name: "",
      result: null,
    }))
    nav("/analyze")
  }
  return (
    <>
      <Heading title="My resumes" sub="Manage your saved resume text and versions.">
        <button className="primary" onClick={add}>
          <Plus /> Save resume
        </button>
      </Heading>
      <div className="panel">
        <Filters list={list} placeholder="Search resumes" />
        <Data state={list.state}>
          {(d) => (
            <>
              {!d.items.length && (
                <Empty title="No resumes found" icon={Files}>
                  <p>Choose “Save resume text” during analysis to keep a copy here.</p>
                </Empty>
              )}
              {d.items.map((r) => (
                <Link to={"/resumes/" + r.id} className="record" key={r.id}>
                  <span className="square">
                    <FileText />
                  </span>
                  <span className="grow">
                    <strong>{r.name}</strong>
                    <small>
                      Version {r.version} · Updated {date(r.updated_at)}
                    </small>
                  </span>
                  <span className="badge">{r.score == null ? "Unscored" : r.score + "/100"}</span>
                  <ChevronRight />
                </Link>
              ))}
              <Pager {...list} total={d.total} />
            </>
          )}
        </Data>
      </div>
    </>
  )
}
function Rename({ resume, close }) {
  const { refresh, notify, patch, draft } = useApp()
  const [busy, set] = useState(false),
    [error, fail] = useState("")
  return (
    <Modal title="Rename resume" onClose={close}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          set(true)
          try {
            const r = await api("/resumes/" + resume.id, "PATCH", { name: e.target.elements.name.value })
            if (draft.resumeId === resume.id) patch({ name: r.name })
            if (resume.versions.some((v) => v.id === draft.version?.id))
              patch({ version: { ...draft.version, name: r.name } })
            refresh()
            close()
            notify("Resume renamed")
          } catch (e) {
            fail(e.message)
          } finally {
            set(false)
          }
        }}
      >
        <label>
          Resume name
          <input name="name" required maxLength={120} defaultValue={resume.name} />
        </label>
        <ErrorBox error={error} />
        <button className="primary" disabled={busy}>
          {busy ? <Spin /> : "Save changes"}
        </button>
      </form>
    </Modal>
  )
}
export function Resume() {
  const { id } = useParams(),
    nav = useNavigate()
  const { revision, refresh, notify, startVersion, draft, clear } = useApp()
  const state = useData("/resumes/" + id, revision)
  const [view, set] = useState(null),
    [modal, show] = useState("")
  const body = useData(view ? "/resumes/" + id + "/versions/" + view.id : null)
  const close = () => show("")
  return (
    <>
      <Link className="back" to="/resumes">
        <ArrowLeft /> My resumes
      </Link>
      <Data state={state}>
        {(r) => (
          <>
            <Heading title={r.name} sub={"Saved " + date(r.created_at)}>
              <div className="flex">
                <button className="secondary" onClick={() => show("rename")}>
                  <Pencil /> Rename
                </button>
                <button className="secondary red" onClick={() => show("delete")}>
                  <Trash2 /> Delete
                </button>
                <button className="primary" onClick={() => startVersion(r)}>
                  <Plus /> Add version
                </button>
              </div>
            </Heading>
            <div className="panel stack">
              <h2>Version history</h2>
              <p>Compare the most recent score for each saved version.</p>
              <Warning items={r.versions.filter((v) => v.algorithm)} />
              {r.versions.map((v) => (
                <div key={v.id} className="version">
                  <div className="grow">
                    <strong>Version {v.version}</strong>
                    <small>{stamp(v.created_at)}</small>
                    {v.analysis_id ? (
                      <>
                        <div className="flex">
                          <progress value={v.score} max="100" />
                          <b>{v.score}/100</b>
                        </div>
                        <Link to={"/history/" + v.analysis_id}>{v.title} · View report</Link>
                      </>
                    ) : (
                      <small>No analysis</small>
                    )}
                  </div>
                  <div className="flex">
                    <button className="secondary" onClick={() => set(v)}>
                      View text
                    </button>
                    <button className="secondary" onClick={() => startVersion(r, v)}>
                      Re-analyze
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {modal === "rename" && <Rename resume={r} close={close} />}
            {modal === "delete" && (
              <Confirm
                title="Delete resume?"
                onClose={close}
                action={async () => {
                  await api("/resumes/" + r.id, "DELETE")
                  if (draft.resumeId === id || r.versions.some((v) => v.id === draft.version?.id))
                    clear()
                  refresh()
                  nav("/resumes", { replace: true })
                  notify("Resume and versions deleted")
                }}
              >
                <p>
                  All saved text and versions for {r.name} will be permanently deleted. Your analysis
                  history remains available.
                </p>
              </Confirm>
            )}
            {view && (
              <Modal title={"Version " + view.version} onClose={() => set(null)}>
                <Data state={body}>{(d) => <pre>{d.body}</pre>}</Data>
              </Modal>
            )}
          </>
        )}
      </Data>
    </>
  )
}
