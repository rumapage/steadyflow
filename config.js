/**
 * SteadyFlow Configuration
 * -------------------------------------------------------------------
 * SteadyFlow works right away in Local Mode on this device.
 *
 * When you are ready to turn on:
 *   1) Real-time two-person cloud sync (Firebase Firestore)
 *   2) Live Google Calendar rail & watch reminders (Google Calendar API)
 *
 * follow SETUP_GUIDE.md and paste your values below.
 */

window.STEADYFLOW_CONFIG = {
  // Change this to true once you have filled in your Firebase details below
  enableCloudSync: false,

  // A unique name for your shared household workspace in Firestore
  householdId: "home_household",

  // Display names for the two household members (shown on Mine / Partner filters)
  memberNames: {
    me: "Mine",
    partner: "Partner",
    together: "Together"
  },

  // Only these Google email addresses will be allowed to sign in to your shared workspace.
  // Make sure the same two emails are added to firestore.rules in Firebase Console.
  authorizedEmails: [
    // "you@gmail.com",
    // "partner@gmail.com"
  ],

  // 1. Firebase Web App Config (from Firebase Console -> Project Settings -> Your Apps)
  firebase: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: ""
  },

  // 2. Google OAuth 2.0 Client ID (from Google Cloud Console -> APIs & Services -> Credentials)
  // Looks like: "1234567890-abcdefg.apps.googleusercontent.com"
  googleClientId: "",

  // Timeline display hours (24-hour format)
  dayStartHour: 6,
  dayEndHour: 22
};
