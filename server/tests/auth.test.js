const request = require("supertest");
const mongoose = require("mongoose");
const app = require("../app");
const User = require("../models/User");
const Otp = require("../models/Otp");

// Mock external services to prevent side effects
jest.mock("../services/emailService", () => jest.fn().mockResolvedValue({ delivered: true }));
jest.mock("../services/smsService", () => ({
  sendSms: jest.fn().mockResolvedValue({ delivered: false }),
  isSmsConfigured: false,
}));
const sendEmail = require("../services/emailService");

// Firebase token verification is mocked: each test decides what Google "signed"
jest.mock("../services/firebaseAuthService", () => ({
  isFirebaseConfigured: jest.fn(() => true),
  verifyFirebaseIdToken: jest.fn(),
}));
const { verifyFirebaseIdToken } = require("../services/firebaseAuthService");

beforeAll(async () => {
  process.env.JWT_SECRET = "test_jwt_secret_key_for_supportsphere_ai";
  const mongoUri = "mongodb://127.0.0.1:27017/support_sphere_test";
  await mongoose.connect(mongoUri);
});

afterAll(async () => {
  if (mongoose.connection.db) {
    await mongoose.connection.db.dropDatabase();
  }
  await mongoose.connection.close();
});

beforeEach(async () => {
  await User.deleteMany({});
  await Otp.deleteMany({});
});

