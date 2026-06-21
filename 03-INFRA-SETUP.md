# 03 — Infrastructure Setup Guide

> **Complete from zero to production-grade deployment.**
> Docker → Redis → Kubernetes → CI/CD → Monitoring → Zero-downtime deploys.

---

## Architecture Stack Decision Matrix

| Layer | Dev | Staging | Production |
|-------|-----|---------|------------|
| Containerization | Docker Compose | Docker + K8s | Kubernetes (GKE/EKS) |
| Backend | Node container | Render Standard | K8s Deployment |
| Frontend | Next.js dev | Vercel Preview | Vercel Production |
| Database | Supabase Free | Supabase Free | Supabase Pro |
| Cache | Redis (Docker) | Redis Cloud Free | Redis Cloud Pro / Upstash |
| Queue | BullMQ (Redis) | BullMQ | BullMQ |
| Storage | Supabase Storage | Supabase Storage | Supabase Storage |
| Secrets | .env file | Render Env Vars | K8s Secrets / Doppler |
| Monitoring | Console logs | Render logs | Prometheus + Grafana |

---

## Part 0 — Do We Need Docker / K8s / Redis?

**Short answer for launch: Docker yes, K8s optional at start, Redis yes.**

### Docker — YES, always

```
Benefits even on Render ($7/month):
├── Identical environment dev ↔ staging ↔ prod (eliminates "works on my machine")
├── Docker Compose spins up Redis + Postgres + API locally in one command
├── Render supports Docker natively — same image runs everywhere
├── Onboarding: new engineer = docker compose up, done
└── Future K8s migration is trivial if you're already containerized
```

### Redis — YES from day one

```
What Redis gives us that we can't easily do without:
├── Rate limiting store (express-rate-limit needs distributed storage in production)
│   Without Redis: rate limits reset on every server restart / don't work across multiple instances
├── Session/token blacklist (instant logout across all devices)
├── Job queue (BullMQ) for: invoice generation, email sending, report pre-computation
├── Report caching (15-min TTL, shared across API instances)
└── Idempotency key cache (sub-millisecond lookup before DB hit)

Cost: Upstash Redis Free tier = 10,000 commands/day = enough for launch
      Upstash Redis Pro = $0.20 per 100k commands = scales with usage
```

### Kubernetes — NOT at launch, but architect for it

```
K8s makes sense when:
├── You need >2 API instances (high traffic)
├── You need zero-downtime rolling updates (K8s does this natively)
├── You need auto-scaling (HPA based on CPU/RPS)
└── You have a DevOps engineer who knows K8s

At launch: Use Render Standard ($7/month) — it's managed infrastructure
           that gives you most K8s benefits without the operational overhead.
           
When to migrate to K8s:
├── Traffic: sustained >1000 req/min to API
├── Team: 2+ backend engineers, dedicated DevOps
└── Infra cost: Render cost exceeds $50/month (K8s becomes cheaper at scale)

This guide documents BOTH paths so you can migrate without re-architecture.
```

---

## Part 1 — Account Setup (Do This First)

### 1.1 Supabase

```bash
# 1. Go to supabase.com → New Project
# Project name: purple-patch-farms-prod
# Region: ap-south-1 (Mumbai) ← closest to India
# Database password: generate strong, save to 1Password/Bitwarden NOW

# 2. After provisioning (~2 min), get connection strings:
# Project Settings → Database → Connection string

# Two URLs you need:
# POOLED (port 6543)  → DATABASE_URL  → use this in your app at runtime
# DIRECT (port 5432)  → DIRECT_URL    → use this for prisma migrate only

# They look like:
DATABASE_URL="postgresql://postgres.xxxx:PASSWORD@aws-0-ap-south-1.pooler.supabase.com:6543/postgres"
DIRECT_URL="postgresql://postgres.xxxx:PASSWORD@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"

# 3. Project Settings → API:
SUPABASE_URL="https://xxxxxxxxxxxx.supabase.co"
SUPABASE_ANON_KEY="eyJhbGci..."      # safe for frontend (RLS enforced)
SUPABASE_SERVICE_ROLE_KEY="eyJhbGci..." # BACKEND ONLY. NEVER in frontend.

# 4. Enable Realtime:
# Database → Replication → enable for: orders, shipments tables

# 5. Enable Row Level Security:
# Table Editor → each table → RLS → Enable
# Add policy: "service_role bypass" — your API uses service_role key, bypasses RLS
# This means: even if API is compromised, attackers without service_role get nothing
```

