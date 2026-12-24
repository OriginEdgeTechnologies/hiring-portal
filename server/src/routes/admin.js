import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User, Question, Test, Attempt, EmailLog, JobRole, Resume } from '../models/index.js';
import { permit, forgetUser } from '../middleware/auth.js';
import { ROLES } from '../config/permissions.js';
import { sendMail, emailMethod } from '../utils/mailer.js';
import { credentialsEmail, inviteEmail, assignmentEmail } from '../utils/templates.js';
import { tempPassword } from '../services/attempts.js';
import { sendResume } from '../services/resume.js';
import { ZipStream } from '../services/zip.js';

const r = Router();
const bad = (res, msg) => res.status(400).json({ error: msg });

/* ---------- Job roles (added by the admin) ---------- */
const roleNames = async () => (await JobRole.find().sort({ name: 1 })).map((x) => x.name);
const findRole = (names, v) => names.find((x) => x.toLowerCase() === clean(v).toLowerCase()) || '';
r.get('/job-roles', permit('users.manage', 'questions.manage', 'tests.manage', 'candidates.invite'), async (req, res) => {
  res.json(await roleNames());
});
r.post('/job-roles', permit('questions.manage', 'users.manage'), async (req, res) => {
  const name = clean(req.body.name).replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 40) return bad(res, 'Type a job role name (2 to 40 letters)');
  if (findRole(await roleNames(), name)) return bad(res, 'That job role already exists');
  await JobRole.create({ name });
  res.status(201).json(await roleNames());
});
r.delete('/job-roles/:name', permit('questions.manage', 'users.manage'), async (req, res) => {
  const name = req.params.name;
  const used = (await Question.countDocuments({ role: name })) + (await Test.countDocuments({ role: name })) + (await User.countDocuments({ jobRole: name }));
  if (used) return bad(res, 'This job role is in use by questions, tests or people. Remove those first');
  await JobRole.deleteOne({ name });
  res.json(await roleNames());
});

/* ---------- People ---------- */
r.get('/users', permit('users.manage'), async (req, res) => {
  res.json(await User.find().sort({ createdAt: -1 }));
});

async function emailCredentials(user, plain, sentBy) {
  let extra = '';
  if (user.role === 'interviewer') {
    const tests = await Test.find({ interviewer: user._id }).select('title');
    extra = tests.length ? `Tests assigned to you: ${tests.map((t) => t.title).join(', ')}.` : 'You will get an email when a test is assigned to you.';
  } else if (user.role === 'candidate') extra = 'You will get a separate email for each test you are invited to.';
  return sendMail({ to: user.email, kind: 'Login details', sentBy, ...credentialsEmail(user, plain, extra) });
}

// Sign-in = email + phone number. The phone number (digits only) is the password.
const digitsOf = (v) => String(v || '').replace(/\D/g, '');
const clean = (v) => String(v || '').trim();
async function readPerson(b, role) {
  const phone = digitsOf(b.phone);
  if (phone.length < 7 || phone.length > 15) throw new Error('Enter a valid phone number (7 to 15 digits). It is their sign-in password');
  let jobRole = '';
  let tech = '';
  if (role !== 'admin') {
    jobRole = findRole(await roleNames(), b.jobRole);
    tech = clean(b.tech);
  }
  return { phone, jobRole, tech };
}

r.post('/users', permit('users.manage'), async (req, res) => {
  const { name, email, role, sendEmail = false } = req.body; // no email on add: it goes out with the test invite
  if (!name || !email) return bad(res, 'Name and email are required');
  if (!ROLES.includes(role)) return bad(res, 'Unknown role');
  const mail0 = clean(email).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(mail0)) return bad(res, 'Enter a valid email');
  if (await User.exists({ email: mail0 })) return bad(res, 'That email already has an account');
  let person;
  try { person = await readPerson(req.body, role); } catch (e) { return bad(res, e.message); }
  const user = await User.create({
    name: clean(name), email: mail0, role, createdBy: req.user._id, ...person,
    mustChangePassword: role !== 'candidate', // candidates keep the phone-number password
    passwordHash: await bcrypt.hash(person.phone, 10),
  });
  const mail = sendEmail ? await emailCredentials(user, person.phone, req.user._id) : null;
  res.status(201).json({ user, email: mail && { status: mail.status, error: mail.error } });
});

