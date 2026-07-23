require('dotenv').config();

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { promisify } = require('util');
const { Pool } = require('pg');
const { validateScholarshipPayload } = require('./scholarship-utils');

const projectRoot = path.join(__dirname, '..');
const frontendRoot = path.join(projectRoot, 'frontend');
const scryptAsync = promisify(crypto.scrypt);

const app = express();
const port = process.env.PORT || 8080;
const adminSessions = new Map();
const loginAttempts = new Map();
const allowedOrigins = String(process.env.CORS_ALLOWED_ORIGINS || '*')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const ADMIN_SESSION_TTL_MS = Number(process.env.ADMIN_SESSION_TTL_MS || 30 * 60 * 1000);
const LOGIN_WINDOW_MS = Number(process.env.ADMIN_LOGIN_WINDOW_MS || 10 * 60 * 1000);
const LOGIN_MAX_ATTEMPTS = Number(process.env.ADMIN_LOGIN_MAX_ATTEMPTS || 5);
const LOGIN_BLOCK_MS = Number(process.env.ADMIN_LOGIN_BLOCK_MS || 15 * 60 * 1000);

const pool = new Pool({
  host: process.env.INSTANCE_CONNECTION_NAME 
    ? `/cloudsql/${process.env.INSTANCE_CONNECTION_NAME}` 
    : process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 8080),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

app.use((req, res, next) => {
  const requestOrigin = String(req.headers.origin || '').trim();

  if (allowedOrigins.includes('*')) {
    res.set('Access-Control-Allow-Origin', requestOrigin || '*');
  } else if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
    res.set('Access-Control-Allow-Origin', requestOrigin);
  }

  res.set('Vary', 'Origin');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(204).send();
  }

  next();
});

app.use(express.json({ limit: '5mb' }));
app.use(express.static(frontendRoot));

function hashAdminPassword(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(rawPassword, salt, 64);
  return `scrypt$${salt}$${derivedKey.toString('hex')}`;
}

async function hashAdminPasswordAsync(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = await scryptAsync(rawPassword, salt, 64);
  return `scrypt$${salt}$${derivedKey.toString('hex')}`;
}

