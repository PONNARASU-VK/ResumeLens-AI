import { useState, useEffect, useRef, lazy, Suspense } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom"
import "@fontsource-variable/inter/index.css"
import { api, clearRequests } from "./api"
import { Brand, ErrorBox, Spin } from "./components/ui"
import Auth from "./pages/Auth"
import "./styles.css"
const Workspace = lazy(() => import("./Workspace"))
function App() {
  const [session, setSession] = useState(null),
    [error, fail] = useState(""),
    [toast, setToast] = useState(""),
    [attempt, retry] = useState(0)
  const timeout = useRef()
  function notify(text) {
    clearTimeout(timeout.current)
    setToast(text)
    timeout.current = setTimeout(() => setToast(""), 4000)
  }
  function login(result, broadcast = true) {
    if (broadcast && (!result || result.csrf) && "BroadcastChannel" in window) {
      const channel = new BroadcastChannel("lens-auth")
      channel.postMessage("changed")
      channel.close()
    }
    if (result) setSession((s) => ({ ...s, ...result }))
    else {
      clearRequests()
      setSession(null)
      retry((n) => n + 1)
    }
  }
  useEffect(() => {
    if (!("BroadcastChannel" in window)) return
    const channel = new BroadcastChannel("lens-auth")
    channel.onmessage = () => login(null, false)
    return () => channel.close()
  }, [])
  useEffect(() => {
    if (!session?.expires || !session?.user) return
    const timer = setTimeout(
      () => {
        notify("Session expired. Please sign in again.")
        login(null, false)
      },
      Math.max(1, session.expires - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [session?.expires, session?.user?.id])
  useEffect(() => {
    function expired() {
      notify("Your session ended. Sign in to continue.")
      login(null)
    }
    window.addEventListener("expired", expired)
    let stopped = false,
      timer
    async function connect(n = 0) {
      fail("")
      try {
        const state = await api("/auth/session")
        if (!stopped) setSession(state)
      } catch (e) {
        if (!stopped) {
          if (n < 2) timer = setTimeout(() => connect(n + 1), 1500 * (n + 1))
          else fail(e.message)
        }
      }
    }
    connect()
    return () => {
      stopped = true
      clearTimeout(timer)
      window.removeEventListener("expired", expired)
    }
  }, [attempt])
  useEffect(() => {
    if (!session?.user) return
    async function check() {
      if (document.hidden) return
      try {
        const latest = await api("/auth/session")
        if (latest.user?.id !== session.user.id) login(null, false)
      } catch {}
    }
    document.addEventListener("visibilitychange", check)
    return () => document.removeEventListener("visibilitychange", check)
  }, [session?.user?.id])
  return (
    <>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {!session ? (
        <div className="startup">
          <Brand />
          {error ? (
            <ErrorBox error={error} retry={() => retry((n) => n + 1)} />
          ) : (
            <>
              <Spin />
              Connecting to your workspace…
            </>
          )}
        </div>
      ) : (
        <Suspense
          fallback={
            <div className="startup">
              <Spin />
            </div>
          }
        >
          <Routes>
            {["/login", "/register", "/forgot-password", "/reset-password"].map((path) => (
              <Route
                key={path}
                path={path}
                element={
                  session.user && path !== "/reset-password" ? (
                    <Navigate to="/" replace />
                  ) : (
                    <Auth key={path} {...{ session, login, notify }} />
                  )
                }
              />
            ))}
            <Route
              path="*"
              element={
                session.user ? (
                  <Workspace key={session.user.id} user={session.user} {...{ login, notify }} />
                ) : (
                  <Navigate to="/login" replace />
                )
              }
            />
          </Routes>
        </Suspense>
      )}
    </>
  )
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
