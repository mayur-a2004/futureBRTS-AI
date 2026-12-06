import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { UserModel } from '@future-os/db/mongo';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../../.env') });

const seedTestUser = async () => {
  try {
    const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/futurebilder_tool';
    await mongoose.connect(uri);
    console.log('Connected to MongoDB');

    const email = 'mayur@gmail.com';
    const password = '123'; // Simple password for testing
    const passwordHash = await bcrypt.hash(password, 12);

    await UserModel.deleteMany({ email });

    await UserModel.create({
      email: email,
      passwordHash,
      firstName: 'Mayur',
      lastName: 'Savaliya',
      role: 'ADMIN',
      persona: 'EXPERT',
      complexity: 'EXPERT',
      language: 'EN',
      tokenBalance: 10000,
      status: 'ACTIVE',
      emailVerified: true,
    });

    console.log(`Test user ${email} created with password: ${password}`);
    console.log('You can now login at http://localhost:5173');
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exit(1);
  }
};

seedTestUser();