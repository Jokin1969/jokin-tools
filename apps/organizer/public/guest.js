'use strict';
// ─── Organizer — página del invitado ───────────────────────────────────────────
// /organizer/e/TOKEN → página pública del evento (y apuntarse)
// /organizer/i/TOKEN → enlace personal (confirmar, regalo, votar, opinar)
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = $('#g');
const m = /^\/organizer\/(e|i)\/([A-Za-z0-9]+)/.exec(location.pathname);
const MODE = m && m[1] === 'i' ? 'invite' : 'event';
const TOKEN = m ? m[2] : '';
const API = `/organizer/api/public/${MODE === 'invite' ? 'i' : 'e'}/${TOKEN}`;

let D = null;            // datos del servidor
let form = null;         // respuesta en curso (antes de guardar)

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function plural(n, one, many) { return `${n} ${n === 1 ? one : many}`; }
let tt = null;
function toast(t, err) {
  const el = $('#toast'); el.textContent = t; el.classList.toggle('err', !!err); el.classList.add('show');
  clearTimeout(tt); tt = setTimeout(() => el.classList.remove('show'), err ? 4500 : 2600);
}
async function api(path, body, method) {
  const r = await fetch(API + path, body === undefined && !method ? undefined : {
    method: method || 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}
function when(ts) {
  const d = new Date(String(ts).replace(' ', 'T') + (String(ts).includes('Z') ? '' : 'Z'));
  return d.toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

async function load() {
  try {
    D = await api('');
    const me = D.me || {};
    form = { rsvp: me.rsvp || null, companions: me.companions || 0, gift: me.gift || 'pending',
      gift_amount: Number.isFinite(me.gift_amount) ? me.gift_amount : (D.event.gift_suggested_amount ?? ''), guest_message: me.guest_message || '' };
    if (form.rsvp === 'pending') form.rsvp = null;
    document.title = D.event.title;
    render();
    if (new URLSearchParams(location.search).get('nuevo')) toast('¡Apuntado! Este enlace es tuyo: guárdalo 🎉');
  } catch (e) {
    root.innerHTML = `<div class="wrap" style="max-width:520px;padding-top:18vh"><div class="card empty"><span class="big">🎈</span><h2>No se pudo abrir</h2><p>${esc(e.message)}</p></div></div>`;
  }
}

function render() {
  const ev = D.event;
  root.innerHTML = `
    <header class="g-hero">
      ${ev.photo ? `<img class="g-photo" src="${esc(ev.photo)}" alt="${esc(ev.honoree_name || '')}">` : '<span class="g-photo">🎂</span>'}
      <h1>${esc(ev.title)}</h1>
      ${ev.summary ? `<p>${esc(ev.summary)}</p>` : ''}
    </header>
    <main class="g-body">
      ${MODE === 'invite' ? inviteHtml() : ''}
      ${factsHtml()}
      ${ev.details ? `<div class="card"><p class="g-section-title">En qué consiste</p><div style="white-space:pre-wrap">${esc(ev.details)}</div></div>` : ''}
      ${MODE === 'event' ? signupHtml() : ''}
      ${MODE === 'invite' ? pollsHtml() + commentsHtml() : ''}
      ${guestsHtml()}
      <p class="g-foot">Organizado con Organizer · Jokin's Tools</p>
    </main>`;
  wire();
}

function factsHtml() {
  const ev = D.event;
  const place = [ev.place_name, ev.place_address].filter(Boolean);
  if (!ev.date_text && !place.length) return '';
  return `<div class="card"><div class="g-facts">
    ${ev.date_text ? `<div class="g-fact"><span class="i">📅</span><div><div class="t">${esc(ev.date_text)}</div>${ev.time_text ? `<div class="s">${esc(ev.time_text)}</div>` : ''}</div></div>` : ''}
    ${place.length ? `<div class="g-fact"><span class="i">📍</span><div><div class="t">${esc(place[0])}</div>${place[1] ? `<div class="s">${esc(place[1])}</div>` : ''}</div></div>` : ''}
    ${ev.rsvp_deadline_text ? `<div class="g-fact"><span class="i">⏳</span><div><div class="t">Confirma antes del ${esc(ev.rsvp_deadline_text)}</div></div></div>` : ''}
  </div>
  ${ev.maps_embed ? `<iframe class="map-frame" src="${esc(ev.maps_embed)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Mapa"></iframe>` : ''}
  <div class="g-actions">
    ${ev.maps_url ? `<a class="btn btn-ghost btn-sm" href="${esc(ev.maps_url)}" target="_blank" rel="noopener">🗺️ Cómo llegar</a>` : ''}
    ${ev.calendar_url ? `<a class="btn btn-ghost btn-sm" href="${esc(ev.calendar_url)}" target="_blank" rel="noopener">📆 Google Calendar</a>` : ''}
    ${ev.ics_url ? `<a class="btn btn-ghost btn-sm" href="${esc(ev.ics_url)}">📥 Calendario (Apple, Outlook)</a>` : ''}
  </div></div>`;
}

// ─── Respuesta: compartida por «apuntarse» y por el enlace personal ─────────────
function answerHtml() {
  const ev = D.event;
  const ch = (val, e, label) => `<button type="button" class="choice ${val}${form.rsvp === val ? ' on' : ''}" data-rsvp="${val}"><span class="e">${e}</span>${label}</button>`;
  const gch = (val, label) => `<button type="button" class="choice gift${form.gift === val ? ' on' : ''}" data-gift="${val}">${label}</button>`;
  return `
    <div class="field"><span class="label">¿Vienes?</span>
      <div class="choices">${ch('yes', '🎉', 'Voy')}${ch('no', '😢', 'No puedo')}${ch('maybe', '🤔', 'Aún no lo sé')}</div></div>
    ${ev.allow_companions && form.rsvp === 'yes' ? `<div class="field"><span class="label">¿Vienes con alguien? ¿Cuántos más?</span>
      <div><span class="stepper"><button type="button" data-comp="-1" aria-label="Menos">−</button><output>${form.companions}</output><button type="button" data-comp="1" aria-label="Más">+</button></span></div></div>` : ''}
    ${ev.gift_enabled ? `<div class="card" style="box-shadow:none;background:var(--card-2);margin:6px 0 14px">
      <p class="g-section-title">🎁 Regalo</p>
      ${ev.gift_description ? `<p style="margin-top:0">${esc(ev.gift_description)}</p>` : ''}
      ${ev.gift_suggested_text ? `<p class="muted" style="margin-top:0">Aportación sugerida: <strong>${esc(ev.gift_suggested_text)}</strong></p>` : ''}
      <div class="choices two-col">${gch('yes', '🙌 Sí, participo')}${gch('no', 'No, gracias')}</div>
      ${form.gift === 'yes' ? `<div class="field" style="margin-top:12px;margin-bottom:0"><label for="g-amount">¿Con cuánto? (€)</label><input type="number" id="g-amount" min="0" step="0.5" inputmode="decimal" value="${esc(form.gift_amount)}"></div>` : ''}
    </div>` : ''}
    <div class="field"><label for="g-msg">Un mensaje para quien organiza (opcional)</label><textarea id="g-msg" rows="2" maxlength="1000" placeholder="Alergias, si llegas tarde, ideas…">${esc(form.guest_message)}</textarea></div>`;
}

function inviteHtml() {
  const me = D.me;
  return `<div class="card">
    <h2 style="margin-bottom:4px">¡Hola ${esc(me.name.split(/\s+/)[0])}! 👋</h2>
    <p class="muted" style="margin-top:0">${me.responded ? 'Ya tenemos tu respuesta; puedes cambiarla cuando quieras.' : 'Cuéntanos si vienes: sólo te lleva un momento.'}</p>
    ${answerHtml()}
    <div class="g-sticky"><button class="btn btn-primary btn-lg" type="button" id="g-save">Guardar mi respuesta</button></div>
  </div>`;
}

function signupHtml() {
  const ev = D.event;
  if (!ev.allow_signup) {
    return '<div class="card"><p class="g-section-title">¿Quieres apuntarte?</p><p style="margin:0">Pide tu enlace personal a quien organiza: desde él podrás confirmar, participar en el regalo y votar.</p></div>';
  }
  const groups = D.groups || [];
  return `<form class="card" id="g-signup" autocomplete="on">
    <h2>Apúntate</h2>
    <div class="field"><label for="s-name">Nombre y apellidos *</label><input type="text" id="s-name" required maxlength="120" autocomplete="name"></div>
    <div class="field"><label for="s-email">Email *</label><input type="email" id="s-email" required maxlength="200" autocomplete="email"><span class="hint">Te mandaremos tu enlace para cambiar la respuesta cuando quieras.</span></div>
    <div class="field"><label for="s-phone">Teléfono (para el WhatsApp)</label><input type="tel" id="s-phone" maxlength="40" autocomplete="tel"></div>
    <div class="field"><label for="s-group">¿De qué te conoce?</label>
      ${groups.length ? `<select id="s-group"><option value="">— Elige —</option>${groups.map(g => `<option>${esc(g)}</option>`).join('')}<option value="__other">Otro…</option></select>
        <input type="text" id="s-group-other" maxlength="60" placeholder="Escribe tu grupo" hidden style="margin-top:6px">`
      : '<input type="text" id="s-group-other" maxlength="60" placeholder="Familia, amigos del pueblo, de la carrera…">'}
    </div>
    ${answerHtml()}
    <div class="g-sticky"><button class="btn btn-primary btn-lg" type="submit" id="s-go">Apuntarme</button></div>
    <div id="s-out"></div>
  </form>`;
}

function pollsHtml() {
  if (!D.polls.length) return '';
  return `<div class="card"><p class="g-section-title">🗳️ Votaciones</p>${D.polls.map(p => {
    const voted = p.mine.length > 0;
    const total = p.options.reduce((s, o) => s + o.votes, 0);
    const max = Math.max(1, ...p.options.map(o => o.votes));
    if (voted || p.closed) {
      return `<div class="poll" data-poll="${p.id}"><div class="poll-q">${esc(p.question)} ${p.closed ? '<span class="pill pending">cerrada</span>' : ''}</div>
        ${p.options.map((o, i) => `<div class="poll-opt${p.mine.includes(i) ? ' mine' : ''}"><span class="poll-text">${p.mine.includes(i) ? '✓ ' : ''}${esc(o.text)}</span><span class="hint">${o.votes}${total ? ` · ${Math.round((o.votes / total) * 100)}%` : ''}</span><div class="bar"><span style="width:${(o.votes / max) * 100}%"></span></div></div>`).join('')}
        <div class="hint">${plural(p.voters, 'persona ha votado', 'personas han votado')}</div>
        ${p.closed ? '' : `<button class="btn btn-ghost btn-sm" type="button" data-revote="${p.id}" style="margin-top:8px">Cambiar mi voto</button>`}</div>`;
    }
    return `<div class="poll" data-poll="${p.id}"><div class="poll-q">${esc(p.question)}${p.multiple ? ' <span class="chip">puedes elegir varias</span>' : ''}</div>
      ${p.options.map((o, i) => `<label class="check"><input type="${p.multiple ? 'checkbox' : 'radio'}" name="poll-${p.id}" value="${i}"> ${esc(o.text)}</label>`).join('')}
      <button class="btn btn-primary btn-sm" type="button" data-vote="${p.id}" style="margin-top:6px">Votar</button></div>`;
  }).join('')}</div>`;
}

function commentsHtml() {
  return `<div class="card"><p class="g-section-title">💬 Opiniones e ideas</p>
    <div class="field"><textarea id="c-text" rows="2" maxlength="1000" placeholder="Escribe algo para todos: ideas, un mensaje para ${esc(D.event.honoree_name || 'el homenajeado')}…"></textarea></div>
    <button class="btn btn-ghost btn-sm" type="button" id="c-go">Publicar</button>
    <div style="margin-top:10px">${D.comments.map(c => `<div class="g-comment"><span class="who">${esc(c.name || 'Alguien')}</span> ${c.group ? `<span class="chip">${esc(c.group)}</span>` : ''} <span class="hint">${esc(when(c.created_at))}</span>
      ${c.mine ? `<button class="copy" type="button" data-cdel="${c.id}" title="Borrar">✕</button>` : ''}<div class="txt">${esc(c.text)}</div></div>`).join('') || '<p class="hint">Sé el primero en escribir.</p>'}</div></div>`;
}

function guestsHtml() {
  if (!D.people && !D.guests) return '';
  const byGroup = new Map();
  for (const g of D.guests || []) {
    const k = g.group || 'Otros';
    if (!byGroup.has(k)) byGroup.set(k, []);
    byGroup.get(k).push(g);
  }
  return `<div class="card"><p class="g-section-title">👥 ${D.people ? `${plural(D.people, 'persona viene', 'personas vienen')} ya` : 'Quién viene'}</p>
    ${D.guests ? [...byGroup].map(([g, list]) => `<div style="margin-bottom:10px"><div class="hint" style="margin-bottom:4px">${esc(g)}</div><div class="g-guests">${list.map(x => `<span class="chip">${esc(x.name)}${x.companions ? ` +${x.companions}` : ''}</span>`).join('')}</div></div>`).join('') || '<p class="hint" style="margin:0">Aún nadie ha confirmado. ¡Sé el primero!</p>' : ''}
  </div>`;
}

// ─── Interacción ───────────────────────────────────────────────────────────────
function readForm() {
  const msg = $('#g-msg'); if (msg) form.guest_message = msg.value;
  const amt = $('#g-amount'); if (amt) form.gift_amount = amt.value;
}

function wire() {
  $$('[data-rsvp]').forEach(b => b.addEventListener('click', () => { readForm(); form.rsvp = b.dataset.rsvp; if (form.rsvp !== 'yes') form.companions = 0; keepScroll(render); }));
  $$('[data-gift]').forEach(b => b.addEventListener('click', () => { readForm(); form.gift = b.dataset.gift; keepScroll(render); }));
  $$('[data-comp]').forEach(b => b.addEventListener('click', () => { readForm(); form.companions = Math.max(0, Math.min(20, form.companions + Number(b.dataset.comp))); keepScroll(render); }));

  const signup = $('#g-signup');
  if (signup) {
    // Lo escrito en el formulario de inscripción sobrevive a los repintados.
    for (const id of ['s-name', 's-email', 's-phone', 's-group', 's-group-other']) {
      const el = $('#' + id); if (!el) continue;
      if (formFields[id] !== undefined) el.value = formFields[id];
      el.addEventListener('input', () => { formFields[id] = el.value; });
      el.addEventListener('change', () => { formFields[id] = el.value; toggleOther(); });
    }
    toggleOther();
    signup.addEventListener('submit', submitSignup);
  }
  const save = $('#g-save');
  if (save) save.addEventListener('click', saveAnswer);

  $$('[data-vote]').forEach(b => b.addEventListener('click', async () => {
    const id = Number(b.dataset.vote);
    const choices = $$(`input[name="poll-${id}"]:checked`).map(i => Number(i.value));
    if (!choices.length) return toast('Elige una opción', true);
    try { readForm(); D = { ...D, ...await api('/vote', { poll_id: id, choices }) }; keepScroll(render); toast('¡Voto guardado!'); }
    catch (e) { toast(e.message, true); }
  }));
  $$('[data-revote]').forEach(b => b.addEventListener('click', () => {
    const p = D.polls.find(x => x.id === Number(b.dataset.revote)); p.mine = []; readForm(); keepScroll(render);
  }));
  const cgo = $('#c-go');
  if (cgo) cgo.addEventListener('click', async () => {
    const text = $('#c-text').value.trim();
    if (!text) return;
    try { readForm(); D = { ...D, ...await api('/comments', { text }) }; keepScroll(render); toast('Publicado'); }
    catch (e) { toast(e.message, true); }
  });
  $$('[data-cdel]').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('¿Borrar tu mensaje?')) return;
    try { readForm(); D = { ...D, ...await api(`/comments/${b.dataset.cdel}`, undefined, 'DELETE') }; keepScroll(render); }
    catch (e) { toast(e.message, true); }
  }));
}

