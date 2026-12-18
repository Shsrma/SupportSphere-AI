const crypto = require("crypto");
const Otp = require("../models/Otp");

const MAX_ATTEMPTS = 5;

const normalizeEmail = (email) => String(email || "").toLowerCase().trim();

// Stores a value (a 6-digit code by default, or a WebAuthn challenge) for one email + purpose,
// replacing any earlier one for that pair.
const issueOtp = async (email, purpose, value) => {
  const code = value || crypto.randomInt(0, 1000000).toString().padStart(6, "0");
  const normalized = normalizeEmail(email);
  await Otp.deleteMany({ email: normalized, purpose });
  await Otp.create({ email: normalized, purpose, otp: code });
  return code;
};

// Returns true and deletes the code if it matches; counts failures and burns the code
// after MAX_ATTEMPTS so a 6-digit code can't be brute-forced.
const consumeOtp = async (email, purpose, code) => {
  const normalized = normalizeEmail(email);
  const record = await Otp.findOne({ email: normalized, purpose }).sort({ createdAt: -1 });
  if (!record || record.expiresAt < new Date()) {
    return false;
  }

  const expected = Buffer.from(record.otp);
  const given = Buffer.from(String(code || ""));
  const matches = expected.length === given.length && crypto.timingSafeEqual(expected, given);

  if (matches) {
    await Otp.deleteMany({ email: normalized, purpose });
    return true;
  }

  record.attempts += 1;
  if (record.attempts >= MAX_ATTEMPTS) {
    await Otp.deleteOne({ _id: record._id });
  } else {
    await record.save();
  }
  return false;
};

// Reads (without consuming) a stored WebAuthn challenge; the library verifies it.
const getChallenge = async (email, purpose) => {
  const record = await Otp.findOne({ email: normalizeEmail(email), purpose }).sort({ createdAt: -1 });
  return record && record.expiresAt >= new Date() ? record.otp : null;
};

const clearOtp = (email, purpose) => Otp.deleteMany({ email: normalizeEmail(email), purpose });

module.exports = { issueOtp, consumeOtp, getChallenge, clearOtp };
