import { useState, useEffect, useRef } from "react"
import { NavLink, Route, Routes, Navigate, useNavigate, useLocation, Link } from "react-router-dom"
import {
  LayoutDashboard,
  ScanLine,
  Files,
  BriefcaseBusiness,
  History,
  Settings,
  ShieldCheck,
  LogOut,
  Menu,
  X,
} from "lucide-react"
import { api, useData } from "./api"
import { Context, Brand, Spin } from "./components/ui"
import Chat from "./components/Chat"
import Overview from "./pages/Overview"
import Analyzer from "./pages/Analyzer"
import { Resumes, Resume, HistoryPage, Detail } from "./pages/Library"
import Applications from "./pages/Applications"
import { Admin, Account } from "./pages/Account"
const tabs = [
  ["/", "Overview", LayoutDashboard],
  ["/analyze", "Analyze resume", ScanLine],
  ["/resumes", "My resumes", Files],
  ["/applications", "Job applications", BriefcaseBusiness],
  ["/history", "Analysis history", History],
]
export const fresh = {
  mode: "file",
  file: null,
  text: "",
  title: "",
  job: "",
  save: false,
  name: "",
  resumeId: "",
  version: null,
  result: null,
  error: "",
}
export default function Workspace({ user, login, notify }) {
  const [open, toggle] = useState(false),
    [busy, loading] = useState(false)
  const [draft, setDraft] = useState(fresh),
    [revision, bump] = useState(0),
    [selected, select] = useState(null),
    [sending, wait] = useState(false)
  const [messages, update] = useState([]),
    [chat, showChat] = useState(false)
  const active = useRef(),
    chatRequest = useRef(),
    channel = useRef(),
    menu = useRef(),
    drawer = useRef()
  const latest = useData("/analyses", revision)
  const nav = useNavigate(),
    loc = useLocation()
  useEffect(() => {
    toggle(false)
    window.scrollTo(0, 0)
  }, [loc.pathname])
  useEffect(() => {
    if (!open) return
    drawer.current?.focus()
    const close = (e) => {
      if (e.key === "Escape") toggle(false)
    }
    window.addEventListener("keydown", close)
    return () => {
      window.removeEventListener("keydown", close)
      menu.current?.focus()
    }
  }, [open])
  function refresh() {
    bump((n) => n + 1)
  }
  useEffect(() => {
    if (!("BroadcastChannel" in window)) return
    const bus = new BroadcastChannel("lens-reports")
    channel.current = bus
    bus.onmessage = ({ data }) => {
      if (data.uid !== user.id) return
      if (data.deleted) setDraft((d) => (d.result?.id === data.deleted ? { ...d, result: null } : d))
      if (!data.deleted || active.current?.id === data.deleted) choose(null, true)
      refresh()
    }
    return () => bus.close()
  }, [user.id])
  function patch(fields) {
    setDraft((s) => ({ ...s, ...fields }))
  }
  function choose(item, force = false) {
    if (force || active.current?.id !== item?.id) {
      chatRequest.current?.abort()
      wait(false)
      update([])
      select(item)
      active.current = item
    }
  }
  useEffect(() => {
    if (latest.data && !active.current) choose(latest.data.items[0] || null)
  }, [latest.data])
  async function ask(text) {
    if (!text.trim() || sending) return
    const controller = new AbortController()
    chatRequest.current = controller
    wait(true)
    update((m) => [...m, { mine: true, text }])
    try {
      const result = await api(
        "/chat",
        "POST",
        { analysisId: selected?.id, question: text, previous: messages.at(-1)?.intent },
        controller.signal,
      )
      if (controller.signal.aborted) return
      if (!selected && result.analysisId) {
        refresh()
        return
      }
      update((m) => [...m, result])
    } catch (e) {
      if (e.name === "AbortError") return
      if (e.status === 404) {
        choose(null, true)
        refresh()
        notify("Report removed. Loading your latest analysis.")
      } else update((m) => [...m, { text: e.message }])
    } finally {
      if (!controller.signal.aborted) wait(false)
    }
  }
  function clear() {
    setDraft(fresh)
  }
  async function analyze() {
    if (busy) return
    const data = new FormData()
    if (draft.mode === "file" && draft.file) data.set("file", draft.file)
    if (draft.mode === "paste") data.set("text", draft.text)
    if (draft.mode === "version") data.set("versionId", draft.version.id)
    for (const k of ["title", "job", "name", "save", "resumeId"]) data.set(k, draft[k])
    loading(true)
    patch({ error: "" })
    try {
      const result = await api("/analyses", "POST", data)
      patch({ result, save: false, resumeId: "", name: "" })
      choose(result, true)
      refresh()
      channel.current?.postMessage({ uid: user.id })
      notify(draft.save ? "Resume saved and analysis complete" : "Analysis complete")
    } catch (e) {
      patch({ error: e.message })
    } finally {
      loading(false)
    }
  }
  function startVersion(resume, version) {
    if (busy) return notify("Please wait for your current analysis.")
    setDraft({
      ...fresh,
      mode: version ? "version" : "file",
      version: version ? { ...version, name: resume.name } : null,
      save: !version,
      resumeId: version ? "" : resume.id,
      name: version ? "" : resume.name,
    })
    nav("/analyze")
  }
  function deleted(id) {
    channel.current?.postMessage({ uid: user.id, deleted: id })
    if (draft.result?.id === id) patch({ result: null })
    if (selected?.id === id) choose(null, true)
    refresh()
  }
  const [exiting, exit] = useState(false)
  async function logout() {
    exit(true)
    try {
      await api("/auth/logout", "POST")
      login(null)
    } catch (e) {
      notify(e.message)
      exit(false)
    }
  }
  function navLink([path, label, Icon]) {
    return (
      <NavLink key={path} to={path} end={path === "/"} onClick={() => toggle(false)}>
        <Icon />
        {label}
      </NavLink>
    )
  }
  return (
    <Context.Provider
      value={{
        user,
        login,
        notify,
        revision,
        refresh,
        draft,
        setDraft,
        patch,
        clear,
        busy,
        analyze,
        startVersion,
        deleted,
        selected,
        choose,
        messages,
        ask,
        sending,
        chat,
        showChat,
      }}
    >
      <div className="workspace">
        <div className="mobilebar" inert={open}>
          <Link to="/">
            <Brand />
          </Link>
          <button className="icon" ref={menu} aria-label="Open navigation" onClick={() => toggle(true)}>
            <Menu />
          </button>
        </div>
        {open && (
          <button aria-label="Dismiss navigation" className="scrim" onClick={() => toggle(false)} />
        )}
        <aside className={open ? "open" : ""}>
          <div className="between">
            <Link to="/">
              <Brand />
            </Link>
            <button
              className="icon mobile"
              ref={drawer}
              aria-label="Close navigation"
              onClick={() => toggle(false)}
            >
              <X />
            </button>
          </div>
          <nav>{tabs.map(navLink)}</nav>
          <nav className="bottom">
            {user.role === "admin" && navLink(["/admin", "Admin dashboard", ShieldCheck])}
            {navLink(["/settings", "Account settings", Settings])}
          </nav>
          <div className="profile">
            <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            <div className="grow">
              <strong>{user.name}</strong>
              <small>{user.email}</small>
            </div>
            <button
              className="icon"
              disabled={exiting}
              aria-label="Sign out"
              title="Sign out"
              onClick={logout}
            >
              {exiting ? <Spin /> : <LogOut />}
            </button>
          </div>
        </aside>
        <main className="page" inert={open}>
          <Routes>
            <Route index element={<Overview />} />
            <Route path="analyze" element={<Analyzer />} />
            <Route path="resumes" element={<Resumes />} />
            <Route path="resumes/:id" element={<Resume />} />
            <Route path="applications" element={<Applications />} />
            <Route path="history" element={<HistoryPage />} />
            <Route path="history/:id" element={<Detail />} />
            <Route path="settings" element={<Account />} />
            {user.role === "admin" && <Route path="admin" element={<Admin />} />}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <div inert={open}>
          <Chat />
        </div>
      </div>
    </Context.Provider>
  )
}