### 1.2 Razorpay

```bash
# 1. razorpay.com → Sign Up → Complete KYC (business details)
# 2. Dashboard → Settings → API Keys → Generate Test Keys

RAZORPAY_KEY_ID="rzp_test_xxxxxxxxxxxx"       # public — safe in frontend env
RAZORPAY_KEY_SECRET="xxxxxxxxxxxxxxxxxxxx"     # BACKEND ONLY. Never in frontend.

# 3. Dashboard → Settings → Webhooks → Add Webhook
# URL: https://api.purplepatchfarms.com/webhooks/razorpay
# ⚠ You'll set this AFTER deploying. Use ngrok for local testing.
# Events to subscribe:
#   ✅ payment.captured
#   ✅ payment.failed
#   ✅ payment_link.paid
#   ✅ refund.created

RAZORPAY_WEBHOOK_SECRET="xxxxxxxxxxxxxxxxxxxx"  # from webhook settings page

# 4. For local webhook testing:
# brew install ngrok → ngrok http 4000
# Use the https://xxx.ngrok.io URL as webhook URL in Razorpay test dashboard
```

### 1.3 Upstash Redis (Managed Redis — No Server Needed)

```bash
# 1. upstash.com → Create Database
# Name: ppf-redis
# Region: ap-south-1 (Mumbai)
# Type: Regional (for low latency)

UPSTASH_REDIS_REST_URL="https://xxx.upstash.io"
UPSTASH_REDIS_REST_TOKEN="AXxxxx"

# For BullMQ and ioredis (needs raw Redis URL):
REDIS_URL="rediss://default:xxxx@xxx.upstash.io:6379"

# Free tier: 10,000 commands/day, 256MB
# Paid: $0.20 per 100k commands — very cheap
```

---

## Part 2 — Docker Setup (Local Development)

### 2.1 Project Root Structure

```
ppf-backend-api/
├── src/
├── prisma/
├── Dockerfile                 ← Production image
├── Dockerfile.dev             ← Development image (with hot reload)
├── docker-compose.yml         ← Full local stack
├── docker-compose.prod.yml    ← Production compose (for Render/single-server)
├── .dockerignore
├── .env.example
└── ...
```

### 2.2 Dockerfile (Production)

```dockerfile
# Dockerfile
# Multi-stage build: build stage + lean runtime stage

# ── Stage 1: Builder ──────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files first (layer caching — only reinstalls if package.json changes)
COPY package*.json ./
COPY prisma ./prisma/

# Install ALL deps including devDeps needed for build
RUN npm ci

# Copy source
COPY tsconfig.json ./
COPY src ./src/

# Build TypeScript
RUN npm run build

# Generate Prisma client
RUN npx prisma generate

# ── Stage 2: Runtime ──────────────────────────────────────────────
FROM node:20-alpine AS runtime

# Security: don't run as root
RUN addgroup -g 1001 -S nodejs && adduser -S ppf -u 1001

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY prisma ./prisma/

# Install ONLY production dependencies
RUN npm ci --omit=dev && npm cache clean --force

# Copy built output from builder stage
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

# Switch to non-root user
USER ppf

# Expose port
EXPOSE 4000

# Health check (Docker will mark container unhealthy if this fails)
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:4000/health || exit 1

# Start
CMD ["node", "dist/index.js"]
```

### 2.3 Dockerfile.dev (Development with Hot Reload)

```dockerfile
# Dockerfile.dev
FROM node:20-alpine

WORKDIR /app

# Install tsx for hot reload
RUN npm install -g tsx

COPY package*.json ./
COPY prisma ./prisma/

RUN npm install

COPY tsconfig.json ./
COPY src ./src/

EXPOSE 4000

CMD ["npm", "run", "dev"]
```

