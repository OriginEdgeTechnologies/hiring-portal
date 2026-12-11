import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
import { can } from '../config/permissions.js';

// Authentication: verifies the JWT and loads the current user.
// The signed-in user is cached for 15 seconds, so a heartbeat does not cost a user lookup every time.
const cache = new Map();
export const forgetUser = (id) => cache.delete(String(id));
export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Please sign in' });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const hit = cache.get(String(payload.sub));
    const user = hit && hit.exp > Date.now() ? hit.user : await User.findById(payload.sub);
    if (user && !(hit && hit.exp > Date.now())) {
      cache.set(String(payload.sub), { user, exp: Date.now() + 15_000 });
      if (cache.size > 5000) cache.clear();
    }
    if (!user || !user.active) return res.status(401).json({ error: 'Account not found or disabled' });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired, please sign in again' });
  }
}

// Users on a temporary password may only change it.
export function requirePasswordSet(req, res, next) {
  if (req.user.mustChangePassword) {
    return res.status(403).json({ error: 'Set your own password first', code: 'PASSWORD_CHANGE_REQUIRED' });
  }
  next();
}

// Authorization: passes if the user's role has ANY of the given permissions.
export const permit = (...perms) => (req, res, next) => {
  if (perms.some((p) => can(req.user, p))) return next();
  res.status(403).json({ error: 'You do not have permission for this' });
};
