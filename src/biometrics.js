'use strict';

/**
 * BIOMETRIC TRUTH RECONCILIATION ENGINE (Objective Vikriti binding).
 *
 * The subjective Prakriti baseline is cross-verified against a live time-series
 * stream from a wearable (Apple Ring / Smart Ring data structure):
 *
 *   sample = { timestamp, source, hrv, rhr, skinTemp, spo2, motion }
 *
 *     hrv      RMSSD heart-rate variability, ms
 *     rhr      resting heart rate, bpm
 *     skinTemp peripheral (wrist) skin temperature, °C
 *     spo2     blood-oxygen saturation, %
 *     motion   normalised activity index, 0 (still) .. 1 (active)
 *
 * From a window of samples we derive a VIKRITI aggravation vector (the body's
 * *current* state), compare it against the PRAKRITI baseline, and raise:
 *   - Acute physiological imbalance flags (per dosha)
 *   - Cognitive-dissonance flags when self-report diverges from biology.
 */

// ---- Population reference baselines (a healthy, balanced "Sama" state) ----
const REF = {
  hrv: 55,        // ms
  rhr: 62,        // bpm
  skinTemp: 33.5, // °C
  spo2: 98,       // %
};

const clamp01 = (n) => Math.max(0, Math.min(1, n));
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const std = (a) => {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
};
const round1 = (n) => Math.round(n * 10) / 10;

// ---------------------------------------------------------------------------
// SIMULATOR — produces a realistic ring stream around a chosen bias so the
// real-time loop is fully demonstrable without physical hardware.
// ---------------------------------------------------------------------------
const PROFILES = {
  balanced: { hrv: 58, hrvJit: 4, rhr: 60, rhrJit: 2, temp: 33.6, tempJit: 0.15, motion: 0.15 },
  // Vatha aggravation: erratic HRV, cold dry skin, restless/irregular HR
  vatha:    { hrv: 40, hrvJit: 16, rhr: 74, rhrJit: 9, temp: 32.2, tempJit: 0.5, motion: 0.45 },
  // Pitha aggravation: high HR, hot skin, suppressed HRV
  pitha:    { hrv: 32, hrvJit: 5, rhr: 84, rhrJit: 4, temp: 35.4, tempJit: 0.3, motion: 0.3 },
  // Kapha aggravation: very low HR, sluggish/over-stable, low motion
  kapha:    { hrv: 70, hrvJit: 2, rhr: 50, rhrJit: 1.5, temp: 33.0, tempJit: 0.1, motion: 0.04 },
  // Acute stress: HRV collapse + HR spike (used to demo acute flags)
  stress:   { hrv: 22, hrvJit: 10, rhr: 96, rhrJit: 8, temp: 34.8, tempJit: 0.4, motion: 0.5 },
};

