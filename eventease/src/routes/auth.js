const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { sign, publicUser, authenticate } = require('../auth');

const router = express.Router();

// Very small in-memory brute-force protection for login (10 tries / 15 min per IP).
const attempts = new Map();
function loginLimiter(req, res, next) {
  const key = req.ip;
  const nowMs = Date.now();
  const rec = attempts.get(key);
  if (rec && nowMs - rec.start < 15 * 60 * 1000) {
    if (rec.count >= 10) {
      return res.status(429).json({ error: 'Too many login attempts. Please try again in a few minutes.' });
    }
  } else {
    attempts.set(key, { count: 0, start: nowMs });
  }
  req._limiterKey = key;
  next();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9+\-\s()]{7,20}$/;

router.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const password = String(req.body.password || '');

    if (name.length < 2 || name.length > 60) return res.status(400).json({ error: 'Please enter your full name (2-60 characters).' });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
    if (!PHONE_RE.test(phone)) return res.status(400).json({ error: 'Please enter a valid phone number.' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    if (db.users.some((u) => u.email === email)) return res.status(409).json({ error: 'This email is already registered.' });

    const user = {
      id: db.nextId('users'),
      name,
      email,
      phone,
      passwordHash: await bcrypt.hash(password, 10),
      role: 'user',
      createdAt: db.now(),
    };
    db.users.push(user);
    db.save();
    res.status(201).json({ token: sign(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const user = db.users.find((u) => u.email === email);
    const ok = user && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) {
      const rec = attempts.get(req._limiterKey);
      if (rec) rec.count += 1;
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    attempts.delete(req._limiterKey);
    res.json({ token: sign(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

module.exports = router;
