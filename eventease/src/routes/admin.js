const express = require('express');
const db = require('../db');
const { authenticate, requireRole, publicUser } = require('../auth');

const router = express.Router();

// Dashboard numbers. Admin sees everything, organizer sees only their own events.
router.get('/stats', authenticate, requireRole('admin', 'organizer'), (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const events = isAdmin ? db.events : db.events.filter((e) => e.organizerId === req.user.id);
  const ids = new Set(events.map((e) => e.id));
  const bookings = db.bookings.filter((b) => ids.has(b.eventId));
  const live = bookings.filter((b) => b.status !== 'Cancelled');
  const stats = {
    events: events.length,
    bookings: bookings.length,
    pending: bookings.filter((b) => b.status === 'Pending').length,
    confirmed: bookings.filter((b) => b.status === 'Confirmed').length,
    cancelled: bookings.filter((b) => b.status === 'Cancelled').length,
    revenue: live.filter((b) => b.paymentStatus === 'Paid').reduce((s, b) => s + b.price, 0),
    outstanding: live.filter((b) => b.paymentStatus !== 'Paid').reduce((s, b) => s + b.price, 0),
  };
  if (isAdmin) stats.users = db.users.filter((u) => u.role === 'user').length;
  res.json({ stats });
});

router.get('/users', authenticate, requireRole('admin'), (req, res) => {
  const users = db.users.map((u) => ({
    ...publicUser(u),
    createdAt: u.createdAt,
    bookings: db.bookings.filter((b) => b.userId === u.id).length,
  }));
  res.json({ users });
});

router.patch('/users/:id/role', authenticate, requireRole('admin'), (req, res) => {
  const user = db.users.find((u) => u.id === Number(req.params.id));
  if (!user) return res.status(404).json({ error: 'User not found.' });
  if (user.id === req.user.id) return res.status(400).json({ error: 'You cannot change your own role.' });
  const role = req.body.role;
  if (!['user', 'organizer', 'admin'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });
  user.role = role;
  db.save();
  res.json({ user: publicUser(user) });
});

router.delete('/users/:id', authenticate, requireRole('admin'), (req, res) => {
  const user = db.users.find((u) => u.id === Number(req.params.id));
  if (!user) return res.status(404).json({ error: 'User not found.' });
  if (user.id === req.user.id) return res.status(400).json({ error: 'You cannot delete your own account.' });
  db.bookings = db.bookings.filter((b) => b.userId !== user.id);
  // Events of a deleted organizer move to the admin who deleted them.
  for (const e of db.events) if (e.organizerId === user.id) e.organizerId = req.user.id;
  db.users = db.users.filter((u) => u.id !== user.id);
  db.save();
  res.json({ ok: true });
});

module.exports = router;
