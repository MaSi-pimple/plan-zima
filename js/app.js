'use strict';
const $ = s => document.querySelector(s), LS = 'tr_plan', CK = 'tr_cfg';
let S, cur = { b: 0, w: 0 };
const uid = () => Math.random().toString(36).slice(2, 8);
const cfg = () => JSON.parse(localStorage.getItem(CK) || '{}');
const setCfg = o => localStorage.setItem(CK, JSON.stringify({ ...cfg(), ...o }));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const get = p => p.split('.').reduce((o, k) => o?.[k], S);
const save = () => { localStorage.setItem(LS, JSON.stringify(S)); localStorage.setItem('tr_dirty', '1'); };
const set = (p, v) => { const a = p.split('.'), k = a.pop(); a.reduce((o, k) => o[k], S)[k] = v; save(); };
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2600); };
const modal = h => { $('#dlgBody').innerHTML = h; $('#dlg').showModal(); };
const B = () => S.blocks[cur.b], W = () => B()?.weeks[cur.w], D = i => W().days[i];
const inp = (p, ph = '', t = 'text', c = '') =>
  `<input class="${c}" data-p="${p}" data-t="${t}" type="${t === 'check' ? 'text' : t}" ${t === 'number' ? 'inputmode="decimal" step="any"' : ''} placeholder="${ph}" value="${esc(get(p))}">`;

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
  render();
}