// Bulk import from CSV: rows are [{ name, email, phone, role?, jobrole, technology }]. One bad row never blocks the rest.
r.post('/users/bulk', permit('users.manage'), async (req, res) => {
  const { rows, sendEmail = false, defaultRole = 'candidate' } = req.body;
  if (!Array.isArray(rows) || !rows.length) return bad(res, 'The file has no rows');
  if (rows.length > 500) return bad(res, 'Import at most 500 people at a time');
  const results = [];
  const seen = new Set();
  for (const [i, row] of rows.entries()) {
    const line = row._line || i + 2;
    const name = String(row.name || row.fullname || '').trim();
    const email = String(row.email || row.emailaddress || '').trim().toLowerCase();
    const role = String(row.role || defaultRole).trim().toLowerCase();
    const fail = (error) => results.push({ line, email, status: 'skipped', error });
    if (!name || !email) { fail('Name and email are required'); continue; }
    if (!/^\S+@\S+\.\S+$/.test(email)) { fail('Invalid email'); continue; }
    if (!ROLES.includes(role)) { fail(`Unknown role "${role}"`); continue; }
    if (seen.has(email)) { fail('Duplicate in file'); continue; }
    seen.add(email);
    if (await User.exists({ email })) { fail('Already has an account'); continue; }
    try {
      let person;
      try { person = await readPerson({ phone: row.phone || row.mobile || row.phonenumber || row.mobilenumber || row.contact, jobRole: row.jobrole || row.job, tech: row.technology || row.tech }, role); } catch (e) { fail(e.message); continue; }
      const user = await User.create({
        name, email, role, createdBy: req.user._id, ...person,
        mustChangePassword: role !== 'candidate',
        passwordHash: await bcrypt.hash(person.phone, 10),
      });
      if (sendEmail) {
        const mail = await emailCredentials(user, plain, req.user._id);
        results.push({ line, email, status: 'added', mail: mail.status, error: mail.status === 'failed' ? mail.error : undefined });
      } else results.push({ line, email, status: 'added' });
    } catch (e) {
      fail(e.message);
    }
  }
  res.json({ added: results.filter((x) => x.status === 'added').length, skipped: results.filter((x) => x.status === 'skipped').length, results });
});

