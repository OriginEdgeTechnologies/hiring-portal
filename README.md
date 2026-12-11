# OriginEdge Hiring Portal (MERN)

Proctored hiring tests for HR, BDE, Backend, Frontend and BA roles.
React (Vite) + Node/Express + MongoDB, with JWT sign-in, role-based permissions and automatic emails over SMTP.

## What it does

| Role | Can do |
|---|---|
| **Company admin** | Build tests per job role and technology, manage the question bank, add people (login details emailed automatically), invite candidates, see every result, view the email log |
| **Interviewer** | See only the tests assigned to them, grade written answers, review the proctoring timeline and camera snapshots, record a verdict |
| **Candidate** | See only their own invites and take the proctored test. Never receives correct answers or scores |

**Automatic emails**
- Login details (with a temporary password) when a person is added, or when an admin clicks *Resend login*
- Test invite to the candidate
- Assignment email to the interviewer when a test is created
- An alert to the interviewer when a candidate submits, or the test is closed for violations

Everyone added by an admin must set their own password at first sign-in. Temporary passwords are never stored in the email log.

**Proctoring**
- These count as violations: tab switch or minimise, window focus lost, leaving fullscreen, Print Screen, camera turned off, more than one face (on Chrome versions with the FaceDetector API)
- Two warnings, then the test closes on the 3rd violation. Each test has its own limit.
- These are blocked and logged: copy, paste, cut, drop, right-click, Ctrl+C/V/X/A/P/S/U, F12 and the DevTools shortcuts
- These are flagged: a dark or covered camera, no face visible, the cursor leaving the window, a second monitor, DevTools possibly open
- Camera snapshots every 15 seconds and on every violation, stored in MongoDB and only visible to the admin and the assigned interviewer

**Enforced by the server, not the browser**
- The server counts violations and closes the test at the limit
- The timer runs on the server, and the test auto-submits at the deadline
- If the heartbeat stops for 45 seconds (page closed, reloaded or offline), the test closes
- Opening a started test again closes it
- Correct answers never leave the server for candidates

## Run it locally

You need Node 18.18+ and MongoDB (local, or a free MongoDB Atlas cluster).

```bash
# 1. API
cd server
cp .env.example .env        # set MONGO_URI, JWT_SECRET, SMTP_* and CLIENT_URL
npm install
npm run seed                # creates the first admin + 39 starter questions
npm run dev                 # http://localhost:5000

# 2. Web app (second terminal)
cd client
npm install
npm run dev                 # http://localhost:5173 (calls to /api go to port 5000)
```

Sign in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `.env`. You'll be asked to set a new password. Then:
1. **People & invites:** add interviewers and candidates. Each one gets their login details by email.
2. **Tests:** create a test (job role, technologies, question count, minutes, violation limit, camera/fullscreen, interviewer).
3. **People & invites:** invite a candidate to the test.
4. The candidate signs in, runs the system check and takes the test. The interviewer gets an email and opens the report.

## Email (SMTP)

Set these in `server/.env`:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=talent@originedge.com
SMTP_PASS=<app password>
MAIL_FROM="OriginEdge Talent Team <talent@originedge.com>"
CLIENT_URL=https://hiring.originedge.com    # used for the sign-in links in emails
```

- **Gmail / Google Workspace:** turn on 2-step verification, then create an *App password* and use it as `SMTP_PASS`.
- **Zoho Mail:** use `smtp.zoho.in`, port 465, `SMTP_SECURE=true`.
- **Bulk sending:** for large campus drives use a sending service such as Amazon SES, Brevo or SendGrid. They all offer SMTP settings.
- **No SMTP_HOST:** in development, leave it empty. Emails are printed in the server console and shown as "logged" on the Emails page.

If an email fails, the person is still created. The admin sees the error and can click **Resend login** after fixing the settings.

## Deploy

Build the client, and the API serves it from the same domain:

```bash
cd client && npm run build      # creates client/dist
cd ../server && npm start       # serves /api and the React app
```

- Host on any Node host (Render, Railway, an EC2/Lightsail VM with PM2 + Nginx) and use MongoDB Atlas for the database.
- **Camera and fullscreen require HTTPS.** Browsers allow them on `localhost` and on `https://` sites only.
- Set a long random `JWT_SECRET` and keep `.env` out of git.

## Project layout

```
server/
  src/config/permissions.js   role → permissions (the single source of truth for access)
  src/middleware/auth.js      requireAuth (JWT), requirePasswordSet, permit(...perms)
  src/models/index.js         User, Question, Test, Attempt, Snapshot, EmailLog
  src/routes/auth.js          login, me, change password
  src/routes/admin.js         people, question bank, tests, invites, email log, stats
  src/routes/results.js       results list, report, marks, verdict, snapshot images
  src/routes/exam.js          candidate: start, answer, proctoring events, snapshots, heartbeat, submit
  src/services/attempts.js    grading, finalising, watchdog (timer + lost-heartbeat)
  src/utils/mailer.js         Nodemailer + email log
  src/utils/templates.js      branded email templates
  src/data/questions.js       starter question bank
client/
  src/App.jsx                 routes with RequireAuth and RequirePerm guards
  src/auth.jsx                session, permissions, can()
  src/pages/admin/*           Dashboard, Tests, Questions, People, Emails
  src/pages/Results.jsx, Report.jsx   shared by admin and interviewer
  src/pages/candidate/*       My tests, system check + proctored test
```

## Adding a role or permission

Add it in `server/src/config/permissions.js`, protect routes with `permit('your.permission')`, and add a tab in `client/src/App.jsx`. The user's permissions come from the server at sign-in, so the menu and route guards follow automatically.

## Honest limits

Browser proctoring catches the common cheating patterns. It cannot see a second phone or a person outside the camera's view. That's why the report pairs the integrity reading with snapshots for a human to judge. For high-stakes tests, add a short live video round with the interviewer.
