# Production Readiness Analysis — Adtrak

This document analyzes the current state of Adtrak and lists improvements needed for production deployment.

---

## ✅ Already Implemented (Good Foundation)

| Area | Status |
|------|--------|
| **HTTPS / secure cookies** | `COOKIE_SECURE` env var, `trustProxy` support |
| **Session security** | HTTP-only, SameSite=lax, rolling expiry, DB-backed store |
| **CSRF protection** | Double-submit token on all state-changing requests |
| **Rate limiting** | Per-IP fixed-window on `/se/`, `/pc/`, `/click/` |
| **Input validation** | Strict validation on all forms (URLs, lengths, enums) |
| **SQL/NoSQL injection prevention** | Firestore-style adapter with allowlisted operators |
| **CORS** | Origin-mirroring with credentials for website endpoints |
| **Admin seeding** | First admin from env vars (no default credentials) |
| **Error handling** | No stack traces leaked; custom error pages |
| **Logging** | Structured JSON logs for clicks/postbacks |
| **Tests** | 39 passing tests covering core logic |
| **Graceful shutdown** | SIGTERM flushes bus + DB before exit |
| **Health endpoint** | `/health` for load balancers |
| **Bot detection** | Flags suspected bots (UA patterns + heuristics), stored on clicks/sessions |
| **Security headers (helmet/CSP)** | helmet with CSP directives (`defaultSrc`, `scriptSrc`, `frameAncestors`) |
| **Session regeneration** | `req.session.regenerate()` called after successful login |
| **Request size limits** | 8kb body limit on public router (`/click`, `/postback`, `/se/`, `/pc/`) |
| **One-line installer** | `curl -fsSL https://github.com/ActiveDigitalTechnology/Adtrak/install.sh \| bash` clones repo, installs deps, writes `.env` |
| **Firestore indexes documented** | `docs/firestore-indexes.md` + deployable `firestore.indexes.json` (23 indexes) |
| **Dependency audit in CI** | GitHub Actions workflow runs `npm audit --audit-level=high` on push/PR/weekly |
| **Production config validation** | `assertProductionConfig()` enforces HTTPS, secure cookies, 32-char SESSION_SECRET, admin creds, trust proxy in production |
| **Redis rate limiter** | Optional Redis-backed limiter (`REDIS_URL`) for horizontal scaling; falls back to in-memory |
| **Admin password policy** | Minimum 12 characters enforced in production |
| **SESSION_SECRET validation** | Warns in dev if <32 chars; throws in production |
| **Theme system** | 3 themes (Default, Neon Cyberpunk, Futuristic Glass) with per-user preference |
| **Campaign links page** | Dedicated `/campaign-links` page with copyable URLs and macro reference |
| **Landing pages with tags** | Tag-based organization, multi-lander rotation with weights |
| **Affiliate Networks** | Dedicated section for managing affiliate networks |
| **CPC/CPM cost models** | Campaign cost model selection (CPC or CPM) |
| **User profile/settings** | Self-service profile, password change, default landing page, theme, app name |
| **Traffic source templates** | 8 presets with brand icons (PropellerAds, Facebook, Google, Bing, TikTok, X, Snapchat, Website) |

---

## 🔴 Critical (Must Fix Before Production)

| # | Issue | Why | Fix |
|---|-------|-----|-----|
| 1 | **No HTTPS termination config** | Cookies sent in clear if `COOKIE_SECURE=false` behind LB | ✅ Fixed: `COOKIE_SECURE` defaults to `true` in production; `assertProductionConfig()` validates HTTPS, secure cookies, and trust proxy. Set `COOKIE_SECURE=true`, `BASE_URL=https://…`, `TRUST_PROXY=1` behind ALB/CloudFront |
| 2 | **SESSION_SECRET not validated in dev** | Weak default `dev-secret-not-for-production` | ✅ Fixed: `validateSessionSecret()` enforces ≥32 chars; warns in dev, throws in production. Generate with `openssl rand -hex 32` |
| 3 | **In-memory rate limiter** | Not shared across processes; resets on restart | ✅ Partially fixed: `RedisRateLimiter` added (`REDIS_URL` enables it); falls back to in-memory. Move to Redis for horizontal scaling |
| 4 | **JSON store is single-process** | Corrupts on concurrent writes; no HA | Implement `createFirestoreStore()` in `src/db/firestoreStore.js` (currently a stub; `src/db/index.js` is json-only), add the Firestore client dependency, create indexes from `firestore.indexes.json`, then switch `DB_DRIVER=firestore` before real traffic |
| 5 | **Admin password in env** | Visible in process list / on the host | ✅ Partially fixed: Minimum 12 characters enforced in production. Use a secrets manager / Parameter Store for full security |

---

## 🟡 High Priority (Should Fix)

