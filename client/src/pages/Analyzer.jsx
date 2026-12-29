import { useEffect, useRef, useState } from "react"
import {
  CloudUpload,
  FileText,
  ClipboardPaste,
  FileCheck2,
  X,
  ScanLine,
  ShieldCheck,
  Trash2,
  ArrowRight,
} from "lucide-react"
import { useApp, Heading, Confirm, Spin, ErrorBox } from "../components/ui"
import Picker from "../components/Picker"
import Report from "../components/Report"
export default function Analyzer() {
  const { draft: d, patch, clear, busy, analyze } = useApp()
  const [drag, over] = useState(false),
    [confirm, show] = useState(false),
    [pick, picking] = useState(false)
  const fileInput = useRef(),
    report = useRef(),
    last = useRef(d.result)
  useEffect(() => {
    if (d.result && last.current !== d.result)
      report.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    last.current = d.result
  }, [d.result])
  function change(fields) {
    patch({ ...fields, result: null, error: "" })
  }
  function file(f) {
    if (!f) return
    if (!/\.(pdf|docx)$/i.test(f.name) || !f.size || f.size > 5 * 1024 * 1024)
      return patch({ file: null, result: null, error: "Select a nonempty PDF or DOCX up to 5 MB." })
    change({ file: f })
  }
  const modes = [
    ["file", "Upload file", CloudUpload],
    ["paste", "Paste text", ClipboardPaste],
    ["version", "Saved resume", FileCheck2],
  ]
  return (
    <>
      <Heading title="Analyze resume" sub="Check your resume and see where you can improve.">
        {(d.file || d.text || d.job || d.result || d.title || d.version) && (
          <button className="secondary" disabled={busy} onClick={() => show(true)}>
            <Trash2 /> Clear analysis
          </button>
        )}
      </Heading>
      <form
        className="panel stack analyze-form"
        onSubmit={(e) => {
          e.preventDefault()
          analyze()
        }}
      >
        <fieldset disabled={busy}>
          <div className="form-grid">
            <div className="stack">
              <h2>Resume</h2>
              <div className="modes">
                {modes.map(([key, label, Icon]) => (
                  <button
                    key={key}
                    aria-pressed={d.mode === key}
                    type="button"
                    onClick={() => change({ mode: key, save: key === "version" ? false : d.save })}
                  >
                    <Icon />
                    {label}
                  </button>
                ))}
              </div>
              {d.mode === "file" ? (
                <>
                  <input
                    hidden
                    type="file"
                    ref={fileInput}
                    accept=".pdf,.docx"
                    aria-label="Resume file"
                    onChange={(e) => {
                      file(e.target.files[0])
                      e.target.value = ""
                    }}
                  />
                  <div
                    className={"drop " + (drag ? "drag" : "")}
                    onDragOver={(e) => {
                      e.preventDefault()
                      over(true)
                    }}
                    onDragLeave={() => over(false)}
                    onDrop={(e) => {
                      e.preventDefault()
                      over(false)
                      if (!busy) file(e.dataTransfer.files[0])
                    }}
                  >
                    <span className="square">{d.file ? <FileCheck2 /> : <CloudUpload />}</span>
                    <strong>{d.file ? d.file.name : "Drag and drop your resume here"}</strong>
                    <small>
                      {d.file ? (d.file.size / 1024).toFixed(1) + " KB" : "PDF or DOCX · Up to 5 MB"}
                    </small>
                    <div className="flex">
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => fileInput.current.click()}
                      >
                        {d.file ? "Replace file" : "Browse files"}
                      </button>
                      {d.file && (
                        <button
                          type="button"
                          className="icon"
                          aria-label="Remove file"
                          onClick={() => change({ file: null })}
                        >
                          <X />
                        </button>
                      )}
                    </div>
                  </div>
                </>
              ) : d.mode === "paste" ? (
                <textarea
                  aria-label="Resume text"
                  placeholder="Paste your resume text, including headings and bullets…"
                  value={d.text}
                  maxLength={60000}
                  required
                  onChange={(e) => change({ text: e.target.value })}
                />
              ) : (
                <div className="drop">
                  <FileText />
                  <strong>
                    {d.version ? d.version.name + " · v" + d.version.version : "Analyze a saved version"}
                  </strong>
                  <button className="secondary" type="button" onClick={() => picking(true)}>
                    {d.version ? "Choose another" : "Choose a resume"}
                  </button>
                </div>
              )}
            </div>
            <div className="stack">
              <h2>
                Target job <small>Optional</small>
              </h2>
              <label>
                Job title
                <input
                  placeholder="e.g. Software engineer"
                  maxLength={120}
                  value={d.title}
                  onChange={(e) => change({ title: e.target.value })}
                />
              </label>
              <label className="grow">
                Job description
                <textarea
                  rows={7}
                  placeholder="Paste the job description to compare skills and requirements…"
                  value={d.job}
                  maxLength={20000}
                  onChange={(e) => change({ job: e.target.value })}
                />
              </label>
            </div>
          </div>
          {d.mode !== "version" && (
            <div className="save-area">
              <label className="check">
                <input
                  type="checkbox"
                  checked={d.save}
                  onChange={(e) => patch({ save: e.target.checked })}
                />
                {d.resumeId ? "Save as a new version of " + d.name : "Save resume text to My resumes"}
              </label>
              {d.save && !d.resumeId && (
                <label>
                  Resume name
                  <input
                    value={d.name}
                    onChange={(e) => patch({ name: e.target.value })}
                    placeholder="e.g. Engineering resume"
                    required
                    maxLength={120}
                  />
                </label>
              )}
            </div>
          )}
          <ErrorBox error={d.error} />
          <div className="between action-bar">
            <small>
              <ShieldCheck /> Reports stay in history. Files are discarded after extraction.
            </small>
            <button className="primary">
              {busy ? (
                <>
                  <Spin /> Analyzing…
                </>
              ) : (
                <>
                  <ScanLine /> Analyze resume
                </>
              )}
            </button>
          </div>
        </fieldset>
      </form>
      {busy && <div className="skeleton" role="status" aria-label="Analyzing" />}
      <div ref={report} className="report-anchor">
        {d.result && <Report item={d.result} />}
      </div>
      {confirm && (
        <Confirm title="Clear analysis?" label="Clear" onClose={() => show(false)} action={clear}>
          <p>This clears your current inputs and result. Saved resumes and history will remain.</p>
        </Confirm>
      )}
      {pick && (
        <Picker
          type="resumes"
          onSelect={(version) => {
            change({ version })
            picking(false)
          }}
          onClose={() => picking(false)}
        />
      )}
    </>
  )
}
