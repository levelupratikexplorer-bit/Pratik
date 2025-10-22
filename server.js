const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const CryptoJS = require('crypto-js');

const app = express();
const PORT = process.env.PORT || 3000;

// Config
const NOTES_DIR = path.join(__dirname, 'notes');
const HISTORY_DIR = path.join(NOTES_DIR, 'history');
const AUTH_FILE = path.join(__dirname, 'auth.json');
const SESSION_SECRET = process.env.SESSION_SECRET || uuidv4();
const SESSION_TTL_MS = parseInt(process.env.SESSION_TTL_MS || '3600000', 10); // 1 hour

// Ensure directories
if (!fs.existsSync(NOTES_DIR)) fs.mkdirSync(NOTES_DIR, { recursive: true });
if (!fs.existsSync(HISTORY_DIR)) fs.mkdirSync(HISTORY_DIR, { recursive: true });

// Middlewares
app.use(helmet());
app.use(morgan('dev'));
app.use(cors({ origin: true, credentials: true }));
app.use(cookieParser());
app.use(bodyParser.json({ limit: '2mb' }));
app.use(bodyParser.urlencoded({ extended: true }));

app.use(
  session({
    name: 'ssn',
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: false, // set true if behind HTTPS proxy
      maxAge: SESSION_TTL_MS,
    },
  })
);

// Session inactivity timeout middleware
app.use((req, res, next) => {
  const now = Date.now();
  if (req.session && req.session.lastActivity) {
    if (now - req.session.lastActivity > SESSION_TTL_MS) {
      req.session.destroy(() => {
        res.status(440).json({ error: 'Session expired' });
      });
      return;
    }
  }
  if (req.session) req.session.lastActivity = now;
  next();
});

// Helpers
function sha256(str) {
  return CryptoJS.SHA256(str).toString(CryptoJS.enc.Hex);
}

function requireAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  return res.status(401).json({ error: 'Unauthorized' });
}