| # | Issue | Why | Fix |
|---|-------|-----|-----|
| 6 | **No password policy / rotation** | Weak admin passwords possible | Add min length, complexity; force change on first login |
| 7 | **No 2FA for admin** | Single factor = account takeover risk | Add TOTP (speakeasy) or WebAuthn |
| 8 | **Click/Session endpoints fully public** | Anyone can flood `/click`, `/se/`, `/pc/` | Add API keys or HMAC verification for network postbacks; allowlist IPs for `/se/` |
| 9 | **No audit log** | Can't trace who changed what | Log admin actions (create/update/delete) to separate collection |
| 10 | **User enumeration on login** | "Invalid email/password" reveals existence | Use generic message; constant-time comparison (bcrypt already constant-time) |
| 11 | **No backup / restore for JSON store** | Data loss on disk failure | Script to snapshot `DATA_DIR`; document restore procedure |

---

## 🟢 Medium Priority (Nice to Have)

| # | Improvement | Benefit |
|---|-------------|---------|
| 12 | **Structured logging with levels** | Filter by severity; integrate with CloudWatch/Datadog |
| 13 | **Metrics endpoint (`/metrics`)** | Prometheus scraping for dashboards/alerts |
| 14 | **Request ID propagation** | Trace requests across logs (add `x-request-id` header) |
| 15 | **API versioning** | Future-proof public endpoints (`/v1/click/…`) |
| 16 | **Automated DB migrations** | Firestore index creation script |
| 17 | **Docker image hardening** | Non-root user, distroless base, scan for CVEs |
| 18 | **Dependency scanning** | `npm audit` in CI; pin exact versions |
| 19 | **Secrets rotation strategy** | Rotate `SESSION_SECRET`, Kafka creds without downtime |
| 20 | **Load test / chaos testing** | Validate Kafka fallback, rate limiter under load |

---

## 🔒 Specific Security Findings

### Public Endpoints (`/click`, `/postback`, `/se/`, `/pc/`)
- **No authentication** — by design for speed, but consider:
  - Per-campaign postback tokens (already implemented ✅)
  - IP allowlists for known affiliate networks
  - HMAC-signed postbacks (networks like PostAffiliatePro support this)

### CORS on `/se/` and `/pc/`
- Mirrors `Origin` header with `Access-Control-Allow-Credentials: true`
- **Risk**: If a malicious site is added to "Sites", it can read click IDs
- **Mitigation**: Strict site domain validation (already in `findByHost`); audit sites list regularly

### Click ID exposure
- Click IDs (ULIDs) returned in redirect URL and `/se/` response
- Not secret — they're meant to be passed to offers
- Ensure no PII in click logs (IP is stored; consider hashing if GDPR applies)

### CSV Exports (`/x/:token.csv`)
- Token is the only auth; treat as secret URL
- Rotate tokens periodically; log access

---

## 📦 Deployment Checklist

```
[ ] NODE_ENV=production
[ ] SESSION_SECRET=$(openssl rand -hex 32)
[ ] COOKIE_SECURE=true
[ ] BASE_URL=https://your-domain.com
[ ] TRUST_PROXY=1 (ALB) or 2 (CloudFront+ALB)
[ ] DB_DRIVER=firestore (with composite indexes created)
[ ] ADMIN_EMAIL / ADMIN_PASSWORD from secrets manager
[ ] BUS_DRIVER=kafka (if multi-instance) + worker.js running
[ ] Health checks passing on /health
[ ] TLS terminating at LB (ACM cert)
[ ] WAF rules on ALB/CloudFront (block known bad IPs, SQLi patterns)
[ ] Backup schedule for Firestore / JSON DATA_DIR
[ ] Monitoring: error rate, latency, queue depth (bus), disk space
[ ] Log aggregation (CloudWatch, Datadog, Loki)
[ ] Alerting: 5xx > 1%, latency p99 > 2s, bus lag > 30s
```

---

## Summary

Adtrak has a **solid foundation** with proper separation of concerns, tests, and migration-safe data layer. Security hardening is now in place: helmet/CSP headers, session regeneration on login, 8kb request-body limits on public endpoints, and bot detection flagging automated traffic. Both former Quick Wins are complete: Firestore indexes are documented and deployable (`firestore.indexes.json`), and dependency auditing runs in CI (`.github/workflows/audit.yml`).

Recent security improvements:
- `assertProductionConfig()` enforces HTTPS, secure cookies, 32-char SESSION_SECRET, admin creds, and trust proxy in production
- `validateSessionSecret()` warns in dev if <32 chars; throws in production
- `RedisRateLimiter` added for horizontal scaling (enabled via `REDIS_URL`)
- Admin password minimum 12 characters enforced in production
- `COOKIE_SECURE` defaults to `true` in production
- Kafka client/topic/group IDs renamed from `Adtrak` to `adtrak`

The main blockers for production are:
1. **Switch to Firestore** (JSON driver is not HA) — `createFirestoreStore()` is a stub
2. **Use secrets manager** for credentials (admin password still in env)
3. **Add Redis-backed rate limiting** if scaling beyond 1 instance (infrastructure ready, needs Redis deployment)

The new **Landing Pages** feature (with tags and multi-lander rotation) integrates cleanly with the existing campaign → offer flow and is covered by the existing test suite. The one-line installer (`curl -fsSL https://github.com/ActiveDigitalTechnology/Adtrak/install.sh | bash`) reduces setup to a single command: clone, install dependencies, seed admin env, and run.