async function verifyAdminPassword(rawPassword, storedPassword) {
  if (!storedPassword || typeof storedPassword !== 'string') {
    return false;
  }

  if (!storedPassword.startsWith('scrypt$')) {
    return rawPassword === storedPassword;
  }

  const parts = storedPassword.split('$');
  if (parts.length !== 3) {
    return false;
  }

  const salt = parts[1];
  const storedHash = parts[2];
  const storedHashBuffer = Buffer.from(storedHash, 'hex');
  const candidateBuffer = await scryptAsync(rawPassword, salt, storedHashBuffer.length);

  if (storedHashBuffer.length !== candidateBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(storedHashBuffer, candidateBuffer);
}

function getClientIp(req) {
  const forwardedFor = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwardedFor || req.ip || 'unknown';
}

function checkLoginRateLimit(req, res, next) {
  const ip = getClientIp(req);
  const now = Date.now();
  const record = loginAttempts.get(ip);

  if (record && record.blockedUntil > now) {
    const retryAfterSeconds = Math.ceil((record.blockedUntil - now) / 1000);
    res.set('Retry-After', String(retryAfterSeconds));
    return res.status(429).json({ error: 'Too many login attempts. Try again later.' });
  }

  if (record && now - record.firstAttemptAt > LOGIN_WINDOW_MS) {
    loginAttempts.delete(ip);
  }

  req.loginRateLimitIp = ip;
  req.loginRateLimitNow = now;
  next();
}

function registerLoginFailure(req) {
  const ip = req.loginRateLimitIp || getClientIp(req);
  const now = req.loginRateLimitNow || Date.now();
  const current = loginAttempts.get(ip);

  if (!current || now - current.firstAttemptAt > LOGIN_WINDOW_MS) {
    loginAttempts.set(ip, {
      count: 1,
      firstAttemptAt: now,
      blockedUntil: 0,
    });
    return;
  }

  const nextCount = current.count + 1;
  const blockedUntil = nextCount >= LOGIN_MAX_ATTEMPTS ? now + LOGIN_BLOCK_MS : 0;
  loginAttempts.set(ip, {
    count: nextCount,
    firstAttemptAt: current.firstAttemptAt,
    blockedUntil,
  });
}

function clearLoginFailures(req) {
  const ip = req.loginRateLimitIp || getClientIp(req);
  loginAttempts.delete(ip);
}

function createSessionToken() {
  return crypto.randomBytes(24).toString('hex');
}

function createSessionRecord() {
  const now = Date.now();
  return {
    createdAt: now,
    expiresAt: now + ADMIN_SESSION_TTL_MS,
  };
}

function getValidSession(token) {
  if (!token) {
    return null;
  }

  const session = adminSessions.get(token);
  if (!session) {
    return null;
  }

  if (session.expiresAt <= Date.now()) {
    adminSessions.delete(token);
    return null;
  }

  return session;
}

async function initializeDatabase() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS scholarships (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        requirements TEXT NOT NULL,
        country VARCHAR(100) NOT NULL,
        logo_url TEXT,
        application_link TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS admin_auth (
        id INTEGER PRIMARY KEY,
        password TEXT NOT NULL
      )
    `);

    const configuredPassword = String(process.env.ADMIN_PASSWORD || 'change-this-password').trim();
    const adminAuthResult = await pool.query('SELECT password FROM admin_auth WHERE id = 1');

    if (!adminAuthResult.rows.length) {
      const hashedPassword = hashAdminPassword(configuredPassword);
      await pool.query(
        `INSERT INTO admin_auth (id, password)
         VALUES (1, $1)`,
        [hashedPassword]
      );
    } else {
      const currentPassword = String(adminAuthResult.rows[0].password || '').trim();
      if (currentPassword && !currentPassword.startsWith('scrypt$')) {
        const migratedHash = hashAdminPassword(currentPassword);
        await pool.query('UPDATE admin_auth SET password = $1 WHERE id = 1', [migratedHash]);
      }

      const refreshedResult = await pool.query('SELECT password FROM admin_auth WHERE id = 1');
      const refreshedPassword = String(refreshedResult.rows[0]?.password || '');
      if (!(await verifyAdminPassword(configuredPassword, refreshedPassword))) {
        const configuredHash = await hashAdminPasswordAsync(configuredPassword);
        await pool.query('UPDATE admin_auth SET password = $1 WHERE id = 1', [configuredHash]);
      }
    }

    console.log('Scholarship table ready');
  } catch (error) {
    console.error('Database initialization failed:', error.message);
  }
}

function getBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return '';
  }

  return authHeader.slice(7).trim();
}

function requireAdminAuth(req, res, next) {
  const token = getBearerToken(req);
  const session = getValidSession(token);
  if (!session) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  next();
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/scholarships', async (_req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, title, requirements, country, logo_url, application_link, created_at FROM scholarships ORDER BY created_at DESC'
    );
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to load scholarships' });
  }
});

app.post('/api/admin/login', checkLoginRateLimit, async (req, res) => {
  const password = String(req.body.password || '').trim();

  if (!password) {
    return res.status(400).json({ error: 'Password is required' });
  }

  try {
    const result = await pool.query('SELECT password FROM admin_auth WHERE id = 1');
    const expectedPassword = result.rows[0]?.password;

    if (!expectedPassword || !(await verifyAdminPassword(password, expectedPassword))) {
      registerLoginFailure(req);
      return res.status(401).json({ error: 'Invalid password' });
    }

    clearLoginFailures(req);
    const token = createSessionToken();
    adminSessions.set(token, createSessionRecord());
    res.json({ token });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to authenticate admin' });
  }
});

app.get('/api/admin/session', (req, res) => {
  const token = getBearerToken(req);
  const session = getValidSession(token);
  if (!session) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  res.json({ authenticated: true, expiresAt: session.expiresAt });
});

app.post('/api/admin/logout', (req, res) => {
  const token = getBearerToken(req);
  if (token) {
    adminSessions.delete(token);
  }

  res.status(204).send();
});

app.post('/api/scholarships', requireAdminAuth, async (req, res) => {
  const validation = validateScholarshipPayload(req.body);

  if (!validation.valid) {
    return res.status(400).json({ errors: validation.errors });
  }

  const title = String(req.body.title).trim();
  const requirements = String(req.body.requirements).trim();
  const country = String(req.body.country).trim();
  const logoUrl = String(req.body.logo_url || '').trim() || 'src/logos/brands/gmail_logo.png';
  const applicationLink = String(req.body.application_link).trim();

  try {
    const result = await pool.query(
      `INSERT INTO scholarships (title, requirements, country, logo_url, application_link)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, title, requirements, country, logo_url, application_link`,
      [title, requirements, country, logoUrl, applicationLink]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to save scholarship' });
  }
});

app.put('/api/scholarships/:id', requireAdminAuth, async (req, res) => {
  const scholarshipId = Number(req.params.id);

  if (!Number.isInteger(scholarshipId) || scholarshipId <= 0) {
    return res.status(400).json({ error: 'Invalid scholarship id' });
  }

  const validation = validateScholarshipPayload(req.body);

  if (!validation.valid) {
    return res.status(400).json({ errors: validation.errors });
  }

  const title = String(req.body.title).trim();
  const requirements = String(req.body.requirements).trim();
  const country = String(req.body.country).trim();
  const logoUrl = String(req.body.logo_url || '').trim() || 'src/logos/brands/gmail_logo.png';
  const applicationLink = String(req.body.application_link).trim();

  try {
    const result = await pool.query(
      `UPDATE scholarships
       SET title = $1, requirements = $2, country = $3, logo_url = $4, application_link = $5
       WHERE id = $6
       RETURNING id, title, requirements, country, logo_url, application_link`,
      [title, requirements, country, logoUrl, applicationLink, scholarshipId]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'Scholarship not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to update scholarship' });
  }
});

app.delete('/api/scholarships/:id', requireAdminAuth, async (req, res) => {
  const scholarshipId = Number(req.params.id);

  if (!Number.isInteger(scholarshipId) || scholarshipId <= 0) {
    return res.status(400).json({ error: 'Invalid scholarship id' });
  }

  try {
    const result = await pool.query('DELETE FROM scholarships WHERE id = $1 RETURNING id', [scholarshipId]);

    if (!result.rows.length) {
      return res.status(404).json({ error: 'Scholarship not found' });
    }

    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to delete scholarship' });
  }
});

app.get('/scholarships', (_req, res) => {
  res.sendFile(path.join(frontendRoot, 'pages', 'scholarships.html'));
});

app.get('/admin-8f2kq3', (_req, res) => {
  res.sendFile(path.join(frontendRoot, 'pages', 'admin.html'));
});

initializeDatabase().then(() => {
  app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
  });
});
