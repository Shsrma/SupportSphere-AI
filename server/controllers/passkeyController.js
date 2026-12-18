const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} = require("@simplewebauthn/server");

const User = require("../models/User");
const Passkey = require("../models/Passkey");
const AppError = require("../utils/errorUtils");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/responseHelper");
const { issueOtp, getChallenge, clearOtp } = require("../services/otpService");
const logger = require("../utils/logger");
const jwt = require("jsonwebtoken");

// RP details for WebAuthn. CLIENT_URL must be the exact origin the frontend is
// served from (e.g. https://supportsphere.vercel.app) - WebAuthn ties credentials
// to this origin, so it has to match in every environment, not just localhost.
const rpName = "SupportSphere AI";
const origin = process.env.CLIENT_URL || "http://localhost:5173";
const rpID = new URL(origin).hostname;

// Helper to generate JWT token for verified passkey authentication
const generateToken = (user) => {
  const isStaffOrAdmin = [
    "⚡ god_admin",
    "👑 super_admin",
    "🛡️ admin",
    "⚜️ support_manager",
    "⚙️ support_agent",
    "🤖 ai_reviewer",
    "📊 analytics_manager",
    "📁 organization_manager"
  ].includes(user.role);

  const expiresIn = isStaffOrAdmin ? "30d" : "10m";

  return jwt.sign(
    {
      userId: user._id,
      role: user.role,
      email: user.email,
    },
    process.env.JWT_SECRET,
    {
      expiresIn,
    }
  );
};

// @desc    Generate passkey registration options (for adding device credentials)
// @route   GET /api/passkey/register-options
// @access  Private
const getRegisterOptions = asyncHandler(async (req, res) => {
  const user = req.user;
  const existingPasskeys = await Passkey.find({ userId: user._id });

  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userID: Buffer.from(user._id.toString()),
    userName: user.email,
    userDisplayName: user.name,
    attestationType: "none",
    // Prevent registering same authenticator twice
    excludeCredentials: existingPasskeys.map((pk) => ({
      id: pk.credentialID,
      transports: pk.transports,
    })),
    authenticatorSelection: {
      residentKey: "preferred",
      // A passkey replaces the password, so require the biometric/PIN check
      userVerification: "required",
    },
  });

  await issueOtp(user.email, "passkey_register", options.challenge);

  sendSuccess(res, "Registration options generated", options);
});

// @desc    Verify passkey registration response (saving device credential)
// @route   POST /api/passkey/register-verify
// @access  Private
const verifyRegister = asyncHandler(async (req, res, next) => {
  const user = req.user;

  const expectedChallenge = await getChallenge(user.email, "passkey_register");
  if (!expectedChallenge) {
    return next(new AppError("Registration challenge expired or not found. Try again.", 400));
  }
  await clearOtp(user.email, "passkey_register");

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: req.body,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
    });
  } catch (error) {
    logger.warn(`Passkey registration rejected for ${user.email}: ${error.message}`);
    return next(new AppError(`Passkey registration failed: ${error.message}`, 400));
  }

  const { verified, registrationInfo } = verification;
  if (!verified || !registrationInfo) {
    return next(new AppError("Device registration verification failed.", 400));
  }

  const { credential, credentialDeviceType, credentialBackedUp } = registrationInfo;

  await Passkey.create({
    userId: user._id,
    credentialID: credential.id,
    credentialPublicKey: Buffer.from(credential.publicKey),
    counter: credential.counter,
    transports: credential.transports || req.body?.response?.transports || [],
    deviceType: credentialBackedUp ? "Synced passkey" : credentialDeviceType === "singleDevice" ? "Device-bound passkey" : "Passkey",
  });

  sendSuccess(res, "Passkey device registered successfully!", null);
});

// @desc    Generate passkey authentication options (to verify credential challenge during login)
// @route   POST /api/passkey/login-options
// @access  Public
const getLoginOptions = asyncHandler(async (req, res, next) => {
  const { email } = req.body;

  if (!email) {
    return next(new AppError("Email is required to request passkey challenges", 400));
  }

  const user = await User.findOne({ email: String(email).toLowerCase().trim() });
  if (!user) {
    return next(new AppError("Account not found with this email", 404));
  }

  const userPasskeys = await Passkey.find({ userId: user._id });
  if (userPasskeys.length === 0) {
    return next(new AppError("No passkey devices registered on this account", 400));
  }

  const options = await generateAuthenticationOptions({
    rpID,
    allowCredentials: userPasskeys.map((pk) => ({
      id: pk.credentialID,
      transports: pk.transports,
    })),
    userVerification: "required",
  });

  await issueOtp(user.email, "passkey_login", options.challenge);

  sendSuccess(res, "Login options generated", options);
});

// @desc    Verify passkey authentication response (complete login assertion)
// @route   POST /api/passkey/login-verify
// @access  Public
const verifyLogin = asyncHandler(async (req, res, next) => {
  const { email, credential } = req.body;

  if (!email || !credential || !credential.id) {
    return next(new AppError("Email and passkey credential response are required", 400));
  }

  const user = await User.findOne({ email: String(email).toLowerCase().trim() });
  if (!user) {
    return next(new AppError("User not found", 404));
  }

  if (user.status === "suspended") {
    return next(new AppError("Your account has been suspended. Please contact admin.", 403));
  }

  // Challenges are single use: read it, then delete it before verifying
  const expectedChallenge = await getChallenge(user.email, "passkey_login");
  if (!expectedChallenge) {
    return next(new AppError("Authentication challenge expired or not found.", 400));
  }
  await clearOtp(user.email, "passkey_login");

  const passkey = await Passkey.findOne({
    userId: user._id,
    credentialID: String(credential.id),
  });

  if (!passkey) {
    return next(new AppError("Registered device credential matching this ID not found.", 404));
  }

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: credential,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: {
        id: passkey.credentialID,
        publicKey: new Uint8Array(passkey.credentialPublicKey),
        counter: passkey.counter,
        transports: passkey.transports,
      },
    });
  } catch (error) {
    logger.warn(`Passkey login rejected for ${user.email}: ${error.message}`);
    return next(new AppError(`Biometric verification failed: ${error.message}`, 400));
  }

  const { verified, authenticationInfo } = verification;
  if (!verified || !authenticationInfo) {
    return next(new AppError("Device login verification failed.", 400));
  }

  // Update signature counter (detects cloned authenticators)
  passkey.counter = authenticationInfo.newCounter;
  await passkey.save();

  user.lastLogin = new Date();
  await user.save({ validateBeforeSave: false });

  sendSuccess(res, "Biometric authentication successful", {
    token: generateToken(user),
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
    },
  });
});

module.exports = {
  getRegisterOptions,
  verifyRegister,
  getLoginOptions,
  verifyLogin,
};
