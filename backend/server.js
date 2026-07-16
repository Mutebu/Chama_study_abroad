require('dotenv').config();

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');
const { validateScholarshipPayload } = require('./scholarship-utils');

const projectRoot = path.join(__dirname, '..');

const app = express();
const port = process.env.PORT || 3000;
const adminSessions = new Map();

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

app.use(express.json({ limit: '5mb' }));
app.use(express.static(projectRoot));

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

    const defaultPassword = process.env.ADMIN_PASSWORD || 'change-this-password';
    await pool.query(
      `INSERT INTO admin_auth (id, password)
       VALUES (1, $1)
       ON CONFLICT (id) DO NOTHING`,
      [defaultPassword]
    );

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
  if (!token || !adminSessions.has(token)) {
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

app.post('/api/admin/login', async (req, res) => {
  const password = String(req.body.password || '').trim();

  if (!password) {
    return res.status(400).json({ error: 'Password is required' });
  }

  try {
    const result = await pool.query('SELECT password FROM admin_auth WHERE id = 1');
    const expectedPassword = result.rows[0]?.password;

    if (!expectedPassword || password !== expectedPassword) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    const token = crypto.randomBytes(24).toString('hex');
    adminSessions.set(token, Date.now());
    res.json({ token });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to authenticate admin' });
  }
});

app.get('/api/admin/session', (req, res) => {
  const token = getBearerToken(req);
  if (!token || !adminSessions.has(token)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  res.json({ authenticated: true });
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
  res.sendFile(path.join(projectRoot, 'pages', 'scholarships.html'));
});

app.get('/admin-8f2kq3', (_req, res) => {
  res.sendFile(path.join(projectRoot, 'pages', 'admin.html'));
});

initializeDatabase().then(() => {
  app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
  });
});