/* ---------- vykreslení ---------- */
function render() {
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
  <div class="row">${B().weeks.map((w, i) => `<button class="pill ${i == cur.w ? 'on' : ''}" data-a="selW" data-i="${i}">${esc(w.name)}</button>`).join('')}
    <button class="pill add" data-a="addWeek">+ Týden</button></div>
  ${W() ? `<div class="bar">${inp(wp + '.name', 'Název týdne', 'text', 'title')}
    <button class="pill" data-a="dupWeek">Kopírovat</button><button class="pill" data-a="delWeek">Smazat</button></div>
  <h2>Dny</h2>${W().days.map(dayHTML).join('')}
  <button class="pill add" data-a="addDay">+ Den</button>` : ''}`;
}

const fld = (p, l, t, c = '') => `<label class="f"><small>${l}</small>${inp(p, '', t, c)}</label>`;
function dayHTML(d, i) {
  const P = `blocks.${cur.b}.weeks.${cur.w}.days.${i}`, gym = d.type === 'gym', s = d.strava;
  const body = gym ? `${(d.exercises || []).map((e, j) => { const Q = `${P}.exercises.${j}`; return `<div class="exb">
      <div class="exn">${inp(Q + '.name', 'Název cviku', 'text', 'title')}<button class="x" data-a="delEx" data-i="${i}" data-j="${j}">✕</button></div>
      <div class="ex">${fld(Q + '.sets', 'Série', 'number')}${fld(Q + '.reps', 'Opak.', 'text')}${fld(Q + '.plan', 'Plán kg', 'number')}${fld(Q + '.real', 'Skut. kg', 'number', 'real')}</div>
      <button class="mini" data-a="hist" data-i="${i}" data-j="${j}">Historie vah</button></div>`; }).join('')}
    <button class="pill add" data-a="addEx" data-i="${i}">+ Cvik</button>`
    : `<textarea data-p="${P}.text" data-t="text" placeholder="Popis tréninku">${esc(d.text)}</textarea>
    <div class="meta">${inp(P + '.duration', 'Délka (min)', 'number')}${inp(P + '.target', 'Cíl (W / % FTP)')}</div>
    <label class="f"><small>Intervals.icu workout text</small><textarea class="mono" data-p="${P}.icu" data-t="text" placeholder="Warmup&#10;- 10m 55%&#10;&#10;4x&#10;- 5m 95%&#10;- 4m 50%">${esc(d.icu)}</textarea></label>
    <div class="acts"><button class="pill" data-a="copy" data-i="${i}">Kopírovat pro intervals.icu</button></div>`;
  return `<article class="card ${gym ? 'gym' : 'bike'} ${d.done ? 'done' : ''}"><header>
    <label class="chk"><input type="checkbox" data-p="${P}.done" data-t="check" ${d.done ? 'checked' : ''}><span></span></label>
    ${inp(P + '.name', 'Název dne', 'text', 'title')}
    <select data-p="${P}.type" data-t="select"><option value="gym" ${gym ? 'selected' : ''}>Posilovna</option><option value="bike" ${gym ? '' : 'selected'}>Trenažér</option></select>
    <button class="x" data-a="delDay" data-i="${i}">✕</button></header>
    <div class="meta">${inp(P + '.date', '', 'date')}</div>
    ${body}
    ${s ? `<div class="strava"><b>${esc(s.name)}</b> (${esc(s.type)})<br>${(s.distance / 1000).toFixed(1)} km · ${Math.round(s.moving_time / 60)} min${s.average_watts ? ' · ' + Math.round(s.average_watts) + ' W' : ''}${s.average_heartrate ? ' · ' + Math.round(s.average_heartrate) + ' bpm' : ''}</div>` : ''}
    <div class="acts"><button class="pill" data-a="strava" data-i="${i}">${s ? 'Změnit aktivitu' : 'Přiřadit ze Stravy'}</button>
      ${s ? `<button class="pill" data-a="unlink" data-i="${i}">Odebrat</button>` : ''}</div>
    ${d.analysis ? `<div class="ai"><b>Hodnocení trenéra</b><br>${esc(d.analysis)}</div>` : ''}</article>`;
}

/* ---------- události ---------- */
document.addEventListener('change', e => {
  const el = e.target, p = el.dataset.p; if (!p) return;
  const t = el.dataset.t;
  set(p, t === 'check' ? el.checked : t === 'number' ? (el.value === '' ? '' : +el.value) : el.value);
  if (t === 'check' || t === 'select' || /\.name$/.test(p) && p.split('.').length <= 5) render();
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, i = +b.dataset.i, j = +b.dataset.j;
  const A = {
    close: () => $('#dlg').close(),
    copy: () => { navigator.clipboard.writeText(D(i).icu || '').then(() => toast('Zkopírováno')); return 'skip'; },
    importJson: () => { try { const j = JSON.parse($('#imp').value); if (!Array.isArray(j.blocks)) throw 'chybí blocks'; S = j; save(); $('#dlg').close(); toast('Plán importován'); } catch (e) { toast('JSON: ' + e); return 'skip'; } },
    selB: () => { cur = { b: i, w: 0 }; render(); },
    selW: () => { cur.w = i; render(); },
    addBlock: () => { S.blocks.push({ id: uid(), name: 'Nový blok', goal: '', weeks: [{ id: uid(), name: 'Týden 1', note: '', days: [] }] }); cur = { b: S.blocks.length - 1, w: 0 }; },
    delBlock: () => { if (confirm('Smazat celý blok?')) { S.blocks.splice(cur.b, 1); cur = { b: 0, w: 0 }; } },
    addWeek: () => { B().weeks.push({ id: uid(), name: 'Týden ' + (B().weeks.length + 1), note: '', days: [] }); cur.w = B().weeks.length - 1; },
    dupWeek: () => { const c = JSON.parse(JSON.stringify(W())); c.id = uid(); c.name += ' (kopie)';
      c.days.forEach(d => { d.id = uid(); d.done = false; delete d.strava; delete d.analysis; (d.exercises || []).forEach(x => x.real = ''); });
      B().weeks.splice(cur.w + 1, 0, c); cur.w++; },
    delWeek: () => { if (confirm('Smazat týden?')) { B().weeks.splice(cur.w, 1); cur.w = 0; } },
    addDay: () => W().days.push({ id: uid(), name: 'Nový den', type: 'gym', date: '', done: false, exercises: [] }),
    delDay: () => { if (confirm('Smazat den?')) W().days.splice(i, 1); },
    addEx: () => (D(i).exercises ||= []).push({ name: '', sets: 3, reps: '8', plan: '', real: '' }),
    delEx: () => D(i).exercises.splice(j, 1),
    unlink: () => { delete D(i).strava; },
    hist: () => { history_(D(i).exercises[j].name); return 'skip'; },
    strava: () => { pickStrava(i); return 'skip'; },
    settings: () => { settings(); return 'skip'; },
    ghSave: () => { ghSave(); return 'skip'; },
    pick: () => { D(+b.dataset.d).strava = JSON.parse(decodeURIComponent(b.dataset.act)); D(+b.dataset.d).done = true; $('#dlg').close(); },
    reload: () => { if (confirm('Přepsat lokální změny souborem data/plan.json?')) { localStorage.removeItem(LS); location.reload(); return 'skip'; } return 'skip'; },
    export: () => { const u = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' })); Object.assign(document.createElement('a'), { href: u, download: 'plan.json' }).click(); return 'skip'; },
    connect: () => { saveCfg(); const c = cfg(); location.href = `https://www.strava.com/oauth/authorize?client_id=${c.cid}&response_type=code&scope=activity:read_all&redirect_uri=${encodeURIComponent(location.origin + location.pathname)}`; return 'skip'; },
    saveCfg: () => { saveCfg(); $('#dlg').close(); toast('Nastavení uloženo'); return 'skip'; }
  };
  if (A[a]?.() !== 'skip') { save(); render(); }
});

