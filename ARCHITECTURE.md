# Architecture and operating model

## Request path

```mermaid
flowchart LR
 A[React browser] --> B[Vite or Vercel rewrite]
 B --> C[Express API]
 C --> D[(PostgreSQL)]
 C --> E[Bounded parser queue]
 E --> F[Disposable Node child]
 F --> G[Local scoring rules]
 G --> C
 C --> H[Report-based assistant]
 C --> I[Brevo recovery mail]
 C --> J[Turnstile verification]
```

`client/src/main.jsx` bootstraps a CSRF token and authenticated identity. The private workspace is lazy loaded and keyed by user ID. `Workspace.jsx` owns the actual File, pasted text, target job, result, selected report, messages and in-flight requests. Its route children can unmount without discarding this state. No resume data is written to localStorage. On logout, expiry or a different user session, the workspace unmounts and pending requests are aborted. BroadcastChannel signals account changes and analysis selection invalidation across same-origin tabs. No resume text is broadcast.

`api.js` is the shared Fetch wrapper. It handles status errors, CSRF, timeouts, request cancellation and session changes. List queries use debounced text and paginated SQL. The app retries the initial session read after transient errors. It avoids automatically replaying writes after network failure. If a response is lost, check history or the tracker before resubmitting.

`server/src/index.mjs` owns the HTTP listener, request timeouts and graceful shutdown. `app.mjs` assembles Helmet, API headers, routes, sessions and centralized errors. Health represents the HTTP process and readiness checks access to the users table. Shutdown stops accepting connections, waits for requests, closes the pool and has a 30-second deadline. Optional `SERVE_CLIENT=true` lets Express host a built client and cache hashed files for a year. The default deployment serves static files on Vercel.

## Relational model

```mermaid
erDiagram
 USERS ||--o{ RESUMES : owns
 RESUMES ||--|{ RESUME_VERSIONS : contains
 USERS ||--o{ ANALYSES : runs
 USERS ||--o{ JOB_APPLICATIONS : tracks
 USERS ||--o| RESET_TOKENS : requests
 USERS o|..o{ SESSION : authenticates
 RESUME_VERSIONS o|--o{ ANALYSES : evaluated_by
 RESUME_VERSIONS o|--o{ JOB_APPLICATIONS : submitted_with
 ANALYSES o|--o{ JOB_APPLICATIONS : linked_to
```

| Table | Important fields and invariants |
| --- | --- |
| users | UUID id, normalized unique email, display name, bcrypt hash, constrained role, auth_version, created and updated timestamps. |
| session | connect-pg-simple sid, JSON sess and expiry. sess.uid is a logical link. Anonymous sessions only hold token and cookie state. Expiry and uid are indexed. |
| reset_tokens | SHA-256 digest primary key, unique user foreign key, creation and expiry. Issuing a new token supersedes the old one. |
| resumes | User-owned title and timestamps. The name belongs to the family of versions. |
| resume_versions | Immutable text, creation timestamp and number unique per resume. Composite ownership reference back to resumes. |
| analyses | User, optional version, title, creation time, job fingerprint, bounded score, algorithm version and JSONB evidence. Rows are immutable through the API. |
| job_applications | User, company, title, location, URL, optional dates, seven-state status, notes, description, optional links and timestamps. |
| schema_migrations | File name and applied time. The migration runner holds a transaction-level advisory lock and skips recorded files. |

See [the migration](server/migrations/001_core.sql) for exact data types, lengths, keys and indexes. The repeated owner IDs in version links enforce cross-table ownership with composite foreign keys. Deleting a version clears only the optional reference in surviving rows. Removing a report clears the tracker’s report link. Account deletion cascades to owned records. Session records are explicitly deleted because their JSON format is controlled by the session adapter.

Adding a version locks the parent by updating its timestamp before allocating the next version number. A save-and-analyze request inserts the version and report in one transaction. Parsing happens before acquiring the transaction connection so a slow file cannot hold a database lock. Dashboard requests use aggregate queries and short recent lists. Historical reports never get recalculated on reads. JSONB keeps related evidence together, while columns used for sorting, linking and aggregation stay relational.

