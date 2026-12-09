// `npm run setup`: one Gmail sends every email and receives every demo user's mail (DEMO_INBOX).
// Asks for the Gmail address + App Password, writes them into .env, then sends a test email.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import nodemailer from 'nodemailer';

const root = new URL('..', import.meta.url).pathname;
const envPath = `${root}.env`;
if (!existsSync(envPath)) copyFileSync(`${root}.env.example`, envPath);

const rl = createInterface({ input: process.stdin, output: process.stdout });
console.log('Gmail setup. You need an App Password: turn on 2-Step Verification, then open https://myaccount.google.com/apppasswords\n');
const gmail = (await rl.question('Your Gmail address: ')).trim().toLowerCase();
if (!/^[^@\s+]+@(gmail|googlemail)\.com$/.test(gmail)) {
  console.error('That is not a plain @gmail.com address.');
  process.exit(1);
}
// Hide the password while it is typed.
const write = rl._writeToOutput.bind(rl);
rl._writeToOutput = (s) => write(s.includes('App Password') ? s : '');
const pass = (await rl.question('Its 16-letter App Password (hidden): ')).replace(/\s/g, '');
rl._writeToOutput = write;
rl.close();
console.log();
if (!/^[a-z]{16}$/i.test(pass)) {
  console.error('An App Password is 16 letters (spaces are fine). Create one at https://myaccount.google.com/apppasswords');
  process.exit(1);
}

const values = {
  SMTP_HOST: 'smtp.gmail.com',
  SMTP_PORT: '587',
  SMTP_USER: gmail,
  SMTP_PASS: pass,
  SMTP_FROM: `"Digital Campus <${gmail}>"`,
  DEMO_INBOX: gmail,
};
let env = readFileSync(envPath, 'utf8');
for (const [key, value] of Object.entries(values)) {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, 'm');
  env = re.test(env) ? env.replace(re, () => line) : `${env.trimEnd()}\n${line}\n`;
}
writeFileSync(envPath, env, { mode: 0o600 });
console.log('Saved to .env.');

const [user, host] = gmail.split('@');
const to = `${user}+setup@${host}`;
const transport = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 587, secure: false, auth: { user: gmail, pass } });
try {
  await transport.sendMail({
    from: `Digital Campus <${gmail}>`,
    to,
    subject: 'Digital Campus: email works',
    text: `This test went to ${to}. Gmail ignores the +tag, so mail for every demo user (admin@demo.edu → ${user}+admin@${host}) arrives in this inbox.\n`,
  });
  console.log(`Test email sent to ${to}. Check your inbox, then restart \`npm run dev\`.`);
} catch (e) {
  console.error(`Gmail refused: ${e.message}\nCheck the address and App Password, then run \`npm run setup\` again.`);
  process.exit(1);
}
