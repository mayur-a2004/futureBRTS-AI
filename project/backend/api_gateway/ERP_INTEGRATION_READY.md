# BRTS ↔ ERP Integration - READY FOR TESTING

## ✅ BRTS SIDE - 100% COMPLETE & READY

### 🔐 Authentication & SSO
- [x] OAuth2/PKCE Server (authorize/token/revoke/jwks)
- [x] `GET /auth/erp/callback` - OAuth callback handler
- [x] `GET /auth/link` - Initiate SSO (BRTS → ERP)
- [x] `GET /connect/erp` - "Open BRTS AI" entry from ERP portals
- [x] Client credentials flow for server-to-server calls

### 🔐 Entitlement & Access Control
- [x] `GET /entitlement/:permanentBrtsId` - Single entitlement check
- [x] `POST /integrations/brts/entitlement/batch` - Batch entitlement (≤100 IDs)
- [x] Premium gating via `requireSchoolPremium` middleware
- [x] Teacher/Parent role-based access middleware

### 📚 /me APIs (14 Endpoints - All Complete)
- [x] `GET /me/profile` - Identity + memberships + premium
- [x] `GET /me/timetable?week=` - Student/Teacher timetable
- [x] `GET /me/homework` + `POST /me/homework/:id/submit` - Homework with attachments
- [x] `GET /me/materials?subjectId=&chapter=` - Learning resources (AI-visible)
- [x] `GET /me/school-roadmap?subjectId=` - Syllabus roadmap
- [x] `GET /me/exams` - Exam schedule
- [x] `GET /me/results` - Published results
- [x] `GET /me/attendance?from=&to=` - Attendance (max 60 days)
- [x] `GET /me/fees` - Fee summary + UPI pay link
- [x] `GET /me/notices` - In-app notices
- [x] `GET /me/calendar` - Terms, holidays, exam weeks
- [x] `GET /me/sections` + `/me/sections/:id/students` (consent=GIVEN)
- [x] `GET /me/classmates` (consent=GIVEN)
- [x] `POST /me/homework/:id/submit` - Student submission (multipart)

### 🔖 Marking & Content
- [x] `GET /integrations/brts/homework/:id/marking?submissionId=` - Answer key + rubric
- [x] `GET /integrations/brts/codes` - Boards, mediums, syllabi, grades, languages

### 📁 File Serving
- [x] `GET /files/:name` - 5-min signed links, MP4/MP3 get 3-hr `streamUrl`

### 📡 ERP → BRTS Events (Contract §9)
- [x] `POST /integrations/erp/events` - HMAC-SHA256 verification
- [x] 25+ event types handled (P1 + P2)
- [x] Outbox processor with retry (1m, 5m, 30m, 2h, 6h, daily×3)

### 📥 BRTS → ERP Inbound (Contract §10)
- [x] `POST /integrations/brts/links` - User link/unlink
- [x] `POST /integrations/brts/results` - Homework AI check, exams, quiz, mastery
- [x] `POST /integrations/brts/usage` - Monthly usage stats
- [x] HMAC-SHA256 verification + Idempotency-Key + idempotency handling

### 📁 File Download Proxy (Contract §32.2) ✅ NEW
- [x] `GET /api/school/files/download?assignmentId=&file=` - 5-min signed links
- [x] MP4/MP3 → 3-hr `streamUrl` redirect
- [x] No local file storage - streams directly from ERP
- [x] Access control: Student/Parent/Teacher permissions

### 📁 File Upload
- [x] `POST /me/homework/:id/submit` - Multipart upload for homework submissions

### 📋 ERP Integration Routes (Mounted at `/api/integrations/erp`)
- [x] Health check: `GET /status`
- [x] OAuth callback: `GET /auth/callback`
- [x] Events ingestion: `POST /events` (HMAC verify)
- [x] Entitlement: `GET /entitlement/:permanentBrtsId`
- [x] Results: `POST /results`
- [x] Links: `POST /links`
- [x] OAuth callback: `GET /auth/callback`
- [x] Connect ERP: `GET /connect/erp` ✅ NEW

### ⚙️ Background Services Running
- [x] ERP Outbox Processor (every 60s)
- [x] Curriculum Sync Scheduler (daily 2 AM)
- [x] Attendance Sync Service
- [x] Fees Dashboard Service
- [x] Notice & Calendar Sync (15min / daily 3AM)
- [x] Timetable Sync Scheduler (daily 4AM)
- [x] Parent Deep Links Service
- [x] Bulk Provisioning Service
- [x] Audit Export Service

---

## 📋 ERP TEAM - ACTION REQUIRED

### 🔐 1. PROVIDE 3 SECRETS (via secure channel)

| Secret | Purpose | Where ERP Puts It |
|--------|---------|-------------------|
| `ERP_SSO_CLIENT_SECRET` | BRTS OAuth client secret | ERP `.env` |
| `ERP_WEBHOOK_SECRET` | Signing ERP→BRTS events | ERP `.env` |
| `ERP_RESULTS_SECRET` | Verifying BRTS→ERP links/results/usage | ERP `.env` |

### 🌐 2. PROVIDE 5 LIVE URLs

| Environment | BRTS Web | BRTS API | OAuth Callback | Events Receiver |
|-------------|----------|----------|----------------|-----------------|
| **Local** | `http://localhost:5173` | `http://localhost:7001/api` | `http://localhost:7001/api/auth/erp/callback` | `http://localhost:7001/api/integrations/erp/events` |
| **Live** | `https://futurebrts.com` | `https://futurebrts.com/api` | `https://futurebrts.com/api/auth/erp/callback` | `https://futurebrts.com/api/integrations/erp/events` |

