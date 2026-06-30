'use strict';

/**
 * HTTP server + REST API (zero external dependencies, pure node:http).
 * Serves the static SPA from /public and the JSON API under /api.
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { db } = require('./db');
const { QUESTIONS } = require('./questions');
const { scoreAssessment } = require('./scoring');
const { generateSamples, reconcile } = require('./biometrics');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Auto-seed questions on boot if empty (so `npm start` just works).
if (db.prepare('SELECT COUNT(*) AS n FROM questions').get().n === 0) {
  require('./seed');
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
const send = (res, status, body, headers = {}) => {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(payload);
};

const readJson = (req) =>
  new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 1e6) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new Error('Invalid JSON body')); }
    });
    req.on('error', reject);
  });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, urlPath) {
  let rel = urlPath === '/' ? '/index.html' : urlPath;
  rel = decodeURIComponent(rel.split('?')[0]);
  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR)) return send(res, 403, { error: 'Forbidden' });
  fs.readFile(filePath, (err, data) => {
    if (err) return send(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
}

// ---------------------------------------------------------------------------
// domain helpers
// ---------------------------------------------------------------------------
function loadAssessment(id) {
  const a = db.prepare('SELECT * FROM assessments WHERE id = ?').get(id);
  if (!a) return null;
  const answers = db.prepare('SELECT question_id, choice FROM answers WHERE assessment_id = ? ORDER BY question_id').all(id);
  return {
    id: a.id,
    userName: a.user_name,
    createdAt: a.created_at,
    points: { V: a.v_points, P: a.p_points, K: a.k_points },
    pct: { V: a.v_pct, P: a.p_pct, K: a.k_pct },
    classification: a.classification,
    archetype: a.archetype,
    archetype_ta: a.archetype_ta,
    answers,
  };
}

function biometricWindow(assessmentId, limit = 30) {
  const rows = db.prepare(
    'SELECT timestamp, source, hrv, rhr, skin_temp AS skinTemp, spo2, motion FROM biometrics WHERE assessment_id = ? ORDER BY id DESC LIMIT ?'
  ).all(assessmentId, limit);
  return rows.reverse();
}

function persistSamples(assessmentId, samples) {
  const stmt = db.prepare(
    `INSERT INTO biometrics (assessment_id, timestamp, source, hrv, rhr, skin_temp, spo2, motion)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const s of samples) {
    stmt.run(assessmentId, s.timestamp, s.source, s.hrv, s.rhr, s.skinTemp, s.spo2, s.motion);
  }
}

// ---------------------------------------------------------------------------
// API routes
// ---------------------------------------------------------------------------
async function api(req, res, url) {
  const seg = url.pathname.split('/').filter(Boolean); // ['api', ...]
  const m = req.method;

  // GET /api/questions
  if (m === 'GET' && url.pathname === '/api/questions') {
    const rows = db.prepare('SELECT * FROM questions ORDER BY order_index').all();
    return send(res, 200, rows.map((q) => ({
      id: q.id, order: q.order_index, title: q.title, title_ta: q.title_ta,
      options: [
        { dosha: 'V', text: q.v_text },
        { dosha: 'P', text: q.p_text },
        { dosha: 'K', text: q.k_text },
      ],
    })));
  }

  // GET /api/assessments  (history)
  if (m === 'GET' && url.pathname === '/api/assessments') {
    const rows = db.prepare('SELECT id, user_name, created_at, archetype, classification, v_pct, p_pct, k_pct FROM assessments ORDER BY id DESC LIMIT 50').all();
    return send(res, 200, rows);
  }

  // POST /api/assessments  { userName, answers: [{questionId, choice}] }
  if (m === 'POST' && url.pathname === '/api/assessments') {
    const body = await readJson(req);
    const userName = (body.userName || 'Anonymous').toString().slice(0, 80).trim() || 'Anonymous';
    const answers = Array.isArray(body.answers) ? body.answers : [];

    // order answers by questionId so scoring is deterministic
    const byQ = new Map(answers.map((a) => [Number(a.questionId), a.choice]));
    const ordered = QUESTIONS.map((q) => byQ.get(q.order));
    if (ordered.some((c) => !c)) return send(res, 400, { error: `All ${QUESTIONS.length} questions must be answered.` });

    let result;
    try { result = scoreAssessment(ordered); }
    catch (e) { return send(res, 400, { error: e.message }); }

    const info = db.prepare(
      `INSERT INTO assessments (user_name, created_at, v_points, p_points, k_points, v_pct, p_pct, k_pct, classification, archetype, archetype_ta)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(userName, new Date().toISOString(), result.points.V, result.points.P, result.points.K,
      result.pct.V, result.pct.P, result.pct.K, result.classification, result.archetype, result.archetype_ta);

    const id = Number(info.lastInsertRowid);
    const ans = db.prepare('INSERT INTO answers (assessment_id, question_id, choice) VALUES (?, ?, ?)');
    QUESTIONS.forEach((q) => ans.run(id, q.order, byQ.get(q.order)));

    return send(res, 201, { id, result, assessment: loadAssessment(id) });
  }

  // GET /api/assessments/:id
  if (m === 'GET' && seg[0] === 'api' && seg[1] === 'assessments' && seg[2] && seg.length === 3) {
    const a = loadAssessment(Number(seg[2]));
    if (!a) return send(res, 404, { error: 'Assessment not found' });
    return send(res, 200, a);
  }

  // POST /api/assessments/:id/stream-tick  { bias, count, source }
  // Generates a fresh window of ring samples, persists them, returns reconciliation.
  if (m === 'POST' && seg[1] === 'assessments' && seg[3] === 'stream-tick') {
    const id = Number(seg[2]);
    const a = loadAssessment(id);
    if (!a) return send(res, 404, { error: 'Assessment not found' });
    const body = await readJson(req);
    const bias = body.bias || 'balanced';
    const count = Math.min(Math.max(Number(body.count) || 5, 1), 30);
    const source = body.source || 'smart_ring';
    const samples = generateSamples(bias, count, source);
    persistSamples(id, samples);
    const window = biometricWindow(id, 40);
    return send(res, 200, { recon: reconcile(a.pct, window), window, added: samples });
  }

  // POST /api/assessments/:id/biometrics  { samples: [...] }  (ingest real device data)
  if (m === 'POST' && seg[1] === 'assessments' && seg[3] === 'biometrics') {
    const id = Number(seg[2]);
    const a = loadAssessment(id);
    if (!a) return send(res, 404, { error: 'Assessment not found' });
    const body = await readJson(req);
    const samples = Array.isArray(body.samples) ? body.samples : [];
    if (!samples.length) return send(res, 400, { error: 'samples[] required' });
    // normalise + validate
    const clean = samples.map((s) => ({
      timestamp: s.timestamp || new Date().toISOString(),
      source: s.source || 'apple_ring',
      hrv: Number(s.hrv), rhr: Number(s.rhr), skinTemp: Number(s.skinTemp),
      spo2: Number(s.spo2 ?? 98), motion: Number(s.motion ?? 0.1),
    }));
    if (clean.some((s) => [s.hrv, s.rhr, s.skinTemp].some((n) => Number.isNaN(n))))
      return send(res, 400, { error: 'each sample needs numeric hrv, rhr, skinTemp' });
    persistSamples(id, clean);
    const window = biometricWindow(id, 40);
    return send(res, 200, { recon: reconcile(a.pct, window), window });
  }

  // GET /api/assessments/:id/reconciliation
  if (m === 'GET' && seg[1] === 'assessments' && seg[3] === 'reconciliation') {
    const id = Number(seg[2]);
    const a = loadAssessment(id);
    if (!a) return send(res, 404, { error: 'Assessment not found' });
    const window = biometricWindow(id, 40);
    return send(res, 200, { recon: reconcile(a.pct, window), window });
  }

  return send(res, 404, { error: 'Unknown API route' });
}

// ---------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    return serveStatic(req, res, url.pathname);
  } catch (err) {
    return send(res, 400, { error: err.message || 'Bad request' });
  }
});

server.listen(PORT, () => {
  console.log(`\n  ☀  Siddha Truth Model running →  http://localhost:${PORT}\n`);
});
