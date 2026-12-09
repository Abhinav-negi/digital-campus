// `npm run setup`: one Gmail sends every email and receives every demo user's mail (DEMO_INBOX).
// Asks for the Gmail address + App Password, sends a test email, and only then writes them into .env.
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import nodemailer from 'nodemailer';

const root = new URL('..', import.meta.url).pathname;
const envPath = `${root}.env`;

// Classic readline (not readline/promises): it has `_writeToOutput`, which we mute to hide the password.
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
const ask = (q, hidden = false) =>
  new Promise((done) => {
    const write = rl._writeToOutput;
    if (hidden) rl._writeToOutput = (s) => (s.startsWith(q) ? write.call(rl, s) : undefined);
    rl.question(q, (a) => {
      rl._writeToOutput = write;
      if (hidden) process.stdout.write('\n');
      done(a);
    });
  });

console.log('Gmail setup. You need an App Password: turn on 2-Step Verification, then open https://myaccount.google.com/apppasswords\n');
const gmail = (await ask('Your Gmail address: ')).trim().toLowerCase();
if (!/^[^@\s+]+@(gmail|googlemail)\.com$/.test(gmail)) {
  console.error('That is not a plain @gmail.com address.');
  process.exit(1);
}
const pass = (await ask('Its 16-letter App Password (hidden): ', true)).replace(/\s/g, '');
rl.close();
if (!/^[a-z]{16}$/i.test(pass)) {
  console.error('An App Password is 16 letters (spaces are fine). Create one at https://myaccount.google.com/apppasswords');
  process.exit(1);
}

// Test first, so a wrong password never ends up in .env (a bad SMTP setting makes every invite fail).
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
} catch (e) {
  console.error(`Gmail refused: ${e.message}\nNothing was saved. Check the address and App Password, then run \`npm run setup\` again.`);
  process.exit(1);
}

if (!existsSync(envPath)) writeFileSync(envPath, readFileSync(`${root}.env.example`), { mode: 0o600 });
chmodSync(envPath, 0o600); // private before the App Password goes in (an existing .env may be 664)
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
writeFileSync(envPath, env);
console.log(`Test email sent to ${to} and settings saved to .env. Check your inbox, then restart \`npm run dev\`.`);