### 📋 3. VERIFICATION TESTS (Run These 3 Calls)

```bash
# 1. Health check
curl http://localhost:7001/api/status
# → { "ok": true, "db": "connected" }

# 2. Receive test event
curl -X POST http://localhost:7001/api/integrations/erp/events \
  -H "Content-Type: application/json" \
  -H "X-FB-Event-Id: test-1" \
  -H "X-FB-Timestamp: $(date +%s)" \
  -H "X-FB-Signature: sha256=$(echo -n "$(date +%s).{\"type\":\"ping\"}" | openssl dgst -sha256 -hmac "<ERP_WEBHOOK_SECRET>" | cut -d' ' -f2)" \
  -d '{"type":"ping","occurredAt":"2026-12-01T10:00:00Z","eventId":"test-1","schoolId":"SCH-0001","contractVersion":1,"data":{}}'
# → 200 OK (after saving to inbox)

# 3. OAuth callback works
# Visit: http://localhost:8001/api/v1/oauth/authorize?client_id=brts-local&redirect_uri=http://localhost:7001/api/auth/erp/callback&response_type=code&scope=profile&state=xyz&code_challenge=abc&code_challenge_method=S256
# Login → Consent → Redirects to your callback with ?code=...&state=xyz
```

---

## 📋 ERP ENDPOINTS WE CALL (25 Total - All Ready)

### OAuth & Auth
- `GET /oauth/authorize` - OAuth consent screen
- `POST /oauth/token` - Exchange code for tokens
- `POST /oauth/revoke` - Revoke refresh token on unlink

### Entitlement & Codes
- `GET /integrations/brts/entitlement/:permanentBrtsId` - Single check
- `POST /integrations/brts/entitlement/batch` - Batch (≤100 IDs)
- `GET /integrations/brts/codes` - Boards, mediums, syllabi, grades, languages

### /me APIs (Person Token)
- `GET /me/profile` - Identity + memberships + premium
- `GET /me/timetable?week=` - Weekly timetable
- `GET /me/homework?status=` - Homework with attachments
- `POST /me/homework/:id/submit` - Student submits homework
- `GET /me/materials?subjectId=&chapter=` - Learning resources
- `GET /me/school-roadmap?subjectId=` - Syllabus roadmap
- `GET /me/exams` - Exam schedule
- `GET /me/results` - Published results
- `GET /me/attendance?from=&to=` - Attendance (max 60 days)
- `GET /me/fees` - Fee summary + UPI pay link
- `GET /me/notices` - In-app notices
- `GET /me/calendar` - Terms, holidays, exam weeks
- `GET /me/sections` + `/me/sections/:id/students` - Teacher's sections
- `GET /me/classmates` - Same-section classmates (consent=GIVEN)

### Specialized
- `GET /integrations/brts/homework/:id/marking?submissionId=` - Answer key for AI check
- `GET /files/:name` - 5-min signed links, MP4/MP3 have `streamUrl`

---

## 📤 3 Webhooks BRTS Sends to ERP

**Endpoint:** `POST http://localhost:8001/api/v1/integrations/brts/{links,results,usage}`

**Headers:**
```
Authorization: Basic base64(erp_integration_client:ERP_RESULTS_SECRET)
X-FB-Event-Id: <unique>
X-FB-Timestamp: <unix-seconds>
X-FB-Signature: sha256=<HMAC-SHA256(ERP_RESULTS_SECRET, timestamp + "." + rawBody)>
Idempotency-Key: <per-item-unique>
```

| Webhook | When | Example Payload |
|---------|------|-----------------|
| `/links` | User connects/disconnects school account | `{ "permanentBrtsId": "BRTS-STU-001", "state": "LINKED", "at": "...", "brtsAccountRef": "acct_..." }` |
| `/results` | Learning results (homework AI check, practice exam, class test, quiz, mastery, study time, roadmap, note shared) | `{ "items": [{ "idempotencyKey": "...", "kind": "HOMEWORK_AI_CHECK", "permanentBrtsId": "...", "schoolId": "SCH-0001", "occurredAt": "...", "data": {...} }] }` |
| `/usage` | Monthly (1st of month) | `{ "month": "2026-12", "brtsDbSizeMb": 85, "schools": [{ "schoolId": "SCH-0001", "activeLinkedUsers": {...}, "aiActions": 15340 }] }` |

---

## 🎯 NEXT STEPS

### 1. ERP Team: Provide 3 Secrets + 5 URLs (Secure Channel)
```
ERP_SSO_CLIENT_SECRET=...
ERP_WEBHOOK_SECRET=...
ERP_RESULTS_SECRET=...
```

### 2. ERP Team: Run Verification Tests (3 curl commands above)

### 3. Joint Testing: Run Journeys A-E (§18.3)
- A: New user → ERP login → consent → BRTS premium ON
- B: Existing BRTS user → Connect school → paid days paused
- C: Non-school user unchanged
- D: Leave/transfer/suspend/switch off/consent withdrawn/hide/restore/erase
- E: One parent, two children (one no consent), no parent premium

### 4. Go-Live Gate (§18.4)
- Phase 0 proof complete
- Journeys A-E pass on local
- DPDP review complete
- ERP always-on, paid Atlas
- Owner approval → "open for real schools"

---

## 📞 CONTACT

**ERP Team:** This repository (`feature/complete-p-z` branch)  
**Contract:** `integration/INTEGRATION-CONTRACT-v2.2.txt`  
**All BRTS APIs implemented per contract v2.2** — ready for ERP integration.