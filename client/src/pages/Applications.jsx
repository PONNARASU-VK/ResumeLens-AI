import { useState } from "react"
import { useSearchParams } from "react-router-dom"
import { BriefcaseBusiness, Plus, ChevronRight, Trash2, ExternalLink, X } from "lucide-react"
import { api, useData } from "../api"
import { useList } from "./Library"
import {
  Heading,
  Data,
  Filters,
  Pager,
  Modal,
  Confirm,
  Empty,
  Spin,
  date,
  ErrorBox,
  useApp,
  statuses,
} from "../components/ui"
import Picker from "../components/Picker"
function Editor({ item = {}, close }) {
  const { notify, refresh } = useApp()
  const [busy, set] = useState(false),
    [error, fail] = useState(""),
    [remove, confirm] = useState(false),
    [type, pick] = useState("")
  const [version, choose] = useState(
    item.version_id ? { id: item.version_id, name: item.resume_name, version: item.version } : null,
  )
  const [report, select] = useState(
    item.analysis_id ? { id: item.analysis_id, title: item.analysis_title } : null,
  )
  const field = (key, label, type = "text", required = false, maxLength = 120) => (
    <label>
      {label}
      <input
        name={key}
        type={type}
        required={required}
        maxLength={maxLength}
        defaultValue={item[key] || ""}
      />
    </label>
  )
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    set(true)
    fail("")
    const body = {
      ...Object.fromEntries(new FormData(e.currentTarget)),
      version_id: version?.id,
      analysis_id: report?.id,
    }
    try {
      await api("/applications" + (item.id ? "/" + item.id : ""), item.id ? "PUT" : "POST", body)
      refresh()
      close()
      notify("Application saved")
    } catch (e) {
      fail(e.message)
    } finally {
      set(false)
    }
  }
  return (
    <>
      <form className="stack" onSubmit={submit}>
        <div className="fields">
          {field("company", "Company", "text", true)}
          {field("title", "Job title", "text", true)}
          <label>
            Status
            <select name="status" defaultValue={item.status || "Saved"}>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          {field("location", "Location", "text", false, 150)}
          {field("applied_on", "Application date", "date")}
          {field("deadline", "Deadline", "date")}
        </div>
        {field("url", "Job URL", "url", false, 2048)}
        {item.url && (
          <a href={item.url} target="_blank" rel="noreferrer">
            Open listing <ExternalLink />
          </a>
        )}
        <label>
          Job description
          <textarea name="description" rows={4} defaultValue={item.description} maxLength={20000} />
        </label>
        <label>
          Personal notes
          <textarea name="notes" rows={3} defaultValue={item.notes} maxLength={5000} />
        </label>
        <div className="flex">
          <button type="button" className="secondary" onClick={() => pick("resumes")}>
            {version ? version.name + " · v" + version.version : "Link resume version"}
          </button>
          {version && (
            <button
              type="button"
              aria-label="Unlink resume"
              className="icon"
              onClick={() => choose(null)}
            >
              <X />
            </button>
          )}
          <button type="button" className="secondary" onClick={() => pick("analyses")}>
            {report ? report.title : "Link report"}
          </button>
          {report && (
            <button
              type="button"
              aria-label="Unlink report"
              className="icon"
              onClick={() => select(null)}
            >
              <X />
            </button>
          )}
        </div>
        <ErrorBox error={error} />
        <div className="between">
          {item.id ? (
            <button type="button" className="secondary red" onClick={() => confirm(true)}>
              <Trash2 /> Delete
            </button>
          ) : (
            <span />
          )}
          <button disabled={busy} className="primary">
            {busy ? <Spin /> : "Save application"}
          </button>
        </div>
      </form>
      {type && (
        <Picker
          type={type}
          onClose={() => pick("")}
          onSelect={(v) => {
            ;(type === "resumes" ? choose : select)(v)
            pick("")
          }}
        />
      )}
      {remove && (
        <Confirm
          title="Delete application?"
          onClose={() => confirm(false)}
          action={async () => {
            await api("/applications/" + item.id, "DELETE")
            refresh()
            close()
            notify("Application deleted")
          }}
        >
          <p>This will permanently remove your application and notes for {item.company}.</p>
        </Confirm>
      )}
    </>
  )
}
export default function Applications() {
  const list = useList("/applications")
  const [params, set] = useSearchParams(),
    id = params.get("open"),
    close = () => set({}, { replace: true })
  const state = useData(id && id !== "new" ? "/applications/" + id : null, useApp().revision)
  return (
    <>
      <Heading title="Job applications" sub="Track your applications and update their status manually.">
        <button className="primary" onClick={() => set({ open: "new" })}>
          <Plus /> Add application
        </button>
      </Heading>
      <section className="panel">
        <Filters
          list={list}
          placeholder="Search company, role or location"
          filters={{ "": "All statuses", ...Object.fromEntries(statuses.map((s) => [s, s])) }}
          sorts={{
            "": "Recently updated",
            company: "Company A–Z",
            deadline: "Upcoming deadline",
            applied: "Application date",
          }}
        />
        <Data state={list.state}>
          {(d) => (
            <>
              {!d.items.length && (
                <Empty icon={BriefcaseBusiness} title="No applications found">
                  <p>Add an application or adjust your filters.</p>
                </Empty>
              )}
              {d.items.map((j) => (
                <button key={j.id} className="record" onClick={() => set({ open: j.id })}>
                  <span className="square">{j.company[0].toUpperCase()}</span>
                  <span className="grow">
                    <strong>{j.title}</strong>
                    <small>
                      {j.company}
                      {j.location ? " · " + j.location : ""}
                      {j.deadline ? " · Due " + date(j.deadline) : ""}
                    </small>
                  </span>
                  <span className={"badge " + j.status}>{j.status}</span>
                  <ChevronRight />
                </button>
              ))}
              <Pager {...list} total={d.total} />
            </>
          )}
        </Data>
      </section>
      {id && (
        <Modal title={id === "new" ? "Add application" : "Edit application"} onClose={close}>
          {id === "new" ? (
            <Editor close={close} />
          ) : (
            <Data state={state}>{(item) => <Editor item={item} close={close} />}</Data>
          )}
        </Modal>
      )}
    </>
  )
}
