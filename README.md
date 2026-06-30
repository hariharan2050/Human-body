# ☀ Siddha Truth Model

A full-stack web app that profiles an individual's **Siddha constitutional type** (Vatham / Pitham / Kapham) from a 17-question intake, then **binds it to a real-time biometric "Truth Model"** streamed from a wearable ring data structure (Apple Ring / Smart Ring).

It runs a **dual-layer verification loop**:

1. **Subjective Matrix (Prakriti baseline)** — the 17-question diagnostic matrix → Vatha/Pitha/Kapha percentages and a constitutional archetype.
2. **Objective Verification Loop (Vikriti binding)** — continuous HRV / RHR / Skin-Temp / SpO₂ / Motion time-series cross-verified against the baseline to surface **acute imbalances** and **cognitive dissonance** (self-report vs. measured biology).

## Stack

**Zero external dependencies.** Pure Node.js 22 (`node:http` + built-in `node:sqlite`) on the backend, vanilla HTML/CSS/JS on the front end. No build step, no `npm install`.

```
siddha-truth-model/
├── package.json
├── data/                # SQLite db (auto-created)
├── src/
│   ├── db.js            # node:sqlite data layer + schema
│   ├── questions.js     # the canonical 17-question matrix
│   ├── seed.js          # seeds questions into the DB
│   ├── scoring.js       # Tridosha scoring + classification engine
│   ├── biometrics.js    # ring simulator + Truth Reconciliation engine
│   └── server.js        # HTTP server + REST API
└── public/              # SPA (index.html, styles.css, app.js)
```

## Run

```bash
cd siddha-truth-model
npm start            # auto-seeds on first boot
# open http://localhost:3000   (set PORT=xxxx to change)
```

Other scripts: `npm run seed` (re-seed questions), `npm run reset` (wipe `data/` and re-seed).

> Requires Node ≥ 22.5 (uses the native `--experimental-sqlite` module, set automatically in the npm scripts).

## Scoring logic

Each of the 17 questions awards one point to V, P, or K.

```
Vatha% = (ΣV / 17) × 100      Pitha% = (ΣP / 17) × 100      Kapha% = (ΣK / 17) × 100
```

Classification:

| Result | Rule |
|---|---|
| **Single Dosha Dominant** | one score > 55% |
| **Dual-Dosha (Dvandvaja)** | top two within 10% of each other, clearly above the third |
| **Tri-Dosha (Thontha / Mukkutram)** | all three roughly equal (spread ≤ 10%, ~33% each) |
| *Single Dominant (Plurality)* | a clear leader that didn't cross 55% |

## Biometric Truth Reconciliation

`reconcile(prakritiPct, sampleWindow)` derives a live **Vikriti aggravation vector** from a window of ring samples:

- **Vatha** ← erratic HRV variability + cool periphery + irregular pulse
- **Pitha** ← elevated RHR + thermal excess + suppressed HRV
- **Kapha** ← low RHR + stillness + over-stable/heavy rhythm

It then produces:

- **Truth Alignment** — cosine similarity between the Prakriti and live Vikriti vectors (0–100%).
- **Imbalance Index** — overall deviation from a balanced "Sama" state.
- **Flags** — *Acute {dosha} Aggravation* when an aggravation crosses threshold, and *Cognitive Dissonance Detected* when self-report and measured biology diverge.

## API

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/questions` | the 17-question matrix |
| `POST` | `/api/assessments` | submit answers → scoring result |
| `GET` | `/api/assessments/:id` | fetch a stored assessment |
| `GET` | `/api/assessments` | recent assessment history |
| `POST` | `/api/assessments/:id/stream-tick` | generate + ingest a simulated ring window, returns reconciliation |
| `POST` | `/api/assessments/:id/biometrics` | ingest **real** device samples `{samples:[{hrv,rhr,skinTemp,...}]}` |
| `GET` | `/api/assessments/:id/reconciliation` | reconcile stored biometrics against the baseline |

### Ingesting real device data

The `/biometrics` endpoint accepts the wearable sample structure directly:

```json
{ "samples": [
  { "timestamp": "2026-06-30T10:00:00Z", "source": "apple_ring",
    "hrv": 42.0, "rhr": 78, "skinTemp": 32.6, "spo2": 97, "motion": 0.3 }
]}
```

## Disclaimer

Educational / wellness modelling tool inspired by traditional Siddha medicine. **Not a medical device** and not a substitute for professional diagnosis.
