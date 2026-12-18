const twilio = require("twilio");
const logger = require("../utils/logger");

const isSmsConfigured = Boolean(
  process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER
);

const client = isSmsConfigured
  ? twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
  : null;

// Twilio only accepts E.164 ("+919876543210"); stored numbers may contain spaces or dashes.
const toE164 = (phone) => {
  const cleaned = String(phone || "").replace(/[^\d+]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned : null;
};

/**
 * Sends an SMS via Twilio. Never throws: SMS is a secondary channel next to email, so a failure
 * is logged and reported as { delivered: false } instead of breaking the request.
 */
const sendSms = async ({ to, body }) => {
  const number = toE164(to);
  if (!number) {
    logger.warn(`📱 [SMS] Skipped: "${to}" is not a valid international number (+<country><number>)`);
    return { delivered: false };
  }

  if (client) {
    try {
      const message = await client.messages.create({ body, from: process.env.TWILIO_PHONE_NUMBER, to: number });
      logger.info(`📱 [SMS Sent] SID: ${message.sid} to ${number}`);
      return { delivered: true, sid: message.sid };
    } catch (error) {
      logger.error(`❌ [Twilio] Failed to send SMS to ${number}: ${error.message}`);
      return { delivered: false };
    }
  }

  if (process.env.NODE_ENV !== "production") {
    console.log(`\n📱  [SMS NOT CONFIGURED - CONSOLE ONLY] To: ${number}\n    ${body}\n`);
  }
  return { delivered: false };
};

module.exports = { sendSms, isSmsConfigured, toE164 };
