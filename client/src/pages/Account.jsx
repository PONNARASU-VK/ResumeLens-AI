import { useState } from "react"
import { ShieldCheck } from "lucide-react"
import { Heading, Password, Data, Confirm, Spin, useApp, ErrorBox } from "../components/ui"
import { api, useData } from "../api"
export function Account() {
  const { user, notify, login } = useApp(),
    [busy, set] = useState(""),
    [remove, show] = useState(false),
    [error, fail] = useState({})
  function submit(path) {
    return async (e) => {
      e.preventDefault()
      if (busy) return
      const body = Object.fromEntries(new FormData(e.currentTarget))
      if (path === "change-password" && body.password !== body.confirm)
        return fail({ [path]: "Passwords don’t match." })
      set(path)
      fail({})
      try {
        const result = await api("/auth/" + path, path === "profile" ? "PATCH" : "POST", body)
        if (result.user) {
          login(result)
          notify("Profile updated")
        } else {
          login(null)
          notify("Password changed. Sign in again.")
        }
      } catch (e) {
        fail({ [path]: e.message })
      } finally {
        set("")
      }
    }
  }
  const [password, change] = useState("")
  return (
    <>
      <Heading title="Account settings" sub="Manage your profile, security and personal data." />
      <div className="columns">
        <form className="panel stack" onSubmit={submit("profile")}>
          <h2>Profile</h2>
          <label>
            Full name
            <input name="name" required defaultValue={user.name} maxLength={80} />
          </label>
          <label>
            Email address
            <input value={user.email} readOnly />
          </label>
          <ErrorBox error={error.profile} />
          <button disabled={!!busy} className="primary">
            {busy === "profile" ? <Spin /> : "Save changes"}
          </button>
        </form>
        <form className="panel stack" onSubmit={submit("change-password")}>
          <h2>Change password</h2>
          <Password name="currentPassword" label="Current password" current />
          <Password label="New password" placeholder="At least 10 characters" />
          <Password name="confirm" label="Confirm new password" />
          <small>Changing your password signs you out of every device.</small>
          <ErrorBox error={error["change-password"]} />
          <button className="primary" disabled={!!busy}>
            {busy === "change-password" ? <Spin /> : "Change password"}
          </button>
        </form>
        <section className="panel stack">
          <h2>Delete account</h2>
          <p>Remove all resumes, reports and job applications. This action cannot be undone.</p>
          <button className="secondary red" onClick={() => show(true)}>
            Delete account
          </button>
        </section>
      </div>
      {remove && (
        <Confirm
          title="Permanently delete account?"
          label="Delete account"
          onClose={() => {
            show(false)
            change("")
          }}
          action={async () => {
            await api("/auth/account", "DELETE", { currentPassword: password })
            login(null)
            notify("Your account was deleted")
          }}
        >
          <p>Enter your password to delete all account data.</p>
          <label>
            Password
            <input
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => change(e.target.value)}
            />
          </label>
        </Confirm>
      )}
    </>
  )
}
export function Admin() {
  const state = useData("/admin")
  return (
    <>
      <Heading title="Admin dashboard" sub="Aggregate usage and service health">
        <button className="secondary" onClick={state.reload}>
          Refresh
        </button>
      </Heading>
      <Data state={state}>
        {(d) => (
          <div className="stack">
            <div className="stats">
              {[
                ["Registered users", d.users],
                ["Analyses", d.analyses],
                ["Saved resumes", d.resumes],
                ["Applications", d.applications],
                ["Average score", d.average],
              ].map(([k, v]) => (
                <div className="panel stat" key={k}>
                  <strong>{v ?? "—"}</strong>
                  <small>{k}</small>
                </div>
              ))}
            </div>
            <div className="panel stack">
              <h2 className="flex">
                <ShieldCheck className="green" /> {d.health}
              </h2>
              <p>{d.weekly} analyses in the last seven days.</p>
              <p>
                This instance has been running for {Math.floor(d.uptime / 60)} minutes with {d.errors}{" "}
                recorded operational errors.
              </p>
            </div>
          </div>
        )}
      </Data>
    </>
  )
}