### 2.4 docker-compose.yml (Full Local Stack)

```yaml
# docker-compose.yml
# Run: docker compose up
# Everything starts: API + PostgreSQL + Redis

version: '3.9'

services:

  # ── API ──────────────────────────────────────────────────────────
  api:
    build:
      context: .
      dockerfile: Dockerfile.dev
    container_name: ppf-api
    ports:
      - "4000:4000"
    environment:
      NODE_ENV: development
      DATABASE_URL: postgresql://postgres:localpassword@postgres:5432/ppf_dev
      DIRECT_URL: postgresql://postgres:localpassword@postgres:5432/ppf_dev
      REDIS_URL: redis://redis:6379
      JWT_ACCESS_SECRET: dev-access-secret-change-in-prod-min-64-chars
      JWT_REFRESH_SECRET: dev-refresh-secret-change-in-prod-min-64-chars
      RAZORPAY_KEY_ID: ${RAZORPAY_KEY_ID}           # from .env
      RAZORPAY_KEY_SECRET: ${RAZORPAY_KEY_SECRET}   # from .env
      RAZORPAY_WEBHOOK_SECRET: ${RAZORPAY_WEBHOOK_SECRET}
      FRONTEND_CUSTOMER_URL: http://localhost:3000
      FRONTEND_ADMIN_URL: http://localhost:3001
      PORT: 4000
    volumes:
      - ./src:/app/src          # hot reload — src changes reflected immediately
      - ./prisma:/app/prisma
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: unless-stopped
    networks:
      - ppf-network

  # ── PostgreSQL ───────────────────────────────────────────────────
  postgres:
    image: postgres:16-alpine
    container_name: ppf-postgres
    ports:
      - "5432:5432"
    environment:
      POSTGRES_DB: ppf_dev
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: localpassword
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d ppf_dev"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - ppf-network

  # ── Redis ────────────────────────────────────────────────────────
  redis:
    image: redis:7-alpine
    container_name: ppf-redis
    ports:
      - "6379:6379"
    command: redis-server --appendonly yes --maxmemory 256mb --maxmemory-policy allkeys-lru
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - ppf-network

  # ── Redis Commander (visual Redis browser — dev only) ────────────
  redis-commander:
    image: rediscommander/redis-commander:latest
    container_name: ppf-redis-ui
    ports:
      - "8081:8081"
    environment:
      REDIS_HOSTS: local:redis:6379
    depends_on:
      - redis
    networks:
      - ppf-network
    profiles:
      - tools  # only starts with: docker compose --profile tools up

volumes:
  postgres_data:
  redis_data:

networks:
  ppf-network:
    driver: bridge
```

### 2.5 .dockerignore

```
node_modules
dist
.env
.env.*
!.env.example
*.log
.git
.gitignore
README.md
docker-compose*.yml
Dockerfile*
coverage
.nyc_output
*.test.ts
*.spec.ts
```

### 2.6 Local Dev Commands

```bash
# Start everything
docker compose up

# Start with Redis UI
docker compose --profile tools up

# Run in background
docker compose up -d

# Run migrations inside running container
docker compose exec api npx prisma migrate dev

# Seed database
docker compose exec api npx prisma db seed

# View logs
docker compose logs -f api
docker compose logs -f postgres

# Stop everything
docker compose down

# Stop + delete volumes (full reset)
docker compose down -v

# Rebuild after Dockerfile changes
docker compose up --build
```

---

## Part 3 — Redis Architecture & Usage

### 3.1 What Goes in Redis (and Why)

```
Redis Key Namespace Design:

ppf:rl:login:{ip}               → Rate limit counters for /auth/login
ppf:rl:api:{userId}             → Rate limit counters per user
ppf:blacklist:{tokenHash}       → Revoked tokens (instant logout)
ppf:report:{type}:{dateRange}   → Cached report results (15min TTL)
ppf:idempotency:{key}           → Recent idempotency keys (prevent double orders)
ppf:session:{userId}            → User session metadata
bull:*                          → BullMQ job queues

Key design rules:
├── Always prefix with "ppf:" to avoid collisions
├── TTLs on everything except blacklist (those expire with token)
├── Never store sensitive data — only IDs and counts
└── Graceful degradation: if Redis is down, app continues (rate limits just don't work)
```

