# Deploy: Vercel (frontends) + Render (API) + Supabase (database)
# Repo: https://github.com/Zubair121Md/B2B
# NEVER commit real secrets — set them in Render / Vercel dashboards only.

---

## Architecture (free tier launch → ~300 users)

| Layer | Platform | Free tier fit (~150 active + 150 burst = 300) |
|-------|----------|-----------------------------------------------|
| Customer + Admin PWA | **Vercel** Hobby | Fine for 300 users; global CDN |
| Backend API | **Render** Free | OK for launch; cold starts after 15 min idle — upgrade to Starter ($7) when daily active users grow |
| Database | **Supabase** | Free tier supports this scale; upgrade to Pro before heavy report traffic |
| Redis (optional) | **Upstash** Free | 10k commands/day — enough for rate limits + report cache at launch |

**Scale path:** Render Starter → Supabase Pro → Upstash pay-as-you-go → Vercel Pro (only if bandwidth limits hit).

---

## 1. Supabase (your project)

Project ref: `xwottiuypnhkywrswsql`  
Project URL: `https://xwottiuypnhkywrswsql.supabase.co`

### Render API env vars (paste in dashboard — not in git)

| Variable | Value |
|----------|--------|
| `SUPABASE_URL` | `https://xwottiuypnhkywrswsql.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API → **service_role** |
| `DATABASE_URL` | Settings → Database → **Session pooler** URI (port 5432) |
| `DIRECT_URL` | Settings → Database → **Direct connection** URI (port 5432, host `db.xwottiuypnhkywrswsql.supabase.co`) |

Use **Session pooler** for `DATABASE_URL` at runtime. Use **Direct** for `DIRECT_URL` (Prisma migrations only).

Password with `@` must be URL-encoded as `%40` in connection strings.

`SUPABASE_ANON_KEY` is **not** needed by this stack today (API uses Prisma + Postgres). Keep it for future Realtime/Storage client features only — never put service_role or anon keys in frontend env unless using Supabase client directly.

### First-time DB setup (from your laptop)

```bash
cd ppf-backend-api
# Copy .env.example → .env and fill values locally (gitignored)
npx prisma migrate deploy
npx prisma db seed
```

---

## 2. Render — backend only

1. [dashboard.render.com](https://dashboard.render.com) → **New → Blueprint**
2. Connect `Zubair121Md/B2B` → uses root `render.yaml` (API only, **free** plan)
3. When prompted, enter secrets:

```
DATABASE_URL
DIRECT_URL
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
REDIS_URL          (optional — Upstash)
RAZORPAY_KEY_ID
RAZORPAY_KEY_SECRET
RAZORPAY_WEBHOOK_SECRET
FRONTEND_CUSTOMER_URL   ← set AFTER Vercel deploy (step 3)
FRONTEND_ADMIN_URL      ← set AFTER Vercel deploy (step 3)
```

4. After deploy, note API URL: `https://ppf-backend-api.onrender.com` (or your service name)

**Razorpay webhook:** `https://ppf-backend-api.onrender.com/webhooks/razorpay`

---

## 3. Vercel — both frontends

Create **two** projects from the same GitHub repo:

### Project A — Customer PWA

| Setting | Value |
|---------|--------|
| Root Directory | `ppf-customer-pwa` |
| Framework | Next.js (auto) |
| Build | `npm run build` |

**Environment variable:**

```
NEXT_PUBLIC_API_URL=https://ppf-backend-api.onrender.com
```

(No trailing slash. Rebuild after changing.)

### Project B — Admin PWA

| Setting | Value |
|---------|--------|
| Root Directory | `ppf-admin-pwa` |
| Framework | Next.js (auto) |

**Environment variable:**

```
NEXT_PUBLIC_API_URL=https://ppf-backend-api.onrender.com
```

### After Vercel deploy — update Render CORS

In Render → `ppf-backend-api` → Environment:

```
FRONTEND_CUSTOMER_URL=https://your-customer-app.vercel.app
FRONTEND_ADMIN_URL=https://your-admin-app.vercel.app
```

Redeploy API so CORS + auth cookies match your Vercel URLs.

---

## 4. Local development

```bash
# Backend
cd ppf-backend-api && cp .env.example .env   # fill from Supabase dashboard
npm run dev

# Customer PWA (port 3002)
cd ppf-customer-pwa && cp .env.example .env.local
npm run dev

# Admin PWA (port 3001)
cd ppf-admin-pwa && cp .env.example .env.local
npm run dev
```

---

## 5. Post-deploy checklist

- [ ] `prisma migrate deploy` + `prisma db seed` on Supabase
- [ ] Render `/health` returns 200
- [ ] Vercel customer + admin sites load
- [ ] Render `FRONTEND_*_URL` matches exact Vercel URLs
- [ ] Login works on both PWAs (cross-origin cookies use `SameSite=None`)
- [ ] Razorpay webhook configured
- [ ] **Rotate DB password + Supabase service_role** if secrets were ever pasted in chat

---

## Security reminder

Secrets live only in:

- Render dashboard (API)
- Vercel dashboard (`NEXT_PUBLIC_API_URL` only — public by design)
- Local `.env` / `.env.local` (gitignored)

Never commit passwords, `service_role`, or `JWT_*` to GitHub.
