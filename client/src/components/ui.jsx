import { createContext, useContext, useEffect, useRef, useState } from "react"
import {
  LoaderCircle,
  X,
  Eye,
  EyeOff,
  LockKeyhole,
  ChevronLeft,
  ChevronRight,
  Search,
  FileText,
  ArrowUpRight,
} from "lucide-react"
import { Link } from "react-router-dom"
export const Context = createContext(null)
export const useApp = () => useContext(Context)
export const statuses = ["Saved", "Applied", "Assessment", "Interview", "Offer", "Rejected", "Withdrawn"]
export const date = (d) =>
  d
    ? new Date(d).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        ...(d.length === 10 ? { timeZone: "UTC" } : {}),
      })
    : "—"
export const stamp = (d) =>
  date(d) +
  " · " +
  new Date(d).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" })
export const num = (n) => (n == null ? "—" : +n.toFixed(2))
export function Brand() {
  return (
    <span className="brand">
      <img alt="" src="/lens.svg" />
      <span>
        ResumeLens <b>AI</b>
      </span>
    </span>
  )
}
export function Spin() {
  return <LoaderCircle className="spin" aria-label="Loading" />
}
export function ErrorBox({ error, retry }) {
  return error ? (
    <div className="error" role="alert">
      {error}{" "}
      {retry && (
        <button className="link" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  ) : null
}
export function Data({ state, children }) {
  return state.error ? (
    <ErrorBox error={state.error} retry={state.reload} />
  ) : !state.data ? (
    <div className="skeleton" role="status" aria-label="Loading" />
  ) : (
    children(state.data)
  )
}
export function Heading({ title, sub, children }) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </div>
  )
}
export function Empty({ icon: Icon = FileText, title, children }) {
  return (
    <div className="empty">
      <span className="square">
        <Icon />
      </span>
      <h3>{title}</h3>
      {children}
    </div>
  )
}
export function Modal({ title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const box = ref.current
    box.showModal()
    return () => box.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <div className="between">
        <h2>{title}</h2>
        <button className="icon" type="button" aria-label="Close dialog" onClick={onClose}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Confirm({ title, children, action, onClose, label = "Delete" }) {
  const [busy, set] = useState(false),
    [error, fail] = useState("")
  return (
    <Modal title={title} onClose={() => !busy && onClose()}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          set(true)
          try {
            await action()
            onClose()
          } catch (err) {
            fail(err.message)
          } finally {
            set(false)
          }
        }}
      >
        {children}
        <ErrorBox error={error} />
        <div className="end">
          <button className="secondary" type="button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="danger" disabled={busy}>
            {busy ? <Spin /> : label}
          </button>
        </div>
      </form>
    </Modal>
  )
}
export function Password({
  name = "password",
  label = "Password",
  placeholder = "Enter your password",
  current = false,
}) {
  const [visible, set] = useState(false)
  return (
    <label>
      {label}
      <span className="input-wrap">
        <LockKeyhole />
        <input
          name={name}
          required
          type={visible ? "text" : "password"}
          placeholder={placeholder}
          autoComplete={current ? "current-password" : "new-password"}
          minLength={10}
          maxLength={72}
        />
        <button
          type="button"
          className="icon"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => set(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </label>
  )
}
export function Filters({ list, placeholder, filters, sorts }) {
  return (
    <div className="filters">
      <span className="input-wrap">
        <Search />
        <input
          type="search"
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={100}
          value={list.q}
          onChange={(e) => list.change({ q: e.target.value })}
        />
      </span>
      {filters && (
        <select
          aria-label="Filter"
          value={list.filter}
          onChange={(e) => list.change({ filter: e.target.value })}
        >
          {Object.entries(filters).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      )}
      {sorts && (
        <select
          aria-label="Sort"
          value={list.sort}
          onChange={(e) => list.change({ sort: e.target.value })}
        >
          {Object.entries(sorts).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}
export function Pager({ page, total, go }) {
  if (total <= 10 && page === 1) return null
  return (
    <div className="pager">
      <button
        className="icon"
        aria-label="Previous page"
        onClick={() => go(page - 1)}
        disabled={page === 1}
      >
        <ChevronLeft />
      </button>
      Page {page} of {Math.max(page, Math.ceil(total / 10))}
      <button
        className="icon"
        aria-label="Next page"
        onClick={() => go(page + 1)}
        disabled={page * 10 >= total}
      >
        <ChevronRight />
      </button>
    </div>
  )
}
export function AnalysisLink({ item }) {
  return (
    <Link className="record" to={"/history/" + item.id}>
      <span className="square">{item.score}</span>
      <span className="grow">
        <strong>{item.title}</strong>
        <small>
          {item.name ? item.name + " · v" + item.version + " · " : ""}
          {stamp(item.created_at)}
        </small>
      </span>
      <ArrowUpRight />
    </Link>
  )
}
export function Warning({ items }) {
  return items.length > 1 &&
    (new Set(items.map((i) => i.algorithm)).size > 1 ||
      new Set(items.map((i) => i.job_hash)).size > 1) ? (
    <p className="warning">
      The scoring versions or job requirements differ. These scores may not be directly comparable.
    </p>
  ) : null
}
