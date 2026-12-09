'use strict';
const APP_V = '2026-12-06-h';
const $ = s => document.querySelector(s), LS = 'tr_plan', CK = 'tr_cfg';
let S, cur = { b: 0, w: 0 };
const uid = () => Math.random().toString(36).slice(2, 8);
const cfg = () => JSON.parse(localStorage.getItem(CK) || '{}');
const setCfg = o => localStorage.setItem(CK, JSON.stringify({ ...cfg(), ...o }));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const get = p => p.split('.').reduce((o, k) => o?.[k], S);
let ver = 0;
const parseKg = s => { s = String(s).trim(); return s === '' ? '' : /^-?\d+([.,]\d+)?$/.test(s) ? +s.replace(',', '.') : s; };
const save = () => { localStorage.setItem(LS, JSON.stringify(S)); localStorage.setItem('tr_dirty', '1'); ver++; };
const set = (p, v) => { const a = p.split('.'), k = a.pop(); a.reduce((o, k) => o[k], S)[k] = v; save(); };
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2600); };
const modal = h => { $('#dlgBody').innerHTML = h; $('#dlg').showModal(); };
const B = () => S.blocks[cur.b], W = () => B()?.weeks[cur.w], D = i => W().days[i];
const inp = (p, ph = '', t = 'text', c = '') =>
  `<input class="${c}" data-p="${p}" data-t="${t}" type="${t === 'check' || t === 'kg' ? 'text' : t}" ${t === 'number' ? 'inputmode="decimal" step="any"' : ''} placeholder="${ph}" value="${esc(get(p))}">`;

/* ---------- načtení ---------- */
async function load() {
  let L = null, R = null;
  try { L = JSON.parse(localStorage.getItem(LS)); } catch {}
  try { R = await (await fetch('data/plan.json', { cache: 'no-store' })).json(); } catch {}
  S = L || R || { blocks: [] };
  if (L && R && (R.rev || 0) > (L.rev || 0) && (!localStorage.getItem('tr_dirty') || confirm('V repu je novější plán. Přepsat neuložené lokální změny?'))) {
    S = R; localStorage.setItem(LS, JSON.stringify(R)); localStorage.setItem('tr_dirty', ''); toast('Načten novější plán z repa');
  }
  const code = new URLSearchParams(location.search).get('code');
  if (code) try {
    setCfg({ st: await post('/token', { code }) });
    history.replaceState({}, '', location.pathname); toast('Strava připojena');
  } catch (e) { toast('Strava: ' + e); }
  migrate(); render(); tick();
}

/* ---------- vykreslení ---------- */
function renderApp() {
  if (!S.blocks.length) { $('#app').innerHTML = '<button class="pill add" data-a="addBlock">+ První blok</button>'; return; }
  cur.b = Math.min(cur.b, S.blocks.length - 1); cur.w = Math.min(cur.w, B().weeks.length - 1);
  const bp = `blocks.${cur.b}`, wp = `${bp}.weeks.${cur.w}`;
  $('#app').innerHTML = `
  <div class="row">${S.blocks.map((b, i) => `<button class="pill ${i == cur.b ? 'on' : ''}" data-a="selB" data-i="${i}">${esc(b.name)}</button>`).join('')}
    <button class="pill add" data-a="addBlock">+ Blok</button></div>
  <div class="bar">${inp(bp + '.name', 'Název bloku', 'text', 'title')}
    <button class="pill" data-a="delBlock">Smazat blok</button></div>
  ${inp(bp + '.goal', 'Cíl bloku (volitelné)')}
  <h2>Týdny</h2>
  <div class="row">${B().weeks.map((w, i) => `<button class="pill ${i == cur.w ? 'on' : ''} ${w.days.length && w.days.every(d => d.done || d.failed) ? 'ok' + (w.days.some(d => d.failed) ? ' fail' : '') : ''}" data-a="selW" data-i="${i}">${esc(w.name)}<small> ${rng(w)}</small></button>`).join('')}
    <button class="pill add" data-a="addWeek">+ Týden</button></div>
  ${W() ? `<div class="bar">${inp(wp + '.name', 'Název týdne', 'text', 'title')}
    <button class="pill" data-a="dupWeek">Kopírovat</button><button class="pill" data-a="delWeek">Smazat</button><button class="pill" data-a="icuWeek" title="Odeslat trenažéry tohoto týdne do intervals.icu">→ intervals.icu</button></div>
  <h2>Dny</h2><div id="cal" class="cal"></div>
  <button class="pill add" data-a="addDay">+ Den</button>` : ''}`;
}

/* ---------- kalendář ---------- */
const DOW = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fi = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dow = d => (d.getDay() + 6) % 7, add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fd = d => `${d.getDate()}. ${d.getMonth() + 1}.`, TODAY = fi(new Date());
let open = null;
const dates = w => w.days.map(d => d.date).filter(Boolean).sort();
const rng = w => { const t = dates(w); return t.length ? `${fd(pd(t[0]))}–${fd(pd(t[t.length - 1]))}` : ''; };
const sum = d => d.type === 'rest' ? (d.text || 'Odpočinek') : d.type === 'gym'
  ? `${(d.exercises || []).length} cviků · ${(d.exercises || []).reduce((n, e) => n + (+exOf(e).sets || 0), 0)} sérií${(() => { const m = (d.exercises || []).reduce((n, e) => n + (exOf(e).mode === 'time' ? +exOf(e).min || 0 : 0), 0); return m ? ' · ' + m + ' min' : ''; })()}`
  : `${d.duration || '?'} min${d.target ? ' · ' + d.target : ''}`;
