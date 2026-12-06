# QUICK START ORDER — Future BRTS

The order in which the screens of Future BRTS are to be filled, so the platform starts working on
day one. Every step names the real menu of the app. A step that needs something from an earlier step
says so.

---

## Before day 1 — the first admin

There is **no default admin and no default password** in the product. The owner creates the first
one with the script, which asks for the email and the password:

```bash
cd project/backend/api_gateway
node scripts/createAdmin.js --email you@example.com --password "YourPassword123" --name "Your Name"
```

The password needs 10 or more characters with letters and digits. It is stored as a hash, never as
text, and it is never printed. The first admin signs in at **Sign in** (`/auth/login`).

---

## Day 1 — the platform can run

### 1. The AI provider

- **Menu**: Admin → AI → Providers (`/admin/ai/providers`).
- **Why first**: every AI feature of the platform (the tutor, the study material, the lab guide,
  the exam paper) needs a provider. Without a key the screens say "not connected" and nothing is
  faked.
- **How**: the owner types the key of the provider in the admin screen. The key is never written in
  the code. The screen then shows the provider as healthy.

### 2. Which model answers which feature

- **Menu**: Admin → AI → Models (`/admin/ai/models`).
- **Needs**: the provider of step 1.
- **Why**: a feature of the product (chat, code, reasoning, images) can point to a different model.
  A feature with no mapping says "not configured" and is never given an invented model.

### 3. The language of the screen

- **Menu**: the language switcher in the top bar (English, हिंदी, ગુજરાતી). The admin screens have
  their own switcher in the admin header.
- **Why**: the person who uses the platform picks the language once; it stays on that device.
- **Translated so far**: the menu, the student portal, the tabs of the teacher workspace, the
  headings and empty states of the admin screens, and the heading of the exam list.
- **Check**: `cd project/frontend && npm run check:i18n` — it fails when a key is missing in Hindi
  or Gujarati, so a half-translated screen cannot slip through.
- **To translate more**: add the key to `src/i18n/strings.ts` in all three tables (`en`, `hi`, `gu`)
  and use `t('the.key')` in the screen.

### 4. The people

- **Menu**: Admin → Users (`/admin/users`).
- **Why**: a student, a teacher or a parent of a school needs an account before the school screens
  have anything to show. A school of the Future Education OS is added through the school screen of
  the admin (Admin → Education OS → school management).

---

## Day 2 — the school

### 5. The school and its people

- **Menu**: Admin → Education OS (`/admin/education/:tab`) and the school workspace of the teacher
  (`/teacher/workspace`).
- The school is added from the admin; the principal and the teachers get their logins there.
- **Needs**: step 4.

### 6. The classes, the sections and the subjects

- **Menu**: the teacher workspace (`/teacher/workspace`) → the class of the school.
- **Why**: the homework, the attendance, the timetable, the exam paper and the student portal all
  hang on the class of the student.

### 7. The homework and the attendance

- **Menu**: the teacher workspace → homework and attendance.
- **Needs**: step 6 (the class) and step 5 (the students of the class).
- The student sees them in **My school** (`/student/portal`).

---

## Day 3 — the student sees the school

### 8. The portal of the student

- **Menu**: `/student/portal` (also `/future-education/student-portal`).
- The screen shows the attendance, the homework, the results, the fees and the timetable of **that
  student only**. The id of the student comes from the login, so nobody can read the data of
  another student.
- **Needs**: steps 6 and 7. A student of a school that uses the FutureBuilder ERP reads the data
  from that ERP; a student of a BRTS-only school reads what BRTS really stored.

### 9. The notices and the messages

- **Menu**: the notification centre of the app and the admin → notifications (`/admin/notifications`).
- **Why**: the notices of the school reach the student in the app. A channel without a provider
  (SMS, WhatsApp) is not connected and says so.

---

## The admin screens of the platform

Every admin screen reads the records of the platform. An empty database shows an empty screen and a
zero count — never a made-up row.

| Screen | Route | What it really shows |
|---|---|---|
| Dashboard | `/admin/dashboard` | the counts of the records |
| Users | `/admin/users` | the people of the platform |
| Chats | `/admin/chats` | the conversations that really happened |
| AI providers | `/admin/ai/providers` | the providers and their keys |
| AI health | `/admin/ai/health` | what is configured, and the counters |
| AI models | `/admin/ai/models` | which model answers which feature |
| Workflows | `/admin/workflows` | the workflows of the platform |
| CRM | `/admin/crm` | the people, the segments and the campaigns |
| Payments | `/admin/payments` | the transactions and the subscriptions |
| Analytics | `/admin/analytics` | the traffic, the people and the funnel, counted |
| SEO | `/admin/seo` | the settings of the website and the inquiries |

---

## What is not connected (and says so)

- **Payments**: a payment gateway without a key stays inactive. The owner adds the key in
  Admin → Economy; until then the screen says "not connected" and nothing is charged.
- **SMS and WhatsApp**: not connected unless the owner adds the provider key. The in-app notice and
  the email work.
- **The prediction models** of the analytics: not connected. The screen shows the counts of the
  records instead of a forecast.
- **Random public leads**: disabled on purpose. A made-up phone number is not a real person, and it
  breaks the rules of the telecom and of the privacy law.

---

## The checks (before every commit)

```bash
cd project/backend/api_gateway
npm run build        # the TypeScript of the gateway
npm test             # the tests of the gateway (14 today)

cd ../frontend
npx tsc --noEmit -p tsconfig.json
```

The tests only ever touch a local database whose name ends in `_test`; the live database is never
written to.