/* ---------- historie vah ---------- */
function history_(name) {
  const rows = [];
  S.blocks.forEach(b => b.weeks.forEach(w => w.days.forEach(d => (d.exercises || []).forEach(e => {
    if (e.name.trim().toLowerCase() === name.trim().toLowerCase() && e.real !== '') rows.push({ lbl: `${b.name} · ${w.name}`, date: d.date, real: e.real, plan: e.plan, sets: e.sets, reps: e.reps });
  }))));
  modal(`<h3>${esc(name)}</h3>` + (rows.length ? rows.map((r, k) => {
    const dl = k ? r.real - rows[k - 1].real : 0;
    return `<div class="li"><span>${esc(r.lbl)}<br><small>${esc(r.date || '')} ${r.sets}×${esc(r.reps)}</small></span><span><b>${r.real} kg</b> ${dl ? `<span class="${dl > 0 ? 'up' : 'down'}">${dl > 0 ? '+' : ''}${dl}</span>` : ''}</span></div>`;
  }).join('') : '<p>Zatím žádné zapsané váhy. Vyplň „Skut. kg“ u cviku.</p>'));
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
async function pickStrava(d) {
  try {
    const r = await fetch(cfg().proxy + '/api/athlete/activities?per_page=20', { headers: { Authorization: 'Bearer ' + await token() } });
    if (!r.ok) throw await r.text();
    const list = await r.json();
    modal('<h3>Poslední aktivity</h3>' + list.map(a => `<button class="li" data-a="pick" data-d="${d}" data-act="${encodeURIComponent(JSON.stringify({ id: a.id, name: a.name, type: a.sport_type || a.type, distance: a.distance, moving_time: a.moving_time, average_watts: a.average_watts, average_heartrate: a.average_heartrate, total_elevation_gain: a.total_elevation_gain, start_date: a.start_date }))}">
      <span><b>${esc(a.name)}</b><br><small>${new Date(a.start_date).toLocaleDateString('cs')} · ${esc(a.sport_type || a.type)}</small></span>
      <span>${Math.round(a.moving_time / 60)} min${a.average_watts ? ' · ' + Math.round(a.average_watts) + ' W' : ''}</span></button>`).join(''));
  } catch (e) { toast('Strava: ' + e); }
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
const FIELDS = [['proxy', 'URL Strava proxy (Cloudflare Worker)'], ['cid', 'Strava Client ID'], ['repo', 'GitHub repo (uživatel/repo)'], ['gh', 'GitHub token (Contents: write)']];
function settings() {
  const c = cfg();
  modal(`<h3>Nastavení</h3><small>Klíče zůstávají jen v tomto prohlížeči.</small>` +
    FIELDS.map(([k, l]) => `<label>${l}</label><input id="f_${k}" type="${k === 'key' || k === 'gh' ? 'password' : 'text'}" value="${esc(c[k])}">`).join('') +
    `<label>Vložit JSON plánu (od Clauda)</label><textarea id="imp" placeholder="{ ... }"></textarea><div class="acts"><button class="pill" data-a="importJson">Importovat</button><button class="pill on" data-a="saveCfg">Uložit</button><button class="pill" data-a="connect">Připojit Stravu</button>
    <button class="pill" data-a="export">Export JSON</button><button class="pill" data-a="reload">Obnovit z plan.json</button></div>`);
}
function saveCfg() { const o = {}; FIELDS.forEach(([k]) => { const el = $('#f_' + k); if (el) o[k] = el.value.trim(); }); setCfg(o); }

load();
