/**
 * Set a new password for one existing account (the owner runs it; nothing is printed but the result).
 *
 *     node scripts/setPassword.js --email you@example.com --password "YourNewPassword123"
 *
 * The password must have 10 or more characters with letters and digits. It is stored only as a
 * bcrypt hash. Every device signed in to that account is signed out (sessionVersion goes up).
 */

require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const argOf = (flag) => {
  const at = process.argv.indexOf(flag);
  return at === -1 ? '' : String(process.argv[at + 1] || '').trim();
};
const fail = (message) => { console.error(`❌ ${message}`); process.exit(1); };

const email = argOf('--email').toLowerCase();
const password = argOf('--password');
if (!email) fail('Give the email: --email you@example.com');
if (password.length < 10 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
  fail('The password needs 10 or more characters, with letters and digits.');
}

const uri = (() => {
  const base = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017';
  const dbName = process.env.NODE_ENV === 'test'
    ? (process.env.TEST_API_DB_NAME || 'futurebilder_tool_test')
    : (process.env.MONGO_DB_NAME || 'futurebilder_tool');
  try { const u = new URL(base); u.pathname = '/' + dbName; return u.toString(); }
  catch { return `${base.replace(/\/[^/]*$/, '')}/${dbName}`; }
})();

(async () => {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    const users = mongoose.connection.db.collection('users');
    const user = await users.findOne({ email }, { projection: { _id: 1 } });
    if (!user) fail(`No account with ${email}.`);
    const r = await users.updateOne(
      { _id: user._id },
      { $set: { passwordHash: await bcrypt.hash(password, 10) }, $inc: { sessionVersion: 1 }, $unset: { resetPasswordToken: '', resetPasswordExpiry: '' } },
    );
    if (r.modifiedCount !== 1) fail('Nothing was changed.');
    console.log(`✅ New password set for ${email}. Every old sign-in of this account has ended.`);
    process.exit(0);
  } catch (err) {
    fail(`The password could not be set: ${err.message}`);
  }
})();