## Authentication and defensive controls

1. An anonymous session receives a random synchronizer token. Every write checks the exact Origin and compares the token in `X-CSRF-Token`. The browser uses same-origin routing and receives no cross-origin credential grant.
2. Registration validates name, email and password, optionally verifies a Turnstile result and hostname, and hashes the password using bcrypt cost 12. The database resolves concurrent attempts with a unique email constraint. Login uses a dummy hash when the account is missing.
3. Authentication regenerates the session ID and token. The signed cookie is HTTP-only, host-only, SameSite=Lax and Secure in production. Sessions have an absolute eight-hour limit, extended to seven days by Remember me. Every private request checks the current user, role and auth_version. A stale or deleted user cannot keep access through an old session.
4. Password recovery issues 32 random bytes. Only a digest is stored. Brevo receives the destination and a link whose token is a URL fragment, keeping it out of the normal server request path. The client removes the fragment after reading it. Reset locks the user and consumes a valid token exactly once. Change and reset update the hash and auth_version, delete tokens and revoke sessions transactionally.
5. User-facing records always use the server session’s owner ID. SQL values use parameters and sortable columns come from fixed lists. React renders text without injecting uploaded markup. Job links allow only HTTP(S). API responses disable caching. Unexpected errors expose no stack or input values. Logging includes request method and error class only.
6. The API applies IP limits, including 480 requests per minute, 15 shared credential attempts per 15 minutes, eight registrations per hour and five recovery emails per 15 minutes. Analysis and chat add per-user limits. These counters live in one process. Put shared limits at the trusted edge before scaling horizontally. Shared NAT addresses can hit IP limits earlier.
7. The admin view exposes aggregate usage, database connectivity, process uptime and the instance’s in-memory operational error count. It has no endpoint for reading users’ resume text. The database administrator grants roles separately.

## Document isolation

Multer accepts one file in memory. At most eight multipart requests per instance can enter the upload reader simultaneously. A PDF or DOCX must pass size, suffix, MIME, signature and parser checks. No client path is used for disk access. Up to five extra files can queue for at most 12 seconds. One child runs at a time by default. Each starts with a minimal environment, no inherited Node flags, a 128 MiB V8 old-space cap, filesystem read permissions scoped to parser code and module directories, and a ten-second watchdog. A child communicates through structured IPC. Standard output and error are discarded. Native PDF canvas modules need the add-on permission. A V8 heap cap does not cover every native allocation. Use host memory limits and a dedicated sandbox for higher-risk workloads.

PDF.js reads up to 20 pages, uses token coordinates and line endings for spacing, and counts large gaps. Encrypted content requests an unlocked copy. DOCX inspection streams archive entries with path, encryption, duplicate and decompression checks (500 entries, 8 MiB per entry, 24 MiB cumulative). Mammoth traverses paragraphs, numbering and tables with external file access disabled. The extractor rejects empty, unreadable, overly garbled and excessive documents. It requires at least 12 Unicode letters and three tokens, with a maximum of 60,000 characters. This is a readability floor, not an 80-character rule. Image-only content needs manual text. Lists and column order remain approximate.

## Performance and growth

The pool defaults to eight connections. On a small hosted database, start with five per web instance and keep capacity for administration and migrations. Size the combined pools against your provider limit. Database sessions permit a reverse proxy to distribute traffic across healthy instances with a common session secret and shared database. No sticky sessions are necessary. A load balancer can route only to ready processes and drain old instances on deployment. The included blueprint provisions one instance. Each extra instance creates a separate document queue and rate-limit store. The browser retains its own unsaved state.

Consider indexed full-text search for large histories, cursor pagination for deep pages, a shared edge limiter, hardened process containers, email delivery monitoring, accessibility testing with assistive technology and a reviewed multilingual skill dictionary as usage grows. Measure before adding infrastructure.