const itemHTML = ({ d, i }) => `<div class="it ${d.type || 'gym'} ${d.done ? 'done' : ''} ${d.failed ? 'failed' : ''}"><button class="ib" data-a="openDay" data-i="${i}"><span class="nm">${esc(d.name || 'Den')}</span><span class="sm">${sum(d)}</span></button><label class="chk bad" aria-label="Nezvládnuto"><input type="checkbox" data-p="blocks.${cur.b}.weeks.${cur.w}.days.${i}.failed" data-t="check" ${d.failed ? 'checked' : ''}><span></span></label><label class="chk" aria-label="Splněno"><input type="checkbox" data-p="blocks.${cur.b}.weeks.${cur.w}.days.${i}.done" data-t="check" ${d.done ? 'checked' : ''}><span></span></label></div>`;
function renderCal() {
  const el = $('#cal'); if (!el || !W()) return;
  const all = W().days.map((d, i) => ({ d, i })), dated = all.filter(x => x.d.date), und = all.filter(x => !x.d.date);
  let h = '';
  if (dated.length) {
    const t = dates(W()), a = pd(t[0]), z = pd(t[t.length - 1]), mon = add(a, -dow(a)), n = Math.floor((z - mon) / 864e5 / 7 + 1) * 7;
    for (let k = 0; k < n; k++) {
      const dt = add(mon, k), s = fi(dt), it = dated.filter(x => x.d.date === s);
      h += `<div class="cell ${it.length ? '' : 'empty'} ${s === TODAY ? 'today' : ''}"><div class="dt"><b>${String(dt.getDate()).padStart(2, '0')}-${String(dt.getMonth() + 1).padStart(2, '0')}</b><span>${DOW[k % 7]}</span></div>
        <div class="its">${it.map(itemHTML).join('')}</div><button class="addh" data-a="addDayOn" data-date="${s}" aria-label="Přidat den">+</button></div>`;
    }
  }
  if (und.length) h += `<div class="cell nodate"><div class="dt"><span>Bez data</span></div><div class="its">${und.map(itemHTML).join('')}</div></div>`;
  el.innerHTML = h || '<p class="mut">Zatím žádné dny. Přidej první.</p>';
}
function renderDay() {
  const dlg = $('#day');
  if (open == null || !W() || !D(open)) { open = null; if (dlg.open) dlg.close(); return; }
  $('#dayBody').innerHTML = dayHTML(D(open), open);
}
let view = 'plan', chartSel = '';
const tabs = () => `<div class="row tabs">${[['plan', 'Plán'], ['w', 'Váhy']].map(([v, l]) => `<button class="pill ${view === v ? 'on' : ''}" data-a="view" data-v="${v}">${l}</button>`).join('')}</div>`;
function render() {
  if (view === 'w') { $('#app').innerHTML = tabs() + weightsHTML(); renderChart(); return; }
  renderApp(); $('#app').insertAdjacentHTML('afterbegin', tabs()); renderCal(); renderDay();
}