### 3.2 Redis Integration Code

```typescript
// src/config/redis.ts
import Redis from 'ioredis'
import { logger } from '../utils/logger'

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379'

export const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: true,
  // Retry strategy: exponential backoff
  retryStrategy(times) {
    if (times > 3) {
      logger.error('Redis connection failed after 3 retries')
      return null // stop retrying
    }
    return Math.min(times * 200, 2000) // wait 200ms, 400ms, 800ms
  },
})

redis.on('connect', () => logger.info('Redis connected'))
redis.on('error', (err) => logger.error('Redis error', { err: err.message }))
redis.on('ready', () => logger.info('Redis ready'))

// Graceful degradation wrapper
export async function redisGet(key: string): Promise<string | null> {
  try {
    return await redis.get(key)
  } catch {
    logger.warn('Redis get failed, continuing without cache', { key })
    return null
  }
}

export async function redisSet(key: string, value: string, ttlSeconds?: number): Promise<void> {
  try {
    if (ttlSeconds) {
      await redis.setex(key, ttlSeconds, value)
    } else {
      await redis.set(key, value)
    }
  } catch {
    logger.warn('Redis set failed, continuing without cache', { key })
  }
}
```

### 3.3 Rate Limiting with Redis

```typescript
// src/middleware/rateLimiter.ts
import rateLimit from 'express-rate-limit'
import RedisStore from 'rate-limit-redis'
import { redis } from '../config/redis'

// /auth/login — strict: 5 attempts per 15 minutes per IP
export const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Try again in 15 minutes.' },
  store: new RedisStore({
    sendCommand: (...args: string[]) => redis.call(...args),
    prefix: 'ppf:rl:login:',
  }),
})

// General API — 100 requests per 15 minutes per user
export const apiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  keyGenerator: (req) => req.user?.id || req.ip,
  store: new RedisStore({
    sendCommand: (...args: string[]) => redis.call(...args),
    prefix: 'ppf:rl:api:',
  }),
})

// Webhook — generous but present
export const webhookRateLimit = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  store: new RedisStore({
    sendCommand: (...args: string[]) => redis.call(...args),
    prefix: 'ppf:rl:webhook:',
  }),
})
```

### 3.4 BullMQ Job Queues

```typescript
// src/queues/index.ts
import { Queue, Worker, QueueEvents } from 'bullmq'
import { redis } from '../config/redis'
import { generateInvoicePDF } from '../services/invoice.service'
import { sendOrderConfirmationEmail } from '../services/email.service'
import { logger } from '../utils/logger'

const connection = { connection: redis }

// ── Queue Definitions ─────────────────────────────────────────────
export const invoiceQueue = new Queue('invoice-generation', connection)
export const emailQueue = new Queue('email-sending', connection)
export const reportQueue = new Queue('report-precompute', connection)

// ── Workers ───────────────────────────────────────────────────────

// Invoice worker: generate PDF after payment
const invoiceWorker = new Worker('invoice-generation', async (job) => {
  const { orderId } = job.data
  logger.info('Processing invoice job', { orderId, jobId: job.id })

  await generateInvoicePDF(orderId)
  logger.info('Invoice generated', { orderId })
}, {
  ...connection,
  concurrency: 5, // process 5 invoices simultaneously
  limiter: { max: 10, duration: 1000 }, // max 10/second
})

// Email worker: send confirmations
const emailWorker = new Worker('email-sending', async (job) => {
  const { type, recipientEmail, data } = job.data
  await sendOrderConfirmationEmail(recipientEmail, data)
}, {
  ...connection,
  concurrency: 10,
})

// Error handling
invoiceWorker.on('failed', (job, err) => {
  logger.error('Invoice job failed', { jobId: job?.id, error: err.message })
})

emailWorker.on('failed', (job, err) => {
  logger.error('Email job failed', { jobId: job?.id, error: err.message })
})

// ── Dispatch helpers ──────────────────────────────────────────────
export async function enqueueInvoiceGeneration(orderId: string) {
  await invoiceQueue.add('generate', { orderId }, {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: 100,  // keep last 100 completed
    removeOnFail: 500,      // keep last 500 failed for debugging
  })
}

export async function enqueueOrderEmail(recipientEmail: string, orderId: string) {
  await emailQueue.add('confirmation', { type: 'order_paid', recipientEmail, data: { orderId } }, {
    attempts: 5,
    backoff: { type: 'exponential', delay: 1000 },
  })
}
```