const gauss = () => {
  // Box-Muller
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

function generateSamples(bias = 'balanced', count = 6, source = 'smart_ring') {
  const p = PROFILES[bias] || PROFILES.balanced;
  const now = Date.now();
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push({
      timestamp: new Date(now - (count - 1 - i) * 1000).toISOString(),
      source,
      hrv: round1(Math.max(5, p.hrv + gauss() * p.hrvJit)),
      rhr: round1(Math.max(35, p.rhr + gauss() * p.rhrJit)),
      skinTemp: round1(p.temp + gauss() * p.tempJit),
      spo2: round1(Math.min(100, Math.max(90, 98 + gauss() * 0.6))),
      motion: clamp01(p.motion + gauss() * 0.08),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// RECONCILIATION — derive the Vikriti aggravation vector from a sample window.
// Each aggravation is a 0..1 signal; weights are documented inline.
// ---------------------------------------------------------------------------
function deriveVikriti(samples) {
  const hrvArr = samples.map((s) => s.hrv);
  const rhrArr = samples.map((s) => s.rhr);
  const tempArr = samples.map((s) => s.skinTemp);
  const motionArr = samples.map((s) => s.motion);

  const hrvMean = mean(hrvArr), hrvStd = std(hrvArr);
  const rhrMean = mean(rhrArr), rhrStd = std(rhrArr);
  const tempMean = mean(tempArr);
  const motionMean = mean(motionArr);

  // Normalised primitives (0..1).
  const hrvErratic = clamp01(hrvStd / 18);                       // beat-to-beat instability
  const rhrErratic = clamp01(rhrStd / 12);                       // pulse irregularity
  const coldness = clamp01((REF.skinTemp - tempMean) / 2.2);     // cold/dry periphery
  const heat = clamp01((tempMean - REF.skinTemp) / 2.2);         // thermal excess
  const rhrHigh = clamp01((rhrMean - REF.rhr) / 30);             // tachy-leaning
  const rhrLow = clamp01((REF.rhr - rhrMean) / 18);              // brady-leaning
  const hrvLow = clamp01((REF.hrv - hrvMean) / 40);              // suppressed recovery
  const stillness = clamp01(1 - motionMean / 0.25);              // sluggish/inert
  const overStable = clamp01(hrvMean / 85) * (1 - clamp01(hrvStd / 18)); // heavy, unvarying

  // Dosha aggravation vector (Vikriti).
  const vatha = clamp01(hrvErratic * 0.4 + coldness * 0.3 + rhrErratic * 0.3);
  const pitha = clamp01(rhrHigh * 0.4 + heat * 0.35 + hrvLow * 0.25);
  const kapha = clamp01(rhrLow * 0.4 + stillness * 0.4 + overStable * 0.2);

  // Convert to a percentage distribution. If all aggravations are tiny, the
  // body is in balance (Sama) — represent that as an even-ish, low-tension split.
  const sum = vatha + pitha + kapha;
  let dist;
  if (sum < 0.12) {
    dist = { V: 33.3, P: 33.3, K: 33.4 };
  } else {
    dist = {
      V: round1((vatha / sum) * 100),
      P: round1((pitha / sum) * 100),
      K: round1((kapha / sum) * 100),
    };
  }

  // Overall imbalance index (0 = Sama balance, 100 = strong Vikriti).
  const imbalanceIndex = Math.round(clamp01(Math.max(vatha, pitha, kapha)) * 100);

  return {
    metrics: {
      hrvMean: round1(hrvMean), hrvStd: round1(hrvStd),
      rhrMean: round1(rhrMean), rhrStd: round1(rhrStd),
      skinTempMean: round1(tempMean), motionMean: round1(motionMean),
    },
    aggravation: { V: round1(vatha), P: round1(pitha), K: round1(kapha) },
    distribution: dist,
    imbalanceIndex,
  };
}

const ACUTE_THRESHOLD = 0.6;
const DISSONANCE_THRESHOLD = 55; // alignment % below which we flag dissonance
const NAME = { V: 'Vatham', P: 'Pitham', K: 'Kapham' };

/**
 * Cross-verify the live Vikriti state against the stored Prakriti baseline.
 * @param {{V:number,P:number,K:number}} prakritiPct  baseline percentages
 * @param {Array} samples  window of biometric samples
 */
function reconcile(prakritiPct, samples) {
  if (!samples || samples.length === 0) {
    return { ready: false, message: 'Awaiting biometric stream from wearable…' };
  }

  const vikriti = deriveVikriti(samples);

  // Truth-alignment = cosine similarity between Prakriti & Vikriti vectors.
  const pv = [prakritiPct.V, prakritiPct.P, prakritiPct.K];
  const qv = [vikriti.distribution.V, vikriti.distribution.P, vikriti.distribution.K];
  const dot = pv[0] * qv[0] + pv[1] * qv[1] + pv[2] * qv[2];
  const magP = Math.hypot(...pv) || 1;
  const magQ = Math.hypot(...qv) || 1;
  const alignment = Math.round((dot / (magP * magQ)) * 100);

  const subjDominant = ['V', 'P', 'K'].reduce((a, b) => (prakritiPct[a] >= prakritiPct[b] ? a : b));
  const objDominant = ['V', 'P', 'K'].reduce((a, b) =>
    (vikriti.aggravation[a] >= vikriti.aggravation[b] ? a : b)
  );

  const flags = [];

  // Acute physiological imbalance flags.
  for (const key of ['V', 'P', 'K']) {
    if (vikriti.aggravation[key] >= ACUTE_THRESHOLD) {
      flags.push({
        level: vikriti.aggravation[key] >= 0.8 ? 'critical' : 'warning',
        type: 'acute_imbalance',
        dosha: key,
        title: `Acute ${NAME[key]} Aggravation`,
        detail: acuteDetail(key, vikriti.metrics),
      });
    }
  }

  // Cognitive-dissonance flag: self-reported constitution vs. measured biology.
  if (alignment < DISSONANCE_THRESHOLD && vikriti.imbalanceIndex >= 35) {
    flags.push({
      level: 'warning',
      type: 'cognitive_dissonance',
      dosha: objDominant,
      title: 'Cognitive Dissonance Detected',
      detail:
        `Your self-reported baseline is ${NAME[subjDominant]}-dominant, but live biometrics ` +
        `read as ${NAME[objDominant]}-disturbed (alignment ${alignment}%). Reported and measured ` +
        `states diverge — consider whether current habits/stress are pushing you out of Prakriti.`,
    });
  }

  let verdict;
  if (vikriti.imbalanceIndex < 30) {
    verdict = { state: 'Sama (Balanced)', tone: 'good', text: 'Biology tracks a balanced, settled state.' };
  } else if (alignment >= DISSONANCE_THRESHOLD) {
    verdict = {
      state: `${NAME[objDominant]} Vikriti`,
      tone: 'warn',
      text: `Live readings show ${NAME[objDominant]} disturbance, consistent with your baseline tendency.`,
    };
  } else {
    verdict = {
      state: `${NAME[objDominant]} Vikriti (off-baseline)`,
      tone: 'bad',
      text: `Live readings diverge from your baseline — measured ${NAME[objDominant]} disturbance.`,
    };
  }

  return {
    ready: true,
    sampleCount: samples.length,
    ...vikriti,
    alignment: Math.max(0, Math.min(100, alignment)),
    subjectiveDominant: subjDominant,
    objectiveDominant: objDominant,
    verdict,
    flags,
    latest: samples[samples.length - 1],
  };
}

function acuteDetail(key, m) {
  if (key === 'V')
    return `Erratic rhythm: HRV variability ±${m.hrvStd}ms, pulse swing ±${m.rhrStd}bpm, cool periphery (${m.skinTempMean}°C). Ground, warm, regularise routine.`;
  if (key === 'P')
    return `Heat & intensity: RHR ${m.rhrMean}bpm with skin at ${m.skinTempMean}°C and suppressed HRV (${m.hrvMean}ms). Cool down, hydrate, de-escalate.`;
  return `Sluggish heaviness: RHR ${m.rhrMean}bpm with minimal motion (${m.motionMean}). Stimulate, move, lighten intake.`;
}

module.exports = { generateSamples, deriveVikriti, reconcile, PROFILES, REF };
