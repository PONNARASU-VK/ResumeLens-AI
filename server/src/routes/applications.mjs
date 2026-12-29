import { Router } from "express"
import { date, page, id, field, one, fail } from "../validation.mjs"
const statuses = ["Saved", "Applied", "Assessment", "Interview", "Offer", "Rejected", "Withdrawn"]
function values(body) {
  const url = field(body.url, "Job URL", 2048)
  if (url && (!URL.canParse(url) || !/^https?:\/\//i.test(url)))
    fail(400, "Use an HTTP or HTTPS job URL.")
  if (!statuses.includes(body.status)) fail(400, "Choose a valid application status.")
  return [
    field(body.company, "Company", 120, true),
    field(body.title, "Job title", 120, true),
    field(body.location, "Location", 150),
    url,
    date(body.applied_on),
    date(body.deadline),
    field(body.description, "Description", 20000),
    field(body.notes, "Notes", 5000),
    body.status,
    body.version_id ? id(body.version_id) : null,
    body.analysis_id ? id(body.analysis_id) : null,
  ]
}
export function applications(db) {
  const router = Router()
  router.get("/", async (req, res) => {
    const { offset, q, filter, sort } = page(req.query)
    const order = new Map([
      ["company", "company ASC"],
      ["deadline", "deadline ASC NULLS LAST"],
      ["applied", "applied_on DESC NULLS LAST"],
    ]).get(sort)
    const result = await db.query(
      `SELECT id,title,company,location,status,deadline,applied_on,updated_at,count(*) OVER()::int total FROM job_applications
 WHERE user_id=$1 AND strpos(lower(company||' '||title||' '||location),lower($2))>0 AND ($3='' OR status=$3)
 ORDER BY ${order ? order + "," : ""} updated_at DESC,id LIMIT 10 OFFSET $4`,
      [req.user.id, q, filter, offset],
    )
    res.json({ items: result.rows, total: result.rows[0]?.total || 0 })
  })
  router.get("/:id", async (req, res) => {
    res.json(
      one(
        await db.query(
          `SELECT j.*,r.name resume_name,v.version,a.title analysis_title FROM job_applications j
 LEFT JOIN resume_versions v ON v.id=j.version_id LEFT JOIN resumes r ON r.id=v.resume_id LEFT JOIN analyses a ON a.id=j.analysis_id WHERE j.user_id=$1 AND j.id=$2`,
          [req.user.id, id(req.params.id)],
        ),
      ),
    )
  })
  router.post("/", async (req, res) => {
    res
      .status(201)
      .json(
        one(
          await db.query(
            `INSERT INTO job_applications(user_id,company,title,location,url,applied_on,deadline,description,notes,status,version_id,analysis_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
            [req.user.id, ...values(req.body)],
          ),
        ),
      )
  })
  router.put("/:id", async (req, res) => {
    res.json(
      one(
        await db.query(
          `UPDATE job_applications SET (company,title,location,url,applied_on,deadline,description,notes,status,version_id,analysis_id,updated_at)=($2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,now()) WHERE user_id=$1 AND id=$13 RETURNING *`,
          [req.user.id, ...values(req.body), id(req.params.id)],
        ),
      ),
    )
  })
  router.delete("/:id", async (req, res) => {
    one(
      await db.query("DELETE FROM job_applications WHERE user_id=$1 AND id=$2", [
        req.user.id,
        id(req.params.id),
      ]),
    )
    res.json({ ok: true })
  })
  return router
}