---

## Part 4 — Render Deployment (Production Path A)

### 4.1 Deploy with Docker on Render

```bash
# render.yaml (Infrastructure as Code — commit this to repo)
services:
  - type: web
    name: ppf-backend-api
    runtime: docker                    # Use our Dockerfile
    dockerfilePath: ./Dockerfile
    region: singapore                  # closest to India
    plan: standard                     # $7/month — NO cold starts
    branch: main
    healthCheckPath: /health
    
    envVars:
      - key: NODE_ENV
        value: production
      - key: DATABASE_URL
        sync: false                    # set in Render dashboard (not in this file)
      - key: DIRECT_URL
        sync: false
      - key: JWT_ACCESS_SECRET
        generateValue: true            # Render auto-generates a secure random value
      - key: JWT_REFRESH_SECRET
        generateValue: true
      - key: RAZORPAY_KEY_ID
        sync: false
      - key: RAZORPAY_KEY_SECRET
        sync: false
      - key: RAZORPAY_WEBHOOK_SECRET
        sync: false
      - key: REDIS_URL
        sync: false                    # your Upstash Redis URL
      - key: FRONTEND_CUSTOMER_URL
        sync: false
      - key: FRONTEND_ADMIN_URL
        sync: false
      - key: PORT
        value: 4000

  # Cron job to keep Supabase free tier awake
  - type: cron
    name: supabase-keepalive
    runtime: docker
    dockerfilePath: ./Dockerfile
    schedule: "0 0 */6 * *"           # every 6 days at midnight
    command: "node -e \"require('./dist/scripts/keepalive')\"" 
    plan: standard                     # FREE — part of web service plan
```

```typescript
// src/scripts/keepalive.ts
// Run by Render cron to keep Supabase from pausing
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  await prisma.$queryRaw`SELECT 1`
  console.log('✅ Supabase keepalive ping successful')
}

main()
  .catch((e) => { console.error('❌ Keepalive failed:', e); process.exit(1) })
  .finally(() => prisma.$disconnect())
```

### 4.2 Zero-Downtime Deploy Process

```
When you push to main:

1. Render builds new Docker image
2. Render starts new container
3. Render waits for /health to return 200 (up to 5 minutes)
4. If health check passes → traffic shifts to new container → old container stops
5. If health check fails → deploy aborted → old container keeps running

This means: a broken deploy never reaches production.
Users never see downtime from a deploy.
```

---

## Part 5 — Kubernetes (Production Path B — Scale)

### 5.1 When to Switch to K8s

```
Migration trigger checklist:
├── API CPU regularly >70% on Render Standard → need horizontal scaling
├── Need >2 API replicas for high availability
├── Team has dedicated DevOps engineer familiar with K8s
└── Monthly infrastructure cost on Render > $50 (K8s becomes cost-effective)

Platform options:
├── GKE Autopilot (Google) → recommended: $0.10/vCPU-hour, fully managed
├── EKS (AWS) → if already on AWS ecosystem
└── DigitalOcean DOKS → simplest, cheapest for small K8s clusters
```

### 5.2 Kubernetes Manifests

```yaml
# k8s/namespace.yaml
apiVersion: v1
kind: Namespace
metadata:
  name: ppf-production
  labels:
    app: ppf
```