function readAuth() {
  try {
    if (!fs.existsSync(AUTH_FILE)) return null;
    const raw = fs.readFileSync(AUTH_FILE, 'utf8');
    if (!raw.trim()) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function writeAuth(data) {
  fs.writeFileSync(AUTH_FILE, JSON.stringify(data, null, 2), 'utf8');
}

// Authentication Routes
app.post('/api/auth/setup', (req, res) => {
  const existing = readAuth();
  if (existing && existing.passwordHash) {
    return res.status(400).json({ error: 'Already set up' });
  }
  const { password } = req.body || {};
  if (!password || String(password).length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  const passwordHash = sha256(password);
  const resetKey = uuidv4();
  writeAuth({ passwordHash, resetKey, createdAt: new Date().toISOString() });
  res.json({ ok: true });
});

app.post('/api/auth/login', (req, res) => {
  const auth = readAuth();
  if (!auth) return res.status(400).json({ error: 'Not set up' });
  const { password } = req.body || {};
  if (!password) return res.status(400).json({ error: 'Password required' });
  const hash = sha256(password);
  if (hash !== auth.passwordHash) return res.status(401).json({ error: 'Invalid credentials' });
  req.session.user = { id: 'admin' };
  req.session.lastActivity = Date.now();
  res.json({ ok: true });
});

app.get('/api/auth/check', (req, res) => {
  if (req.session && req.session.user) {
    return res.json({ ok: true });
  }
  res.status(401).json({ error: 'Unauthorized' });
});

app.post('/api/auth/reset', (req, res) => {
  const auth = readAuth();
  if (!auth) return res.status(400).json({ error: 'Not set up' });
  const { resetKey, newPassword } = req.body || {};
  if (!resetKey || !newPassword) return res.status(400).json({ error: 'Missing fields' });
  if (String(newPassword).length < 8)
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  if (resetKey !== auth.resetKey) return res.status(401).json({ error: 'Invalid reset key' });
  auth.passwordHash = sha256(newPassword);
  auth.resetKey = uuidv4();
  auth.updatedAt = new Date().toISOString();
  writeAuth(auth);
  res.json({ ok: true });
});

// Notes utilities
function parseNote(raw) {
  const lines = raw.split(/\r?\n/);
  const meta = {};
  let i = 0;
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) { i++; break; }
    const idx = line.indexOf(':');
    if (idx > -1) {
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim();
      meta[key] = val;
    }
  }
  const content = lines.slice(i).join('\n');
  return { meta, content };
}

function serializeNote(meta, content) {
  const headers = [
    `Title: ${meta.Title || ''}`,
    `Created: ${meta.Created || ''}`,
    `Updated: ${meta.Updated || ''}`,
    `LastOpened: ${meta.LastOpened || ''}`,
    `Version: ${meta.Version || '1'}`,
    `Tags: ${meta.Tags || ''}`,
    `ID: ${meta.ID || ''}`,
    '',
  ];
  return headers.join('\n') + content;
}

function listNoteFiles() {
  return fs.readdirSync(NOTES_DIR).filter(f => f.endsWith('.txt') || f.endsWith('.md'));
}

function getNotePath(id) {
  const files = listNoteFiles();
  for (const f of files) {
    const p = path.join(NOTES_DIR, f);
    const raw = fs.readFileSync(p, 'utf8');
    const { meta } = parseNote(raw);
    if (String(meta.ID) === String(id)) return p;
  }
  return null;
}

function createHistoryVersion(notePath, meta, content) {
  const base = path.basename(notePath);
  const versionName = `${meta.ID}_${meta.Version}_${Date.now()}.bak`;
  const histPath = path.join(HISTORY_DIR, versionName);
  fs.writeFileSync(histPath, serializeNote(meta, content), 'utf8');
}

// Notes endpoints
app.get('/api/notes', requireAuth, (req, res) => {
  const files = listNoteFiles();
  const notes = files.map(f => {
    const raw = fs.readFileSync(path.join(NOTES_DIR, f), 'utf8');
    const { meta } = parseNote(raw);
    return meta;
  });
  res.json({ notes });
});

app.get('/api/notes/:id', requireAuth, (req, res) => {
  const p = getNotePath(req.params.id);
  if (!p) return res.status(404).json({ error: 'Not found' });
  const raw = fs.readFileSync(p, 'utf8');
  const { meta, content } = parseNote(raw);
  meta.LastOpened = new Date().toISOString();
  fs.writeFileSync(p, serializeNote(meta, content), 'utf8');
  res.json({ meta, content });
});

app.post('/api/notes', requireAuth, (req, res) => {
  const { title, tags = '', content = '', ext = 'md' } = req.body || {};
  if (!title) return res.status(400).json({ error: 'Title required' });
  const id = Date.now().toString();
  const now = new Date().toISOString();
  const meta = {
    Title: title,
    Created: now,
    Updated: now,
    LastOpened: now,
    Version: '1',
    Tags: tags,
    ID: id,
  };
  const filename = `${title.replace(/[^a-z0-9-_ ]/gi, '').replace(/\s+/g, '_')}_${id}.${ext}`;
  const notePath = path.join(NOTES_DIR, filename);
  fs.writeFileSync(notePath, serializeNote(meta, `\n${content}`), 'utf8');
  res.json({ ok: true, id });
});

app.put('/api/notes/:id', requireAuth, (req, res) => {
  const p = getNotePath(req.params.id);
  if (!p) return res.status(404).json({ error: 'Not found' });
  const raw = fs.readFileSync(p, 'utf8');
  const { meta, content: oldContent } = parseNote(raw);
  createHistoryVersion(p, meta, oldContent);
  const { title, tags, content } = req.body || {};
  if (title !== undefined) meta.Title = title;
  if (tags !== undefined) meta.Tags = tags;
  if (content !== undefined) {
    meta.Version = String(parseInt(meta.Version || '1', 10) + 1);
  }
  meta.Updated = new Date().toISOString();
  const newContent = content !== undefined ? `\n${content}` : oldContent;
  fs.writeFileSync(p, serializeNote(meta, newContent), 'utf8');
  res.json({ ok: true });
});

app.delete('/api/notes/:id', requireAuth, (req, res) => {
  const p = getNotePath(req.params.id);
  if (!p) return res.status(404).json({ error: 'Not found' });
  const raw = fs.readFileSync(p, 'utf8');
  const { meta, content } = parseNote(raw);
  createHistoryVersion(p, meta, content);
  fs.unlinkSync(p);
  res.json({ ok: true });
});

app.get('/api/notes/:id/history', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const items = fs
    .readdirSync(HISTORY_DIR)
    .filter(f => f.startsWith(`${id}_`) && f.endsWith('.bak'))
    .sort();
  res.json({ history: items });
});

// Serve static frontend
app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`Secure Smart Notebook listening on http://localhost:${PORT}`);
});
