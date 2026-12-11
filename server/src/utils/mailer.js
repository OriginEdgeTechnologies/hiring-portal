import nodemailer from 'nodemailer';
import { EmailLog } from '../models/index.js';

let transport;
function getTransport() {
  if (transport) return transport;
  if (process.env.SMTP_HOST) {
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE) === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  } else {
    // Development: no SMTP configured, so print the email instead of sending it
    transport = nodemailer.createTransport({ jsonTransport: true });
  }
  return transport;
}

/**
 * Sends an email and records it in the Emails log. Never throws:
 * a failed email must not undo the action that triggered it.
 */
export async function sendMail({ to, subject, text, html, kind, sentBy }) {
  // Never keep temporary passwords in the database log
  const log = { to, subject, kind, sentBy, text: String(text || '').replace(/(Temporary password: )\S+/, '$1[hidden]') };
  try {
    const info = await getTransport().sendMail({
      from: process.env.MAIL_FROM || 'OriginEdge Talent Team <no-reply@originedge.com>',
      to,
      subject,
      text,
      html,
    });
    if (!process.env.SMTP_HOST) {
      console.log(`\n[mail:dev] To: ${to}\nSubject: ${subject}\n${text}\n`);
      log.status = 'logged';
    } else log.status = 'sent';
    log.messageId = info.messageId;
  } catch (err) {
    console.error('[mail] failed:', err.message);
    log.status = 'failed';
    log.error = err.message;
  }
  await EmailLog.create(log).catch(() => {});
  return log;
}
