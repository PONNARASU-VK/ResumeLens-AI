# ResumeLens AI v2.2

A PERN workspace for job seekers who want to see which parts of a resume need attention and which version they used for each application. The readiness score is an estimate calculated from explicit rules. It does not reproduce an employer’s applicant tracking system or predict selection.

## What you can do

- Register, sign in, recover access through Brevo, update your profile or password, and delete your account.
- Upload a PDF or DOCX up to 5 MiB, paste text, or re-analyze a saved version. Add a job description to compare terms. A title alone never activates the match score.
- Expand each of six categories for the evidence, point losses, limitations and changes to consider. Ask the floating assistant about the selected report, switch reports or clear the conversation.
- Save text by choice, add versions, inspect them, compare scores, rename a resume or remove it. Search and delete historical reports separately.
- Log applications manually, link a version and a report, and filter or sort the tracker. The overview summarizes real analyses, score trends and recent application updates. Administrators get aggregate counts and service health.

No generative AI provider or subscription is required. The English-language scoring rules and assistant run inside the backend. No document editor, OCR service, employer integration or resume generator is included.

## Local setup on Windows PowerShell

Use Node.js **24 LTS** (24.15 or newer in the 24 line, tested on 24.22.3), npm 11 and **PostgreSQL 15 or newer** (tested on 17.12). PostgreSQL 15 introduced the column-specific foreign key action used here. Install PostgreSQL with the database server and command line tools. Remember your administrator password. Git and VS Code are useful for editing.

1. Extract the archive. In PowerShell open the directory containing this file, the root `package.json` and the `client` and `server` folders.

   ```powershell
   Expand-Archive .\ResumeLens-AI-v2.2.zip -DestinationPath .\portfolio
   Set-Location .\portfolio\ResumeLens-AI
   node --version
   npm --version
   npm ci
   ```

2. Start PostgreSQL from Windows Services if necessary. Open SQL Shell (psql) as the local administrator or use the following command, adjusting the major version. Connect to the default `postgres` database.

   ```powershell
   & "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -d postgres
   ```

   For a new, isolated development database, run these commands **inside psql**. The password prompt keeps the password out of SQL history.

   ```sql
   CREATE ROLE lens_dev LOGIN;
   \password lens_dev
   CREATE DATABASE resumelens OWNER lens_dev;
   \q
   ```

3. Copy the examples. Generate a random session secret locally. Do not share the output or put it in a client file.

   ```powershell
   Copy-Item server\.env.example server\.env
   Copy-Item client\.env.example client\.env
   node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
   notepad server\.env
   ```

   Set `SESSION_SECRET` to the generated value and set `DATABASE_URL` to `postgresql://lens_dev:ENCODED_PASSWORD@localhost:5432/resumelens`. Replace the placeholder. Encode only the password portion. For example `@` becomes `%40`, `#` becomes `%23`, `/` becomes `%2F`, `%` becomes `%25`. You can use `[Uri]::EscapeDataString((Read-Host "Database password"))` in a private terminal. Clear the visible output afterwards. A raw # starts a comment in an unquoted environment value. Leave `MIGRATION_DATABASE_URL` and `TEST_DATABASE_URL` empty for this dedicated development owner. Keep `APP_ORIGIN=http://localhost:5173` with no trailing slash.

   Leave both Turnstile keys empty for local work. Recovery requires a Brevo key and verified sender. The application reports when mail is unconfigured. No reset link is printed to a terminal.

