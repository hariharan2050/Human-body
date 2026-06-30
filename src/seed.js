'use strict';

/**
 * Seeding script — hardcodes the 17-question diagnostic matrix into the data layer.
 * Idempotent: clears and re-inserts the canonical question set.
 */

const { db } = require('./db');
const { QUESTIONS } = require('./questions');

const tx = () => {
  db.exec('DELETE FROM questions;');
  const insert = db.prepare(
    `INSERT INTO questions (id, order_index, title, title_ta, v_text, p_text, k_text)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const q of QUESTIONS) {
    insert.run(q.order, q.order, q.title, q.title_ta, q.v, q.p, q.k);
  }
};

db.exec('BEGIN');
try {
  tx();
  db.exec('COMMIT');
} catch (err) {
  db.exec('ROLLBACK');
  throw err;
}

const count = db.prepare('SELECT COUNT(*) AS n FROM questions').get().n;
console.log(`✔ Seeded ${count} questions into the Tridosha diagnostic matrix.`);
