import crypto from 'node:crypto';
import { Attempt, Question, Test, User } from '../models/index.js';
import { sendMail } from '../utils/mailer.js';
import { submissionEmail } from '../utils/templates.js';

export function tempPassword(len = 10) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: len }, () => chars[crypto.randomInt(chars.length)]).join('');
}

export async function grade(attempt) {
  const qs = await Question.find({ _id: { $in: attempt.questions } }).select('+answerIndex');
  let score = 0, total = 0, pending = 0;
  for (const q of qs) {
    const id = String(q._id);
    total += q.marks;
    const ans = attempt.answers.get(id);
    if (q.type === 'mcq') {
      if (ans === q.answerIndex) score += q.marks;
    } else if (attempt.marks.has(id)) score += attempt.marks.get(id);
    else if (ans) pending++;
  }
  return { score, total, pending };
}

export const integrity = (a) =>
  Math.max(0, 100 - a.strikes * 20 - a.events.filter((e) => e.kind === 'flag' || e.kind === 'blocked').length * 4);

/** Ends an attempt once (submitted or terminated), grades it and emails the interviewer. */
export async function finalize(attemptId, status, reason) {
  const attempt = await Attempt.findOneAndUpdate(
    { _id: attemptId, status: 'in_progress' },
    { $set: { status, endedAt: new Date(), endReason: reason } },
    { new: true }
  );
  if (!attempt) return null; // already finished
  attempt.events.push({ kind: status === 'terminated' ? 'violation' : 'info', detail: reason });
  const g = await grade(attempt);
  attempt.score = g.score;
  attempt.total = g.total;
  await attempt.save();

  const test = await Test.findById(attempt.test);
  const [interviewer, candidate] = await Promise.all([User.findById(test?.interviewer), User.findById(attempt.candidate)]);
  if (interviewer && candidate) {
    sendMail({ to: interviewer.email, kind: 'Submission', ...submissionEmail(interviewer, candidate, test, attempt) });
  }
  return attempt;
}

/** Server-side enforcement: time limits and closed or crashed pages. Runs every 20 seconds. */
export function startWatchdog() {
  setInterval(async () => {
    try {
      const now = new Date();
      const late = await Attempt.find({ status: 'in_progress', deadline: { $lt: now } }).select('_id');
      for (const a of late) await finalize(a._id, 'submitted', 'Time ran out; auto-submitted');
      const lost = await Attempt.find({ status: 'in_progress', lastBeat: { $lt: new Date(now - 45_000) } }).select('_id');
      for (const a of lost) await finalize(a._id, 'terminated', 'Test page was closed, reloaded or lost connection');
    } catch (e) {
      console.error('[watchdog]', e.message);
    }
  }, 20_000);
}
