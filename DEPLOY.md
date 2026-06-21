# Deploy Purple Patch Farms to Render + Supabase

Repo: [github.com/Zubair121Md/B2B](https://github.com/Zubair121Md/B2B)

---

## 1. Supabase setup (do this first)

### Create project

1. [supabase.com](https://supabase.com) → **New project**
2. Name: `purple-patch-farms-prod`
3. Region: **South Asia (Mumbai)** `ap-south-1`
4. Save the database password in a password manager

### Values to copy into Render (API service env vars)

| Render env var | Where in Supabase |
|----------------|-------------------|
| `DATABASE_URL` | **Project Settings → Database → Connection string → URI** → choose **Transaction pooler**, port **6543**, mode **Session** or **Transaction**. Append `?pgbouncer=true` if using transaction mode. |
| `DIRECT_URL` | Same page → **Direct connection**, port **5432** (used by Prisma migrations only) |
| `SUPABASE_URL` | **Project Settings → API → Project URL** e.g. `https://pogqdqakvsgevzyqexkh.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | **Project Settings → API → service_role** (secret — backend only, never in frontend) |

Example connection strings:

```bash
# Pooled — runtime (DATABASE_URL)
postgresql://postgres.PROJECT_REF:YOUR_PASSWORD@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true

# Direct — migrations (DIRECT_URL)
postgresql://postgres.PROJECT_REF:YOUR_PASSWORD@aws-0-ap-south-1.pooler.supabase.com:5432/postgres
```

Replace `PROJECT_REF` with your project ref (e.g. `pogqdqakvsgevzyqexkh`).

### After first API deploy — seed database

From your machine (with `DIRECT_URL` set):

```bash
cd ppf-backend-api
export DIRECT_URL="postgresql://..."
export DATABASE_URL="$DIRECT_URL"
npx prisma migrate deploy
npx prisma db seed
```

Default users after seed:

| Role | Email | Password |
|------|-------|----------|
| Super Admin | admin@purplepatchfarms.com | Admin@123 |
| Test Buyer | buyer@test.com | Buyer@123 |
| Driver | driver@ppf.com | Driver@123 |

### Supabase optional (not wired in code yet — do before Sprint 3 completion)

- **Realtime**: Database → Replication → enable `orders`, `shipments`
- **Storage**: Create bucket `delivery-proofs` (private) for driver proof photos
- **RLS**: Enable on all tables; API uses direct Postgres via Prisma (not anon key)

---

## 2. Upstash Redis (recommended for production)

1. [upstash.com](https://upstash.com) → Create database → region **ap-south-1**
2. Copy **Redis URL** (`rediss://...`) into Render env var `REDIS_URL`

Without Redis the API still runs; rate limits and report cache degrade gracefully.

---

## 3. Razorpay

| Render env var | Source |
|----------------|--------|
| `RAZORPAY_KEY_ID` | Razorpay Dashboard → API Keys (test: `rzp_test_...`) |
| `RAZORPAY_KEY_SECRET` | Same page (secret) |
| `RAZORPAY_WEBHOOK_SECRET` | Dashboard → Webhooks → Add webhook |

**Webhook URL** (after API is live):

```
https://ppf-backend-api.onrender.com/webhooks/razorpay
```

Events: `payment.captured`, `payment.failed`, `payment_link.paid`

---

## 4. Render deploy

### Option A — Blueprint (recommended)

1. Push this repo to GitHub
2. [dashboard.render.com](https://dashboard.render.com) → **New → Blueprint**
3. Connect `Zubair121Md/B2B` — Render reads `render.yaml`
4. When prompted, fill **sync: false** secrets:
   - `DATABASE_URL`, `DIRECT_URL`
   - `REDIS_URL`
   - `RAZORPAY_*`
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
5. Deploy all 3 web services + cron

### Option B — Manual

Create 3 **Web Services** from the same repo:

| Service | Root directory | Build | Start |
|---------|----------------|-------|-------|
| ppf-backend-api | `ppf-backend-api` | Docker | (Dockerfile entrypoint) |
| ppf-admin-pwa | `ppf-admin-pwa` | `npm ci && npm run build` | `npm start` |
| ppf-customer-pwa | `ppf-customer-pwa` | `npm ci && npm run build` | `npm start` |

Set `NEXT_PUBLIC_API_URL` on both PWAs to your API `RENDER_EXTERNAL_URL` (e.g. `https://ppf-backend-api.onrender.com`).

Set on API:

- `FRONTEND_CUSTOMER_URL` = customer PWA URL
- `FRONTEND_ADMIN_URL` = admin PWA URL

### Verify

```bash
curl https://ppf-backend-api.onrender.com/health
# → {"status":"ok"}
```

---

## 5. Post-deploy checklist

- [ ] Run `prisma db seed` once
- [ ] Log in to admin PWA with seed credentials
- [ ] Change default passwords
- [ ] Configure Razorpay webhook URL
- [ ] Rotate any secrets that were ever shared in chat
