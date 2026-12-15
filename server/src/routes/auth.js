import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { User } from '../models/index.js';
import { PERMS } from '../config/permissions.js';
import { requireAuth, forgetUser } from '../middleware/auth.js';

const r = Router();
// On Render the visitor's own address arrives in this header (set by Cloudflare); req.ip is a proxy that changes per request.
const clientIp = (req) => req.get('cf-connecting-ip') || req.ip;
// Only failed attempts count, and per email + IP, so 100+ students sharing one WiFi (one public IP) are never locked out together.
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, skipSuccessfulRequests: true, keyGenerator: (req) => `${String(req.body?.email || '').trim().toLowerCase()}|${clientIp(req)}`, validate: { ip: false }, message: { error: 'Too many attempts, try again in 15 minutes' } });

const publicUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
  mustChangePassword: u.role === 'candidate' ? false : u.mustChangePassword, // candidates keep their phone-number password
  needsResume: u.role === 'candidate' && !u.resumeAt,
  permissions: PERMS[u.role],
});

r.post('/login', loginLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = await User.findOne({ email }).select('+passwordHash');
  // Phone-number passwords are stored as digits only, so "+91 98765-43210" works too.
  const digits = password.replace(/\D/g, '');
  let matched = null; // the form of the password that matched, reused below
  if (user) {
    if (await bcrypt.compare(password, user.passwordHash)) matched = password;
    else if (digits && digits !== password && (await bcrypt.compare(digits, user.passwordHash))) matched = digits;
  }
  if (!user || !user.active || matched === null) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  // Old cost-12 hashes make a simultaneous login rush slow (about 0.35s of CPU each). Move candidates to cost 10 once.
  if (user.role === 'candidate' && bcrypt.getRounds(user.passwordHash) > 10) {
    bcrypt.hash(matched, 10).then((h) => User.updateOne({ _id: user._id }, { passwordHash: h })).catch(() => {});
  }
  const token = jwt.sign({ sub: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES || '8h' });
  res.json({ token, user: publicUser(user) });
});

r.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

r.post('/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!newPassword || String(newPassword).length < 8) return res.status(400).json({ error: 'Use at least 8 characters' });
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(String(currentPassword || ''), user.passwordHash))) {
    return res.status(400).json({ error: 'Current password is wrong' });
  }
  user.passwordHash = await bcrypt.hash(String(newPassword), 12);
  user.mustChangePassword = false;
  await user.save();
  forgetUser(user._id);
  res.json({ user: publicUser(user) });
});

export default r;
