import nodemailer from 'nodemailer';
import { EmailLog } from '../models/index.js';

// Brevo over HTTPS: works on hosts (like Render's free plan) that block the normal email ports.
// Set BREVO_API_KEY (and keep MAIL_FROM as "Name <verified-sender@yourdomain>"). Without it, SMTP is used.
async function sendViaBrevo({ to, subject, text, html }) {
  const from = process.env.MAIL_FROM || '';
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(from);
  const sender = m ? { name: m[1].trim() || undefined, email: m[2].trim() } : { email: from.trim() || process.env.SMTP_USER };
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender, to: [{ email: to }], subject, htmlContent: html, textContent: text }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${body.message || res.statusText}`);
  return { messageId: body.messageId };
}

// Resend over HTTPS (free plan, 100 emails a day). The sender address must be on a domain you verified in Resend.
async function sendViaResend({ to, subject, text, html }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, html, text }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Resend ${res.status}: ${body.message || res.statusText}`);
  return { messageId: body.id };
}

let transport;
function getTransport() {
  if (transport) return transport;
  if (process.env.SMTP_HOST) {
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE) === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000, // fail fast instead of hanging for minutes
    });
  } else {
    // Development: no SMTP configured, so print the email instead of sending it
    transport = nodemailer.createTransport({ jsonTransport: true });
  }
  return transport;
}

/** Which sending method is active right now. */
export const emailMethod = () => (process.env.RESEND_API_KEY ? 'resend' : process.env.BREVO_API_KEY ? 'brevo' : process.env.SMTP_HOST ? 'smtp' : 'log');

// Turns raw errors into something an admin can act on.
function friendly(err, method) {
  const m = String(err.message || err);
  if (/timeout|ETIMEDOUT|ECONNREFUSED|ENETUNREACH|ESOCKET/i.test(m) && method === 'smtp')
    return 'Cannot reach the email server (connection timeout). Hosts like Render block email ports on the free plan. Use BREVO_API_KEY (email over HTTPS) or a paid plan. Details: ' + m;
  if (/535|Invalid login|Username and Password not accepted|EAUTH/i.test(m)) return 'Email login was refused. For Gmail use a 16-letter App Password in SMTP_PASS. Details: ' + m;
  if (/Resend 4\d\d/.test(m)) return 'Resend refused the email. Check RESEND_API_KEY, and that MAIL_FROM uses an address on your verified domain. Details: ' + m;
  if (/Brevo 40[13]/.test(m)) return 'Brevo refused the key. Create a new key under SMTP & API, check the sender is verified, and that transactional email is activated on the Brevo account. Details: ' + m;
  return m;
}

/**
 * Sends an email and records it in the Emails log. Never throws:
 * a failed email must not undo the action that triggered it.
 */
export async function sendMail({ to, subject, text, html, kind, sentBy }) {
  // Never keep temporary passwords in the database log
  const log = { to, subject, kind, sentBy, text: String(text || '').replace(/(Temporary password: )\S+/, '$1[hidden]') };
  try {
    const info = process.env.RESEND_API_KEY
      ? await sendViaResend({ to, subject, text, html })
      : process.env.BREVO_API_KEY
      ? await sendViaBrevo({ to, subject, text, html })
      : await getTransport().sendMail({
          from: process.env.MAIL_FROM || 'OriginEdge Talent Team <no-reply@originedge.com>',
          to,
          subject,
          text,
          html,
        });
    if (emailMethod() === 'log') {
      console.log(`\n[mail:dev] To: ${to}\nSubject: ${subject}\n${text}\n`);
      log.status = 'logged';
    } else log.status = 'sent';
    log.messageId = info.messageId;
  } catch (err) {
    console.error('[mail] failed:', err.message);
    log.status = 'failed';
    log.error = friendly(err, emailMethod());
  }
  await EmailLog.create(log).catch(() => {});
  return log;
}
