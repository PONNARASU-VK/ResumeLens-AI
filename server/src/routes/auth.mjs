import { Router } from "express"
import bcrypt from "bcrypt"
import { createHash } from "node:crypto"
import { promisify } from "node:util"
import { config } from "../config.mjs"
import { transaction } from "../db.mjs"
import { fail, field, password, email } from "../validation.mjs"
import { current, requireUser, random, limit, cookieName, challenge } from "../security.mjs"

const digest = (token) => createHash("sha256").update(token).digest("hex")
const dummy = bcrypt.hashSync(random(), 12)
const regenerate = (req) => promisify(req.session.regenerate.bind(req.session))()
const destroy = (req) => promisify(req.session.destroy.bind(req.session))()
async function signIn(req, res, user) {
  await regenerate(req)
  const lifetime = (req.body.remember === true ? 7 * 24 : 8) * 3600000
  req.session.cookie.maxAge = lifetime
  Object.assign(req.session, {
    uid: user.id,
    version: user.auth_version,
    csrf: random(),
    until: Date.now() + lifetime,
  })
  await promisify(req.session.save.bind(req.session))()
  res.json({
    user: { name: user.name, email: user.email, role: user.role, id: user.id },
    expires: req.session.until,
    csrf: req.session.csrf,
  })
}
async function deliver(to, token) {
  const url = config.origin + "/reset-password#" + token
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": config.brevo, "Content-Type": "application/json" },
    body: JSON.stringify({
      sender: { email: config.sender, name: config.senderName },
      to: [{ email: to }],
      subject: "Reset your ResumeLens AI password",
      textContent: `Choose a new password within 20 minutes.\n\n${url}\n\nIf you didn't request this, ignore this message.`,
    }),
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw Error("Delivery failed")
}
async function revoke(client, uid, hash) {
  await client.query(
    "UPDATE users SET password_hash=$1,auth_version=auth_version+1,updated_at=now() WHERE id=$2",
    [hash, uid],
  )
  await client.query("DELETE FROM reset_tokens WHERE user_id=$1", [uid])
  await client.query("DELETE FROM session WHERE sess->>'uid'=$1", [uid])
}
export function auth(db, mailer = deliver) {
  const router = Router(),
    attempts = limit(15, 15 * 60000)
  router.get("/session", async (req, res) => {
    req.session.csrf ??= random()
    res.json({
      user: await current(req),
      expires: req.session.until,
      csrf: req.session.csrf,
      turnstile: !!config.turnstile,
    })
  })
  router.post("/register", limit(8, 3600000), async (req, res) => {
    await challenge(req.body.turnstile)
    const name = field(req.body.name, "Full name", 80, true),
      address = email(req.body.email),
      hash = await bcrypt.hash(password(req.body.password), 12)
    const result = await db.query(
      "INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING *",
      [name, address, hash],
    )
    if (!result.rowCount) fail(409, "This email is already registered. Try signing in.")
    await signIn(req, res.status(201), result.rows[0])
  })
  router.post("/login", attempts, async (req, res) => {
    const address = email(req.body.email)
    const user = (await db.query("SELECT * FROM users WHERE email=$1", [address])).rows[0]
    const valid = await bcrypt.compare(password(req.body.password), user?.password_hash || dummy)
    if (!user || !valid) fail(400, "Email or password is incorrect.")
    await signIn(req, res, user)
  })
  router.post("/logout", async (req, res) => {
    await destroy(req)
    res.clearCookie(cookieName, { path: "/", secure: config.prod }).json({ ok: true })
  })
  router.post("/forgot-password", limit(5, 15 * 60000), async (req, res) => {
    const address = email(req.body.email)
    if (mailer === deliver && (!config.brevo || !config.sender))
      fail(503, "Email recovery is not configured. Contact the site administrator.")
    const token = random()
    const result = await db.query(
      `INSERT INTO reset_tokens(user_id,digest,expires_at)
 SELECT id,$2,now()+interval '20 minutes' FROM users WHERE email=$1
 ON CONFLICT (user_id) DO UPDATE SET digest=excluded.digest,created_at=now(),expires_at=excluded.expires_at`,
      [address, digest(token)],
    )
    res.json({ ok: true })
    if (result.rowCount)
      mailer(address, token).catch(() => {
        req.app.locals.errors++
        console.error("Recovery email delivery failed")
      })
  })
  router.post("/reset-password", attempts, async (req, res) => {
    const token = field(req.body.token, "Recovery code", 64, true),
      value = password(req.body.password)
    const uid = (
      await db.query("SELECT user_id FROM reset_tokens WHERE digest=$1 AND expires_at>now()", [
        digest(token),
      ])
    ).rows[0]?.user_id
    if (!uid) fail(400, "Invalid or expired reset link. Request a new one.")
    const hash = await bcrypt.hash(value, 12)
    await transaction(db, async (client) => {
      await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [uid])
      const result = await client.query(
        "DELETE FROM reset_tokens WHERE user_id=$1 AND digest=$2 AND expires_at>now()",
        [uid, digest(token)],
      )
      if (!result.rowCount) fail(400, "This reset link is no longer valid.")
      await revoke(client, uid, hash)
    })
    await destroy(req)
    res.clearCookie(cookieName, { path: "/", secure: config.prod }).json({ ok: true })
  })
  router.use(requireUser)
  router.patch("/profile", async (req, res) => {
    const name = field(req.body.name, "Full name", 80, true)
    await db.query("UPDATE users SET name=$1,updated_at=now() WHERE id=$2", [name, req.user.id])
    res.json({ user: { ...req.user, name } })
  })
  async function verify(req, res, next) {
    const user = (
      await db.query("SELECT password_hash FROM users WHERE id=$1 AND auth_version=$2", [
        req.user.id,
        req.session.version,
      ])
    ).rows[0]
    if (!user || !(await bcrypt.compare(password(req.body.currentPassword), user.password_hash)))
      fail(400, "Check your current password.")
    next()
  }
  async function lock(client, req) {
    if (
      !(
        await client.query("SELECT id FROM users WHERE id=$1 AND auth_version=$2 FOR UPDATE", [
          req.user.id,
          req.session.version,
        ])
      ).rowCount
    )
      fail(401, "Sign in again.")
  }
  router.post("/change-password", attempts, verify, async (req, res) => {
    const hash = await bcrypt.hash(password(req.body.password), 12)
    await transaction(db, async (client) => {
      await lock(client, req)
      await revoke(client, req.user.id, hash)
    })
    await destroy(req)
    res.clearCookie(cookieName, { path: "/", secure: config.prod }).json({ ok: true })
  })
  router.delete("/account", attempts, verify, async (req, res) => {
    await transaction(db, async (client) => {
      await lock(client, req)
      await client.query("DELETE FROM session WHERE sess->>'uid'=$1", [req.user.id])
      await client.query("DELETE FROM users WHERE id=$1", [req.user.id])
    })
    await destroy(req)
    res.clearCookie(cookieName, { path: "/", secure: config.prod }).json({ ok: true })
  })
  return router
}
