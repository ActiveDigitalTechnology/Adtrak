# Firestore Composite Indexes for Adtrak

This document lists all composite indexes required for Adtrak when using `DB_DRIVER=firestore`.

Run these commands to create the indexes, or use the `firestore.indexes.json` file with `firebase deploy --only firestore:indexes`.

---

## Required Indexes

### 1. Clicks Collection

| Query Pattern | Fields (ASC/DESC) | Used By |
|---------------|-------------------|---------|
| `where(campaignId == X).where(createdAt >= Y).where(createdAt < Z).orderBy(createdAt desc).orderBy(__name__ asc)` | `campaignId ASC, createdAt DESC, __name__ ASC` | Clicklog pagination, reports |
| `where(siteId == X).where(createdAt >= Y).where(createdAt < Z).orderBy(createdAt desc).orderBy(__name__ asc)` | `siteId ASC, createdAt DESC, __name__ ASC` | Clicklog for site clicks |
| `where(converted == true/false).where(createdAt >= Y).where(createdAt < Z).orderBy(createdAt desc).orderBy(__name__ asc)` | `converted ASC, createdAt DESC, __name__ ASC` | Clicklog filtered by conversion status |
| `where(campaignId == X).where(siteId == Y).where(createdAt >= Z).where(createdAt < W).orderBy(createdAt desc).orderBy(__name__ asc)` | `campaignId ASC, siteId ASC, createdAt DESC, __name__ ASC` | Clicklog with both filters |
| `where(key == X).limit(1)` | `key ASC` | Campaign lookup by key |
| `where(qaRun == X)` | `qaRun ASC` | QA test data cleanup |

**gcloud commands:**
```bash
gcloud firestore indexes composite create --collection-group=clicks \
  --field-config=field-path=campaignId,order=ASCENDING \
  --field-config=field-path=createdAt,order=DESCENDING \
  --field-config=field-path=__name__,order=ASCENDING

gcloud firestore indexes composite create --collection-group=clicks \
  --field-config=field-path=siteId,order=ASCENDING \
  --field-config=field-path=createdAt,order=DESCENDING \
  --field-config=field-path=__name__,order=ASCENDING

gcloud firestore indexes composite create --collection-group=clicks \
  --field-config=field-path=converted,order=ASCENDING \
  --field-config=field-path=createdAt,order=DESCENDING \
  --field-config=field-path=__name__,order=ASCENDING

gcloud firestore indexes composite create --collection-group=clicks \
  --field-config=field-path=campaignId,order=ASCENDING \
  --field-config=field-path=siteId,order=ASCENDING \
  --field-config=field-path=createdAt,order=DESCENDING \
  --field-config=field-path=__name__,order=ASCENDING

gcloud firestore indexes composite create --collection-group=clicks \
  --field-config=field-path=key,order=ASCENDING

gcloud firestore indexes composite create --collection-group=clicks \
  --field-config=field-path=qaRun,order=ASCENDING
```

---

### 2. Conversions Collection

| Query Pattern | Fields (ASC/DESC) | Used By |
|---------------|-------------------|---------|
| `where(campaignId == X).where(offerId == Y).where(clickCreatedAt >= Z).where(clickCreatedAt < W).orderBy(createdAt desc).orderBy(__name__ asc)` | `campaignId ASC, offerId ASC, clickCreatedAt DESC, __name__ ASC` | Reports (conversions attributed to click time) |
| `where(campaignId == X).where(clickCreatedAt >= Y).where(clickCreatedAt < Z).orderBy(createdAt desc).orderBy(__name__ asc)` | `campaignId ASC, clickCreatedAt DESC, __name__ ASC` | Reports grouped by campaign |
| `where(offerId == X).where(clickCreatedAt >= Y).where(clickCreatedAt < Z).orderBy(createdAt desc).orderBy(__name__ asc)` | `offerId ASC, clickCreatedAt DESC, __name__ ASC` | Reports grouped by offer |
| `where(clickId == X).orderBy(createdAt desc)` | `clickId ASC, createdAt DESC` | Recompute click revenue, list conversions for a click |
| `where(campaignId == X).where(createdAt >= Y).where(createdAt < Z).orderBy(createdAt desc).orderBy(__name__ asc)` | `campaignId ASC, createdAt DESC, __name__ ASC` | Conversions page with campaign filter |
| `where(offerId == X).where(createdAt >= Y).where(createdAt < Z).orderBy(createdAt desc).orderBy(__name__ asc)` | `offerId ASC, createdAt DESC, __name__ ASC` | Conversions page with offer filter |
| `where(qaRun == X)` | `qaRun ASC` | QA test data cleanup |

