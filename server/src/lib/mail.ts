import nodemailer from 'nodemailer';
import { config } from '../config.js';

// D14: SMTP_HOST empty → jsonTransport, and the message is printed to the server log (dev/test only).
const transport = config.SMTP_HOST
  ? nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_PORT === 465,
      ...(config.SMTP_USER && { auth: { user: config.SMTP_USER, pass: config.SMTP_PASS } }),
    })
  : nodemailer.createTransport({ jsonTransport: true });

/** Demo: `admin@demo.edu` → `you+admin@gmail.com` when DEMO_INBOX is set, so every demo user's mail lands in one inbox. Real addresses pass through. */
export const demoRecipient = (to: string, inbox = config.DEMO_INBOX) => {
  const [local, domain] = to.toLowerCase().split('@');
  if (!inbox || !local || !domain || !/(^|\.)demo\.edu$/.test(domain)) return to;
  const [user, host] = inbox.split('@');
  return `${user}+${local.replace(/[^\w.-]/g, '')}@${host}`;
};

/** Send one email. Mails carry tokens: the body is logged only in the D14 dev fallback, never in production. */
export const sendMail = async (to: string, subject: string, text: string, html?: string) => {
  if (!config.SMTP_HOST) {
    if (config.NODE_ENV === 'production') throw new Error(`SMTP_HOST is not set; refusing to send "${subject}" in production`);
    console.log(`[mail] to=${to} subject="${subject}"\n${text}`);
  }
  const real = demoRecipient(to);
  if (real !== to) subject = `[for ${to}] ${subject}`;
  await transport.sendMail({ from: config.SMTP_FROM, to: real, subject, text, ...(html && { html }) });
};