/* ---------- katalog cviků (karta Váhy) ---------- */
const exOf = e => S.exercises.find(c => c.id === e.ex) || { id: '', name: '?', sets: '', reps: '', kg: '' };
const fdy = s => { const d = pd(s); return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`; };
function migrate() {
  S.exercises ||= [];
  S.blocks.forEach(b => b.weeks.forEach(w => w.days.forEach(d => (d.exercises || []).forEach(e => {
    if (e.ex) return;
    const n = (e.name || 'Cvik').trim();
    let c = S.exercises.find(x => x.name.trim().toLowerCase() === n.toLowerCase());
    if (!c) S.exercises.push(c = { id: uid(), name: n, sets: +e.sets || 3, reps: String(e.reps || ''), kg: e.plan === '' || e.plan == null ? '' : +e.plan, history: [] });
    const real = e.real, plan = e.plan;
    e.ex = c.id; delete e.name; delete e.sets; delete e.reps; delete e.plan;
    if (real !== '' && real != null) { e.plan = plan === '' || plan == null ? '–' : +plan; c.history.push({ date: d.date || TODAY, kg: +real, day: d.id }); c.kg = +real; }
  }))));
}
function freeze(day) { (day.exercises || []).forEach(e => { if (e.plan == null) { const c = exOf(e), pv = c.mode === 'time' ? c.min : c.kg; e.plan = pv === '' || pv == null ? '–' : pv; } }); save(); }
function onReal(day, j, val) {
  const e = day.exercises[j], c = exOf(e);
  if (c.mode === 'time') {
    e.real = val === '' ? '' : +val;
    if (e.real === '') delete e.plan; else if (e.plan == null) e.plan = c.min === '' || c.min == null ? '–' : c.min;
    save(); return;
  }
  const v = val === '' ? '' : +val, h = c.history ||= [];
  const old = e.real;
  c.history = h.filter(x => x.day !== day.id);
  if (v === '') { if (e.plan != null && old !== '' && c.kg === +old && e.plan !== '–') c.kg = e.plan; delete e.plan; e.real = ''; save(); return; }
  if (e.plan == null) e.plan = c.kg === '' ? '–' : c.kg;
  const dt = day.date || TODAY, last = c.history.reduce((m, x) => x.date > m ? x.date : m, '');
  c.history.push({ date: dt, kg: v, day: day.id });
  if (dt >= last) c.kg = v;
  e.real = v; save();
}
const weightsHTML = () => `<div class="card"><h3 class="ct">Cviky a plánované váhy</h3>
  <div class="xr h w"><span>Cvik</span><span>Série</span><span>Opak.</span><span>Plán kg</span><span></span><span></span></div>
  ${S.exercises.map((c, k) => { const P = `exercises.${k}`; const T = c.mode === 'time'; return `<div class="xr w ${T ? 't' : ''}">${inp(P + '.name', 'Cvik')}${T ? `<div class="tm">${inp(P + '.min', 'min', 'number')}<span>min</span></div>` : `${inp(P + '.sets', '', 'number')}${inp(P + '.reps')}${inp(P + '.kg', '', 'kg')}`}<button class="mini mode ${T ? 'on' : ''}" data-a="toggleMode" data-k="${k}" title="Cvik na čas (minuty)">⏱</button><button class="x" data-a="delCat" data-k="${k}">✕</button></div>`; }).join('')}
  <div class="acts"><button class="pill add" data-a="addCat">+ Cvik</button></div></div>
  <div class="card"><div class="bar"><h3 class="ct">Vývoj vah</h3><select id="chartSel"><option value="">Všechny cviky</option>${S.exercises.filter(c => c.mode !== 'time').map(c => `<option value="${esc(c.id)}" ${c.id === chartSel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
  <div id="chart"></div><div id="hist" class="hist"></div></div>`;
const COL = ['#0a84ff', '#ff9f0a', '#32d74b', '#bf5af2', '#ff453a', '#64d2ff', '#ffd60a', '#ff6482'];
function renderChart() {
  const el = $('#chart'); if (!el) return;
  const ex = S.exercises.filter(c => c.mode !== 'time' && (!chartSel || c.id === chartSel) && (c.history || []).length);
  if (!ex.length) { el.innerHTML = '<p class="mut">Zatím žádné zapsané váhy. Vyplň „Skut. kg“ u cviku v tréninku.</p>'; $('#hist').innerHTML = ''; return; }
  const all = ex.flatMap(c => c.history.map(h => ({ t: pd(h.date).getTime(), kg: h.kg })));
  let t0 = Math.min(...all.map(p => p.t)), t1 = Math.max(...all.map(p => p.t)); if (t0 === t1) { t0 -= 3 * 864e5; t1 += 3 * 864e5; }
  let k0 = Math.min(...all.map(p => p.kg)), k1 = Math.max(...all.map(p => p.kg)); const pad = Math.max(2.5, (k1 - k0) * .15);
  k0 = Math.floor((k0 - pad) / 2.5) * 2.5; k1 = Math.ceil((k1 + pad) / 2.5) * 2.5;
  const Wd = 600, Ht = 240, L = 42, R = 14, T = 12, B = 28, x = t => L + (t - t0) / (t1 - t0) * (Wd - L - R), y = k => Ht - B - (k - k0) / (k1 - k0) * (Ht - T - B);
  let s = `<svg viewBox="0 0 ${Wd} ${Ht}" class="chart" role="img" aria-label="Vývoj vah">`;
  for (let i = 0; i <= 4; i++) { const k = k0 + (k1 - k0) * i / 4; s += `<line x1="${L}" x2="${Wd - R}" y1="${y(k)}" y2="${y(k)}" class="gl"/><text x="${L - 6}" y="${y(k) + 4}" class="ax" text-anchor="end">${+k.toFixed(1)}</text>`; }
  for (let i = 0; i <= 3; i++) { const t = t0 + (t1 - t0) * i / 3; s += `<text x="${x(t)}" y="${Ht - 8}" class="ax" text-anchor="${i == 0 ? 'start' : i == 3 ? 'end' : 'middle'}">${fd(new Date(t))}</text>`; }
  ex.forEach(c => {
    const col = COL[S.exercises.indexOf(c) % COL.length], h = [...c.history].sort((a, b) => a.date.localeCompare(b.date));
    s += `<polyline fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" points="${h.map(p => x(pd(p.date).getTime()) + ',' + y(p.kg)).join(' ')}"/>`
      + h.map(p => `<circle cx="${x(pd(p.date).getTime())}" cy="${y(p.kg)}" r="4" fill="${col}"><title>${esc(c.name)}: ${p.kg} kg (${fdy(p.date)})</title></circle>`).join('');
  });
  el.innerHTML = s + '</svg>' + (chartSel ? '' : `<div class="leg">${ex.map(c => `<span><i style="background:${COL[S.exercises.indexOf(c) % COL.length]}"></i>${esc(c.name)}</span>`).join('')}</div>`);
  $('#hist').innerHTML = ex.flatMap(c => c.history.map(h => ({ c, ...h }))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30)
    .map(r => `<div class="li"><span>${fdy(r.date)}${chartSel ? '' : ' · ' + esc(r.c.name)}</span><b>${r.kg} kg</b></div>`).join('');
}

const fld = (p, l, t, c = '') => `<label class="f"><small>${l}</small>${inp(p, '', t, c)}</label>`;
function dayHTML(d, i) {
  const P = `blocks.${cur.b}.weeks.${cur.w}.days.${i}`, gym = d.type === 'gym', rest = d.type === 'rest', s = d.strava, icuBtn = d.type === 'bike' ? `<button class="pill" data-a="icuDay" data-i="${i}">${d.icuId ? (d.icuSig === icuSig(d) ? '✓ V intervals.icu' : 'Aktualizovat v intervals.icu') : 'Odeslat do intervals.icu'}</button>` : '';
  const body = gym ? `<div class="xr h"><span>Cvik</span><span>S×O</span><span>Plán</span><span>Skut.</span><span></span></div>${(d.exercises || []).map((e, j) => { const c = exOf(e), T = c.mode === 'time', pk = e.plan != null ? e.plan : (T ? c.min : c.kg); return `<div class="xr" data-j="${j}"><span class="xn"><span class="dh" aria-label="Přesunout cvik" title="Přetáhni pro změnu pořadí">⠿</span>${esc(c.name)}${T ? '' : `<button class="lnk" data-a="hist" data-ex="${esc(c.id)}">historie</button>`}</span>${T ? `<span class="xs xt">${pk === '' || pk == null ? '–' : esc(pk) + ' min'}</span>` : `<span class="xs">${esc(c.sets)}×${esc(c.reps)}</span><span class="xp">${pk === '' ? '–' : esc(pk)}</span>`}${inp(`${P}.exercises.${j}.real`, T ? 'min' : 'kg', 'number', 'real')}<button class="x" data-a="delEx" data-i="${i}" data-j="${j}">✕</button></div>`; }).join('')}
    <button class="pill add" data-a="addEx" data-i="${i}">+ Cvik</button>`
    : rest ? `<textarea data-p="${P}.text" data-t="text" placeholder="Poznámka (spánek, strečink, …)">${esc(d.text)}</textarea>`
    : `<textarea data-p="${P}.text" data-t="text" placeholder="Popis tréninku">${esc(d.text)}</textarea>
    <div class="meta">${inp(P + '.duration', 'Délka (min)', 'number')}${inp(P + '.target', 'Cíl (W / % FTP)')}</div>
    <label class="f"><small>Intervals.icu workout text</small><textarea class="mono" data-p="${P}.icu" data-t="text" placeholder="Warmup&#10;- 10m 55%&#10;&#10;4x&#10;- 5m 95%&#10;- 4m 50%">${esc(d.icu)}</textarea></label>
    <div class="acts"><button class="pill" data-a="copy" data-i="${i}">Kopírovat pro intervals.icu</button></div>`;
  return `<article class="card ${d.type || 'gym'} ${d.done ? 'done' : ''} ${d.failed ? 'failed' : ''}"><header>
    <label class="chk"><input type="checkbox" data-p="${P}.done" data-t="check" ${d.done ? 'checked' : ''}><span></span></label>
    <label class="chk bad" aria-label="Nezvládnuto"><input type="checkbox" data-p="${P}.failed" data-t="check" ${d.failed ? 'checked' : ''}><span></span></label>
    ${inp(P + '.name', 'Název dne', 'text', 'title')}
    <select data-p="${P}.type" data-t="select"><option value="gym" ${gym ? 'selected' : ''}>Posilovna</option><option value="bike" ${d.type === 'bike' ? 'selected' : ''}>Trenažér</option><option value="rest" ${rest ? 'selected' : ''}>Rest day</option></select>
    </header>
    <div class="meta">${fld(P + '.date', 'Datum', 'date')}</div>
    ${body}
    ${s ? `<div class="strava"><b>${esc(s.name)}</b> (${esc(s.type)})<br>${(s.distance / 1000).toFixed(1)} km · ${Math.round(s.moving_time / 60)} min${s.average_watts ? ' · ' + Math.round(s.average_watts) + ' W' : ''}${s.average_heartrate ? ' · ' + Math.round(s.average_heartrate) + ' bpm' : ''}</div>` : ''}
    <div class="acts"><button class="pill" data-a="strava" data-i="${i}">${s ? 'Změnit aktivitu' : 'Přiřadit ze Stravy'}</button>
      ${s ? `<button class="pill" data-a="unlink" data-i="${i}">Odebrat</button>` : ''}${icuBtn}</div>
    ${d.analysis ? `<div class="ai"><b>Hodnocení trenéra</b><br>${esc(d.analysis)}</div>` : ''}</article>`;
}

/* ---------- události ---------- */
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'chartSel') { chartSel = el.value; renderChart(); return; }
  const p = el.dataset.p; if (!p) return;
  const t = el.dataset.t, m = p.match(/^(.*days\.\d+)\.exercises\.(\d+)\.real$/);
  if (m) { onReal(get(m[1]), +m[2], el.value); renderCal(); return; }
  set(p, t === 'check' ? el.checked : t === 'kg' ? parseKg(el.value) : t === 'number' ? (el.value === '' ? '' : +el.value) : el.value);
  if (t === 'check' && el.checked) {
    const m2 = p.match(/^(.*)\.(done|failed)$/);
    if (m2) { set(m2[1] + '.' + (m2[2] === 'done' ? 'failed' : 'done'), false); freeze(get(m2[1])); }
  }
  if (el.closest('#day')) {
    if (t === 'check') render(); else { renderCal(); if (t === 'select' || /\.date$/.test(p)) renderDay(); }
    const ib = $('#day [data-a="icuDay"]');
    if (ib && open != null && D(open)) { const d = D(open); ib.textContent = d.icuId ? (d.icuSig === icuSig(d) ? '✓ V intervals.icu' : 'Aktualizovat v intervals.icu') : 'Odeslat do intervals.icu'; }
  }
  else if (t === 'check' || t === 'select' || /\.name$/.test(p) && p.split('.').length <= 5) render();
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, i = +b.dataset.i, j = +b.dataset.j;
  const A = {
    close: () => $('#dlg').close(),
    icuDay: () => { icuRun([i]); return 'skip'; },
    icuWeek: () => { icuRun(W().days.map((d, k) => k).filter(k => D(k).type === 'bike' && D(k).date && (D(k).icu || '').trim())); return 'skip'; },
    syncNow: () => { tick(true); return 'skip'; },
    view: () => { view = b.dataset.v; render(); return 'skip'; },
    toggleMode: () => { const c = S.exercises[+b.dataset.k]; c.mode = c.mode === 'time' ? 'reps' : 'time'; if (c.mode === 'time' && !c.min) c.min = 5; },
    addCat: () => { S.exercises.push({ id: uid(), name: 'Nový cvik', sets: 3, reps: '8', kg: '', history: [] }); },
    delCat: () => { const c = S.exercises[+b.dataset.k], used = S.blocks.some(x => x.weeks.some(w => w.days.some(d => (d.exercises || []).some(e => e.ex === c.id)))); if (used) { toast('Cvik je použitý v plánu'); return 'skip'; } if (confirm('Smazat cvik včetně historie?')) S.exercises.splice(+b.dataset.k, 1); },
    openDay: () => { open = i; renderDay(); $('#day').showModal(); return 'skip'; },
    closeDay: () => { open = null; $('#day').close(); return 'skip'; },
    addDayOn: () => { W().days.push({ id: uid(), name: 'Nový den', type: 'gym', date: b.dataset.date, done: false, exercises: [] }); open = W().days.length - 1; save(); renderCal(); renderDay(); $('#day').showModal(); return 'skip'; },
    copy: () => { navigator.clipboard.writeText(D(i).icu || '').then(() => toast('Zkopírováno')); return 'skip'; },
    importJson: () => { try { const j = JSON.parse($('#imp').value); if (!Array.isArray(j.blocks)) throw 'chybí blocks'; S = j; migrate(); save(); $('#dlg').close(); toast('Plán importován'); } catch (e) { toast('JSON: ' + e); return 'skip'; } },
    selB: () => { cur = { b: i, w: 0 }; render(); },
    selW: () => { cur.w = i; render(); },
    addBlock: () => { S.blocks.push({ id: uid(), name: 'Nový blok', goal: '', weeks: [{ id: uid(), name: 'Týden 1', note: '', days: [] }] }); cur = { b: S.blocks.length - 1, w: 0 }; },
    delBlock: () => { if (confirm('Smazat celý blok?')) { S.blocks.splice(cur.b, 1); cur = { b: 0, w: 0 }; } },
    addWeek: () => { B().weeks.push({ id: uid(), name: 'Týden ' + (B().weeks.length + 1), note: '', days: [] }); cur.w = B().weeks.length - 1; },
    dupWeek: () => { const c = JSON.parse(JSON.stringify(W())); c.id = uid(); c.name = /\d+\s*$/.test(c.name) ? c.name.replace(/(\d+)(\s*)$/, (m, n, sp) => (+n + 1) + sp) : c.name + ' (další)';
      c.days.forEach(d => { d.id = uid(); d.done = false; d.failed = false; if (d.date) d.date = fi(add(pd(d.date), 7)); delete d.strava; delete d.analysis; delete d.icuId; delete d.icuSig; (d.exercises || []).forEach(x => { x.real = ''; delete x.plan; }); });
      B().weeks.splice(cur.w + 1, 0, c); cur.w++; },
    delWeek: () => { if (confirm('Smazat týden?')) { B().weeks.splice(cur.w, 1); cur.w = 0; } },
    addDay: () => { const l = dates(W()).pop(); W().days.push({ id: uid(), name: 'Nový den', type: 'gym', date: l ? fi(add(pd(l), 1)) : '', done: false, exercises: [] }); },
    delDay: () => { if (open != null && confirm('Smazat den?')) { W().days.splice(open, 1); open = null; $('#day').close(); } },
    addEx: () => { modal('<h3>Přidat cvik</h3>' + S.exercises.map(c => `<button class="li" data-a="addExPick" data-d="${i}" data-ex="${esc(c.id)}"><span>${esc(c.name)}</span><span>${c.mode === 'time' ? (c.min || '–') + ' min' : esc(c.sets) + '×' + esc(c.reps) + ' · ' + (typeof c.kg === 'number' ? c.kg + ' kg' : (c.kg || '–'))}</span></button>`).join('') + `<button class="li" data-a="addExNew" data-d="${i}"><span>+ Nový cvik…</span></button>`); return 'skip'; },
    addExPick: () => { (D(+b.dataset.d).exercises ||= []).push({ ex: b.dataset.ex, real: '' }); $('#dlg').close(); },
    addExNew: () => { const n = prompt('Název cviku'); if (!n) return 'skip'; const c = { id: uid(), name: n.trim(), sets: 3, reps: '8', kg: '', history: [] }; S.exercises.push(c); (D(+b.dataset.d).exercises ||= []).push({ ex: c.id, real: '' }); $('#dlg').close(); },
    delEx: () => D(i).exercises.splice(j, 1),
    unlink: () => { delete D(i).strava; },
    hist: () => { history_(b.dataset.ex); return 'skip'; },
    strava: () => { pickStrava(i); return 'skip'; },
    settings: () => { settings(); return 'skip'; },
    ghSave: () => { ghSave(); return 'skip'; },
    pick: () => { D(+b.dataset.d).strava = JSON.parse(decodeURIComponent(b.dataset.act)); D(+b.dataset.d).done = true; D(+b.dataset.d).failed = false; $('#dlg').close(); },
    reload: () => { if (confirm('Přepsat lokální změny souborem data/plan.json?')) { ['tr_plan', 'tr_sha', 'tr_dirty'].forEach(k => localStorage.removeItem(k)); location.reload(); return 'skip'; } return 'skip'; },
    export: () => { const u = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' })); Object.assign(document.createElement('a'), { href: u, download: 'plan.json' }).click(); return 'skip'; },
    connect: () => { saveCfg(); const c = cfg(); location.href = `https://www.strava.com/oauth/authorize?client_id=${c.cid}&response_type=code&scope=activity:read_all&redirect_uri=${encodeURIComponent(location.origin + location.pathname)}`; return 'skip'; },
    saveCfg: () => { saveCfg(); $('#dlg').close(); toast('Nastavení uloženo'); return 'skip'; }
  };
  if (A[a]?.() !== 'skip') { save(); render(); }
});

/* ---------- historie vah ---------- */
function history_(id) {
  const c = S.exercises.find(x => x.id === id); if (!c) return;
  const h = [...(c.history || [])].sort((a, b) => a.date.localeCompare(b.date));
  modal(`<h3>${esc(c.name)}</h3>` + (h.length ? h.map((r, k) => { const dl = k ? +(r.kg - h[k - 1].kg).toFixed(2) : 0;
    return `<div class="li"><span>${fdy(r.date)}</span><span><b>${r.kg} kg</b> ${dl ? `<span class="${dl > 0 ? 'up' : 'down'}">${dl > 0 ? '+' : ''}${dl}</span>` : ''}</span></div>`; }).join('') : '<p>Zatím žádné zapsané váhy.</p>'));
}

/* ---------- Strava ---------- */
async function post(path, body) {
  const r = await fetch(cfg().proxy + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw await r.text(); return r.json();
}
async function token() {
  let c = cfg(); if (!c.proxy || !c.st) throw 'Nastav proxy a připoj Stravu v ⚙';
  if (c.st.expires_at * 1000 < Date.now() + 60000) { setCfg({ st: await post('/refresh', { refresh_token: c.st.refresh_token }) }); c = cfg(); }
  return c.st.access_token;
}
async function pickStrava(di) {
  try {
    const day = D(di), H = { headers: { Authorization: 'Bearer ' + await token() } }, base = cfg().proxy.trim().replace(/\/+$/, '') + '/api/athlete/activities';
    const q = u => fetch(base + u, H).then(async r => { if (!r.ok) throw await r.text(); return r.json(); });
    const t = day.date ? pd(day.date) : null;
    const [rec, win] = await Promise.all([q('?per_page=20'), t ? q(`?per_page=30&after=${Math.floor(add(t, -1) / 1000)}&before=${Math.floor(add(t, 2) / 1000)}`) : []]);
    const BIKE = /Ride|Velo|Bike/i, GYM = /Weight|Workout|Crossfit|Strength/i;
    const sc = a => day.date && (a.start_date_local || a.start_date || '').slice(0, 10) === day.date ? 2 + ((day.type === 'gym' ? GYM : BIKE).test(a.sport_type || a.type || '') ? 1 : 0) : 0;
    const list = [...new Map([...win, ...rec].map(a => [a.id, a])).values()].sort((x, y) => sc(y) - sc(x) || new Date(y.start_date) - new Date(x.start_date)).slice(0, 25);
    modal(`<h3>Přiřadit aktivitu</h3>${day.date ? `<p class="mut">Trénink: ${fdy(day.date)}</p>` : ''}` + list.map((a, k) => `<button class="li ${k === 0 && sc(a) ? 'sug' : ''}" data-a="pick" data-d="${di}" data-act="${encodeURIComponent(JSON.stringify({ id: a.id, name: a.name, type: a.sport_type || a.type, distance: a.distance, moving_time: a.moving_time, average_watts: a.average_watts, average_heartrate: a.average_heartrate, total_elevation_gain: a.total_elevation_gain, start_date: a.start_date }))}">
      <span>${k === 0 && sc(a) ? '<small class="tag">Návrh</small>' : ''}<b>${esc(a.name)}</b><br><small>${new Date(a.start_date).toLocaleDateString('cs')} · ${esc(a.sport_type || a.type)}</small></span>
      <span>${Math.round(a.moving_time / 60)} min${a.average_watts ? ' · ' + Math.round(a.average_watts) + ' W' : ''}</span></button>`).join(''));
  } catch (e) { toast('Strava: ' + e); }
}

/* ---------- intervals.icu ---------- */
const icuSig = d => [d.name, d.date, d.icu].join('|');
async function icu(method, path, body) {
  const c = cfg(); if (!c.icuKey) throw new Error('Vlož API klíč intervals.icu v ⚙');
  const base = c.proxy ? c.proxy.trim().replace(/\/+$/, '') + '/icu' : 'https://intervals.icu';
  const r = await fetch(`${base}/api/v1/athlete/${c.icuId || '0'}${path}`, { method, headers: { Authorization: 'Basic ' + btoa('API_KEY:' + c.icuKey), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) { const t = await r.text(); throw new Error(t === 'Not found' ? 'Worker nemá cestu /icu, nahraj do něj novou verzi z README' : `intervals.icu ${r.status}: ${t.slice(0, 120)}`); }
  return r.status === 204 ? null : r.json();
}
async function icuSend(d) {
  if (!d.date) throw new Error('Den nemá datum');
  if (!(d.icu || '').trim()) throw new Error('Chybí text tréninku pro intervals.icu');
  const body = { category: 'WORKOUT', start_date_local: d.date + 'T00:00:00', type: 'Ride', name: d.name || 'Trénink', description: d.icu };
  let ev = null;
  if (d.icuId) { try { ev = await icu('PUT', '/events/' + d.icuId, body); } catch (e) { if (!/ 404/.test(e.message)) throw e; } }
  if (!ev) ev = await icu('POST', '/events', body);
  d.icuId = ev.id; d.icuSig = icuSig(d); save();
}
async function icuRun(idx) {
  if (!idx.length) return toast('Žádný trenažér s datem a textem pro intervals.icu');
  toast('Odesílám do intervals.icu…'); let ok = 0, err = '';
  for (const k of idx) { try { await icuSend(W().days[k]); ok++; } catch (e) { err = e.message; } }
  render(); toast(err ? `intervals.icu: ${err}${ok ? ` (odesláno ${ok})` : ''}` : `Odesláno do intervals.icu: ${ok}`);
}

/* ---------- GitHub + nastavení ---------- */
async function ghSave() {
  const c = cfg(); if (!c.repo || !c.gh) return toast('Nastav repo a GitHub token v ⚙');
  const u = `https://api.github.com/repos/${c.repo}/contents/data/plan.json`, h = { Authorization: 'Bearer ' + c.gh, Accept: 'application/vnd.github+json' };
  S.rev = Date.now(); save();
  const g = await fetch(u, { headers: h }).then(r => r.json());
  const r = await fetch(u, { method: 'PUT', headers: h, body: JSON.stringify({ message: 'Aktualizace plánu', sha: g.sha, content: btoa(unescape(encodeURIComponent(JSON.stringify(S, null, 2)))) }) });
  if (r.ok) localStorage.setItem('tr_dirty', '');
  toast(r.ok ? 'Uloženo do GitHubu' : 'Chyba GitHubu ' + r.status);
}
const FIELDS = [['icuKey', 'intervals.icu API klíč'], ['icuId', 'intervals.icu Athlete ID (např. i12345; prázdné = 0)'], ['proxy', 'URL Strava proxy (Cloudflare Worker)'], ['cid', 'Strava Client ID'], ['repo', 'GitHub repo (uživatel/repo)'], ['gh', 'GitHub token (Contents: write)']];
function settings() {
  const c = cfg();
  modal(`<h3>Nastavení</h3><small>Klíče zůstávají jen v tomto prohlížeči. · Verze ${APP_V}</small>` +
    FIELDS.map(([k, l]) => `<label>${l}</label><input id="f_${k}" type="${k === 'icuKey' || k === 'gh' ? 'password' : 'text'}" value="${esc(c[k])}">`).join('') +
    `<label><input type="checkbox" id="f_auto" style="width:auto;vertical-align:middle" ${c.auto === false ? '' : 'checked'}> Automatická synchronizace s GitHubem (každých 5 s)</label><label>Vložit JSON plánu (od Clauda)</label><textarea id="imp" placeholder="{ ... }"></textarea><div class="acts"><button class="pill" data-a="importJson">Importovat</button><button class="pill on" data-a="saveCfg">Uložit</button><button class="pill" data-a="connect">Připojit Stravu</button>
    <button class="pill" data-a="export">Export JSON</button><button class="pill" data-a="reload">Obnovit z plan.json</button></div>`);
}
function saveCfg() { const o = {}; FIELDS.forEach(([k]) => { const el = $('#f_' + k); if (el) o[k] = el.value.trim(); }); if ($('#f_auto')) o.auto = $('#f_auto').checked; setCfg(o); }

/* ---------- automatická synchronizace s GitHubem (každých 5 s) ---------- */
const status = m => { const el = $('#sync'); if (el) el.textContent = m; };
const b64 = s => btoa(Array.from(new TextEncoder().encode(s), b => String.fromCharCode(b)).join(''));
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
const gh = () => { const c = cfg(); return c.repo && c.gh ? { u: `https://api.github.com/repos/${c.repo}/contents/data/plan.json`, h: { Authorization: 'Bearer ' + c.gh, Accept: 'application/vnd.github+json' } } : null; };
const editing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
let etag = '', busy = false;
function persist(sha) { localStorage.setItem(LS, JSON.stringify(S)); if (sha) localStorage.setItem('tr_sha', sha); etag = ''; }
function merge(R, L) { // plán a struktura z repa, zápisy (skutečné kg, splněno, historie) z tohoto zařízení
  R.exercises ||= []; L.exercises ||= [];
  const ld = new Map(), rd = new Set(), rw = new Map();
  L.blocks.forEach(b => b.weeks.forEach(w => w.days.forEach(d => ld.set(d.id, d))));
  R.blocks.forEach(b => b.weeks.forEach(w => { rw.set(w.id, w); w.days.forEach(d => {
    rd.add(d.id); const l = ld.get(d.id); if (!l) return;
    if (l.done) d.done = true; if (l.failed) d.failed = true;
    ['strava', 'analysis'].forEach(k => { if (l[k] && !d[k]) d[k] = l[k]; });
    (d.exercises || []).forEach(e => { const x = (l.exercises || []).find(y => y.ex === e.ex);
      if (x && x.real !== '' && x.real != null && (e.real === '' || e.real == null)) { e.real = x.real; if (x.plan != null) e.plan = x.plan; } });
  }); }));
  L.blocks.forEach(b => b.weeks.forEach(w => w.days.forEach(d => { if (!rd.has(d.id) && rw.has(w.id)) rw.get(w.id).days.push(d); })));
  L.exercises.forEach(c => {
    const r = R.exercises.find(x => x.id === c.id); if (!r) { R.exercises.push(c); return; }
    const have = new Set((r.history || []).map(h => h.day + '|' + h.date)); let added = false;
    (c.history || []).forEach(h => { if (!have.has(h.day + '|' + h.date)) { (r.history ||= []).push(h); added = true; } });
    if (added) r.kg = r.history.reduce((m, h) => h.date >= m.date ? h : m).kg;
  });
  R.rev = Date.now(); return R;
}
async function pull(g) {
  const r = await fetch(g.u, { headers: { ...g.h, ...(etag ? { 'If-None-Match': etag } : {}) }, cache: 'no-store' });
  if (r.status === 304) return status('Sync ✓');
  if (!r.ok) throw new Error('GitHub ' + r.status);
  const j = await r.json();
  if (j.sha === localStorage.getItem('tr_sha')) { etag = r.headers.get('ETag') || ''; return status('Sync ✓'); }
  if (editing()) return;
  S = JSON.parse(unb64(j.content)); migrate(); persist(j.sha); localStorage.setItem('tr_dirty', '');
  etag = r.headers.get('ETag') || ''; render(); status('Sync ✓'); toast('Načtena novější verze z repa');
}
async function conflict(g) {
  if (editing()) return;
  const r = await fetch(g.u, { headers: g.h, cache: 'no-store' }); if (!r.ok) throw new Error('GitHub ' + r.status);
  const j = await r.json();
  S = merge(JSON.parse(unb64(j.content)), S); migrate(); persist(j.sha); localStorage.setItem('tr_dirty', '1');
  render(); status('Sync ↻'); toast('Změny sloučeny s verzí z repa');
}
async function push(g) {
  const sha = localStorage.getItem('tr_sha'); if (!sha) return conflict(g);
  const v = ver; S.rev = Date.now(); localStorage.setItem(LS, JSON.stringify(S)); status('Sync ↑');
  const r = await fetch(g.u, { method: 'PUT', headers: { ...g.h, 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'Auto: aktualizace plánu', sha, content: b64(JSON.stringify(S, null, 2)) }) });
  if (r.status === 409 || r.status === 422) return conflict(g);
  if (!r.ok) throw new Error('GitHub ' + r.status);
  const j = await r.json(); localStorage.setItem('tr_sha', j.content.sha); etag = '';
  if (v === ver) localStorage.setItem('tr_dirty', ''); status('Sync ✓');
}
async function tick(force) {
  const g = gh();
  if (!g || (cfg().auto === false && !force)) return status('Sync vypnutý');
  if (busy || (document.hidden && !force)) return;
  busy = true;
  try { await (localStorage.getItem('tr_dirty') ? push(g) : pull(g)); } catch (e) { status('Sync ⚠'); console.warn(e); }
  busy = false;
}
setInterval(tick, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

/* ---------- řazení cviků tažením (myš i dotyk) ---------- */
let drag = null;
document.addEventListener('pointerdown', e => {
  const h = e.target.closest && e.target.closest('.dh'); if (!h || open == null) return;
  e.preventDefault();
  const row = h.closest('.xr');
  drag = { row, y0: e.clientY, rows: [...row.parentNode.querySelectorAll('.xr[data-j]')], pos: null };
  row.classList.add('drag'); try { h.setPointerCapture(e.pointerId); } catch {}
});
document.addEventListener('pointermove', e => {
  if (!drag) return;
  const { row, rows } = drag, others = rows.filter(o => o !== row);
  row.style.transform = `translateY(${e.clientY - drag.y0}px)`;
  rows.forEach(o => o.classList.remove('ins-b', 'ins-a'));
  const pos = others.filter(o => { const b = o.getBoundingClientRect(); return e.clientY > b.top + b.height / 2; }).length;
  drag.pos = pos;
  if (pos < others.length) others[pos].classList.add('ins-b'); else others[others.length - 1]?.classList.add('ins-a');
});
function endDrag() {
  if (!drag) return;
  const { row, rows, pos } = drag; drag = null;
  rows.forEach(o => o.classList.remove('ins-b', 'ins-a', 'drag')); row.style.transform = '';
  if (pos == null || open == null) return;
  const ord = rows.filter(o => o !== row).map(o => +o.dataset.j); ord.splice(pos, 0, +row.dataset.j);
  if (ord.some((v, k) => v !== k)) { const d = D(open); d.exercises = ord.map(k => d.exercises[k]); save(); renderDay(); renderCal(); }
}
document.addEventListener('pointerup', endDrag); document.addEventListener('pointercancel', endDrag);

/* ---------- potáhnutí stránky dolů = synchronizace ---------- */
let ptr = null;
const ptrReset = () => { const el = $('#ptr'); el.style.opacity = 0; el.style.transform = 'translate(-50%,-30px)'; };
document.addEventListener('touchstart', e => {
  ptr = (window.scrollY > 0 || e.touches.length !== 1 || e.target.closest('dialog, .dh, input, textarea, select')) ? null : { y: e.touches[0].clientY, d: 0 };
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!ptr) return;
  const d = e.touches[0].clientY - ptr.y;
  if (d < 0 || window.scrollY > 0) { ptr = null; ptrReset(); return; }
  ptr.d = d; const el = $('#ptr');
  el.textContent = d > 70 ? '↻ Pusť pro synchronizaci' : '↓ Táhni pro synchronizaci';
  el.style.opacity = Math.min(d / 50, 1); el.style.transform = `translate(-50%, ${Math.min(d, 100) / 2}px)`;
}, { passive: true });
document.addEventListener('touchend', async () => {
  if (!ptr) return;
  const go = ptr.d > 70; ptr = null; ptrReset(); if (!go) return;
  await tick(true);
  const s = $('#sync').textContent || '';
  toast(s.includes('⚠') ? 'Synchronizace selhala' : s.includes('vypnutý') ? 'Synchronizace je vypnutá (nastav token v ⚙)' : 'Synchronizováno');
});

['#day', '#dlg'].forEach(s => { const dl = $(s);
  dl.addEventListener('click', e => { if (e.target === dl) { if (document.activeElement) document.activeElement.blur(); dl.close(); } });
  dl.addEventListener('cancel', () => { if (document.activeElement) document.activeElement.blur(); });
});
$('#day').addEventListener('close', () => { open = null; render(); });
load();
