// Simple JSON-file database (no native modules, works on Windows/Mac/Linux).
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

let data = {
  users: [],
  events: [],
  bookings: [],
  seq: { users: 0, events: 0, bookings: 0 },
};

function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

function nextId(table) {
  data.seq[table] += 1;
  return data.seq[table];
}

function now() {
  return new Date().toISOString();
}

function seed() {
  const adminId = nextId('users');
  data.users.push({
    id: adminId,
    name: 'Administrator',
    email: 'admin@gmail.com',
    phone: '0300-0000001',
    passwordHash: bcrypt.hashSync('admin123', 10),
    role: 'admin',
    createdAt: now(),
  });
  const orgId = nextId('users');
  data.users.push({
    id: orgId,
    name: 'Event Organizer',
    email: 'organizer@gmail.com',
    phone: '0300-0000002',
    passwordHash: bcrypt.hashSync('org123', 10),
    role: 'organizer',
    createdAt: now(),
  });

  const samples = [
    {
      name: 'Wedding Event', category: 'Wedding', date: '2027-01-20', location: 'Lahore', icon: '💍',
      capacity: 20, organizerId: orgId,
      description: 'A complete wedding experience: elegant décor, catering, photography and full event management by our expert team.',
      packages: [
        { name: 'Basic', price: 50000 },
        { name: 'Standard', price: 75000 },
        { name: 'Premium', price: 100000 },
      ],
    },
    {
      name: 'Birthday Party', category: 'Birthday', date: '2027-01-25', location: 'Islamabad', icon: '🎂',
      capacity: 30, organizerId: orgId,
      description: 'Fun-filled birthday celebration with decoration, cake, music and games for kids and adults.',
      packages: [{ name: 'Standard', price: 25000 }],
    },
    {
      name: 'University Seminar', category: 'Seminar', date: '2027-02-10', location: 'Lahore', icon: '🎓',
      capacity: 150, organizerId: orgId,
      description: 'A career-focused seminar with industry speakers, networking session and certificates for all attendees.',
      packages: [{ name: 'Standard', price: 30000 }],
    },
    {
      name: 'Corporate Conference', category: 'Conference', date: '2027-02-27', location: 'Karachi', icon: '💼',
      capacity: 100, organizerId: adminId,
      description: 'Full-day business conference with keynote talks, panel discussions and a networking lunch.',
      packages: [
        { name: 'Standard', price: 40000 },
        { name: 'VIP', price: 65000 },
      ],
    },
    {
      name: 'Eid Music Night', category: 'Concert', date: '2027-03-12', location: 'Islamabad', icon: '🎤',
      capacity: 200, organizerId: adminId,
      description: 'A live music night with popular artists, food stalls and an open-air stage.',
      packages: [
        { name: 'General', price: 15000 },
        { name: 'Gold', price: 28000 },
        { name: 'Platinum', price: 45000 },
      ],
    },
    {
      name: 'Mehndi Night', category: 'Wedding', date: '2027-04-03', location: 'Karachi', icon: '🎨',
      capacity: 12, organizerId: orgId,
      description: 'Colourful mehndi function with stage décor, dhol, dance floor and traditional catering.',
      packages: [
        { name: 'Basic', price: 35000 },
        { name: 'Premium', price: 70000 },
      ],
    },
  ];
  for (const s of samples) {
    data.events.push({ id: nextId('events'), ...s, createdAt: now() });
  }
  save();
}

function init() {
  if (fs.existsSync(DB_FILE)) {
    try {
      const loaded = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      data = {
        users: loaded.users || [],
        events: loaded.events || [],
        bookings: loaded.bookings || [],
        seq: { users: 0, events: 0, bookings: 0, ...(loaded.seq || {}) },
      };
      return;
    } catch (err) {
      const backup = DB_FILE + '.corrupt-' + Date.now();
      fs.renameSync(DB_FILE, backup);
      console.warn('data/db.json was unreadable. Backed up to ' + backup + ' and created a fresh database.');
    }
  }
  seed();
}

function reset() {
  data = { users: [], events: [], bookings: [], seq: { users: 0, events: 0, bookings: 0 } };
  seed();
}

module.exports = {
  init,
  save,
  reset,
  nextId,
  now,
  get users() { return data.users; },
  get events() { return data.events; },
  get bookings() { return data.bookings; },
  set bookings(v) { data.bookings = v; },
  set users(v) { data.users = v; },
  set events(v) { data.events = v; },
};
