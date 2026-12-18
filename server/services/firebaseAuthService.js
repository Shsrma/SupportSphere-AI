/**
 * Verifies Firebase ID tokens issued to the client after Google / GitHub /
 * Microsoft / phone sign-in. The server must never trust an email or phone
 * number sent by the browser on its own: it only trusts what Google signed.
 *
 * Verifying an ID token needs only the Firebase project ID (no service
 * account): the Admin SDK checks the signature against Google's public keys.
 */
const { initializeApp, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

const getFirebaseApp = () => {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) {
    return null;
  }
  return getApps()[0] || initializeApp({ projectId });
};

const isFirebaseConfigured = () => Boolean(process.env.FIREBASE_PROJECT_ID);

/**
 * Returns the decoded token, or throws if it is missing, expired, forged or
 * issued for a different Firebase project.
 */
const verifyFirebaseIdToken = async (idToken) => {
  const app = getFirebaseApp();
  if (!app) {
    throw new Error("FIREBASE_PROJECT_ID is not configured on the server");
  }
  return getAuth(app).verifyIdToken(idToken);
};

module.exports = {
  isFirebaseConfigured,
  verifyFirebaseIdToken,
};
