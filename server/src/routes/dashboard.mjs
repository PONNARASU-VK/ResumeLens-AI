import { Router } from "express"
import { fail } from "../validation.mjs"
import { summary, joined } from "./analyses.mjs"
export function dashboard(db) {
  const r = Router()
  r.get("/overview", async (req, res) => {
    const query = async (sql) => (await db.query(sql, [req.user.id])).rows
    const [stats, trend, recent, activity, statuses] = await Promise.all([
      query(
        `SELECT count(*)::int total,max(score) highest,round(avg(score),1)::float average,(SELECT count(*)::int FROM resumes WHERE user_id=$1) saved FROM analyses WHERE user_id=$1`,
      ),
      query("SELECT created_at,score FROM analyses WHERE user_id=$1 ORDER BY created_at DESC LIMIT 24"),
      query(
        `SELECT ${summary},a.report->'priorities' priorities,a.report->'categories' categories ${joined} WHERE a.user_id=$1 ORDER BY a.created_at DESC LIMIT 4`,
      ),
      query(
        "SELECT id,title,company,status,updated_at FROM job_applications WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 4",
      ),
      query("SELECT status,count(*)::int count FROM job_applications WHERE user_id=$1 GROUP BY status"),
    ])
    res.json({ ...stats[0], trend: trend.reverse(), recent, activity, statuses })
  })
  r.get("/admin", async (req, res) => {
    if (req.user.role !== "admin") fail(403, "Administrator access required.")
    const stats = (
      await db.query(
        `SELECT (SELECT count(*)::int FROM users) users,(SELECT count(*)::int FROM resumes) resumes,(SELECT count(*)::int FROM job_applications) applications,count(*)::int analyses,round(avg(score),1)::float average,count(*) FILTER(WHERE created_at>=now()-interval '7 days')::int weekly FROM analyses`,
      )
    ).rows[0]
    res.json({
      ...stats,
      health: "Database connected",
      uptime: Math.floor(process.uptime()),
      errors: req.app.locals.errors,
    })
  })
  return r
}
