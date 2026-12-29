import { Router } from "express"
import { createHash } from "node:crypto"
import { transaction } from "../db.mjs"
import { page, field, id, one } from "../validation.mjs"
import { upload } from "../extract.mjs"
import { analyze } from "../analyzer.mjs"
import { limit } from "../security.mjs"
import { input, save } from "./resumes.mjs"
import { answer } from "../chatbot.mjs"
export const summary =
  "a.id,a.title,a.score,a.algorithm,a.job_hash,a.created_at,a.version_id,v.version,r.name,r.id resume_id"
export const joined =
  " FROM analyses a LEFT JOIN resume_versions v ON v.id=a.version_id LEFT JOIN resumes r ON r.id=v.resume_id "
export function analyses(db) {
  const router = Router()
  router.post("/analyses", limit(20, 60000, true), upload, async (req, res) => {
    const uid = req.user.id
    const { text, source, versionId } = await input(db, uid, req)
    const job = field(req.body.job, "Job description", 20000),
      title = field(req.body.title, "Job title", 120)
    const report = analyze(text, job, title, source)
    const hash = job
      ? createHash("sha256")
          .update(title + "\n" + job)
          .digest("hex")
      : null
    const row = await transaction(db, async (c) => {
      const saved =
        req.body.save === "true" || req.body.save === true
          ? await save(c, uid, text, req.body.name, req.body.resumeId)
          : null
      return one(
        await c.query(
          `INSERT INTO analyses(user_id,version_id,title,score,algorithm,job_hash,report)
 VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
          [
            uid,
            saved?.latest.id || versionId || null,
            title || saved?.name || "General resume",
            report.score,
            report.algorithm,
            hash,
            report,
          ],
        ),
      )
    })
    res.status(201).json(row)
  })
  router.get("/analyses", async (req, res) => {
    const { offset, q, filter, sort } = page(req.query)
    const order = new Map([
      ["high", "a.score DESC"],
      ["low", "a.score ASC"],
      ["old", "a.created_at ASC"],
    ]).get(sort)
    const result = await db.query(
      `SELECT ${summary},count(*) OVER()::int total ${joined}
 WHERE a.user_id=$1 AND strpos(lower(a.title||' '||coalesce(r.name,'')),lower($2))>0
 AND ($3='' OR ($3='matched' AND a.job_hash IS NOT NULL) OR ($3='general' AND a.job_hash IS NULL) OR ($3='saved' AND a.version_id IS NOT NULL))
 ORDER BY ${typeof order === "string" ? order + "," : ""} a.created_at DESC,a.id LIMIT 10 OFFSET $4`,
      [req.user.id, q, filter, offset],
    )
    res.json({ items: result.rows, total: result.rows[0]?.total || 0 })
  })
  router.get("/analyses/:id", async (req, res) => {
    res.json(
      one(
        await db.query(`SELECT ${summary},a.report ${joined} WHERE a.user_id=$1 AND a.id=$2`, [
          req.user.id,
          id(req.params.id),
        ]),
      ),
    )
  })
  router.delete("/analyses/:id", async (req, res) => {
    one(
      await db.query("DELETE FROM analyses WHERE user_id=$1 AND id=$2", [
        req.user.id,
        id(req.params.id),
      ]),
    )
    res.json({ ok: true })
  })
  router.post("/chat", limit(40, 60000, true), async (req, res) => {
    const { analysisId, question, previous } = req.body
    const args = [req.user.id]
    if (analysisId) args.push(id(analysisId))
    const result = await db.query(
      `SELECT id,title,score,created_at,report FROM analyses WHERE user_id=$1 ${analysisId ? "AND id=$2" : ""} ORDER BY created_at DESC LIMIT 1`,
      args,
    )
    const row = analysisId ? one(result) : result.rows[0]
    res.json({
      analysisId: row?.id,
      ...answer(row?.report, field(question, "Question", 500, true), field(previous, "Intent", 30)),
    })
  })
  return router
}
