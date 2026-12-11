import { ROLE_LABEL } from '../config/permissions.js';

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
  <tr><td style="background:#0f75bd;padding:18px 24px;color:#fff;font-size:20px;font-weight:bold">Origin<span style="color:#ffc46b">Edge</span> <span style="font-weight:normal;font-size:14px;color:#d6ecfb">Hiring</span></td></tr>
  <tr><td style="padding:24px;font-size:15px;line-height:1.55"><h2 style="margin:0 0 14px;font-size:20px">${escape(title)}</h2>${body}
  ${button ? `<p style="margin:20px 0 0"><a href="${escape(button.href)}" style="background:#0f75bd;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;display:inline-block;font-weight:bold">${escape(button.label)}</a></p>` : ''}
  </td></tr><tr><td style="padding:14px 24px;font-size:12px;color:#5d6168;border-top:1px solid #e3e4e7">Sent automatically by the OriginEdge hiring portal.</td></tr>
  </table></td></tr></table></body></html>`;
}

const pack = (subject, title, lines, button) => ({
  subject,
  text: [...lines, '', button ? `${button.label}: ${button.href}` : ''].join('\n'),
  html: layout(title, lines, button),
});

export function credentialsEmail(user, tempPassword, extraLine) {
  return pack(
    'Your OriginEdge hiring portal login',
    `Welcome, ${user.name}`,
    [
      `You have been added to the OriginEdge hiring portal as ${ROLE_LABEL[user.role]}.`,
      '',
      `Login ID (email): ${user.email}`,
      `Password (your phone number): ${tempPassword}`,
      user.jobRole || user.tech ? `Job role: ${[user.jobRole, user.tech].filter(Boolean).join(' · ')}` : '',
      '',
      user.role === 'candidate' ? 'Sign in with your email and phone number. There is nothing to set up.' : 'You will be asked to set your own password the first time you sign in.',
      extraLine || '',
      '',
      'Regards,',
      'OriginEdge Talent Team',
    ],
    { label: 'Sign in to the portal', href: `${portal()}/login` }
  );
}

const IST = { timeZone: 'Asia/Kolkata' };
const istDate = (d) => new Date(d).toLocaleDateString('en-IN', { ...IST, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const istTime = (d) => new Date(d).toLocaleTimeString('en-IN', { ...IST, hour: 'numeric', minute: '2-digit', hour12: true });

export function inviteEmail(candidate, test) {
  const start = test.startsAt ? new Date(test.startsAt) : null;
  const joinBy = start ? new Date(start.getTime() - 10 * 60_000) : null; // everyone should be in 10 minutes early
  return pack(
    `Your OriginEdge assessment: ${test.title}${start ? ` · ${istDate(start)}, ${istTime(start)} IST` : ''}`,
    `You're invited: ${test.title}`,
    [
      `Hi ${candidate.name},`,
      '',
      `You are invited to take the "${test.title}" assessment.`,
      '',
      'YOUR DETAILS',
      `Name: ${candidate.name}`,
      `Login ID (email): ${candidate.email}`,
      candidate.phone ? `Password (your phone number): ${candidate.phone}` : 'Password: your registered phone number',
      candidate.jobRole ? `Job role: ${candidate.jobRole}` : '',
      candidate.tech ? `Technology: ${candidate.tech}` : '',
      '',
      'YOUR TEST',
      `Test: ${test.title}`,
      start ? `Date: ${istDate(start)}` : 'Date: open now',
      start ? `Start time: ${istTime(start)} IST` : '',
      joinBy ? `Please join by: ${istTime(joinBy)} IST (10 minutes before the start)` : '',
      `Duration: ${test.duration} minutes · ${test.count} questions`,
      test.techs?.length ? `Topics: ${test.techs.join(', ')}` : '',
      '',
      start
        ? `Sign in at least 10 minutes before the start time (${istTime(joinBy)} IST) to check your camera and internet. The test appears on your page at ${istTime(start)} IST.`
        : 'The test is open now. Sign in to start.',
      `${test.camera ? 'A live camera is required. ' : ''}${test.fullscreen ? 'The test runs in fullscreen. ' : ''}Switching tabs or leaving the window is recorded, and the test closes on violation ${test.maxStrikes}.`,
      'Please use a laptop with Chrome and a working webcam.',
      '',
      'All the best,',
      'OriginEdge Talent Team',
    ],
    { label: 'Open my tests', href: `${portal()}/login` }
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
