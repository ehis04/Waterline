# Staging deploy

Staging runs on free tiers only:

| Part | Host | Plan | Region |
|---|---|---|---|
| Web app (`apps/web`, Next.js) | Vercel | Hobby (free) | automatic |
| API (`services/api`, FastAPI) | Render | Free web service | Frankfurt |
| Database | Supabase | Free | EU |

Free-tier limits to expect:

- Render free services sleep after 15 minutes without traffic. The first request after that takes about a minute while the API wakes up.
- Supabase free projects pause after a week without activity. Resume them from the Supabase dashboard.
- Vercel Hobby is for non-commercial use. Move to Pro before charging customers.

Set the services up in this order, because each step needs a URL from the one before.

## 1. Database connection string (Supabase)

Render can only reach Supabase through its connection pooler. The direct address (`db.<project>.supabase.co`) does not work from Render.

1. In the Supabase dashboard, open the project and click **Connect**.
2. Choose **Session pooler** and copy the URI. It looks like
   `postgresql://postgres.<project-ref>:[YOUR-PASSWORD]@aws-0-<region>.pooler.supabase.com:5432/postgres`.
3. Replace `[YOUR-PASSWORD]` with the database password and add `?sslmode=require` to the end.

Keep this string out of the repository and out of chat. It goes into Render only.

## 2. API on Render

The repository has a Blueprint (`render.yaml`) and a Dockerfile (`services/api/Dockerfile`).

**With the Blueprint (recommended)**

1. Render dashboard: **New** > **Blueprint**, connect GitHub, pick the `Waterline` repository, branch `main`.
2. Render reads `render.yaml` and asks for two values:
   - `DATABASE_URL`: the Session pooler string from step 1.
   - `CORS_ALLOW_ORIGINS`: type `*` for now (allows any site); it is replaced in step 4.
3. Click **Apply**. The first build takes a few minutes.

**By hand (same result)**

| Setting | Value |
|---|---|
| Service type | Web Service |
| Source | GitHub repository `Waterline`, branch `main` |
| Language / runtime | Docker |
| Region | Frankfurt (EU Central) |
| Root directory | empty (repository root) |
| Dockerfile path | `./services/api/Dockerfile` |
| Docker build context | `.` |
| Instance type | Free |
| Health check path | `/health/live` |

Environment variables:

| Name | Value | Secret |
|---|---|---|
| `DATABASE_URL` | Supabase Session pooler string | yes |
| `CORS_ALLOW_ORIGINS` | the Vercel URL from step 3, e.g. `https://waterline.vercel.app` | no |
| `SEED_SYNTHETIC` | `true` | no |

Render sets `PORT` itself. There are no build or start commands to enter: the Dockerfile builds the app, and on every start `services/api/start.sh` runs the database migrations (`alembic upgrade head`), loads the synthetic portfolios when `SEED_SYNTHETIC=true` (safe to repeat), and starts the server.

Check it: open `https://<service>.onrender.com/health/live`. It should return `"status":"live"`.

## 3. Web app on Vercel

1. Vercel dashboard: **Add New** > **Project**, import the `Waterline` repository.
2. Settings on the import screen:

| Setting | Value |
|---|---|
| Framework preset | Next.js |
| Root directory | `apps/web` (click **Edit** and pick the folder; this is the path inside the repository) |
| Build command | default (`next build`) |
| Output directory | default |
| Install command | default (pnpm is detected from `pnpm-lock.yaml`) |

Environment variables:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | the Render URL, e.g. `https://waterline-api.onrender.com` (no trailing slash needed) |

3. Click **Deploy**.

`NEXT_PUBLIC_API_URL` is read at build time. After changing it, redeploy (Deployments > the latest one > **Redeploy**). The web app also proxies same-origin `/v1/*` requests to this URL (`apps/web/next.config.ts`).

No Supabase keys are needed in Vercel: the web app talks only to the API, and the API alone talks to the database.

## 4. Allow the web app to call the API

Back in Render, open the service > **Environment**, set `CORS_ALLOW_ORIGINS` to the Vercel production URL (for example `https://waterline.vercel.app`) and save. Render redeploys on its own. Several origins can be given comma-separated.

Vercel preview deployments have their own URLs. Add one to `CORS_ALLOW_ORIGINS` if a preview needs to call the API directly.

## Updating

Both hosts deploy automatically when `main` changes. Database migrations run on each API start, so a merged migration is applied on the next Render deploy.

## Running the container locally

```bash
docker build -f services/api/Dockerfile -t waterline-api .
docker run --rm -p 8000:8000 -e DATABASE_URL=... -e SEED_SYNTHETIC=true waterline-api
```
