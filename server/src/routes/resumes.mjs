import { Router } from "express"
import { transaction } from "../db.mjs"
import { fail, field, id, one, page } from "../validation.mjs"
import { extract, readable, upload } from "../extract.mjs"
import { limit } from "../security.mjs"
export async function input(db, uid, req) {
  const b = req.body
  if ([req.file, b.text, b.versionId].filter(Boolean).length !== 1)
    fail(400, "Provide one file, pasted resume or saved version.")
  if (req.file) return extract(req.file)
  if (b.versionId) {
    const row = one(
      await db.query("SELECT body,id FROM resume_versions WHERE user_id=$1 AND id=$2", [
        uid,
        id(b.versionId),
      ]),
    )
    return { text: row.body, versionId: row.id, source: { kind: "saved" } }
  }
  return { text: readable(b.text), source: { kind: "text" } }
}
export async function save(client, uid, body, name, resumeId) {
  const resume = resumeId
    ? one(
        await client.query(
          "UPDATE resumes SET updated_at=now() WHERE user_id=$1 AND id=$2 RETURNING *",
          [uid, id(resumeId)],
        ),
      )
    : one(
        await client.query("INSERT INTO resumes(user_id,name) VALUES($1,$2) RETURNING *", [
          uid,
          field(name, "Resume name", 120, true),
        ]),
      )
  const version = one(
    await client.query(
      `INSERT INTO resume_versions(user_id,resume_id,version,body) SELECT $1,$2,coalesce(max(version),0)+1,$3 FROM resume_versions WHERE resume_id=$2 RETURNING id,version,created_at`,
      [uid, resume.id, body],
    ),
  )
  return { ...resume, latest: version }
}
export function resumes(db) {
  const r = Router()
  r.get("/", async (req, res) => {
    const { offset, q } = page(req.query)
    const result = await db.query(
      `SELECT r.*,v.id version_id,v.version,a.score,count(*) OVER()::int total FROM resumes r
 JOIN LATERAL (SELECT id,version FROM resume_versions WHERE resume_id=r.id ORDER BY version DESC LIMIT 1) v ON true
 LEFT JOIN LATERAL (SELECT score FROM analyses WHERE version_id=v.id ORDER BY created_at DESC LIMIT 1) a ON true
 WHERE r.user_id=$1 AND strpos(lower(r.name),lower($2))>0 ORDER BY r.updated_at DESC,r.id LIMIT 10 OFFSET $3`,
      [req.user.id, q, offset],
    )
    res.json({ items: result.rows, total: result.rows[0]?.total || 0 })
  })
  r.post("/", limit(15, 60000, true), upload, async (req, res) => {
    const { text } = await input(db, req.user.id, req)
    res.status(201).json(await transaction(db, (c) => save(c, req.user.id, text, req.body.name)))
  })
  r.post("/:id/versions", limit(15, 60000, true), upload, async (req, res) => {
    const { text } = await input(db, req.user.id, req)
    res
      .status(201)
      .json(await transaction(db, (c) => save(c, req.user.id, text, null, id(req.params.id))))
  })
  r.get("/:id", async (req, res) => {
    const args = [req.user.id, id(req.params.id)]
    const resume = one(await db.query("SELECT * FROM resumes WHERE user_id=$1 AND id=$2", args))
    const versions = await db.query(
      `SELECT v.id,v.version,v.created_at,a.id analysis_id,a.score,a.algorithm,a.job_hash,a.title FROM resume_versions v
 LEFT JOIN LATERAL (SELECT * FROM analyses WHERE version_id=v.id ORDER BY created_at DESC LIMIT 1) a ON true
 WHERE v.user_id=$1 AND v.resume_id=$2 ORDER BY v.version DESC`,
      args,
    )
    res.json({ ...resume, versions: versions.rows })
  })
  r.get("/:id/versions/:vid", async (req, res) => {
    res.json(
      one(
        await db.query("SELECT * FROM resume_versions WHERE user_id=$1 AND resume_id=$2 AND id=$3", [
          req.user.id,
          id(req.params.id),
          id(req.params.vid),
        ]),
      ),
    )
  })
  r.patch("/:id", async (req, res) => {
    res.json(
      one(
        await db.query(
          "UPDATE resumes SET name=$3,updated_at=now() WHERE user_id=$1 AND id=$2 RETURNING *",
          [req.user.id, id(req.params.id), field(req.body.name, "Resume name", 120, true)],
        ),
      ),
    )
  })
  r.delete("/:id", async (req, res) => {
    one(
      await db.query("DELETE FROM resumes WHERE user_id=$1 AND id=$2", [req.user.id, id(req.params.id)]),
    )
    res.json({ ok: true })
  })
  return r
}