```yaml
# k8s/secrets.yaml
# Never commit real values — use kubectl apply after populating
# Or use Doppler/External Secrets Operator to inject from vault
apiVersion: v1
kind: Secret
metadata:
  name: ppf-api-secrets
  namespace: ppf-production
type: Opaque
stringData:
  DATABASE_URL: "REPLACE_AT_DEPLOY_TIME"
  JWT_ACCESS_SECRET: "REPLACE_AT_DEPLOY_TIME"
  JWT_REFRESH_SECRET: "REPLACE_AT_DEPLOY_TIME"
  RAZORPAY_KEY_SECRET: "REPLACE_AT_DEPLOY_TIME"
  RAZORPAY_WEBHOOK_SECRET: "REPLACE_AT_DEPLOY_TIME"
  REDIS_URL: "REPLACE_AT_DEPLOY_TIME"
```

```yaml
# k8s/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ppf-api
  namespace: ppf-production
  labels:
    app: ppf-api
spec:
  replicas: 2                          # start with 2 replicas for HA
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1                      # create 1 new pod before killing old
      maxUnavailable: 0                # never have 0 healthy pods (zero downtime)
  selector:
    matchLabels:
      app: ppf-api
  template:
    metadata:
      labels:
        app: ppf-api
    spec:
      # Security context
      securityContext:
        runAsNonRoot: true
        runAsUser: 1001
        fsGroup: 1001

      containers:
        - name: api
          image: gcr.io/your-project/ppf-api:latest   # replace with your registry
          imagePullPolicy: Always
          ports:
            - containerPort: 4000

          # Resource limits — CRITICAL: without these, one runaway pod kills the node
          resources:
            requests:
              memory: "256Mi"
              cpu: "250m"
            limits:
              memory: "512Mi"
              cpu: "500m"

          # Env from configmap (non-secret)
          env:
            - name: NODE_ENV
              value: "production"
            - name: PORT
              value: "4000"
            - name: FRONTEND_CUSTOMER_URL
              valueFrom:
                configMapKeyRef:
                  name: ppf-config
                  key: FRONTEND_CUSTOMER_URL
            - name: FRONTEND_ADMIN_URL
              valueFrom:
                configMapKeyRef:
                  name: ppf-config
                  key: FRONTEND_ADMIN_URL

          # Secrets injected as env vars
          envFrom:
            - secretRef:
                name: ppf-api-secrets

          # Liveness: is the container still running?
          livenessProbe:
            httpGet:
              path: /health
              port: 4000
            initialDelaySeconds: 30
            periodSeconds: 10
            failureThreshold: 3

          # Readiness: is the container ready to receive traffic?
          readinessProbe:
            httpGet:
              path: /health
              port: 4000
            initialDelaySeconds: 15
            periodSeconds: 5
            failureThreshold: 3

      # Spread pods across nodes for HA
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: kubernetes.io/hostname
          whenUnsatisfiable: DoNotSchedule
          labelSelector:
            matchLabels:
              app: ppf-api
```

```yaml
# k8s/hpa.yaml — Horizontal Pod Autoscaler
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: ppf-api-hpa
  namespace: ppf-production
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: ppf-api
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70     # scale up when avg CPU > 70%
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 80
  behavior:
    scaleUp:
      stabilizationWindowSeconds: 60    # wait 60s before scaling up
    scaleDown:
      stabilizationWindowSeconds: 300   # wait 5 min before scaling down (avoid flapping)
```

```yaml
# k8s/service.yaml
apiVersion: v1
kind: Service
metadata:
  name: ppf-api-service
  namespace: ppf-production
spec:
  selector:
    app: ppf-api
  ports:
    - protocol: TCP
      port: 80
      targetPort: 4000
  type: ClusterIP
---
# k8s/ingress.yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: ppf-api-ingress
  namespace: ppf-production
  annotations:
    kubernetes.io/ingress.class: "nginx"
    cert-manager.io/cluster-issuer: "letsencrypt-prod"   # auto TLS
    nginx.ingress.kubernetes.io/rate-limit: "100"         # requests per minute
    nginx.ingress.kubernetes.io/proxy-body-size: "10m"
spec:
  tls:
    - hosts:
        - api.purplepatchfarms.com
      secretName: ppf-api-tls
  rules:
    - host: api.purplepatchfarms.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: ppf-api-service
                port:
                  number: 80
```