const formFields = {};
function toggleOther() {
  const sel = $('#s-group'), other = $('#s-group-other');
  if (sel && other) other.hidden = sel.value !== '__other';
}

function keepScroll(fn) { const y = window.scrollY; fn(); window.scrollTo(0, y); }

function answerPayload() {
  readForm();
  return { rsvp: form.rsvp || 'pending', companions: form.companions, gift: form.gift, gift_amount: form.gift === 'yes' ? form.gift_amount : null, guest_message: form.guest_message };
}

async function saveAnswer() {
  if (!form.rsvp) return toast('Dinos primero si vienes', true);
  const btn = $('#g-save'); btn.disabled = true; btn.textContent = 'Guardando…';
  try {
    D = { ...D, ...await api('/respond', answerPayload()) };
    keepScroll(render);
    toast(form.rsvp === 'yes' ? '¡Genial, te esperamos! 🎉' : form.rsvp === 'no' ? 'Gracias por avisar 💛' : 'Guardado. ¡Avísanos cuando lo sepas!');
  } catch (e) { toast(e.message, true); btn.disabled = false; btn.textContent = 'Guardar mi respuesta'; }
}

async function submitSignup(e) {
  e.preventDefault();
  if (!form.rsvp) return toast('Dinos si vienes', true);
  const sel = $('#s-group');
  const group = sel && sel.value !== '__other' ? sel.value : ($('#s-group-other') || {}).value || '';
  const btn = $('#s-go'); btn.disabled = true; btn.textContent = 'Apuntando…';
  try {
    const r = await api('/signup', { name: $('#s-name').value, email: $('#s-email').value, phone: $('#s-phone').value, group_name: group, ...answerPayload() });
    if (r.status === 'created') { location.href = `/organizer/i/${r.token}?nuevo=1`; return; }
    $('#s-out').innerHTML = `<div class="notice ${r.emailed ? 'ok' : 'err'}" style="margin-top:12px">${r.emailed
      ? 'Ya estabas en la lista 😊 Te hemos mandado por email tu enlace personal: ábrelo para confirmar o cambiar tu respuesta.'
      : 'Ya estabas en la lista, pero no hemos podido mandarte el enlace por email. Pídeselo a quien organiza.'}</div>`;
    btn.disabled = false; btn.textContent = 'Apuntarme';
  } catch (err) { toast(err.message, true); btn.disabled = false; btn.textContent = 'Apuntarme'; }
}

load();