describe("Authentication API Endpoints", () => {
  const testEmail = "testuser@domain.com";
  const testPassword = "Password123!";
  const testName = "Test User";

  describe("POST /api/auth/send-otp", () => {
    it("should send a 6-digit OTP code to the provided email", async () => {
      const res = await request(app)
        .post("/api/auth/send-otp")
        .send({ email: testEmail });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain("Code sent to your email");

      // Verify OTP was stored in the database
      const otpRecord = await Otp.findOne({ email: testEmail, purpose: "signup" });
      expect(otpRecord).toBeDefined();
      expect(otpRecord.otp).toMatch(/^\d{6}$/);
    });

    it("should report an error instead of success when the email cannot be sent", async () => {
      sendEmail.mockRejectedValueOnce(new Error("535 Username and Password not accepted"));

      const res = await request(app)
        .post("/api/auth/send-otp")
        .send({ email: testEmail });

      expect(res.status).toBe(502);
      expect(res.body.success).toBe(false);
    });

    it("should return 400 if user with email already exists", async () => {
      await User.create({
        name: testName,
        email: testEmail,
        password: testPassword,
        role: "📁 verified_user",
        isVerified: true,
      });

      const res = await request(app)
        .post("/api/auth/send-otp")
        .send({ email: testEmail });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe("POST /api/auth/register", () => {
    it("should register a new user when given a valid email verification OTP", async () => {
      // Step 1: Request OTP
      await request(app)
        .post("/api/auth/send-otp")
        .send({ email: testEmail });

      const otpRecord = await Otp.findOne({ email: testEmail });
      const validOtp = otpRecord.otp;

      // Step 2: Register user using OTP
      const res = await request(app)
        .post("/api/auth/register")
        .send({
          name: testName,
          email: testEmail,
          password: testPassword,
          phoneNumber: "+919876543210",
          otp: validOtp,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe(testEmail);
      expect(res.body.data.user.role).toBe("📁 verified_user");
      expect(res.body.data.token).toBeDefined();

      // Verify user exists in DB
      const user = await User.findOne({ email: testEmail });
      expect(user).toBeDefined();
      expect(user.isVerified).toBe(true);
    });

    it("should not let isOAuth skip OTP or log into an existing account", async () => {
      await User.create({
        name: "Admin",
        email: "admin@domain.com",
        password: testPassword,
        role: "⚡ god_admin",
      });

      const res = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Attacker",
          email: "admin@domain.com",
          password: testPassword,
          isOAuth: true,
        });

      expect(res.status).toBe(400);
      expect(res.body.data?.token).toBeUndefined();
    });

    it("should reject registration with invalid or expired OTP", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({
          name: testName,
          email: testEmail,
          password: testPassword,
          otp: "000000",
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe("POST /api/auth/login", () => {
    beforeEach(async () => {
      // Register user for login tests
      await User.create({
        name: testName,
        email: testEmail,
        password: testPassword,
        role: "📁 verified_user",
        isVerified: true,
      });
    });

    it("should verify credentials and send a 2FA OTP code", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({
          email: testEmail,
          password: testPassword,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.requires2FA).toBe(true);
      expect(res.body.data.email).toBe(testEmail);

      // Verify 2FA OTP stored in database
      const otpRecord = await Otp.findOne({ email: testEmail });
      expect(otpRecord).toBeDefined();
    });

    it("should reject login with incorrect credentials", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({
          email: testEmail,
          password: "WrongPassword!",
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });

  describe("POST /api/auth/verify-2fa", () => {
    beforeEach(async () => {
      await User.create({
        name: testName,
        email: testEmail,
        password: testPassword,
        role: "📁 verified_user",
        isVerified: true,
      });
    });

    it("should complete login and issue JWT token with valid 2FA OTP", async () => {
      const testOtp = "123456";
      await Otp.create({
        email: testEmail,
        purpose: "login_2fa",
        otp: testOtp,
      });

      const res = await request(app)
        .post("/api/auth/verify-2fa")
        .send({
          email: testEmail,
          otp: testOtp,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.token).toBeDefined();
      expect(res.body.data.user.email).toBe(testEmail);
    });

    it("should reject verification with incorrect 2FA OTP", async () => {
      await Otp.create({
        email: testEmail,
        purpose: "login_2fa",
        otp: "111111",
      });

      const res = await request(app)
        .post("/api/auth/verify-2fa")
        .send({
          email: testEmail,
          otp: "222222",
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it("should not accept a code issued for another purpose (e.g. a passkey challenge)", async () => {
      // Passkey challenges are returned to the browser, so anyone could read one
      await Otp.create({ email: testEmail, purpose: "passkey_login", otp: "public-challenge" });
      await Otp.create({ email: testEmail, purpose: "password_reset", otp: "333333" });

      const challengeRes = await request(app)
        .post("/api/auth/verify-2fa")
        .send({ email: testEmail, otp: "public-challenge" });
      expect(challengeRes.status).toBe(400);

      const resetCodeRes = await request(app)
        .post("/api/auth/verify-2fa")
        .send({ email: testEmail, otp: "333333" });
      expect(resetCodeRes.status).toBe(400);
    });

    it("should burn the code after 5 wrong attempts so it can't be brute-forced", async () => {
      await Otp.create({ email: testEmail, purpose: "login_2fa", otp: "444444" });

      for (let i = 0; i < 5; i++) {
        await request(app).post("/api/auth/verify-2fa").send({ email: testEmail, otp: "000000" });
      }

      const res = await request(app)
        .post("/api/auth/verify-2fa")
        .send({ email: testEmail, otp: "444444" });
      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/auth/firebase", () => {
    beforeEach(() => {
      verifyFirebaseIdToken.mockReset();
    });

    it("should reject requests without an ID token", async () => {
      const res = await request(app).post("/api/auth/firebase").send({ email: testEmail });

      expect(res.status).toBe(400);
      expect(verifyFirebaseIdToken).not.toHaveBeenCalled();
    });

    it("should reject an ID token that fails verification", async () => {
      verifyFirebaseIdToken.mockRejectedValue(new Error("Firebase ID token has invalid signature"));

      const res = await request(app).post("/api/auth/firebase").send({ idToken: "forged" });

      expect(res.status).toBe(401);
      expect(res.body.data?.token).toBeUndefined();
    });

    it("should sign in an existing user whose email the provider verified", async () => {
      await User.create({ name: testName, email: testEmail, password: testPassword });
      verifyFirebaseIdToken.mockResolvedValue({
        uid: "uid-google-1",
        email: testEmail,
        email_verified: true,
        name: testName,
        firebase: { sign_in_provider: "google.com" },
      });

      const res = await request(app).post("/api/auth/firebase").send({ idToken: "valid" });

      expect(res.status).toBe(200);
      expect(res.body.data.token).toBeDefined();
      expect(res.body.data.user.email).toBe(testEmail);
      expect(await User.countDocuments()).toBe(1);
    });

    it("should not link an unverified provider email to an existing account", async () => {
      const existing = await User.create({ name: testName, email: testEmail, password: testPassword });
      verifyFirebaseIdToken.mockResolvedValue({
        uid: "uid-github-1",
        email: testEmail,
        email_verified: false,
        firebase: { sign_in_provider: "github.com" },
      });

      const res = await request(app).post("/api/auth/firebase").send({ idToken: "valid" });

      expect(res.status).toBe(200);
      expect(res.body.data.user.id).not.toBe(existing._id.toString());
      expect(res.body.data.user.email).toBe("github_user_uid-github-1@supportsphere.ai");
      expect(res.body.data.user.role).toBe("📁 verified_user");
    });

    it("should ignore a client-supplied email for social sign-in", async () => {
      await User.create({ name: "Admin", email: "admin@domain.com", password: testPassword, role: "⚡ god_admin" });
      verifyFirebaseIdToken.mockResolvedValue({
        uid: "uid-google-2",
        email: "attacker@domain.com",
        email_verified: true,
        firebase: { sign_in_provider: "google.com" },
      });

      const res = await request(app)
        .post("/api/auth/firebase")
        .send({ idToken: "valid", email: "admin@domain.com" });

      expect(res.status).toBe(200);
      expect(res.body.data.user.email).toBe("attacker@domain.com");
      expect(res.body.data.user.role).toBe("📁 verified_user");
    });

    it("should only accept SMS as a second factor when the phone is on that account", async () => {
      await User.create({ name: testName, email: testEmail, password: testPassword, phoneNumber: "+919876543210" });
      verifyFirebaseIdToken.mockResolvedValue({
        uid: "uid-phone-1",
        phone_number: "+15550001111",
        firebase: { sign_in_provider: "phone" },
      });

      const wrongPhone = await request(app)
        .post("/api/auth/firebase")
        .send({ idToken: "valid", email: testEmail });
      expect(wrongPhone.status).toBe(401);

      verifyFirebaseIdToken.mockResolvedValue({
        uid: "uid-phone-2",
        phone_number: "+919876543210",
        firebase: { sign_in_provider: "phone" },
      });

      const rightPhone = await request(app)
        .post("/api/auth/firebase")
        .send({ idToken: "valid", email: testEmail });
      expect(rightPhone.status).toBe(200);
      expect(rightPhone.body.data.user.email).toBe(testEmail);
    });
  });
});