```yaml
# k8s/cronjob.yaml — Supabase keepalive
apiVersion: batch/v1
kind: CronJob
metadata:
  name: supabase-keepalive
  namespace: ppf-production
spec:
  schedule: "0 0 */6 * *"    # every 6 days
  jobTemplate:
    spec:
      template:
        spec:
          containers:
            - name: keepalive
              image: gcr.io/your-project/ppf-api:latest
              command: ["node", "dist/scripts/keepalive.js"]
              envFrom:
                - secretRef:
                    name: ppf-api-secrets
          restartPolicy: OnFailure
```

### 5.3 K8s Deployment Commands

```bash
# Apply all manifests
kubectl apply -f k8s/

# Check deployment status
kubectl rollout status deployment/ppf-api -n ppf-production

# View pods
kubectl get pods -n ppf-production

# View logs
kubectl logs -f deployment/ppf-api -n ppf-production

# Roll back if something breaks
kubectl rollout undo deployment/ppf-api -n ppf-production

# Scale manually
kubectl scale deployment ppf-api --replicas=4 -n ppf-production

# Run migration job
kubectl run migrate --image=gcr.io/your-project/ppf-api:latest \
  --restart=Never --env-from=secret/ppf-api-secrets \
  -- node dist/scripts/migrate.js
```

---

## Part 6 — CI/CD Pipeline (GitHub Actions)

```yaml
# .github/workflows/deploy.yml
name: CI/CD Pipeline

on:
  push:
    branches: [main]
  pull_request:
    branches: [main, staging]

env:
  REGISTRY: gcr.io
  IMAGE_NAME: ${{ secrets.GCP_PROJECT_ID }}/ppf-api

jobs:
  # ── Quality Gates ─────────────────────────────────────────────────
  quality:
    name: Quality Gates
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: TypeScript check
        run: npm run type-check

      - name: Lint
        run: npm run lint

      - name: Unit tests
        run: npm run test:unit -- --coverage

      - name: No hardcoded secrets
        run: |
          # Fail if any live Razorpay key is in code
          if grep -r "rzp_live" src/; then echo "🚨 Live Razorpay key found in code!" && exit 1; fi
          # Fail if any .env value that looks like a secret is hardcoded
          if grep -rn "JWT_SECRET.*=" src/ | grep -v "process.env"; then echo "🚨 Hardcoded JWT secret!" && exit 1; fi
          echo "✅ No hardcoded secrets found"

      - name: Dependency audit
        run: npm audit --audit-level=high

      - name: Upload coverage
        uses: codecov/codecov-action@v3

  # ── Build Docker Image ────────────────────────────────────────────
  build:
    name: Build & Push Image
    runs-on: ubuntu-latest
    needs: quality
    if: github.ref == 'refs/heads/main'

    outputs:
      image_tag: ${{ steps.meta.outputs.version }}

    steps:
      - uses: actions/checkout@v4

      - name: Authenticate to GCR
        uses: google-github-actions/auth@v2
        with:
          credentials_json: ${{ secrets.GCP_SA_KEY }}

      - name: Configure Docker for GCR
        run: gcloud auth configure-docker gcr.io --quiet

      - name: Docker metadata
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          tags: |
            type=sha,prefix=sha-
            type=raw,value=latest

      - name: Build and push
        uses: docker/build-push-action@v5
        with:
          context: .
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          cache-from: type=registry,ref=${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:buildcache
          cache-to: type=registry,ref=${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:buildcache,mode=max

  # ── Deploy to Production ──────────────────────────────────────────
  deploy:
    name: Deploy to Production
    runs-on: ubuntu-latest
    needs: build
    environment: production    # requires manual approval in GitHub

    steps:
      - uses: actions/checkout@v4

      - name: Authenticate to GKE
        uses: google-github-actions/auth@v2
        with:
          credentials_json: ${{ secrets.GCP_SA_KEY }}

      - name: Get GKE credentials
        uses: google-github-actions/get-gke-credentials@v2
        with:
          cluster_name: ppf-cluster
          location: asia-south1

      - name: Run database migrations
        run: |
          kubectl run migration-${{ github.sha }} \
            --image=${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:sha-${{ github.sha }} \
            --restart=Never \
            --namespace=ppf-production \
            --env-from=secret/ppf-api-secrets \
            --command -- node dist/scripts/migrate.js
          
          # Wait for migration to complete
          kubectl wait --for=condition=complete job/migration-${{ github.sha }} \
            --namespace=ppf-production --timeout=120s

      - name: Deploy new image
        run: |
          kubectl set image deployment/ppf-api \
            api=${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:sha-${{ github.sha }} \
            --namespace=ppf-production
          
          # Wait for rollout to complete
          kubectl rollout status deployment/ppf-api \
            --namespace=ppf-production --timeout=300s

      - name: Verify deployment
        run: |
          # Hit health endpoint to confirm deploy succeeded
          HEALTH=$(curl -sf https://api.purplepatchfarms.com/health)
          echo "Health response: $HEALTH"
          echo $HEALTH | grep -q '"status":"ok"' || (echo "🚨 Health check failed!" && exit 1)
          echo "✅ Deployment verified"

      - name: Rollback on failure
        if: failure()
        run: |
          echo "🔄 Rolling back deployment..."
          kubectl rollout undo deployment/ppf-api --namespace=ppf-production
```

