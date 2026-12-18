const mongoose = require("mongoose");

const OTP_PURPOSES = ["signup", "login_2fa", "password_reset", "passkey_register", "passkey_login"];

const otpSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, "Email is required"],
      trim: true,
      lowercase: true,
    },
    // A code issued for one flow must never be accepted by another (e.g. a passkey
    // challenge, which is sent to the browser, must not work as a login 2FA code).
    purpose: {
      type: String,
      enum: OTP_PURPOSES,
      required: [true, "OTP purpose is required"],
    },
    otp: {
      type: String,
      required: [true, "OTP code is required"],
    },
    attempts: {
      type: Number,
      default: 0,
    },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 5 * 60 * 1000), // 5 minutes validity
    },
  },
  {
    timestamps: true,
  }
);

otpSchema.index({ email: 1, purpose: 1 });
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Otp = mongoose.model("Otp", otpSchema);

module.exports = Otp;
module.exports.OTP_PURPOSES = OTP_PURPOSES;
