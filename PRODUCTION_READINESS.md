# Production Readiness Analysis — AdLex

This document analyzes the current state of AdLex and lists improvements needed for production deployment.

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

---

## 🔴 Critical (Must Fix Before Production)

| # | Issue | Why | Fix |
|---|-------|-----|-----|
| 1 | **No HTTPS termination config** | Cookies sent in clear if `COOKIE_SECURE=false` behind LB | Set `COOKIE_SECURE=true`, `BASE_URL=https://…`, `TRUST_PROXY=1` (or 2) behind ALB/CloudFront |
| 2 | **SESSION_SECRET not validated in dev** | Weak default `dev-secret-not-for-production` | Enforce ≥32 chars; generate with `openssl rand -hex 32` |
| 3 | **In-memory rate limiter** | Not shared across processes; resets on restart | Move to Redis-backed limiter when scaling horizontally |
| 4 | **JSON store is single-process** | Corrupts on concurrent writes; no HA | Switch to `DB_DRIVER=firestore` before real traffic (adapter ready) |
| 5 | **No request size limits on `/click`** | Large query strings can cause DoS | Add `express.urlencoded({ limit: '8kb' })` (already 256kb on app, but public endpoints need explicit limit) |
| 6 | **Admin password in env** | Visible in process list / EB console | Use AWS Secrets Manager / Parameter Store; inject at runtime |

---

## 🟡 High Priority (Should Fix)

| # | Issue | Why | Fix |
|---|-------|-----|-----|
| 7 | **No password policy / rotation** | Weak admin passwords possible | Add min length, complexity; force change on first login |
| 8 | **No 2FA for admin** | Single factor = account takeover risk | Add TOTP (speakeasy) or WebAuthn |
| 9 | **Click/Session endpoints fully public** | Anyone can flood `/click`, `/se/`, `/pc/` | Add API keys or HMAC verification for network postbacks; allowlist IPs for `/se/` |
| 10 | **No audit log** | Can't trace who changed what | Log admin actions (create/update/delete) to separate collection |
| 11 | **No CSP / security headers** | XSS risk if templates ever render user content | Add `helmet` or manual headers: `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` |
| 12 | **User enumeration on login** | "Invalid email/password" reveals existence | Use generic message; constant-time comparison (bcrypt already constant-time) |
| 13 | **Session fixation possible** | Session ID not regenerated on login | Call `req.session.regenerate()` after successful auth |
| 14 | **No backup / restore for JSON store** | Data loss on disk failure | Script to snapshot `DATA_DIR`; document restore procedure |

---

## 🟢 Medium Priority (Nice to Have)

| # | Improvement | Benefit |
|---|-------------|---------|
| 15 | **Structured logging with levels** | Filter by severity; integrate with CloudWatch/Datadog |
| 16 | **Metrics endpoint (`/metrics`)** | Prometheus scraping for dashboards/alerts |
| 17 | **Request ID propagation** | Trace requests across logs (add `x-request-id` header) |
| 18 | **API versioning** | Future-proof public endpoints (`/v1/click/…`) |
| 19 | **Automated DB migrations** | Firestore index creation script |
| 20 | **Docker image hardening** | Non-root user, distroless base, scan for CVEs |
| 21 | **Dependency scanning** | `npm audit` in CI; pin exact versions |
| 22 | **Secrets rotation strategy** | Rotate `SESSION_SECRET`, Kafka creds without downtime |
| 23 | **Load test / chaos testing** | Validate Kafka fallback, rate limiter under load |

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

## 🚀 Quick Wins (Can Do Today)

1. **Add `helmet` middleware** — 5 min, adds 10+ security headers
2. **Regenerate session on login** — 2 lines in `auth.js`
3. **Add request size limit to public router** — 1 line
4. **Document Firestore index creation** — 15 min
5. **Add `npm audit` to CI** — 5 min

---

## Summary

AdLex has a **solid foundation** with proper separation of concerns, tests, and migration-safe data layer. The main blockers for production are:
1. **Switch to Firestore** (JSON driver is not HA)
2. **Enforce HTTPS + secure cookies** via env
3. **Use secrets manager** for credentials
4. **Add Redis-backed rate limiting** if scaling beyond 1 instance

The new **Landing Pages** feature integrates cleanly with the existing campaign → offer flow and is covered by the existing test suite.