---

## Part 7 — Monitoring Setup

### 7.1 Application Metrics (Built into API)

```typescript
// src/middleware/metrics.ts
import { Request, Response, NextFunction } from 'express'
import { logger } from '../utils/logger'

// Request duration tracking
export function requestMetrics(req: Request, res: Response, next: NextFunction) {
  const start = Date.now()

  res.on('finish', () => {
    const duration = Date.now() - start
    const logData = {
      method: req.method,
      path: req.route?.path || req.path,
      statusCode: res.statusCode,
      durationMs: duration,
      userId: req.user?.id,
      ip: req.ip,
    }

    if (duration > 1000) {
      logger.warn('Slow request detected', logData)
    }

    if (res.statusCode >= 500) {
      logger.error('5xx error', logData)
    } else if (res.statusCode >= 400) {
      logger.warn('4xx response', logData)
    } else {
      logger.info('Request completed', logData)
    }
  })

  next()
}
```

### 7.2 Uptime Monitoring (Free)

```bash
# Use Better Uptime (free tier) or UptimeRobot (free)
# Monitor these URLs:
# ✅ https://api.purplepatchfarms.com/health  → expect 200
# ✅ https://app.purplepatchfarms.com          → expect 200
# ✅ https://admin.purplepatchfarms.com        → expect 200

# Alert channels: Email + Slack #incidents
# Check interval: every 3 minutes
# Alert after: 2 consecutive failures (avoids single-hiccup alerts)
```

---

## Part 8 — Environment Variables Reference

```bash
# .env.example — commit this. Never commit .env itself.

# Database (Supabase)
DATABASE_URL=postgresql://postgres.xxxx:PASSWORD@pooler.supabase.com:6543/postgres
DIRECT_URL=postgresql://postgres.xxxx:PASSWORD@db.xxxx.supabase.co:5432/postgres

# Auth
JWT_ACCESS_SECRET=     # openssl rand -hex 32 → 64 char hex string
JWT_REFRESH_SECRET=    # openssl rand -hex 32 → DIFFERENT from above

# Redis
REDIS_URL=rediss://default:TOKEN@HOST.upstash.io:6379

# Razorpay
RAZORPAY_KEY_ID=rzp_test_xxxx        # public key — safe in frontend NEXT_PUBLIC_
RAZORPAY_KEY_SECRET=                  # BACKEND ONLY. Never in any frontend file.
RAZORPAY_WEBHOOK_SECRET=              # From Razorpay webhook settings

# Supabase (backend only — storage, realtime)
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGci...  # BACKEND ONLY

# App
NODE_ENV=production
PORT=4000
FRONTEND_CUSTOMER_URL=https://app.purplepatchfarms.com
FRONTEND_ADMIN_URL=https://admin.purplepatchfarms.com

# Email (optional — use Resend or Nodemailer)
RESEND_API_KEY=re_xxxx
EMAIL_FROM=noreply@purplepatchfarms.com
```
