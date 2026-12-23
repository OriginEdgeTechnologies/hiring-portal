import { ROLE_LABEL } from '../config/permissions.js';

const logoUrl = () => `${process.env.CLIENT_URL || 'http://localhost:5173'}/logo.png`;
const portal = () => process.env.CLIENT_URL || 'http://localhost:5173';
const escape = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Wraps plain text lines in a simple branded HTML email.
function layout(title, lines, button) {
  const body = lines
    .map((l) => (l === '' ? '<br>' : `<p style="margin:0 0 10px">${escape(l)}</p>`))
    .join('');
  return `<!doctype html><html><body style="margin:0;background:#f4f8fc;font-family:Arial,Helvetica,sans-serif;color:#111214">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
  <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:14px;overflow:hidden">
  <tr><td style="background:#f7f7f7;padding:16px 24px;border-bottom:3px solid #0f75bd"><img src="${logoUrl()}" alt="OriginEdge Technologies" height="44" style="display:block;height:44px;border:0"></td></tr>
  <tr><td style="padding:24px;font-size:15px;line-height:1.55"><h2 style="margin:0 0 14px;font-size:20px">${escape(title)}</h2>${body}
  ${button ? `<p style="margin:20px 0 0"><a href="${escape(button.href)}" style="background:#0f75bd;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;display:inline-block;font-weight:bold">${escape(button.label)}</a></p>` : ''}
  <p style="margin:18px 0 0;font-size:14px">Follow OriginEdge Technologies on <a href="${LINKEDIN}" style="color:#0f75bd;font-weight:bold">LinkedIn</a></p>
  </td></tr><tr><td style="padding:14px 24px;font-size:12px;color:#5d6168;border-top:1px solid #e3e4e7">Sent automatically by the OriginEdge hiring portal.</td></tr>
  </table></td></tr></table></body></html>`;
}

const pack = (subject, title, lines, button) => ({
  subject,
  text: [...lines, '', button ? `${button.label}: ${button.href}` : '', '', `Follow OriginEdge Technologies on LinkedIn: ${LINKEDIN}`].join('\n'),
  html: layout(title, lines, button),
});

const LINKEDIN = 'https://www.linkedin.com/company/originedgetechnologies/posts/';
const RESUME_LINE = 'After signing in, upload your resume (PDF or Word, max 2 MB). Your test shows after that.';

export function credentialsEmail(user, tempPassword, extraLine) {
  const candidate = user.role === 'candidate';
  return pack(
    'Your OriginEdge hiring portal login',
    `Hi ${user.name}`,
    [
      `Login ID: ${user.email}`,
      `Password: ${tempPassword} (your phone number)`,
      candidate ? (user.resumeAt ? null : RESUME_LINE) : `You are added as ${ROLE_LABEL[user.role]}. Set your own password at first sign-in.`,
      extraLine || null,
    ].filter(Boolean),
    { label: 'Sign in', href: `${portal()}/login` }
  );
}

const IST = { timeZone: 'Asia/Kolkata' };
const istDate = (d) => new Date(d).toLocaleDateString('en-IN', { ...IST, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const istTime = (d) => new Date(d).toLocaleTimeString('en-IN', { ...IST, hour: 'numeric', minute: '2-digit', hour12: true });

export function inviteEmail(candidate, test) {
  const start = test.startsAt ? new Date(test.startsAt) : null;
  const joinBy = start ? new Date(start.getTime() - 15 * 60_000) : null; // everyone should be in 15 minutes early
  return pack(
    `Your OriginEdge test: ${test.title}${start ? ` · ${istDate(start)}, ${istTime(start)} IST` : ''}`,
    `Hi ${candidate.name}, you're invited`,
    [
      `Test: ${test.title} · ${test.count} questions · ${test.duration} minutes`,
      start ? `When: ${istDate(start)}, ${istTime(start)} IST (please join by ${istTime(joinBy)}, 15 minutes before the test starts)` : 'When: open now',
      `Login ID: ${candidate.email}`,
      `Password: ${candidate.phone ? `${candidate.phone} (your phone number)` : 'your registered phone number'}`,
    ],
    { label: 'Open my test', href: `${portal()}/login` }
  );
}

export function assignmentEmail(interviewer, test) {
  return pack(
    `You are the interviewer for ${test.title}`,
    'New test assigned to you',
    [
      `Hi ${interviewer.name},`,
      '',
      `You have been assigned as interviewer for "${test.title}" (${test.role}).`,
      `Login ID (email): ${interviewer.email}`,
      interviewer.phone ? `Password (your phone number): ${interviewer.phone}` : '',
      'You will be asked to set your own password the first time you sign in.',
      '',
      'You will get an email each time a candidate finishes. On the portal you can review answers, grade written answers, see the proctoring timeline and camera snapshots, and record a verdict.',
    ],
    { label: 'Open my candidates', href: `${portal()}/results` }
  );
}

export function submissionEmail(interviewer, candidate, test, attempt) {
  const closed = attempt.status === 'terminated';
  return pack(
    `${candidate.name} ${closed ? 'was closed out of' : 'submitted'} ${test.title}`,
    closed ? 'Test closed for violations' : 'Test submitted',
    [
      `Hi ${interviewer.name},`,
      '',
      `${candidate.name} ${closed ? 'had the test closed' : 'submitted the test'}: ${test.title}.`,
      `Auto-graded score: ${attempt.score}/${attempt.total}. Violations: ${attempt.strikes}/${test.maxStrikes}.`,
      attempt.endReason ? `Reason: ${attempt.endReason}` : '',
    ],
    { label: 'Review the attempt', href: `${portal()}/report/${attempt._id}` }
  );
}
