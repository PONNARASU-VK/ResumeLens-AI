# Verification report for v2.2.0

**Run date** 29 December 2026, using synthetic inputs. The results describe a local build and one local Express instance. No load was sent to external hosting or email services.

## Automated results

| Command | Passed | Failed | Coverage |
| --- | ---: | ---: | --- |
| `npm test` | 18 | 0 | Scoring, matching, integrity, language, contact and chatbot unit tests |
| `npm run test:api` | 19 | 0 | HTTP requests against PostgreSQL, auth, isolation, uploads, CRUD, admin, configuration and local provider doubles |
| `npm run test:e2e` | 8 | 0 | Playwright against the built React application with a real API and local PostgreSQL |
| `npm run test:proxy` | 1 | 0 | Live Vite development proxy, malformed PDF followed by a short valid PDF |
| **Total** | **46** | **0** | Load requests are reported separately. |

`npm run build` completed with Vite 8.4.6. The main JavaScript bundle was 89.58 kB gzip, the lazy workspace chunk 13.30 kB and CSS 7.48 kB. `npm audit` reported zero known vulnerabilities at the time of the run. This is a dependency advisory check, not assurance against all security issues.

### Environment and reproduction

- Debian Linux x86-64, Node 24.22.3, npm 11.19.1, PostgreSQL 17.12 and headless Chromium 156.0.8078.79. Two CPU cores available, 8 GiB container memory limit, local loopback database and HTTP requests, pool size 8, one extraction child.
- Follow [README](README.md) to install, configure and migrate. Tests require local development mode. `TEST_DATABASE_URL` can specify a separate loopback PostgreSQL database with a schema-creating owner. Tests otherwise use `DATABASE_URL`. Integration, browser and load runs create a random schema in the selected database and drop that schema at exit. Use a dedicated local development database.
- Run the four commands above. Build first for the browser suite. Playwright uses `CHROMIUM_PATH`, the installed Linux Chromium when available or the Playwright browser. Set `CAPTURE_DIR` to a writable folder to retain synthetic screenshots. The proxy check requires `npm run dev` in another terminal on the default URLs with Turnstile off.
- Run `npm run test:load` locally. The test uses 50 loopback addresses, 127.0.0.1 through 127.0.0.50, to model distinct clients with actual IP limits enabled. An operating system that lacks those loopback bindings may need Linux or WSL. No CAPTCHA service is contacted. Login compares real bcrypt cost-12 hashes.

### What the suites established

- The calculated 56/70 example gives 80. Thresholds at 80% action-led and 40% quantified bullets, linear partial points, duplicate handling, headings, missing job evidence, case and aliases, zero bullets, phone formats, dates, weak/strong resumes and Unicode are covered.
- The assistant uses job evidence from the selected owner. Tests switch reports, analyze a different job, ask about missing or matched terms and score deductions, check follow-ups and unsupported questions, and cover missing report or description. The browser submits the previously selected File after navigating away and back.
- API checks cover anonymous access, session rotation, hashed credentials, login/logout, expiration, duplicate email, origin and CSRF, throttling, role changes, account deletion, password changes and reset-token expiry and reuse. Separate accounts cannot access or link each other's reports, versions or jobs. SQL punctuation in names and searches is treated literally. Pagination, sorting, invalid status, unsafe URL and invalid date cases are included.
- Synthetic PDFKit and DOCX documents exercise a valid sub-80-character PDF, list paragraphs, malformed files, password protection, missing text layer, oversized input, false file type and invalid ZIP. The malformed documents return errors and the API remains ready. Structured child IPC and fixed child flags prevent stdout or watch-mode output from contributing to text. The startup script and PDF reader use no shell-dependent command construction.
- Browser coverage includes 1366×850 and 1280×820 desktop, 768px tablet, 390px and 320px mobile widths. Tests check loading, validation errors, empty states, reports, the mobile drawer, horizontal overflow, document retention, report switching, chat cleanup, saved text and versions, comparison, application links, editing and deletion, password recovery via a test inbox, admin and profile changes. Browser page errors are collected.
- Additional manual configuration checks ran migrations twice, verified a no-op repeat, exercised the built app with the restricted SQL role and checked secure host-prefixed cookies and HTTP readiness. Production-style forwarding was simulated locally. The private preview process responded on the machine’s non-loopback address.

### Defects corrected during verification

The first build referenced a removed font export. Early tests caught a decorative-divider scoring miss, a Node runtime option incompatible with Mammoth, a React hook-order error in the version picker, stale application data on reopening a dialog, and a focus rule that hid the assistant. The affected suites were rerun after correction. The final counts above reflect the corrected project.

## Concurrent workload

Fifty distinct users were provisioned before timing. Each wave issued 50 concurrent requests and waited for all responses before starting the next. Analysis included **46 pasted resumes, two generated PDFs and two generated DOCX files** with job matching and explicit version saving. Chat and job creation used the resulting reports. The client and API shared a Node process. Timing includes local HTTP round trips and response parsing. P95 uses nearest rank.

| Wave | Successful | Failed | Mean ms | Median ms | P95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Session | 50 | 0 | 89.00 | 90.30 | 109.66 |
| Login | 50 | 0 | 3811.28 | 3838.45 | 6835.57 |
| Dashboard | 50 | 0 | 146.42 | 139.09 | 167.96 |
| Analysis and save | 50 | 0 | 344.30 | 248.56 | 1116.36 |
| Assistant | 50 | 0 | 84.86 | 85.27 | 90.29 |
| Create application | 50 | 0 | 83.59 | 84.32 | 88.26 |
| History | 50 | 0 | 65.34 | 65.80 | 69.60 |
| Filtered applications | 50 | 0 | 71.13 | 72.33 | 76.63 |
| Dashboard refresh | 50 | 0 | 92.85 | 94.08 | 100.89 |
| Logout | 50 | 0 | 39.90 | 36.55 | 55.83 |
| **Overall** | **500** | **0** | **482.87** | **86.53** | **3639.32** |

Elapsed time was 9.91 seconds. Combined Node client/API CPU time was 15.30 seconds. The process started the timed workload at 81.50 MiB RSS and its high-water mark was 115.39 MiB. This measurement excludes PostgreSQL and the disposable extraction processes. Login dominated latency under the simultaneous bcrypt workload. Keep hashing strength intact and budget CPU capacity for login bursts.

## Limits of verification

- No live Vercel, Render, Neon, Brevo or Cloudflare credentials were used. The integration tests use local doubles for remote delivery and bot verification. Public DNS, TLS, real cold starts, ingress file limits, provider quotas, sender deliverability and load balancing remain unverified.
- Tests ran on Linux, not native Windows, Safari, Firefox, iOS or Android. PowerShell instructions and Windows-specific process behavior need a native run. The Vite proxy smoke test ran on Linux. Actual terminal watch messages were not injected into a process.
- This was a short mixed workload. It does not establish 50 simultaneous binary extractions, sustained throughput, memory on a free host or availability. Saturated queues can reject excess documents. Hard child crashes, resource exhaustion, full decompression ceilings, long-running timeout behavior, failover and real network partitions were not forced.
- No independent penetration test, professional accessibility audit or exhaustive corpus validation was performed. The analysis is deterministic and limited by English patterns, known terms and available text structure. Scanned documents require pasted text. Results cannot establish hiring outcomes.
