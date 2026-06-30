'use strict';

/**
 * Data layer — built on Node 22's native `node:sqlite` (zero external deps).
 * Run with the `--experimental-sqlite` flag (see package.json scripts).
 */

const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'siddha.db');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS questions (
    id          INTEGER PRIMARY KEY,
    order_index INTEGER NOT NULL UNIQUE,
    title       TEXT NOT NULL,
    title_ta    TEXT NOT NULL,
    v_text      TEXT NOT NULL,
    p_text      TEXT NOT NULL,
    k_text      TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS assessments (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    user_name      TEXT NOT NULL,
    created_at     TEXT NOT NULL,
    v_points       INTEGER NOT NULL,
    p_points       INTEGER NOT NULL,
    k_points       INTEGER NOT NULL,
    v_pct          REAL NOT NULL,
    p_pct          REAL NOT NULL,
    k_pct          REAL NOT NULL,
    classification TEXT NOT NULL,
    archetype      TEXT NOT NULL,
    archetype_ta   TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS answers (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    assessment_id INTEGER NOT NULL,
    question_id   INTEGER NOT NULL,
    choice        TEXT NOT NULL CHECK (choice IN ('V','P','K')),
    FOREIGN KEY (assessment_id) REFERENCES assessments(id) ON DELETE CASCADE,
    FOREIGN KEY (question_id)   REFERENCES questions(id)
  );

  CREATE TABLE IF NOT EXISTS biometrics (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    assessment_id INTEGER NOT NULL,
    timestamp     TEXT NOT NULL,
    source        TEXT NOT NULL,
    hrv           REAL NOT NULL,
    rhr           REAL NOT NULL,
    skin_temp     REAL NOT NULL,
    spo2          REAL NOT NULL,
    motion        REAL NOT NULL,
    FOREIGN KEY (assessment_id) REFERENCES assessments(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_answers_assessment ON answers(assessment_id);
  CREATE INDEX IF NOT EXISTS idx_biometrics_assessment ON biometrics(assessment_id, id);
`);

module.exports = { db, DB_PATH, DATA_DIR };
