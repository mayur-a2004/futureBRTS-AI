/**
 * The FIRST admin of the BRTS gateway.
 *
 * There is no default admin and no default password anywhere in the product. The owner runs this
 * script once and gives the email and the password:
 *
 *     node scripts/createAdmin.js --email you@example.com --password "YourPassword123" --name "Your Name"
 *
 * The password is never written in the code and never printed. It is stored as a hash (bcrypt),
 * exactly like the password of any other person.
 *
 * The script writes to the database of the .env (use TEST_API_DB_NAME / NODE_ENV=test for a test
 * database). It never writes to the live database of another product.
 */

require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const argOf = (flag) => {
  const at = process.argv.indexOf(flag);
  return at === -1 ? '' : String(process.argv[at + 1] || '').trim();
};

const email = argOf('--email').toLowerCase();
const password = argOf('--password');
const name = argOf('--name') || 'Admin';

const fail = (message) => {
  console.error(`❌ ${message}`);
  process.exit(1);
};

if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('Give a valid email: --email you@example.com');
if (!password) fail('Give a password: --password "YourPassword123"');
// the same rule as everywhere in the product: 10+ characters with letters and digits
if (password.length < 10 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
  fail('The password needs 10 or more characters, with letters and digits.');
}

const uri = (() => {
  const base = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017';
  const dbName = process.env.NODE_ENV === 'test'
    ? (process.env.TEST_API_DB_NAME || 'futurebilder_tool_test')
    : (process.env.MONGO_DB_NAME || 'futurebilder_tool');
  try {
    const parsed = new URL(base);
    parsed.pathname = '/' + dbName;
    return parsed.toString();
  } catch {
    return `${base.replace(/\/[^/]*$/, '')}/${dbName}`;
  }
})();

(async () => {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    const User = require('../src/modules/auth/user.model').default;
    const existing = await User.findOne({ email });
    if (existing) {
      console.log(`ℹ️ An account with ${email} already exists. Nothing was changed.`);
      process.exit(0);
    }
    const passwordHash = await bcrypt.hash(password, 10);
    await User.create({
      firstName: name,
      lastName: 'Admin',
      email,
      passwordHash,
      role: 'admin',
      status: 'active',
      onboardingCompleted: true,
      onboarding_status: 'DONE',
      provider: 'local',
    });
    console.log(`✅ The admin ${email} is created. You can sign in with that password now.`);
    process.exit(0);
  } catch (err) {
    console.error(`❌ The admin could not be created: ${err.message}`);
    process.exit(1);
  }
})();
