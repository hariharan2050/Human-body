'use strict';

/**
 * CORE TRIDOSHA SCORING ENGINE (Subjective Prakriti baseline).
 *
 *   Vatha% = (ΣV / 17) × 100
 *   Pitha% = (ΣP / 17) × 100
 *   Kapha% = (ΣK / 17) × 100
 *
 * Output categorisation:
 *   - Single Dosha Dominant   : one score > 55%
 *   - Dual-Dosha (Dvandvaja)  : two dominant scores within 10% variance
 *   - Tri-Dosha (Thontha / Mukkutram) : all three roughly equal (33% ± 5%)
 */

const { TOTAL_QUESTIONS } = require('./questions');

const round1 = (n) => Math.round(n * 10) / 10;

const DOSHA_NAMES = {
  V: { en: 'Vatham', ta: 'வாதம்' },
  P: { en: 'Pitham', ta: 'பித்தம்' },
  K: { en: 'Kapham', ta: 'கபம்' },
};

/**
 * @param {Array<'V'|'P'|'K'>} choices  ordered list of chosen doshas
 * @returns scoring result object
 */
function scoreAssessment(choices) {
  if (!Array.isArray(choices) || choices.length !== TOTAL_QUESTIONS) {
    throw new Error(`Expected exactly ${TOTAL_QUESTIONS} answers, received ${choices ? choices.length : 0}.`);
  }

  const points = { V: 0, P: 0, K: 0 };
  for (const c of choices) {
    if (!(c in points)) throw new Error(`Invalid choice: ${c}`);
    points[c] += 1;
  }

  const pct = {
    V: round1((points.V / TOTAL_QUESTIONS) * 100),
    P: round1((points.P / TOTAL_QUESTIONS) * 100),
    K: round1((points.K / TOTAL_QUESTIONS) * 100),
  };

  // Rank doshas by percentage (stable order V > P > K on ties).
  const ranked = [
    { key: 'V', pct: pct.V },
    { key: 'P', pct: pct.P },
    { key: 'K', pct: pct.K },
  ].sort((a, b) => b.pct - a.pct);

  const [d1, d2, d3] = ranked;
  const spread = round1(d1.pct - d3.pct); // total imbalance across the three
  const gap12 = round1(d1.pct - d2.pct);  // gap between top two

  let classification;
  let archetypeKeys;

  // NOTE on ordering: with 17 questions at most ONE dosha can exceed 55%
  // (>9.35 of 17 points), so the single-dominant test never collides with
  // the dual / tri tests below.
  if (d1.pct > 55) {
    classification = 'Single Dosha Dominant';
    archetypeKeys = [d1.key];
  } else if (spread <= 10) {
    // all three within ~10 points of each other -> balanced tri-constitution
    classification = 'Tri-Dosha (Thontha / Mukkutram)';
    archetypeKeys = [d1.key, d2.key, d3.key];
  } else if (gap12 <= 10) {
    // top two close together and clearly above the third
    classification = 'Dual-Dosha (Dvandvaja)';
    archetypeKeys = [d1.key, d2.key];
  } else {
    // a clear plurality leader that did not cross 55%
    classification = 'Single Dosha Dominant (Plurality)';
    archetypeKeys = [d1.key];
  }

  const archetype = archetypeKeys.map((k) => DOSHA_NAMES[k].en).join('-');
  const archetype_ta = archetypeKeys.map((k) => DOSHA_NAMES[k].ta).join('-');

  return {
    points,
    pct,
    ranked,
    spread,
    gap12,
    dominant: d1.key,
    archetypeKeys,
    archetype,
    archetype_ta,
    classification,
    total: TOTAL_QUESTIONS,
  };
}

module.exports = { scoreAssessment, DOSHA_NAMES, round1 };
