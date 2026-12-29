import nodemailer from "nodemailer";

/** SMTP_URL looks like smtps://user:password@smtp.example.com */
export const canSendMail = () => Boolean(process.env.SMTP_URL || process.env.MAIL_CONSOLE);

let transport;

export const sendMail = async ({ to, subject, text }) => {
  if (process.env.MAIL_CONSOLE) {
    console.log(`\n--- Email to ${to} ---\n${subject}\n\n${text}\n---\n`);
    return;
  }
  transport ??= nodemailer.createTransport(process.env.SMTP_URL, {
    from: process.env.MAIL_FROM,
    connectionTimeout: 10_000,
    socketTimeout: 10_000,
  });
  await transport.sendMail({ to, subject, text });
};
