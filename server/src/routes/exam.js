import { Router } from 'express';
import { Attempt, Question, Resume, Snapshot, Test, User } from '../models/index.js';
import { permit, forgetUser } from '../middleware/auth.js';
import { finalize } from '../services/attempts.js';

const r = Router();
r.use(permit('test.take_own'));

// Candidates can only touch their own attempts.
async function own(req, res, statuses) {
  const attempt = await Attempt.findOne({ _id: req.params.id, candidate: req.user._id });
  if (!attempt) { res.status(404).json({ error: 'Test not found' }); return null; }
  if (statuses && !statuses.includes(attempt.status)) {
    res.status(409).json({ error: 'This test is no longer open', status: attempt.status, endReason: attempt.endReason });
    return null;
  }
  return attempt;
}

// The test as this candidate sees it: invite-level time/technology overrides win over the test's defaults.
const withOverrides = (t, a) => ({ ...t.toObject(), techs: a?.techs?.length ? a.techs : t.techs, duration: a?.duration || t.duration });
const publicTest = (t, a) => ({ id: t._id, title: t.title, role: t.role, techs: withOverrides(t, a).techs, count: t.count, duration: withOverrides(t, a).duration, maxStrikes: t.maxStrikes, camera: t.camera, fullscreen: t.fullscreen });

// The moment a test opens for this candidate: the invite's own time, else the test's.
const opensAt = (t, a) => a?.startsAt || t?.startsAt || null;
const notYet = (t, a) => { const o = opensAt(t, a); return !!o && new Date(o).getTime() > Date.now(); };

// The first thing a candidate does is submit a resume. Until then no test is listed or started.
const TYPES = {
  pdf: { mime: 'application/pdf', magic: [0x25, 0x50, 0x44, 0x46] },
  doc: { mime: 'application/msword', magic: [0xd0, 0xcf, 0x11, 0xe0] },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', magic: [0x50, 0x4b] },
};
const needResume = (req, res, next) => (req.user.resumeAt ? next() : res.status(403).json({ error: 'Submit your resume first', code: 'RESUME_REQUIRED' }));