**gcloud commands:**
```bash
gcloud firestore indexes composite create --collection-group=conversions \
  --field-config=field-path=campaignId,order=ASCENDING \
  --field-config=field-path=offerId,order=ASCENDING \
  --field-config=field-path=clickCreatedAt,order=DESCENDING \
  --field-config=field-path=__name__,order=ASCENDING

gcloud firestore indexes composite create --collection-group=conversions \
  --field-config=field-path=campaignId,order=ASCENDING \
  --field-config=field-path=clickCreatedAt,order=DESCENDING \
  --field-config=field-path=__name__,order=ASCENDING

gcloud firestore indexes composite create --collection-group=conversions \
  --field-config=field-path=offerId,order=ASCENDING \
  --field-config=field-path=clickCreatedAt,order=DESCENDING \
  --field-config=field-path=__name__,order=ASCENDING

gcloud firestore indexes composite create --collection-group=conversions \
  --field-config=field-path=clickId,order=ASCENDING \
  --field-config=field-path=createdAt,order=DESCENDING

gcloud firestore indexes composite create --collection-group=conversions \
  --field-config=field-path=campaignId,order=ASCENDING \
  --field-config=field-path=createdAt,order=DESCENDING \
  --field-config=field-path=__name__,order=ASCENDING

gcloud firestore indexes composite create --collection-group=conversions \
  --field-config=field-path=offerId,order=ASCENDING \
  --field-config=field-path=createdAt,order=DESCENDING \
  --field-config=field-path=__name__,order=ASCENDING

gcloud firestore indexes composite create --collection-group=conversions \
  --field-config=field-path=qaRun,order=ASCENDING
```

---

### 3. Triggers Collection

| Query Pattern | Fields (ASC/DESC) | Used By |
|---------------|-------------------|---------|
| `where(sourceId == X).where(event == Y).where(enabled == true)` | `sourceId ASC, event ASC, enabled ASC` | Resolve triggers for click/conversion |
| `where(sourceId == X).where(campaignId == Y).where(event == Z).where(enabled == true)` | `sourceId ASC, campaignId ASC, event ASC, enabled ASC` | Campaign override triggers |

**gcloud commands:**
```bash
gcloud firestore indexes composite create --collection-group=triggers \
  --field-config=field-path=sourceId,order=ASCENDING \
  --field-config=field-path=event,order=ASCENDING \
  --field-config=field-path=enabled,order=ASCENDING

gcloud firestore indexes composite create --collection-group=triggers \
  --field-config=field-path=sourceId,order=ASCENDING \
  --field-config=field-path=campaignId,order=ASCENDING \
  --field-config=field-path=event,order=ASCENDING \
  --field-config=field-path=enabled,order=ASCENDING
```

---

### 4. Postback Logs Collection

| Query Pattern | Fields (ASC/DESC) | Used By |
|---------------|-------------------|---------|
| `where(triggerId == X).where(createdAt >= Y).where(createdAt < Z).orderBy(createdAt desc).orderBy(__name__ asc)` | `triggerId ASC, createdAt DESC, __name__ ASC` | Trigger logs page |
| `where(clickId == X).where(createdAt >= Y).where(createdAt < Z).orderBy(createdAt desc).orderBy(__name__ asc)` | `clickId ASC, createdAt DESC, __name__ ASC` | Trigger logs filtered by click |