// All resumes of the candidates matching the same filters as the People page, as one zip.
r.get('/resumes.zip', permit('users.manage'), async (req, res) => {
  const role = clean(req.query.role);
  const q = clean(req.query.q);
  const filter = { role: 'candidate', resumeAt: { $ne: null } };
  if (role) filter.jobRole = role;
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }, { jobRole: rx }];
  }
  const people = await User.find(filter).select('name email').sort({ name: 1 });
  if (!people.length) return bad(res, 'No resumes found for this filter');
  const label = (role || 'all-candidates').replace(/[^\w.-]+/g, '_');
  res.set({ 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`resumes-${label}.zip`)}`, 'Cache-Control': 'no-store', 'Access-Control-Expose-Headers': 'Content-Disposition' });
  const zip = new ZipStream(res);
  const used = new Set();
  for (const p of people) {
    const file = await Resume.findOne({ user: p._id });
    if (!file?.data) continue;
    const ext = (/\.[A-Za-z0-9]{1,5}$/.exec(file.filename || '') || [''])[0].toLowerCase();
    const base = `${p.name} (${p.email})`.replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').slice(0, 120);
    let name = base + ext;
    for (let n = 2; used.has(name); n++) name = `${base} ${n}${ext}`;
    used.add(name);
    await zip.add(name, file.data);
  }
  await zip.finish();
});

r.get('/users/:id/resume', permit('users.manage'), (req, res) => sendResume(res, req.params.id));

r.post('/users/:id/resend', permit('users.manage'), async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'Not found' });
  if (!user.phone) return bad(res, 'This person has no phone number yet. Edit them and add one first');
  const plain = user.phone;
  user.passwordHash = await bcrypt.hash(plain, 10);
  user.mustChangePassword = user.role !== 'candidate';
  await user.save();
  forgetUser(user._id);
  const mail = await emailCredentials(user, plain, req.user._id);
  res.json({ email: { status: mail.status, error: mail.error } });
});

r.patch('/users/:id', permit('users.manage'), async (req, res) => {
  if (String(req.params.id) === String(req.user._id) && req.body.active === false) return bad(res, 'You cannot disable yourself');
  const update = {};
  if (typeof req.body.active === 'boolean') update.active = req.body.active;
  if (req.body.name) update.name = req.body.name;
  if (req.body.jobRole !== undefined) update.jobRole = findRole(await roleNames(), req.body.jobRole);
  if (req.body.tech !== undefined) update.tech = clean(req.body.tech);
  if (req.body.phone !== undefined) {
    const phone = digitsOf(req.body.phone);
    if (phone.length < 7 || phone.length > 15) return bad(res, 'Enter a valid phone number (7 to 15 digits)');
    update.phone = phone;
    update.passwordHash = await bcrypt.hash(phone, 10); // the phone number is the password
  }
  const updated = await User.findByIdAndUpdate(req.params.id, update, { new: true });
  forgetUser(req.params.id);
  res.json(updated);
});

/* ---------- Question bank ---------- */
r.get('/questions', permit('questions.manage'), async (req, res) => {
  const filter = req.query.role ? { role: req.query.role } : {};
  res.json(await Question.find(filter).select('+answerIndex').sort({ tech: 1, createdAt: 1 }));
});

function readQuestion(b, names) {
  if (!findRole(names, b.role)) throw new Error('Unknown job role');
  if (!b.tech || !b.text) throw new Error('Topic and question are required');
  const type = b.type === 'text' ? 'text' : 'mcq';
  const options = type === 'mcq' ? (b.options || []).map((o) => String(o).trim()).filter(Boolean) : [];
  if (type === 'mcq' && options.length < 2) throw new Error('Add at least two options');
  const answerIndex = type === 'mcq' ? Number(b.answerIndex) : undefined;
  if (type === 'mcq' && !(answerIndex >= 0 && answerIndex < options.length)) throw new Error('Pick the correct option');
  return { role: b.role, tech: String(b.tech).trim(), type, text: b.text, options, answerIndex, marks: Number(b.marks) || 1 };
}

r.post('/questions', permit('questions.manage'), async (req, res) => {
  try { res.status(201).json(await Question.create(readQuestion(req.body, await roleNames()))); } catch (e) { bad(res, e.message); }
});
// Bulk import from CSV. Columns: role, tech, type, question, option1..option6, answer, marks.
r.post('/questions/bulk', permit('questions.manage'), async (req, res) => {
  const { rows, defaultRole } = req.body;
  if (!Array.isArray(rows) || !rows.length) return bad(res, 'The file has no rows');
  if (rows.length > 1000) return bad(res, 'Import at most 1000 questions at a time');
  const results = [];
  const docs = [];
  const names = await roleNames();
  rows.forEach((row, i) => {
    const line = row._line || i + 2;
    try {
      const roleIn = String(row.role || defaultRole || '').trim();
      const role = findRole(names, roleIn);
      const options = [];
      for (let n = 1; n <= 6; n++) if (row[`option${n}`]) options.push(row[`option${n}`]);
      const typeIn = String(row.type || '').trim().toLowerCase();
      const type = typeIn ? (/^(text|written|descriptive|long)/.test(typeIn) ? 'text' : 'mcq') : options.length ? 'mcq' : 'text';
      let answerIndex;
      if (type === 'mcq') {
        const a = String(row.answer ?? row.correct ?? row.correctoption ?? '').trim();
        if (/^\d+$/.test(a)) answerIndex = Number(a) - 1; // 1-based
        else if (/^[a-f]$/i.test(a)) answerIndex = a.toLowerCase().charCodeAt(0) - 97;
        else answerIndex = options.findIndex((o) => o.toLowerCase() === a.toLowerCase());
      }
      const q = readQuestion({ role, tech: row.tech || row.topic || row.technology, text: row.question || row.text, type, options, answerIndex, marks: row.marks }, names);
      docs.push(q);
      results.push({ line, status: 'added' });
    } catch (e) {
      results.push({ line, status: 'skipped', error: e.message });
    }
  });
  if (docs.length) await Question.insertMany(docs);
  res.json({ added: docs.length, skipped: results.length - docs.length, results });
});

r.put('/questions/:id', permit('questions.manage'), async (req, res) => {
  try { res.json(await Question.findByIdAndUpdate(req.params.id, readQuestion(req.body, await roleNames()), { new: true })); } catch (e) { bad(res, e.message); }
});
// Delete many at once: { ids: [...] } for a selection, or { role, all: true } for every question of a job role.
r.post('/questions/delete-many', permit('questions.manage'), async (req, res) => {
  const { ids, role, all } = req.body;
  let filter;
  if (all === true && findRole(await roleNames(), role)) filter = { role };
  else if (Array.isArray(ids) && ids.length) filter = { _id: { $in: ids } };
  else return bad(res, 'Nothing selected');
  const out = await Question.deleteMany(filter);
  res.json({ deleted: out.deletedCount });
});
r.delete('/questions/:id', permit('questions.manage'), async (req, res) => {
  await Question.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});
r.get('/techs', permit('questions.manage', 'tests.manage'), async (req, res) => {
  const rows = await Question.aggregate([{ $match: { role: req.query.role } }, { $group: { _id: '$tech', n: { $sum: 1 } } }, { $sort: { _id: 1 } }]);
  res.json(rows.map((x) => ({ tech: x._id, count: x.n })));
});

/* ---------- Tests ---------- */
const parseWhen = (v) => { const d = v ? new Date(v) : null; return d && !isNaN(d) ? d : undefined; };
r.get('/tests', permit('tests.manage', 'candidates.invite'), async (req, res) => {
  res.json(await Test.find({ active: true }).populate('interviewer', 'name email').sort({ createdAt: -1 }));
});

r.post('/tests', permit('tests.manage'), async (req, res) => {
  const b = req.body;
  if (!b.title || !findRole(await roleNames(), b.role)) return bad(res, 'Title and job role are required');
  if (!b.techs?.length) return bad(res, 'Pick at least one technology');
  // The interviewer is optional. Without one, only admins see and review the results.
  let interviewer = null;
  if (b.interviewer) {
    interviewer = await User.findOne({ _id: b.interviewer, role: 'interviewer', active: true });
    if (!interviewer) return bad(res, 'That interviewer was not found');
  }
  const available = await Question.countDocuments({ role: b.role, tech: { $in: b.techs } });
  if (!available) return bad(res, 'No questions in the bank for that role and those technologies');
  const test = await Test.create({
    title: b.title, role: b.role, techs: b.techs,
    count: Math.min(Number(b.count) || 5, available),
    duration: Number(b.duration) || 15,
    maxStrikes: Math.max(1, Math.min(10, Number(b.maxStrikes) || 3)),
    camera: b.camera !== false, fullscreen: b.fullscreen !== false,
    startsAt: parseWhen(b.startsAt),
    interviewer: interviewer?._id, createdBy: req.user._id,
  });
  if (interviewer) sendMail({ to: interviewer.email, kind: 'Assignment', sentBy: req.user._id, ...assignmentEmail(interviewer, test) });
  res.status(201).json(test);
});

/* ---------- Invites ---------- */
r.post('/invites', permit('candidates.invite'), async (req, res) => {
  const [candidate, test] = await Promise.all([
    User.findOne({ _id: req.body.candidateId, role: 'candidate', active: true }),
    Test.findOne({ _id: req.body.testId, active: true }),
  ]);
  if (!candidate || !test) return bad(res, 'Pick a candidate and a test');
  if (await Attempt.exists({ candidate: candidate._id, test: test._id, status: 'invited' })) return bad(res, 'Already invited to this test');
  // Optional per-candidate overrides: which technologies to draw from, and how many minutes
  const techs = Array.isArray(req.body.techs) ? req.body.techs.filter((t) => test.techs.includes(t)) : [];
  if (Array.isArray(req.body.techs) && !techs.length) return bad(res, 'Pick at least one technology');
  const duration = Math.round(Number(req.body.duration));
  if (req.body.duration && !(duration >= 1 && duration <= 600)) return bad(res, 'Time must be between 1 and 600 minutes');
  const chosen = techs.length ? techs : test.techs;
  const available = await Question.countDocuments({ role: test.role, tech: { $in: chosen } });
  if (!available) return bad(res, 'No questions in the bank for those technologies');
  const attempt = await Attempt.create({
    candidate: candidate._id, test: test._id, invitedBy: req.user._id,
    techs: techs.length && techs.length < test.techs.length ? techs : [],
    duration: duration && duration !== test.duration ? duration : undefined,
    startsAt: parseWhen(req.body.startsAt) || test.startsAt,
  });
  const shown = { ...test.toObject(), startsAt: attempt.startsAt, techs: chosen, duration: duration || test.duration, count: Math.min(test.count, available) };
  const mail = await sendMail({ to: candidate.email, kind: 'Test invite', sentBy: req.user._id, ...inviteEmail(candidate, shown) });
  res.status(201).json({ attempt, email: { status: mail.status, error: mail.error } });
});

// Send the invite email again (e.g. after fixing the email settings). Only for tests not started yet.
r.post('/invites/:id/resend', permit('candidates.invite'), async (req, res) => {
  const attempt = await Attempt.findOne({ _id: req.params.id, status: 'invited' });
  if (!attempt) return bad(res, 'This invite is not waiting any more');
  const [candidate, test] = await Promise.all([User.findById(attempt.candidate), Test.findById(attempt.test)]);
  if (!candidate || !test) return bad(res, 'Candidate or test not found');
  const chosen = attempt.techs?.length ? attempt.techs : test.techs;
  const available = await Question.countDocuments({ role: test.role, tech: { $in: chosen } });
  const shown = { ...test.toObject(), startsAt: attempt.startsAt || test.startsAt, techs: chosen, duration: attempt.duration || test.duration, count: Math.min(test.count, available) };
  const mail = await sendMail({ to: candidate.email, kind: 'Test invite', sentBy: req.user._id, ...inviteEmail(candidate, shown) });
  res.json({ email: { status: mail.status, error: mail.error } });
});

/* ---------- Email log ---------- */
r.get('/emails', permit('emails.view'), async (req, res) => {
  res.json(await EmailLog.find().sort({ createdAt: -1 }).limit(300));
});

// What is the portal using to send email, and a one-click test to your own address.
r.get('/emails/status', permit('emails.view'), (req, res) => res.json({ method: emailMethod(), from: process.env.MAIL_FROM || null }));
r.post('/emails/test', permit('emails.view'), async (req, res) => {
  const mail = await sendMail({
    to: req.user.email, kind: 'Test', sentBy: req.user._id,
    subject: 'OriginEdge hiring: test email', text: 'If you can read this, the portal can send email.',
    html: '<p>If you can read this, the portal can send email.</p>',
  });
  res.json({ status: mail.status, error: mail.error, method: emailMethod(), to: req.user.email });
});

/* ---------- Dashboard numbers ---------- */
r.get('/stats', permit('results.view_all'), async (req, res) => {
  const rows = await Attempt.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]);
  const by = Object.fromEntries(rows.map((x) => [x._id, x.n]));
  res.json({ tests: await Test.countDocuments({ active: true }), invited: by.invited || 0, live: by.in_progress || 0, submitted: by.submitted || 0, terminated: by.terminated || 0 });
});

export default r;