r.post('/resume', async (req, res) => {
  const filename = String(req.body.filename || '').replace(/[\\/\r\n"]/g, '').slice(-120);
  const type = TYPES[filename.split('.').pop().toLowerCase()];
  if (!type) return res.status(400).json({ error: 'Upload a PDF or Word file (.pdf, .doc, .docx)' });
  const data = Buffer.from(String(req.body.data || ''), 'base64');
  if (!data.length) return res.status(400).json({ error: 'The file is empty' });
  if (data.length > 2 * 1024 * 1024) return res.status(413).json({ error: 'The file is too large. The limit is 2 MB.' });
  if (!type.magic.every((b, i) => data[i] === b)) return res.status(400).json({ error: 'This file does not look like a real PDF or Word document' });
  await Resume.findOneAndUpdate({ user: req.user._id }, { filename, contentType: type.mime, size: data.length, data, uploadedAt: new Date() }, { upsert: true });
  await User.updateOne({ _id: req.user._id }, { resumeAt: new Date() });
  forgetUser(req.user._id);
  res.json({ ok: true });
});

r.get('/mine', needResume, async (req, res) => {
  const list = await Attempt.find({ candidate: req.user._id }).populate('test').select('test status techs duration startsAt startedAt endedAt endReason').sort({ createdAt: -1 });
  const serverNow = Date.now();
  res.json(list.map((a) => {
    // Before the start time the test is not visible at all: no title, no details.
    if (a.status === 'invited' && notYet(a.test, a)) return { id: a._id, status: 'invited', scheduled: true, startsAt: opensAt(a.test, a), serverNow };
    return { id: a._id, status: a.status, startsAt: opensAt(a.test, a), serverNow, endedAt: a.endedAt, endReason: a.status === 'terminated' ? a.endReason : undefined, test: a.test && publicTest(a.test, a) };
  }));
});

r.post('/:id/start', needResume, async (req, res) => {
  const attempt = await own(req, res);
  if (!attempt) return;
  if (attempt.status === 'in_progress') {
    // Opening the test again (reload, second tab) ends it.
    await finalize(attempt._id, 'terminated', 'Test page was reloaded or opened again');
    return res.status(409).json({ error: 'This test was already started and has now been closed', status: 'terminated' });
  }
  if (attempt.status !== 'invited') return res.status(409).json({ error: 'This test is no longer open', status: attempt.status });
  const test = await Test.findById(attempt.test);
  if (notYet(test, attempt)) return res.status(403).json({ error: 'This test is not open yet', startsAt: opensAt(test, attempt) });
  const eff = withOverrides(test, attempt);
  const picked = await Question.aggregate([{ $match: { role: test.role, tech: { $in: eff.techs } } }, { $sample: { size: test.count } }, { $project: { _id: 1 } }]);
  if (!picked.length) return res.status(409).json({ error: 'No questions are available for this test right now. Please tell the administrator.' });
  // Every candidate gets their own random order (Fisher-Yates), so no two people see the same sequence.
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  // Two start requests at the same moment: only the first one wins.
  const claimed = await Attempt.updateOne({ _id: attempt._id, status: 'invited' }, { status: 'in_progress', lastBeat: new Date() });
  if (!claimed.modifiedCount) return res.status(409).json({ error: 'This test is already starting' });
  const now = new Date();
  attempt.set({
    status: 'in_progress', startedAt: now, lastBeat: now,
    deadline: new Date(now.getTime() + eff.duration * 60_000),
    questions: picked.map((q) => q._id),
    events: [{ kind: 'info', detail: `Test started${req.body.cameraOk ? ', camera on' : ''}` }],
  });
  if (req.body.extendedScreen) attempt.events.push({ kind: 'flag', detail: 'Second monitor connected' });
  await attempt.save();
  // answerIndex is never selected here, so candidates never receive the answers.
  const questions = await Question.find({ _id: { $in: attempt.questions } }).select('tech type text options marks');
  const order = new Map(attempt.questions.map((id, i) => [String(id), i]));
  questions.sort((a, b) => order.get(String(a._id)) - order.get(String(b._id)));
  res.json({ test: publicTest(test, attempt), questions, deadline: attempt.deadline, serverNow: Date.now(), strikes: 0 });
});

r.put('/:id/answer', async (req, res) => {
  const attempt = await own(req, res, ['in_progress']);
  if (!attempt) return;
  if (Date.now() > attempt.deadline.getTime() + 5000) return res.status(409).json({ error: 'Time is up' });
  const qid = String(req.body.questionId);
  if (!attempt.questions.some((q) => String(q) === qid)) return res.status(400).json({ error: 'Unknown question' });
  const v = req.body.value;
  attempt.answers.set(qid, typeof v === 'number' ? v : String(v ?? '').slice(0, 10000));
  attempt.lastBeat = new Date();
  await attempt.save();
  res.json({ ok: true });
});

// Proctoring events. The server counts strikes and decides when the test closes.
r.post('/:id/event', async (req, res) => {
  const attempt = await own(req, res, ['in_progress']);
  if (!attempt) return;
  const test = await Test.findById(attempt.test).select('maxStrikes');
  const kind = ['violation', 'blocked', 'flag', 'info'].includes(req.body.kind) ? req.body.kind : 'info';
  const detail = String(req.body.detail || '').slice(0, 200);
  const now = new Date();
  let counted = false;
  if (kind === 'violation' && (!attempt.lastStrikeAt || now - attempt.lastStrikeAt > 2500)) {
    attempt.strikes += 1;
    attempt.lastStrikeAt = now;
    counted = true;
  }
  if (attempt.events.length < 500) attempt.events.push({ t: now, kind, detail }); // the log cannot be flooded
  attempt.lastBeat = now;
  await attempt.save();
  if (counted && attempt.strikes >= test.maxStrikes) {
    await finalize(attempt._id, 'terminated', `Violation limit reached (${detail})`);
    return res.json({ strikes: attempt.strikes, terminated: true });
  }
  res.json({ strikes: attempt.strikes, counted, terminated: false });
});

r.post('/:id/snapshot', async (req, res) => {
  const attempt = await own(req, res, ['in_progress']);
  if (!attempt) return;
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(req.body.image || ''));
  if (!m) return res.status(400).json({ error: 'Bad image' });
  const data = Buffer.from(m[2], 'base64');
  if (data.length > 300_000) return res.status(413).json({ error: 'Image too large' });
  // Timed photos stop at 65 so there is always room left for violation photos.
  const tag = String(req.body.tag || 'periodic').slice(0, 40);
  if ((await Snapshot.countDocuments({ attempt: attempt._id })) >= (tag === 'violation' ? 80 : 65)) return res.json({ ok: true, skipped: true });
  await Snapshot.create({ attempt: attempt._id, tag, contentType: m[1], data });
  res.json({ ok: true });
});

r.post('/:id/heartbeat', async (req, res) => {
  // One database call instead of load + save: this runs every 10 seconds for every candidate.
  const live = await Attempt.findOneAndUpdate({ _id: req.params.id, candidate: req.user._id, status: 'in_progress' }, { lastBeat: new Date() }, { new: true, projection: 'strikes deadline' });
  if (live) return res.json({ ok: true, strikes: live.strikes, deadline: live.deadline, serverNow: Date.now() });
  const attempt = await own(req, res, ['in_progress']);
  if (!attempt) return;
  attempt.lastBeat = new Date();
  await attempt.save();
  res.json({ ok: true, strikes: attempt.strikes, deadline: attempt.deadline, serverNow: Date.now() });
});

r.post('/:id/submit', async (req, res) => {
  const attempt = await own(req, res, ['in_progress']);
  if (!attempt) return;
  await finalize(attempt._id, 'submitted', 'Submitted by candidate');
  res.json({ ok: true });
});

export default r;
