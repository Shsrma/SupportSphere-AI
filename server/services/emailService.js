const nodemailer = require("nodemailer");
const logger = require("../utils/logger");

// Gmail needs an App Password (Google Account > Security > 2-Step Verification > App passwords),
// not the normal account password. Any other SMTP provider can be used via SMTP_*.
const getSmtpConfig = () => {
  const user = process.env.SMTP_USER || process.env.GMAIL_USER;
  const pass = (process.env.SMTP_PASS || process.env.GMAIL_PASS || "").replace(/\s+/g, "");
  const host = process.env.SMTP_HOST || (process.env.GMAIL_USER ? "smtp.gmail.com" : null);
  if (!host || !user || !pass) {
    return null;
  }
  const port = Number(process.env.SMTP_PORT) || 587;
  return { host, port, secure: port === 465, auth: { user, pass } };
};

let transporter = null;
const getTransporter = () => {
  const config = getSmtpConfig();
  if (!config) return null;
  if (!transporter) transporter = nodemailer.createTransport(config);
  return transporter;
};

const isEmailConfigured = () => Boolean(getSmtpConfig());

/**
 * Sends an email through the configured SMTP account. Throws if sending fails, so callers
 * never report a code as "sent" when it wasn't. Without SMTP config, outside production,
 * the message is printed to the server console instead.
 */
const sendEmail = async ({ to, subject, html, text }) => {
  const smtp = getTransporter();

  if (smtp) {
    const fromAddress = process.env.MAIL_FROM || getSmtpConfig().auth.user;
    const info = await smtp.sendMail({
      from: `"SupportSphere AI" <${fromAddress}>`,
      to,
      subject,
      text: text || subject,
      html,
    });
    logger.info(`✉️ [Mail Sent] Message ID: ${info.messageId} to ${to}`);
    return { delivered: true, messageId: info.messageId };
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Email is not configured: set GMAIL_USER/GMAIL_PASS or SMTP_HOST/SMTP_USER/SMTP_PASS");
  }

  const separator = "═".repeat(65);
  console.log(`\n${separator}`);
  console.log(`📧  [EMAIL NOT CONFIGURED - CONSOLE ONLY]`);
  console.log(`    To:      ${to}`);
  console.log(`    Subject: ${subject}`);
  console.log(`    Body:    ${text || subject}`);
  console.log(`${separator}\n`);
  return { delivered: false };
};

module.exports = sendEmail;
module.exports.isEmailConfigured = isEmailConfigured;
