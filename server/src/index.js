import 'dotenv/config';
import dns from 'node:dns';
// Some networks/routers fail SRV lookups needed by mongodb+srv:// URIs. Override DNS if asked.
if (process.env.DNS_SERVERS) dns.setServers(process.env.DNS_SERVERS.split(',').map((s) => s.trim()));
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import 'express-async-errors'; // a failed request must answer with an error, never stop the server
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import { requireAuth, requirePasswordSet } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import resultRoutes from './routes/results.js';
import examRoutes from './routes/exam.js';
import { startWatchdog } from './services/attempts.js';
import { User, Question, Test, JobRole } from './models/index.js';
import { JOB_ROLES } from './config/permissions.js';

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

// Last safety net: log a stray error and keep serving, so one failure cannot end everyone's exam.
process.on('unhandledRejection', (e) => console.error('[unhandled]', e));

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
// CLIENT_URL may be one or more addresses (comma separated) and may include a path (https://site.com/hiring).
// CORS only wants origins, and the www / non-www versions of a site count as different origins, so allow both.
const allowedOrigins = new Set();
for (const u of (process.env.CLIENT_URL || 'http://localhost:5173').split(',')) {
  try {
    const o = new URL(u.trim()).origin;
    allowedOrigins.add(o);
    const host = new URL(o).hostname;
    if (host !== 'localhost' && !/^[\d.]+$/.test(host)) allowedOrigins.add(o.replace(host, host.startsWith('www.') ? host.slice(4) : 'www.' + host));
  } catch { /* ignore a bad entry */ }
}
app.use(cors({ origin: (origin, cb) => cb(null, !origin || allowedOrigins.has(origin)), exposedHeaders: ['Content-Disposition'] }));
app.use('/api/exam/resume', express.json({ limit: '3mb' })); // resume upload (a 2 MB file is about 2.7 MB as base64)
app.use(express.json({ limit: '1mb' })); // snapshots are small JPEGs

app.get('/api/health', (req, res) => res.json({ ok: true, version: (process.env.RENDER_GIT_COMMIT || 'local').slice(0, 7) })); // shows which release is running
app.use('/api/auth', authRoutes);
app.use('/api/admin', requireAuth, requirePasswordSet, adminRoutes);
app.use('/api/results', requireAuth, requirePasswordSet, resultRoutes);
app.use('/api/exam', requireAuth, requirePasswordSet, examRoutes);

// In production, serve the built React app from the same server.
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'The file is too large. The limit is 2 MB.' });
  console.error(err);
  if (err.name === 'CastError') return res.status(400).json({ error: 'Invalid id' });
  res.status(500).json({ error: 'Something went wrong' });
});

const port = Number(process.env.PORT || 5000);
mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    // Candidates sign in with email + phone number and are never asked to set a new password.
    await User.updateMany({ role: 'candidate', mustChangePassword: true }, { mustChangePassword: false });
    // Job roles were renamed: carry existing questions, tests and people over.
    for (const [from, to] of [['Backend', 'Backend Developer'], ['HR', 'HR Recruiter']]) {
      await Question.updateMany({ role: from }, { role: to });
      await Test.updateMany({ role: from }, { role: to });
      await User.updateMany({ jobRole: from }, { jobRole: to });
    }
    // Job roles are managed by the admin. First run: start with the usual list plus any role already in use.
    if (!(await JobRole.countDocuments())) {
      const used = [...(await Question.distinct('role')), ...(await Test.distinct('role')), ...(await User.distinct('jobRole'))];
      const names = [...new Set([...JOB_ROLES, ...used].filter(Boolean))];
      await JobRole.insertMany(names.map((name) => ({ name })), { ordered: false });
    }
    startWatchdog();
    app.listen(port, () => console.log(`OriginEdge hiring API on http://localhost:${port}`));
  })
  .catch((e) => {
    console.error('MongoDB connection failed:', e.message);
    process.exit(1);
  });
