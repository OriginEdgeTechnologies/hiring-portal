// Creates the first company admin and a starter question bank. Safe to run more than once.
import 'dotenv/config';
import dns from 'node:dns';
if (process.env.DNS_SERVERS) dns.setServers(process.env.DNS_SERVERS.split(',').map((s) => s.trim()));
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User, Question } from './models/index.js';
import QUESTIONS from './data/questions.js';

await mongoose.connect(process.env.MONGO_URI);

const email = (process.env.SEED_ADMIN_EMAIL || 'admin@originedge.com').toLowerCase();
if (!(await User.exists({ email }))) {
  await User.create({
    name: process.env.SEED_ADMIN_NAME || 'OriginEdge Admin',
    email,
    role: 'admin',
    mustChangePassword: true,
    passwordHash: await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD || 'ChangeMe@123', 12),
  });
  console.log(`Admin created: ${email} (you will be asked to change the password at first sign-in)`);
} else console.log(`Admin ${email} already exists`);

if ((await Question.estimatedDocumentCount()) === 0) {
  await Question.insertMany(
    QUESTIONS.map(([role, tech, text, options, answerIndex, marks]) => ({
      role, tech, text,
      type: options ? 'mcq' : 'text',
      options: options || [],
      answerIndex: options ? answerIndex : undefined,
      marks: marks || 1,
    }))
  );
  console.log(`Added ${QUESTIONS.length} starter questions`);
} else console.log('Question bank already has questions; skipped');

await mongoose.disconnect();
