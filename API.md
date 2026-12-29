# REST API

The base path is `/api`. Send JSON with `Content-Type: application/json` or use multipart FormData for file input. Responses are JSON. Keep the cookie returned by `GET /auth/session`. For every POST, PATCH, PUT and DELETE send `Origin` equal to the configured frontend origin and `X-CSRF-Token` equal to the latest returned `csrf`. Login and registration rotate it. A new anonymous session is needed after logout or reset.

All routes below the public group require a current session. The API derives ownership from that session. Clients never supply an owner or admin role.

## Public and identity routes

| Method and path | Request and response |
| --- | --- |
| GET /health | `{ok:true}` if the API is listening. |
| GET /ready | Database check. Returns 503 on failure. |
| GET /auth/session | `{user,csrf,turnstile,expires}`. User may be null, expires is an optional epoch time in milliseconds. |
| POST /auth/register | `{name,email,password,turnstile?}`. Returns 201 with user, expires and csrf. |
| POST /auth/login | `{email,password,remember?}`. Returns user, expires and csrf. |
| POST /auth/logout | Destroys the session and expires its cookie. |
| POST /auth/forgot-password | `{email}`. Generic success for valid addresses if configured. Delivery is asynchronous. |
| POST /auth/reset-password | `{token,password}`. Uses the newest unexpired link once. |
| PATCH /auth/profile | `{name}`. Returns the updated public user. |
| POST /auth/change-password | `{currentPassword,password}`. Signs out all sessions. |
| DELETE /auth/account | `{currentPassword}`. Deletes account data and sessions. |

Password length is at least ten non-padding characters including internal spaces, with a maximum of 72 UTF-8 bytes. Public user fields are id, name, email and role.

## Analysis and assistant

| Method and path | Behavior |
| --- | --- |
| POST /analyses | Provide exactly one of `text`, `file` or `versionId`. Optional `title` (120 characters), `job` (20,000), `save`, `name` and `resumeId`. Saving requires a new name or an existing resume ID. Returns 201 with id, score, algorithm, report, version_id, title and timestamps. |
| GET /analyses | Summary page. Search title and resume name. Filters are `matched` (description supplied), `general` and `saved`. Sort by `high`, `low` or `old`. The default is newest first. |
| GET /analyses/:id | Full report including jobMatch, evidence, categories, priorities, strengths, earned, possible, score and algorithm. |
| DELETE /analyses/:id | Delete one historical report. |
| POST /chat | `{question,analysisId?,previous?}`. Question up to 500 characters. Previous is the last response intent. Omitting the ID selects the latest report. Returns `{analysisId?,text,intent}`. An unavailable explicit ID returns 404. |
| GET /overview | Total, highest, average, number saved, up to 24 previous scores in chronological order, latest reports, recent application activity and counts by status. |
| GET /admin | Admin only. Returns aggregate counts, average, weekly volume, uptime in seconds, health and error count. |

Example using a browser where the user has already signed in and the request is sent to the same origin.

```js
const { csrf } = await fetch("/api/auth/session").then(r => r.json())
const response = await fetch("/api/analyses", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
  body: JSON.stringify({
    text: "Projects\n- Built an app that supported 50 users.\nSkills\nReact",
    job: "Required: React, Docker"
  })
})
const analysis = await response.json()
```

## Resumes and applications

| Method and path | Behavior |
| --- | --- |
| GET /resumes | Paginated families with latest version ID, number and latest score. |
| POST /resumes | `name` plus one resume input, creating the first saved version. |
| GET /resumes/:id | Family and version metadata with latest linked report per version. |
| PATCH /resumes/:id | `{name}` to rename the family. |
| DELETE /resumes/:id | Delete all versions and unlink references. |
| POST /resumes/:id/versions | One resume input. Append an immutable version. |
| GET /resumes/:id/versions/:vid | Full saved text in `body`. |
| GET /applications | Search company, title and location. Filter by exact status. Sort by `company`, `deadline` or `applied`. Defaults to recently updated. |
| POST /applications | Create and return one application with status 201. |
| GET /applications/:id | Returns the full record with optional linked display names. |
| PUT /applications/:id | Replace editable fields with a full application payload. |
| DELETE /applications/:id | Remove one application. |

Application payload requires `company`, `title` and `status`. Allowed states are Saved, Applied, Assessment, Interview, Offer, Rejected and Withdrawn. Optional fields are `location`, `url`, `applied_on`, `deadline`, `description` (20,000 characters), `notes` (5,000), `version_id` and `analysis_id`. Dates use YYYY-MM-DD. Foreign keys are UUIDs. All resource lists accept `q` and `page`. Pages start at 1, with ten rows and an `{items,total}` response. An empty out-of-range page returns total 0. Clear optional filters by omitting them.

## Errors

Errors have the shape `{"error":"human-readable message"}`. Typical codes include 400 for validation, 401 for an expired session, 403 for CSRF or role failure, 404 for missing or inaccessible records, 409 for duplicate registration, 413 for size limits, 415 for unsupported media, 422 for unreadable content, 429 for throttling and 503 for temporary unavailability. Successful deletes and account actions generally return `{ok:true}`. The client retries safe session reads and leaves writes under user control.