**gcloud commands:**
```bash
gcloud firestore indexes composite create --collection-group=postback_logs \
  --field-config=field-path=triggerId,order=ASCENDING \
  --field-config=field-path=createdAt,order=DESCENDING \
  --field-config=field-path=__name__,order=ASCENDING

gcloud firestore indexes composite create --collection-group=postback_logs \
  --field-config=field-path=clickId,order=ASCENDING \
  --field-config=field-path=createdAt,order=DESCENDING \
  --field-config=field-path=__name__,order=ASCENDING
```

---

### 5. Pending Conversions Collection

| Query Pattern | Fields (ASC/DESC) | Used By |
|---------------|-------------------|---------|
| `where(state == X).limit(500)` | `state ASC` | Retry pending loop |
| `where(state == X).limit(200)` | `state ASC` | List orphans |

**gcloud commands:**
```bash
gcloud firestore indexes composite create --collection-group=pending_conversions \
  --field-config=field-path=state,order=ASCENDING
```

---

### 6. Session Store Collection

| Query Pattern | Fields (ASC/DESC) | Used By |
|---------------|-------------------|---------|
| `where(expiresAt < X).limit(500)` | `expiresAt ASC` | Cleanup expired sessions |

**gcloud commands:**
```bash
gcloud firestore indexes composite create --collection-group=sessions \
  --field-config=field-path=expiresAt,order=ASCENDING
```

---

### 7. Users Collection

| Query Pattern | Fields (ASC/DESC) | Used By |
|---------------|-------------------|---------|
| `where(email == X).limit(1)` | `email ASC` | Login lookup |
| `where(role == admin)` | `role ASC` | List admins |

**gcloud commands:**
```bash
gcloud firestore indexes composite create --collection-group=users \
  --field-config=field-path=email,order=ASCENDING

gcloud firestore indexes composite create --collection-group=users \
  --field-config=field-path=role,order=ASCENDING
```

---

### 8. Campaigns Collection

| Query Pattern | Fields (ASC/DESC) | Used By |
|---------------|-------------------|---------|
| `where(key == X).limit(1)` | `key ASC` | Campaign lookup by key |
| `where(sourceId == X).limit(1)` | `sourceId ASC` | Check if source is used |

**gcloud commands:**
```bash
gcloud firestore indexes composite create --collection-group=campaigns \
  --field-config=field-path=key,order=ASCENDING

gcloud firestore indexes composite create --collection-group=campaigns \
  --field-config=field-path=sourceId,order=ASCENDING
```

---

## Quick Deploy via JSON

Create `firestore.indexes.json` in your project root:

