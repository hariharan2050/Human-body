'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const api = (url, opts) => fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts }).then((r) => r.json());

const DOSHA = {
  V: { name: 'Vatham', ta: 'வாதம்', color: 'var(--v)' },
  P: { name: 'Pitham', ta: 'பித்தம்', color: 'var(--p)' },
  K: { name: 'Kapham', ta: 'கபம்', color: 'var(--k)' },
};

const TRAITS = {
  V: { element: 'Air + Ether (வளி)', keywords: 'movement, creativity, quick cognition',
       balanced: 'Energetic, imaginative, adaptable, fast-learning.',
       aggravated: 'Anxiety, insomnia, dryness, irregular digestion, restlessness.',
       care: 'Warmth, oil massage (abhyanga), routine, grounding warm-cooked foods.' },
  P: { element: 'Fire + Water (அழல்)', keywords: 'metabolism, intellect, drive',
       balanced: 'Sharp, focused, courageous, strong digestion and leadership.',
       aggravated: 'Anger, acidity, inflammation, overheating, criticism.',
       care: 'Cooling foods, avoid midday sun, moderation, sweet/bitter tastes.' },
  K: { element: 'Water + Earth (இயம்)', keywords: 'structure, stability, immunity',
       balanced: 'Calm, loyal, strong, enduring, deep memory and resilience.',
       aggravated: 'Lethargy, weight gain, congestion, attachment, complacency.',
       care: 'Stimulation, vigorous exercise, light/spiced foods, early rising.' },
};

let QUESTIONS = [];
let currentAssessment = null;
let streamTimer = null;
const history = { hrv: [], rhr: [], temp: [], spo2: [] };

