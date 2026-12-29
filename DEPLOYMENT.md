# Deploying ResumeLens AI

These instructions prepare a personal portfolio deployment. The included configuration is a starting point for your accounts. No platform resources, remote repository, domain, live email sender or bot credentials are provisioned by the ZIP.

## Free plan checks

Provider pages reviewed on **29 December 2026**. Limits and terms can change. Recheck each linked page and your account dashboard before deployment, especially regional availability, usage ceilings and commercial-use rules.

| Service | Published free allowance or restriction | Practical choice |
| --- | --- | --- |
| [Vercel Hobby](https://vercel.com/docs/plans/hobby) and [limits](https://vercel.com/docs/limits) | 100 GB fast data transfer and 1,000,000 edge requests in the included monthly usage. External rewrite timeout 120 seconds. | Use static Vite assets and a fixed [external rewrite](https://vercel.com/docs/rewrites) for your own backend. Review [fair use](https://vercel.com/docs/limits/fair-use-guidelines) before launch. |
| [Render Free](https://render.com/docs/free) | 750 free instance hours per workspace per calendar month. Idle services spin down after 15 minutes. Waking can take about one minute. Storage is ephemeral. | Use one web service, a single parser child and no persistent local files. Share the hours carefully with other services. |
| [Neon Free](https://neon.com/pricing) | The pricing page lists 100 CU-hours and 5 GB public egress per project per month, 1 GB of Postgres storage per project and 20 GB total. | Use one project and a small pool. Monitor stored resume versions and JSON reports. |
| [Brevo Free](https://www.brevo.com/pricing/) | Up to 300 emails daily, subject to sender approval and account limits. | Use transactional password recovery only. Monitor delivery failures. |
| [Cloudflare Turnstile Free](https://developers.cloudflare.com/turnstile/plans/) | Up to 20 widgets per account, unlimited challenges. | One managed widget for registration. Allow only your actual frontend hostname. |

The suggested configuration targets no mandatory recurring charge while eligible and within quotas. Cold starts, suspension and quota exhaustion are possible. Do not use synthetic requests to prevent idle suspension. Free instances may be unsuitable for simultaneous file processing or production availability requirements. Run load tests locally only.

## 1. Prepare GitHub and the database

1. Run the tests and build locally. In VS Code review the tracked changes, particularly `git status --short`. Keep actual `.env` files, private documents and build artifacts out of version control. Initialize Git if necessary, create a private repository you control on GitHub, commit the reviewed source and push your chosen branch.
2. Create a Neon project in a region near the Render service. Retain the direct owner connection for migrations only. Use a separate runtime login. Do not place owner credentials on Render or Vercel.
3. Use the owner URL with `sslmode=verify-full` in a private terminal. Neon may also provide `channel_binding=require`. Use the parameters supported by your version of pg and keep certificate verification enabled. Preserve URL-encoded passwords. In the local root run the following, with the actual owner URL entered at the prompt.

   ```powershell
   $env:MIGRATION_DATABASE_URL = Read-Host "Neon direct owner URL"
   npm run db:init
   Remove-Item Env:MIGRATION_DATABASE_URL
   ```

4. Use a dedicated SQL-created `resumelens_app` login without owner or schema creation rights. For example, in psql as the owner run `CREATE ROLE resumelens_app LOGIN;` and `\password resumelens_app`. Choose a new random password. Run [grants.sql](server/scripts/grants.sql) as that owner in the application database. For a dedicated database confirm PUBLIC cannot create objects in the public schema and the runtime role has no inherited elevated memberships. The runtime grants exclude changing users.role, changing past scores and editing version text.
5. Use the pooled Neon hostname and that runtime role for `DATABASE_URL`, with verified TLS. Leave `MIGRATION_DATABASE_URL` and `TEST_DATABASE_URL` unset in production. For later releases, add a numbered SQL migration, back up the database, run migrations once and review runtime privileges before switching traffic.

## 2. Configure providers

- Reserve the final Vercel hostname or custom domain before setting `APP_ORIGIN`. A preview deployment on another origin will fail CSRF checks. Use separate credentials, storage and an explicit origin for staging.
- Create and verify a Brevo sender. Set the sender address and transactional API key only on Render. The server sends to Brevo’s HTTPS API. A reset email goes to the account address and contains a fragment link valid for 20 minutes. Only the newest link works. Diagnose missing messages in Brevo’s delivery activity. Do not log URLs, secrets or messages.
- Create a managed Turnstile widget. Add the Vercel hostname without a scheme. Store its private secret on Render and its public site key as `VITE_TURNSTILE_SITE_KEY` on Vercel. Rebuild the frontend after changing this key. Both values are necessary for registration verification. The server checks Cloudflare’s response and hostname. No resume data is sent to these services.

## 3. Render backend

Connect the GitHub repo as a Blueprint using [render.yaml](render.yaml), or create a Node web service with the repository root as its working directory. Build using `npm ci -w server --omit=dev` and start using `npm run start -w server`. Use Node 24 LTS, the provider’s PORT and health path `/api/ready`. The server binds to 0.0.0.0. This configuration serves the API only.

| Runtime setting | Value |
| --- | --- |
| NODE_ENV | production |
| DATABASE_URL | Neon pooled login for the restricted role |
| SESSION_SECRET | Blueprint-generated secret or at least 48 random bytes encoded as hex. All replicas need the same value. Rotating it signs everyone out. |
| APP_ORIGIN | Exact HTTPS frontend origin without path or trailing slash |
| TRUST_PROXY_HOPS | Start with 1 for the immediate trusted Render ingress. Verify that it overwrites forwarded protocol and client address headers. |
| DB_POOL_SIZE, EXTRACTION_WORKERS | 5 and 1 respectively |
| BREVO_API_KEY, BREVO_SENDER_EMAIL | Transactional key and verified sender |
| BREVO_SENDER_NAME | Optional, defaults to ResumeLens AI |
| TURNSTILE_SECRET_KEY | Private widget secret |
| SERVE_CLIENT | false or unset |

The production server requires HTTPS for application API traffic. Its session cookie uses the `__Host-` prefix, Secure, HTTP-only, path /, no Domain and SameSite=Lax. Reverse proxies must preserve the original Origin, cookies and request body, set the correct protocol and forward Set-Cookie unchanged. Inspect the actual proxy chain before changing the hop count. If requests share the Vercel edge IP, add a trusted edge policy for client IP rate limits. Blindly trusting forwarded addresses can enable spoofing. Do not enable unrestricted CORS, turn off Secure, or bypass the origin checks.

## 4. Vercel frontend

Edit the single example Render hostname in [vercel.json](vercel.json) to the assigned HTTPS service host and commit the change. Keep the fixed `/api/:path*` rewrite before the SPA fallback. The project root is the monorepo root. Import it into Vercel, select Node 24 and use the included install, build and output settings (`npm ci`, `npm run build` and `client/dist`). The only client environment setting is the public Turnstile key. All VITE-prefixed values are readable by browser users.

This routes browser API requests to the same frontend host. Static assets use hashed names and long immutable caching. API responses explicitly disable storage. The static frontend sets its own content security policy since Helmet on the backend cannot protect an HTML page served by another service. If your provider enforces a smaller body limit than the app, use pasted text while investigating ingress configuration.

## 5. Verify before sharing

1. Open `/api/health` and `/api/ready` on the frontend URL. Both should return 200. A waking backend may return a temporary response. The login screen waits for the session and retries two safe reads with backoff. **Retry** remains available.
2. Register a test account with a real bot challenge. Confirm the secure cookie is issued to the frontend host and the session survives refresh. Verify rejected requests without a valid CSRF token.
3. Analyze synthetic PDF, DOCX and pasted text, including a file close to 5 MiB. Verify the deployment’s rewrite and upload limits. Check report navigation, saved versions, tracker links, comparison warnings and assistant context.
4. Request a password reset to an address you control. Check verified sender delivery, single use, old-session invalidation, and recovery after a cold start.
5. Confirm normal users cannot open admin data, then promote your own account as owner if appropriate. Remove synthetic accounts and monitor aggregate errors and provider usage.

Protect database backups and restrict log access. Set a retention policy appropriate to the people using the site. Deleting records in the app does not retroactively remove managed backups. Before accepting sensitive public traffic, review provider privacy obligations, recovery procedures, abuse controls and resource isolation. The load test in this repository measured one local instance only.
