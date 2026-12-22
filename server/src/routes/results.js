import { Router } from 'express';
import { Attempt, Question, Snapshot, Test, User } from '../models/index.js';
import { permit } from '../middleware/auth.js';
import { can } from '../config/permissions.js';
import { grade, integrity } from '../services/attempts.js';
import { sendResume } from '../services/resume.js';

const r = Router();

// Interviewers may only open attempts for tests assigned to them.
async function loadAllowed(req, res) {
  const attempt = await Attempt.findById(req.params.id);
  if (!attempt) { res.status(404).json({ error: 'Not found' }); return null; }
  if (can(req.user, 'results.view_all')) return attempt;
  const test = await Test.findById(attempt.test).select('interviewer');
  if (can(req.user, 'results.view_assigned') && String(test?.interviewer) === String(req.user._id)) return attempt;
  res.status(403).json({ error: 'This candidate is not assigned to you' });
  return null;
}

r.get('/', permit('results.view_all', 'results.view_assigned'), async (req, res) => {
  const filter = {};
  if (!can(req.user, 'results.view_all')) {
    const tests = await Test.find({ interviewer: req.user._id }).select('_id');
    filter.test = { $in: tests.map((t) => t._id) };
  }
  if (req.query.status) filter.status = req.query.status;
  const list = await Attempt.find(filter)
    .populate('candidate', 'name email')
    .populate('test', 'title role maxStrikes techs')
    .select('-answers -events')
    .sort({ updatedAt: -1 })
    .limit(500);
  res.json(list);
});

// The candidate's resume, for the admin and the interviewer assigned to this test.
r.get('/:id/resume', permit('results.view_all', 'results.view_assigned'), async (req, res) => {
  const attempt = await loadAllowed(req, res);
  if (attempt) await sendResume(res, attempt.candidate);
});

r.get('/:id', permit('results.view_all', 'results.view_assigned'), async (req, res) => {
  const attempt = await loadAllowed(req, res);
  if (!attempt) return;
  await attempt.populate([{ path: 'candidate', select: 'name email resumeAt' }, { path: 'test' }, { path: 'reviewedBy', select: 'name' }]);
  const questions = await Question.find({ _id: { $in: attempt.questions } }).select('+answerIndex');
  const order = new Map(attempt.questions.map((id, i) => [String(id), i]));
  questions.sort((a, b) => order.get(String(a._id)) - order.get(String(b._id)));
  const snapshots = await Snapshot.find({ attempt: attempt._id }).select('t tag').sort({ t: 1 });
  res.json({
    attempt, questions, snapshots,
    grade: await grade(attempt),
    integrity: integrity(attempt),
    canReview: can(req.user, 'results.review'),
  });
});

r.get('/:id/snapshots/:snapId', permit('results.view_all', 'results.view_assigned'), async (req, res) => {
  const attempt = await loadAllowed(req, res);
  if (!attempt) return;
  const snap = await Snapshot.findOne({ _id: req.params.snapId, attempt: attempt._id });
  if (!snap) return res.status(404).end();
  res.set('Content-Type', snap.contentType).set('Cache-Control', 'private, max-age=3600').send(snap.data);
});

r.patch('/:id/marks', permit('results.review'), async (req, res) => {
  const attempt = await loadAllowed(req, res);
  if (!attempt) return;
  const qs = await Question.find({ _id: { $in: attempt.questions }, type: 'text' });
  for (const q of qs) {
    const v = req.body.marks?.[String(q._id)];
    if (v === '' || v === null) attempt.marks.delete(String(q._id));
    else if (v !== undefined) attempt.marks.set(String(q._id), Math.max(0, Math.min(Number(v), q.marks)));
  }
  const g = await grade(attempt);
  attempt.score = g.score;
  attempt.total = g.total;
  await attempt.save();
  res.json({ grade: g });
});

r.patch('/:id/verdict', permit('results.review'), async (req, res) => {
  const attempt = await loadAllowed(req, res);
  if (!attempt) return;
  if (!['', 'Shortlist', 'Hold', 'Reject'].includes(req.body.verdict)) return res.status(400).json({ error: 'Unknown verdict' });
  attempt.verdict = req.body.verdict;
  attempt.feedback = String(req.body.feedback || '').slice(0, 5000);
  attempt.reviewedBy = req.user._id;
  await attempt.save();
  res.json({ ok: true });
});

export default r;