// ---------------------------------------------------------------------------
// navigation
// ---------------------------------------------------------------------------
function goto(step) {
  $$('.view').forEach((v) => v.classList.toggle('is-active', v.id === `view-${step}`));
  $$('.step').forEach((b) => b.classList.toggle('is-active', b.dataset.step === step));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
$$('.step').forEach((b) => b.addEventListener('click', () => { if (!b.disabled) goto(b.dataset.step); }));
$$('[data-goto]').forEach((b) => b.addEventListener('click', () => goto(b.dataset.goto)));
const enableStep = (step) => { const el = $(`.step[data-step="${step}"]`); if (el) el.disabled = false; };

// ---------------------------------------------------------------------------
// quiz
// ---------------------------------------------------------------------------
async function loadQuiz() {
  QUESTIONS = await api('/api/questions');
  const form = $('#quiz');
  form.innerHTML = QUESTIONS.map((q) => `
    <div class="q" data-q="${q.id}">
      <div class="q-head">
        <span class="q-num">${q.order}</span>
        <div class="q-title">${q.title}<span class="ta">· ${q.title_ta}</span></div>
      </div>
      <div class="opts">
        ${q.options.map((o) => `
          <label class="opt" data-dosha="${o.dosha}">
            <input type="radio" name="q${q.id}" value="${o.dosha}" />
            <span>${o.text}</span>
            <span class="tag ${o.dosha}">${o.dosha}</span>
          </label>`).join('')}
      </div>
    </div>`).join('');

  form.addEventListener('change', (e) => {
    if (e.target.type !== 'radio') return;
    const q = e.target.closest('.q');
    q.classList.add('answered');
    $$('.opt', q).forEach((o) => o.className = 'opt');
    e.target.closest('.opt').classList.add(`sel-${e.target.value}`);
    updateProgress();
  });
}

function updateProgress() {
  const answered = $$('#quiz .q.answered').length;
  const total = QUESTIONS.length;
  $('#progress .bar').style.setProperty('--p', `${(answered / total) * 100}%`);
  $('#progress em').textContent = `${answered} / ${total} answered`;
  $('#submitBtn').disabled = answered !== total;
}

$('#submitBtn').addEventListener('click', async () => {
  const answers = QUESTIONS.map((q) => {
    const sel = $(`input[name="q${q.id}"]:checked`);
    return sel ? { questionId: q.id, choice: sel.value } : null;
  }).filter(Boolean);
  const userName = $('#userName').value.trim() || 'Anonymous';

  $('#submitBtn').disabled = true;
  const res = await api('/api/assessments', { method: 'POST', body: JSON.stringify({ userName, answers }) });
  if (res.error) { alert(res.error); $('#submitBtn').disabled = false; return; }
  currentAssessment = res;
  renderResults(res);
  enableStep('results'); enableStep('truth');
  goto('results');
});

// ---------------------------------------------------------------------------
// results
// ---------------------------------------------------------------------------
function doshaBar(key, pct) {
  return `<div class="dbar">
    <div class="dbar-top"><b style="color:${DOSHA[key].color}">${DOSHA[key].name} <span class="muted">${DOSHA[key].ta}</span></b><b>${pct}%</b></div>
    <div class="dbar-track"><span class="dbar-fill fill-${key}" style="width:${pct}%"></span></div>
  </div>`;
}

function renderResults(res) {
  const r = res.result, a = res.assessment;
  $('#archetype').textContent = r.archetype;
  $('#archetypeTa').textContent = r.archetype_ta;
  $('#classification').textContent = r.classification;
  $('#doshaBars').innerHTML = ['V', 'P', 'K'].map((k) => doshaBar(k, r.pct[k])).join('');

  // narrative for each archetype dosha
  $('#constitutionNarrative').innerHTML = `<h3>Constitutional Signature</h3>` +
    r.archetypeKeys.map((k) => {
      const t = TRAITS[k];
      return `<p class="trait"><b>${DOSHA[k].name}</b> — ${t.element}<br>
        <span class="muted">Strengths:</span> ${t.balanced}<br>
        <span class="muted">Watch for:</span> ${t.aggravated}<br>
        <span class="muted">Balancing care:</span> ${t.care}</p>`;
    }).join('<hr style="border:none;border-top:1px dashed var(--line);margin:10px 0">');

  $('#balanceMeta').innerHTML = `<h3>Scoring Breakdown</h3>
    <div class="kv"><span>Profiled for</span><span>${a.userName}</span></div>
    <div class="kv"><span>Raw points (V / P / K)</span><span>${r.points.V} / ${r.points.P} / ${r.points.K} of ${r.total}</span></div>
    <div class="kv"><span>Vatham</span><span style="color:var(--v)">${r.pct.V}%</span></div>
    <div class="kv"><span>Pitham</span><span style="color:var(--p)">${r.pct.P}%</span></div>
    <div class="kv"><span>Kapham</span><span style="color:var(--k)">${r.pct.K}%</span></div>
    <div class="kv"><span>Dominant spread</span><span>${r.spread}%</span></div>
    <div class="kv"><span>Top-two gap</span><span>${r.gap12}%</span></div>
    <div class="kv"><span>Classification</span><span>${r.classification}</span></div>`;
}

// ---------------------------------------------------------------------------
// truth loop / biometric streaming
// ---------------------------------------------------------------------------
function sparkline(svg, data, color) {
  const el = $(svg);
  if (!data.length) { el.innerHTML = ''; return; }
  const max = Math.max(...data), min = Math.min(...data), range = max - min || 1;
  const pts = data.map((v, i) => {
    const x = (i / Math.max(data.length - 1, 1)) * 100;
    const y = 26 - ((v - min) / range) * 24;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  el.innerHTML = `<polyline points="${pts}" style="stroke:${color}"/>`;
}

function renderRecon(recon, window) {
  // metric cards from latest sample
  const last = window[window.length - 1];
  if (last) {
    $('#mHrv').textContent = last.hrv;
    $('#mRhr').textContent = last.rhr;
    $('#mTemp').textContent = last.skinTemp;
    $('#mSpo2').textContent = last.spo2;
  }
  history.hrv = window.map((s) => s.hrv).slice(-40);
  history.rhr = window.map((s) => s.rhr).slice(-40);
  history.temp = window.map((s) => s.skinTemp).slice(-40);
  history.spo2 = window.map((s) => s.spo2).slice(-40);
  sparkline('#sparkHrv', history.hrv, 'var(--v)');
  sparkline('#sparkRhr', history.rhr, 'var(--p)');
  sparkline('#sparkTemp', history.temp, 'var(--accent)');
  sparkline('#sparkSpo2', history.spo2, 'var(--k)');

  if (!recon.ready) return;

  // alignment ring
  const al = recon.alignment;
  const col = al >= 70 ? 'var(--good)' : al >= 50 ? 'var(--warn)' : 'var(--bad)';
  const ring = $('#alignRing');
  ring.style.setProperty('--val', al);
  ring.style.setProperty('--col', col);
  $('#alignVal').textContent = `${al}%`;

  const v = recon.verdict;
  const verdictEl = $('#verdict');
  verdictEl.textContent = `${v.state} — ${v.text}`;
  verdictEl.className = `verdict ${v.tone === 'good' ? 'good' : v.tone === 'warn' ? 'warn' : 'bad'}`;

  // live vikriti distribution
  $('#vikritiBars').innerHTML = ['V', 'P', 'K'].map((k) => doshaBar(k, recon.distribution[k])).join('');

  // imbalance index
  $('#imbBar').style.width = `${recon.imbalanceIndex}%`;
  $('#imbVal').textContent = recon.imbalanceIndex;

  // flags
  const flags = recon.flags || [];
  $('#flags').innerHTML = flags.length
    ? flags.map((f) => `<div class="flag ${f.level}"><div class="ft">${f.level === 'critical' ? '⛔' : '⚠️'} ${f.title}</div><div class="fd">${f.detail}</div></div>`).join('')
    : `<p class="muted">✓ No anomalies — measured biology is consistent with baseline.</p>`;
}

async function tick() {
  if (!currentAssessment) return;
  const bias = $('#bias').value;
  const source = $('#device').value;
  const res = await api(`/api/assessments/${currentAssessment.id}/stream-tick`, {
    method: 'POST', body: JSON.stringify({ bias, source, count: 4 }),
  });
  if (res.error) return;
  renderRecon(res.recon, res.window);
}

$('#streamBtn').addEventListener('click', () => {
  const btn = $('#streamBtn');
  if (streamTimer) {
    clearInterval(streamTimer); streamTimer = null;
    btn.textContent = '▶ Start Stream'; btn.classList.remove('ghost');
  } else {
    tick();
    streamTimer = setInterval(tick, 1500);
    btn.textContent = '⏸ Pause Stream';
  }
});

// load any existing reconciliation when entering truth view fresh
loadQuiz();
