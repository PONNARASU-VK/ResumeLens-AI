import { useState, useEffect, useRef } from "react"
import { Link, useNavigate, useLocation } from "react-router-dom"
import { ArrowRight, Mail, UserRound, ShieldCheck, ArrowLeft, MailCheck } from "lucide-react"
import { api } from "../api"
import { Password, Brand, ErrorBox, Spin, Modal } from "../components/ui"
function Turnstile({ onToken, attempt }) {
  const el = useRef(null)
  useEffect(() => {
    const script = document.createElement("script")
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
    let widget
    const show = () => {
      if (el.current)
        widget = window.turnstile.render(el.current, {
          sitekey: import.meta.env.VITE_TURNSTILE_SITE_KEY,
          callback: onToken,
          "expired-callback": () => onToken(""),
          size: "flexible",
        })
    }
    if (window.turnstile) show()
    else {
      script.onload = show
      document.head.appendChild(script)
    }
    return () => {
      script.remove()
      if (widget != null) window.turnstile?.remove(widget)
    }
  }, [attempt, onToken])
  return <div ref={el} />
}
const copy = {
  "/login": ["Welcome back", "Sign in to your ResumeLens AI account.", "Sign in"],
  "/register": [
    "Create your account",
    "Start analyzing resumes and tracking applications.",
    "Create account",
  ],
  "/forgot-password": [
    "Forgot password?",
    "Enter your email to receive a password reset link.",
    "Send reset link",
  ],
  "/reset-password": ["Reset password", "Choose a new password for your account.", "Reset password"],
}
export default function Auth({ session, login, notify }) {
  const navigate = useNavigate(),
    loc = useLocation(),
    path = loc.pathname
  const [title, intro, button] = copy[path]
  const register = path === "/register",
    reset = path === "/reset-password",
    forgot = path === "/forgot-password",
    signIn = path === "/login"
  const [error, fail] = useState(""),
    [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false),
    [privacy, setPrivacy] = useState(false),
    [turnstile, token] = useState(""),
    [attempt, bump] = useState(0)
  const [code] = useState(() => loc.hash.slice(1))
  useEffect(() => {
    if (reset && loc.hash) navigate(path, { replace: true })
  }, [reset, loc.hash])
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const body = Object.fromEntries(new FormData(e.currentTarget))
    if (reset && body.password !== body.confirm) return fail("The passwords don’t match.")
    setBusy(true)
    fail("")
    try {
      const result = await api("/auth" + path, "POST", {
        ...body,
        remember: !!body.remember,
        turnstile,
        token: code,
      })
      if (forgot) setSent(true)
      else if (reset) {
        notify("Password updated. Sign in to continue.")
        await login(null)
        navigate("/login", { replace: true })
      } else {
        login(result)
        navigate("/", { replace: true })
      }
    } catch (e) {
      fail(e.message)
      token("")
      bump((n) => n + 1)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="auth">
      <section className="showcase">
        <Brand />
        <div className="pitch">
          <img className="art" src="/insight.svg" alt="" />
          <h2>
            Your resume, <span>in focus.</span>
          </h2>
          <p>Understand your score, uncover skill gaps, and track your job applications in one place.</p>
        </div>
      </section>
      <main className="access">
        <div className="access-inner">
          {sent ? (
            <div className="stack">
              <MailCheck size={40} color="var(--primary)" />
              <h1>Check your inbox</h1>
              <p>If that email is registered, a link is on its way. It expires in 20 minutes.</p>
            </div>
          ) : (
            <>
              <h1>{title}</h1>
              <p>{intro}</p>
              <form className="auth-form" onSubmit={submit}>
                {register && (
                  <label>
                    Full name
                    <span className="input-wrap">
                      <UserRound />
                      <input
                        name="name"
                        autoComplete="name"
                        placeholder="Your full name"
                        required
                        maxLength={80}
                      />
                    </span>
                  </label>
                )}
                {!reset && (
                  <label>
                    Email address
                    <span className="input-wrap">
                      <Mail />
                      <input
                        name="email"
                        type="email"
                        placeholder="you@example.com"
                        autoComplete="email"
                        maxLength={254}
                        required
                      />
                    </span>
                  </label>
                )}
                {!forgot && (
                  <Password
                    current={signIn}
                    label={reset ? "New password" : "Password"}
                    placeholder={signIn ? "Enter your password" : "At least 10 characters"}
                  />
                )}
                {reset && (
                  <Password name="confirm" label="Confirm password" placeholder="Repeat your password" />
                )}
                {signIn && (
                  <div className="between options">
                    <label className="check">
                      <input name="remember" type="checkbox" />
                      Remember me
                    </label>
                    <Link to="/forgot-password">Forgot password?</Link>
                  </div>
                )}
                {register &&
                  session.turnstile &&
                  (import.meta.env.VITE_TURNSTILE_SITE_KEY ? (
                    <Turnstile onToken={token} attempt={attempt} />
                  ) : (
                    <ErrorBox error="Bot protection needs a public site key. Contact the site administrator." />
                  ))}
                <ErrorBox error={error} />
                <button className="primary" disabled={busy}>
                  {busy ? (
                    <Spin />
                  ) : (
                    <>
                      {button}
                      <ArrowRight />
                    </>
                  )}
                </button>
              </form>
            </>
          )}
          <div className="auth-switch">
            {signIn ? (
              <>
                Don’t have an account? <Link to="/register">Create account</Link>
              </>
            ) : register ? (
              <>
                Already have an account? <Link to="/login">Sign in</Link>
              </>
            ) : (
              <Link to="/login">
                <ArrowLeft size={16} /> Back to sign in
              </Link>
            )}
          </div>
        </div>
        <button className="privacy" onClick={() => setPrivacy(true)}>
          <ShieldCheck /> Privacy & security
        </button>
      </main>
      {privacy && (
        <Modal title="Privacy & security" onClose={() => setPrivacy(false)}>
          <div className="stack">
            <p>Uploaded files are processed temporarily. We save resume text only when you ask us to.</p>
            <p>
              History stores scores, extracted job terms, and rule-based observations. Your resume is
              never sent to an external AI provider.
            </p>
            <p>
              Delete reports and saved versions separately, or remove your account and its data in
              Settings.
            </p>
          </div>
        </Modal>
      )}
    </div>
  )
}