4. Run the database migrations and start both servers from the project root.

   ```powershell
   npm run db:init
   npm run dev
   ```

   Open [http://localhost:5173](http://localhost:5173). Choose **Create account**. No users or passwords are seeded. The API runs at [http://localhost:4000](http://localhost:4000), with [liveness](http://localhost:4000/api/health) and [database readiness](http://localhost:4000/api/ready). A healthy response contains `{"ok":true}`. Stop the launcher with Ctrl+C.

   Separate terminals are supported with `npm run start -w server` and `npm run dev -w client`. The shared launcher starts the Node and Vite entry points directly using the current Node executable and shell-free argument arrays. It does not depend on a nested cmd.exe invocation, Node watch mode or a globally installed Vite. Restart after changing server code or environment variables.

5. Optional administrator access requires an existing account. Sign up normally. As the database owner, replace the example address and run the following against `resumelens`. Verify the row returned and sign in again. Use role `'user'` to remove access.

   ```sql
   UPDATE users SET role='admin', updated_at=now()
   WHERE email='your-registered-address@example.test' RETURNING id, role;
   ```

## Try a complete workflow

Use a synthetic resume such as the text in [sample.mjs](server/test/sample.mjs). Choose **Analyze resume → Paste text**, add `Required: React, PostgreSQL. Preferred: Docker.` and opt in to save the text under a name. Open the content category and ask “Why did I lose points?” Visit Overview and return to see the retained inputs. Under My resumes choose Add version, analyze again, then compare two reports in Analysis history. Add an application, choose the relevant resume version and report, and update the status yourself.

The analysis form and assistant live in memory while navigating. Refreshing clears unsaved inputs and chat messages. The actual uploaded binary is never stored in the database. Each analysis saves a derived report, the target title and a job comparison fingerprint. Deleting a saved resume removes its text versions while retaining historical reports. Application descriptions and personal notes are stored if you submit them. Clear analysis only resets the working form. Account deletion removes the user and associated application data.

## Checks and build

```powershell
npm test
npm run test:api
npm run build
npx playwright install chromium
npm run test:e2e
npm run test:load
npm audit
```

Run `npm run test:proxy` in a second terminal with the development servers running and both bot keys off. Integration, browser and load tests require a local, nonproduction database owner with permission to create a schema. Each run uses a randomly named isolated schema. The proxy smoke test creates and removes its own synthetic account through localhost. Load testing uses multiple loopback addresses. See [the test report](TEST-REPORT.md) for prerequisites, measured results and limitations.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| PowerShell blocks npm.ps1 | Call `npm.cmd ci` or `npm.cmd run dev` from the same folder. Keep security policy intact. |
| psql is unavailable | Use SQL Shell or the full path under PostgreSQL’s bin folder. |
| Connection refused, unavailable or no table | Check Windows Services, database name, port and encoded password. Run `npm run db:init` as the owner, then check readiness. |
| A port is in use or Vite reports a proxy failure | Stop a duplicate launcher, verify port 4000 responds, and restart from the root. The frontend uses a strict port and proxies to 127.0.0.1. |
| Session check failed | Use the exact configured origin, allow first-party cookies and refresh. localhost and 127.0.0.1 are different origins. |
| Recovery email missing | Check Brevo sender verification, quota, spam folder, service error count and the newest link. Links expire after 20 minutes. |
| A PDF or Word file is rejected | Export a text-based copy, remove encryption, reduce complexity or paste the text. Verify the browser reports the correct MIME type. |
| Browser executable missing | Install Chromium as above or set `$env:CHROMIUM_PATH` to a compatible executable. |
| Analysis looks incomplete | Check extracted text, section headings, bullet markers and English terminology. Expand the details to see which checks fired. |

## Technical guide

- [Architecture, schema, security and scaling](ARCHITECTURE.md)
- [HTTP API contracts](API.md)
- [Scoring rules and assistant](SCORING.md)
- [Free-tier deployment and production checks](DEPLOYMENT.md)
- [Test results](TEST-REPORT.md)

The client uses React, React Router, Fetch, Lucide icons, locally served Inter fonts, CSS and Vite. The server uses ES modules, Express 5, node-postgres, Multer, PDF.js, Mammoth, yauzl, express-session, connect-pg-simple, bcrypt, Helmet and express-rate-limit. The npm workspaces share a root lockfile. Tests use node:test, Playwright and generated PDFKit and docx fixtures.