```json
{
  "indexes": [
    {"collectionGroup": "clicks", "fields": [{"fieldPath": "campaignId", "order": "ASCENDING"}, {"fieldPath": "createdAt", "order": "DESCENDING"}, {"fieldPath": "__name__", "order": "ASCENDING"}]},
    {"collectionGroup": "clicks", "fields": [{"fieldPath": "siteId", "order": "ASCENDING"}, {"fieldPath": "createdAt", "order": "DESCENDING"}, {"fieldPath": "__name__", "order": "ASCENDING"}]},
    {"collectionGroup": "clicks", "fields": [{"fieldPath": "converted", "order": "ASCENDING"}, {"fieldPath": "createdAt", "order": "DESCENDING"}, {"fieldPath": "__name__", "order": "ASCENDING"}]},
    {"collectionGroup": "clicks", "fields": [{"fieldPath": "campaignId", "order": "ASCENDING"}, {"fieldPath": "siteId", "order": "ASCENDING"}, {"fieldPath": "createdAt", "order": "DESCENDING"}, {"fieldPath": "__name__", "order": "ASCENDING"}]},
    {"collectionGroup": "clicks", "fields": [{"fieldPath": "key", "order": "ASCENDING"}]},
    {"collectionGroup": "clicks", "fields": [{"fieldPath": "qaRun", "order": "ASCENDING"}]},

    {"collectionGroup": "conversions", "fields": [{"fieldPath": "campaignId", "order": "ASCENDING"}, {"fieldPath": "offerId", "order": "ASCENDING"}, {"fieldPath": "clickCreatedAt", "order": "DESCENDING"}, {"fieldPath": "__name__", "order": "ASCENDING"}]},
    {"collectionGroup": "conversions", "fields": [{"fieldPath": "campaignId", "order": "ASCENDING"}, {"fieldPath": "clickCreatedAt", "order": "DESCENDING"}, {"fieldPath": "__name__", "order": "ASCENDING"}]},
    {"collectionGroup": "conversions", "fields": [{"fieldPath": "offerId", "order": "ASCENDING"}, {"fieldPath": "clickCreatedAt", "order": "DESCENDING"}, {"fieldPath": "__name__", "order": "ASCENDING"}]},
    {"collectionGroup": "conversions", "fields": [{"fieldPath": "clickId", "order": "ASCENDING"}, {"fieldPath": "createdAt", "order": "DESCENDING"}]},
    {"collectionGroup": "conversions", "fields": [{"fieldPath": "campaignId", "order": "ASCENDING"}, {"fieldPath": "createdAt", "order": "DESCENDING"}, {"fieldPath": "__name__", "order": "ASCENDING"}]},
    {"collectionGroup": "conversions", "fields": [{"fieldPath": "offerId", "order": "ASCENDING"}, {"fieldPath": "createdAt", "order": "DESCENDING"}, {"fieldPath": "__name__", "order": "ASCENDING"}]},
    {"collectionGroup": "conversions", "fields": [{"fieldPath": "qaRun", "order": "ASCENDING"}]},

    {"collectionGroup": "triggers", "fields": [{"fieldPath": "sourceId", "order": "ASCENDING"}, {"fieldPath": "event", "order": "ASCENDING"}, {"fieldPath": "enabled", "order": "ASCENDING"}]},
    {"collectionGroup": "triggers", "fields": [{"fieldPath": "sourceId", "order": "ASCENDING"}, {"fieldPath": "campaignId", "order": "ASCENDING"}, {"fieldPath": "event", "order": "ASCENDING"}, {"fieldPath": "enabled", "order": "ASCENDING"}]},

    {"collectionGroup": "postback_logs", "fields": [{"fieldPath": "triggerId", "order": "ASCENDING"}, {"fieldPath": "createdAt", "order": "DESCENDING"}, {"fieldPath": "__name__", "order": "ASCENDING"}]},
    {"collectionGroup": "postback_logs", "fields": [{"fieldPath": "clickId", "order": "ASCENDING"}, {"fieldPath": "createdAt", "order": "DESCENDING"}, {"fieldPath": "__name__", "order": "ASCENDING"}]},

    {"collectionGroup": "pending_conversions", "fields": [{"fieldPath": "state", "order": "ASCENDING"}]},

    {"collectionGroup": "sessions", "fields": [{"fieldPath": "expiresAt", "order": "ASCENDING"}]},

    {"collectionGroup": "users", "fields": [{"fieldPath": "email", "order": "ASCENDING"}]},
    {"collectionGroup": "users", "fields": [{"fieldPath": "role", "order": "ASCENDING"}]},

    {"collectionGroup": "campaigns", "fields": [{"fieldPath": "key", "order": "ASCENDING"}]},
    {"collectionGroup": "campaigns", "fields": [{"fieldPath": "sourceId", "order": "ASCENDING"}]}
  ]
}
```

Deploy with:
```bash
firebase deploy --only firestore:indexes
```

---

## Notes

- **Single-field indexes** are created automatically by Firestore for any field used in a query.
- **Composite indexes** are required when a query has:
  - Multiple `where` clauses with equality filters
  - An equality filter + inequality filter (`>=`, `<`, etc.)
  - `orderBy` on a different field than the inequality filter
- Index creation takes a few minutes. Check status in Firebase Console > Firestore > Indexes.
- The `__name__` field is the document ID, used for cursor pagination tie-breaking.
- When adding new query patterns, add the corresponding index here and redeploy.