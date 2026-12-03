'use strict';
// ─── Organizer — página del invitado ───────────────────────────────────────────
// /organizer/e/TOKEN → página pública del evento: apuntarse (apuntarse ES venir)
// /organizer/i/TOKEN → enlace personal: confirmar, regalo, votar, opinar, borrar mis datos
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = $('#g');
const m = /^\/organizer\/(e|i)\/([A-Za-z0-9]+)/.exec(location.pathname);
const MODE = m && m[1] === 'i' ? 'invite' : 'event';
const TOKEN = m ? m[2] : '';
const API = `/organizer/api/public/${MODE === 'invite' ? 'i' : 'e'}/${TOKEN}`;

let D = null;              // datos del servidor
let form = null;           // respuesta en curso (antes de guardar)
const typed = {};          // lo escrito en el formulario de inscripción (sobrevive a repintados)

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
async function copyText(text, what) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } finally { ta.remove(); }
  }
  toast(`${what} ✓`);
}
function when(ts) {
  const d = new Date(String(ts).replace(' ', 'T') + (String(ts).includes('Z') ? '' : 'Z'));
  return d.toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function organizerText() { return D.event.organizer ? esc(D.event.organizer) : 'la persona que organiza este evento'; }
function honoree() { return esc(D.event.honoree_name || 'quien celebra'); }
function honoreeFirst() { return esc(String(D.event.honoree_name || '').trim().split(/\s+/)[0] || 'quien celebra'); }

async function load() {
  try {
    D = await api('');
    const me = D.me || {};
    form = {
      rsvp: me.rsvp && me.rsvp !== 'pending' ? me.rsvp : null, gift: me.gift || 'pending',
      gift_amount: Number.isFinite(me.gift_amount) ? me.gift_amount : (D.event.gift_suggested_amount ?? ''),
      guest_message: me.guest_message || '', consent: false,
    };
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
      ${ev.surprise_text ? `<div class="card g-surprise" role="note">${esc(ev.surprise_text)}</div>` : ''}
      ${MODE === 'invite' ? inviteHtml() : ''}
      ${MODE === 'invite' ? (D.doodles || []).map(doodleHtml).join('') : ''}
      ${factsHtml()}
      ${ev.date_note_text ? `<div class="card g-datenote" role="note">${esc(ev.date_note_text)}</div>` : ''}
      ${ev.details ? `<div class="card"><p class="g-section-title">En qué consiste</p><div style="white-space:pre-wrap">${esc(ev.details)}</div></div>` : ''}
      ${MODE === 'event' && D.doodle_open ? '<div class="card g-datenote">📅 Estamos buscando la mejor fecha entre todos: al apuntarte podrás marcar qué días te vienen bien.</div>' : ''}
      ${MODE === 'event' ? signupHtml() : ''}
      ${MODE === 'invite' ? pollsHtml() + commentsHtml() : ''}
      ${guestsHtml()}
      ${MODE === 'invite' ? myDataHtml() : ''}
      <p class="g-foot">Organizado con Organizer · Jokin's Tools</p>
    </main>`;
  wire();
}

// Lo pendiente se dice («por confirmar») en vez de esconderlo: mucha gente se apunta
// antes de que esté todo decidido.
function factsHtml() {
  const ev = D.event;
  const place = [ev.place_name, ev.place_address].filter(Boolean);
  return `<div class="card"><div class="g-facts">
    <div class="g-fact"><span class="i">📅</span><div>${ev.date_text
      ? `<div class="t">${esc(ev.date_text)}</div><div class="s">${esc(ev.time_text || 'Hora por confirmar')}</div>`
      : '<div class="t">Fecha por confirmar</div><div class="s">Te avisaremos en cuanto esté decidida.</div>'}</div></div>
    <div class="g-fact"><span class="i">📍</span><div>${place.length
      ? `<div class="t">${esc(place[0])}</div>${place[1] ? `<div class="s">${esc(place[1])}</div>` : ''}`
      : '<div class="t">Lugar por confirmar</div>'}</div></div>
    ${ev.rsvp_deadline_text ? `<div class="g-fact"><span class="i">⏳</span><div><div class="t">Apúntate antes del ${esc(ev.rsvp_deadline_text)}</div></div></div>` : ''}
  </div>
  ${ev.maps_embed ? `<iframe class="map-frame" src="${esc(ev.maps_embed)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Mapa"></iframe>` : ''}
  ${ev.maps_url || ev.calendar_url ? `<div class="g-actions">
    ${ev.maps_url ? `<a class="btn btn-ghost btn-sm" href="${esc(ev.maps_url)}" target="_blank" rel="noopener">🗺️ Cómo llegar</a>` : ''}
    ${ev.calendar_url ? `<a class="btn btn-ghost btn-sm" href="${esc(ev.calendar_url)}" target="_blank" rel="noopener">📆 Google Calendar</a>` : ''}
    ${ev.outlook_url ? `<a class="btn btn-ghost btn-sm" href="${esc(ev.outlook_url)}" target="_blank" rel="noopener">📆 Outlook</a>` : ''}
    ${ev.ics_url ? `<a class="btn btn-ghost btn-sm" href="${esc(ev.ics_url)}">📥 Añadir a mi calendario (.ics)</a>` : ''}
  </div>` : ''}</div>`;
}

// ─── Protección de datos ────────────────────────────────────────────────────────
function privacyHtml(open) {
  const ev = D.event;
  return `<details class="privacy"${open ? ' open' : ''}><summary>Información sobre protección de datos</summary>
    <dl>
      <dt>Responsable</dt><dd>${organizerText()}, a título particular, como organizador/a de «${esc(ev.title)}».</dd>
      <dt>Para qué</dt><dd>Sólo para organizar este evento: saber quién viene, mandarte la información y los cambios por email o WhatsApp, y organizar el regalo y las votaciones si los hay. Nada de publicidad.</dd>
      <dt>Base legal</dt><dd>Tu consentimiento (art. 6.1.a del Reglamento General de Protección de Datos), que puedes retirar cuando quieras.</dd>
      <dt>Quién los ve</dt><dd>Tu móvil, tu email y tu relación con ${honoree()} sólo los ve quien organiza. ${ev.show_guest_list ? 'Los demás invitados ven tu nombre y apellidos en la lista de quién viene.' : 'Los demás invitados no ven tus datos.'} No se ceden ni se venden a nadie. Se guardan en el servidor de esta aplicación y los emails salen por el proveedor de correo de quien organiza.</dd>
      <dt>Cuánto tiempo</dt><dd>Mientras dure la organización del evento; después se borran.</dd>
      <dt>Tus derechos</dt><dd>Puedes ver, corregir o borrar tus datos, oponerte a su uso o retirar tu consentimiento: desde tu enlace personal (botón «Borrar mis datos») o respondiendo a cualquier email del evento. Si crees que no se respetan, puedes reclamar ante la <a href="https://www.aepd.es" target="_blank" rel="noopener">Agencia Española de Protección de Datos</a>.</dd>
      <dt>Menores</dt><dd>Si tienes menos de 14 años, necesitas el permiso de tu madre, padre o tutor para apuntarte.</dd>
    </dl></details>`;
}

function consentHtml(id) {
  return `<label class="check consent"><input type="checkbox" id="${id}"${form.consent ? ' checked' : ''}>
    <span>He leído la información sobre protección de datos y acepto que ${organizerText()} use mis datos (nombre, apellidos, móvil, email y relación con ${honoree()}) <strong>sólo para organizar este evento</strong>.</span></label>
    ${privacyHtml()}`;
}

// ─── Enlace personal ───────────────────────────────────────────────────────────
function answerHtml() {
  const ev = D.event;
  const ch = (val, e, label) => `<button type="button" class="choice ${val}${form.rsvp === val ? ' on' : ''}" data-rsvp="${val}"><span class="e">${e}</span>${label}</button>`;
  const gch = (val, label) => `<button type="button" class="choice gift${form.gift === val ? ' on' : ''}" data-gift="${val}">${label}</button>`;
  return `
    <div class="field"><span class="label">¿Vienes?</span>
      <div class="choices">${ch('yes', '🎉', 'Voy')}${ch('no', '😢', 'No puedo')}${ch('maybe', '🤔', 'Aún no lo sé')}</div></div>
    ${form.rsvp === 'yes' ? `<div class="notice" style="margin-bottom:14px">¿Viene alguien contigo? Que se apunte también, con su nombre: pásale el enlace del evento.
      <div style="margin-top:8px"><button class="btn btn-ghost btn-sm" type="button" id="g-share">Copiar el enlace para apuntarse</button></div></div>` : ''}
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
    <h2 style="margin-bottom:4px">¡Hola ${esc(me.first_name || me.name)}! 👋</h2>
    <p class="muted" style="margin-top:0">${me.responded ? 'Ya tenemos tu respuesta; puedes cambiarla cuando quieras.' : 'Cuéntanos si vienes: sólo te lleva un momento.'}</p>
    ${answerHtml()}
    ${me.consented ? '' : consentHtml('g-consent')}
    <div class="g-sticky"><button class="btn btn-primary btn-lg" type="button" id="g-save">Guardar mi respuesta</button></div>
  </div>`;
}

function myDataHtml() {
  const me = D.me;
  const row = (k, v) => `<div class="g-fact"><span class="i" style="font-size:15px">${k}</span><div>${esc(v || '—')}</div></div>`;
  return `<div class="card"><p class="g-section-title">🔒 Tus datos</p>
    <div class="g-facts">${row('👤', me.name)}${row('📱', me.phone)}${row('✉️', me.email)}${row('🤝', me.relationship)}${me.group_name ? row('👥', me.group_name) : ''}</div>
    <p class="hint">Para corregir algo, responde a cualquier email del evento o díselo a quien organiza.</p>
    ${me.consented ? privacyHtml() : ''}
    <button class="btn btn-danger btn-sm" type="button" id="g-forget" style="margin-top:10px">Borrar mis datos</button></div>`;
}

// ─── Página pública: apuntarse ─────────────────────────────────────────────────
function signupHtml() {
  const ev = D.event;
  if (!ev.allow_signup) {
    return '<div class="card"><p class="g-section-title">¿Quieres apuntarte?</p><p style="margin:0">Pide tu enlace personal a quien organiza.</p></div>';
  }
  const f = (id, label, type, attrs = '') => `<div class="field"><label for="${id}">${label}</label><input type="${type}" id="${id}" required ${attrs} value="${esc(typed[id] || '')}"></div>`;
  return `<form class="card" id="g-signup" autocomplete="on" novalidate>
    <h2 style="margin-bottom:4px">¡Me apunto!</h2>
    <p class="muted" style="margin-top:0">Cada persona se apunta con sus datos. Si vienes con alguien, que se apunte también con este mismo enlace.</p>
    <div class="row">
      ${f('s-first', 'Nombre', 'text', 'maxlength="60" autocomplete="given-name"')}
      ${f('s-last', 'Apellidos', 'text', 'maxlength="90" autocomplete="family-name"')}
    </div>
    ${f('s-phone', 'Móvil', 'tel', 'maxlength="40" autocomplete="tel" inputmode="tel" placeholder="600 11 22 33"')}
    ${f('s-email', 'Email', 'email', 'maxlength="200" autocomplete="email" inputmode="email"')}
    <div class="field"><label for="s-rel">Relación con ${honoree()}</label><input type="text" id="s-rel" required maxlength="120" value="${esc(typed['s-rel'] || '')}" placeholder="Hermana, amigo de la carrera, compañera de trabajo…"></div>
    ${groupsHtml()}
    ${consentHtml('s-consent')}
    <div class="g-sticky"><button class="btn btn-primary btn-lg" type="submit" id="s-go">Apuntarme</button></div>
    <div id="s-out"></div>
  </form>`;
}

// Grupo: obligatorio si el organizador ha puesto lista; «Otro…» siempre al final y con
// texto libre. Quien viene en pareja se pone en el grupo de quien conoce a la persona.
function groupsHtml() {
  const groups = D.event.signup_groups || [];
  if (!groups.length) return '';
  const pick = typed['s-group'] || '';
  const radio = (value, label) => `<label class="g-radio${pick === value ? ' on' : ''}"><input type="radio" name="s-group" value="${esc(value)}"${pick === value ? ' checked' : ''}><span>${esc(label)}</span></label>`;
  return `<fieldset class="field g-groups" id="s-groups">
    <legend class="label">¿En qué grupo encajas mejor?</legend>
    <p class="hint" style="margin:0 0 8px">Si vienes con tu pareja, elegid los dos el mismo grupo: el que mejor encaje con quien de vosotros conoce a ${honoreeFirst()}.</p>
    <div class="g-radios">${groups.map(g => radio(g, g)).join('')}${radio('__other', 'Otro…')}</div>
    <input type="text" id="s-group-other" maxlength="60" placeholder="Escribe tu grupo" value="${esc(typed['s-group-other'] || '')}"${pick === '__other' ? '' : ' hidden'} style="margin-top:8px">
  </fieldset>`;
}

function pollsHtml() {
  if (!D.polls.length) return '';
  const locked = !D.me.consented;
  return `<div class="card"><p class="g-section-title">🗳️ Votaciones</p>${locked ? '<p class="hint">Acepta arriba el uso de tus datos para poder votar.</p>' : ''}${D.polls.map(p => {
    const voted = p.mine.length > 0;
    const total = p.options.reduce((s, o) => s + o.votes, 0);
    const max = Math.max(1, ...p.options.map(o => o.votes));
    if (voted || p.closed) {
      return `<div class="poll"><div class="poll-q">${esc(p.question)} ${p.closed ? '<span class="pill pending">cerrada</span>' : ''}</div>
        ${p.options.map((o, i) => `<div class="poll-opt${p.mine.includes(i) ? ' mine' : ''}"><span class="poll-text">${p.mine.includes(i) ? '✓ ' : ''}${esc(o.text)}</span><span class="hint">${o.votes}${total ? ` · ${Math.round((o.votes / total) * 100)}%` : ''}</span><div class="bar"><span style="width:${(o.votes / max) * 100}%"></span></div></div>`).join('')}
        <div class="hint">${plural(p.voters, 'persona ha votado', 'personas han votado')}</div>
        ${p.closed ? '' : `<button class="btn btn-ghost btn-sm" type="button" data-revote="${p.id}" style="margin-top:8px">Cambiar mi voto</button>`}</div>`;
    }
    return `<div class="poll"><div class="poll-q">${esc(p.question)}${p.multiple ? ' <span class="chip">puedes elegir varias</span>' : ''}</div>
      ${p.options.map((o, i) => `<label class="check"><input type="${p.multiple ? 'checkbox' : 'radio'}" name="poll-${p.id}" value="${i}"${locked ? ' disabled' : ''}> ${esc(o.text)}</label>`).join('')}
      <button class="btn btn-primary btn-sm" type="button" data-vote="${p.id}" style="margin-top:6px"${locked ? ' disabled' : ''}>Votar</button></div>`;
  }).join('')}</div>`;
}

function commentsHtml() {
  const locked = !D.me.consented;
  return `<div class="card"><p class="g-section-title">💬 Opiniones e ideas</p>
    ${locked ? '<p class="hint">Acepta arriba el uso de tus datos para poder escribir.</p>' : `<div class="field"><textarea id="c-text" rows="2" maxlength="1000" placeholder="Escribe algo para todos: ideas, un mensaje para ${honoree()}…"></textarea></div>
    <button class="btn btn-ghost btn-sm" type="button" id="c-go">Publicar</button>`}
    <div style="margin-top:10px">${D.comments.map(c => `<div class="g-comment"><span class="who">${esc(c.name || 'Alguien')}</span> <span class="hint">${esc(when(c.created_at))}</span>
      ${c.mine ? `<button class="copy" type="button" data-cdel="${c.id}" title="Borrar">✕</button>` : ''}<div class="txt">${esc(c.text)}</div></div>`).join('') || '<p class="hint">Sé el primero en escribir.</p>'}</div></div>`;
}

function guestsHtml() {
  if (!D.people && !D.guests) return '';
  return `<div class="card"><p class="g-section-title">👥 ${D.people ? `${plural(D.people, 'persona se ha apuntado', 'personas se han apuntado')} ya` : 'Quién viene'}</p>
    ${D.guests ? (D.guests.length ? `<div class="g-guests">${D.guests.map(x => `<span class="chip">${esc(x.name)}</span>`).join('')}</div>` : '<p class="hint" style="margin:0">Aún nadie. ¡Sé el primero!</p>') : ''}
  </div>`;
}

// ─── Doodle: ¿cuándo puedes? ───────────────────────────────────────────────────
// Tocar NO guarda (hay filtros de correo que abren enlaces, y quien toca por error tiene
// que poder irse sin haber dicho nada): se guarda con el botón de la barra fija.
const DCg = window.DoodleCore;
const DS = new Map();                 // id → { current, dirty, justSaved }
const GD_UI = { si: ['✓', 'Puedo', 'si'], tal_vez: ['?', 'Tal vez', 'tv'], no: ['✗', 'No puedo', 'no'] };

function doodleState(dd) {
  let st = DS.get(dd.id);
  if (!st || (!st.dirty && st.base !== dd.mine)) {
    st = { current: { ...dd.mine }, dirty: false, justSaved: st ? st.justSaved : false, base: dd.mine };
    DS.set(dd.id, st);
  }
  return st;
}

function doodleHtml(dd) {
  if (dd.decided) {
    const ev = D.event;
    return `<div class="card g-doodle-done"><p class="g-section-title">📅 ${esc(dd.title)}</p>
      <div class="gd-done"><div class="gd-done-k">🎉 Ya tenemos fecha</div>
        <div class="gd-done-d">${esc(dd.decided.date_text)}</div>${dd.decided.time_text ? `<div class="gd-done-t">${esc(dd.decided.time_text)}</div>` : ''}
        ${dd.decided.note ? `<p style="margin:8px 0 0;white-space:pre-wrap">${esc(dd.decided.note)}</p>` : ''}</div>
      ${ev.calendar_url ? `<div class="g-actions">
        ${ev.ics_url ? `<a class="btn btn-primary btn-sm" href="${esc(ev.ics_url)}">📥 Añadir a mi calendario</a>` : ''}
        <a class="btn btn-ghost btn-sm" href="${esc(ev.calendar_url)}" target="_blank" rel="noopener">Google Calendar</a>
        ${ev.outlook_url ? `<a class="btn btn-ghost btn-sm" href="${esc(ev.outlook_url)}" target="_blank" rel="noopener">Outlook</a>` : ''}</div>` : ''}
    </div>`;
  }
  if (!dd.options.length) return '';
  const st = doodleState(dd);
  const counting = dd.responded || st.dirty;
  const live = new Map(DCg.liveCounts(dd.counts, { responded: dd.responded, saved: dd.mine, current: st.current, counting }).map(c => [c.id, c]));
  const answered = dd.responded_count + (counting && !dd.responded ? 1 : 0);
  const byDay = new Map();
  for (const o of DCg.sortOptions(dd.options)) {
    const day = DCg.dayOf(o.start);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(o);
  }
  const allDay = dd.block_minutes === 1440;
  const n = v => `<b class="${v[1]}${v[0] ? '' : ' zero'}">${v[2]}${v[0]}</b>`;
  const row = (o, label) => {
    const v = st.current[o.id], ui = GD_UI[v], c = live.get(o.id) || { si: 0, tal_vez: 0, no: 0 };
    return `<div class="gd-row"><button type="button" class="gd-b ${ui ? ui[2] : 'none'}" data-gd="${dd.id}:${o.id}" aria-label="${esc(label)}: ${ui ? ui[1] : 'sin marcar'}">
        <span class="gd-ico">${ui ? ui[0] : ''}</span><span class="gd-t">${esc(label)}</span><span class="gd-w">${ui ? ui[1] : 'Sin marcar'}</span></button>
      <span class="gd-c" title="Puedo · Tal vez · No puedo">${n([c.si, 'si', '✓'])}${n([c.tal_vez, 'tv', '?'])}${n([c.no, 'no', '✗'])}</span></div>`;
  };
  const days = allDay
    ? [...byDay].map(([day, os]) => row(os[0], DCg.dayLabel(day))).join('')
    : [...byDay].map(([day, os]) => {
      const full = os.every(o => st.current[o.id] === 'si');
      return `<div class="gd-day"><div class="gd-day-h"><strong>${esc(DCg.dayLabel(day))}</strong>
          ${os.length > 1 ? `<button type="button" class="btn btn-ghost btn-sm" data-gd-day="${dd.id}:${day}" ${full ? 'disabled' : ''}>${full ? 'Todo el día marcado' : 'Puedo todo el día'}</button>` : ''}</div>
        ${os.map(o => row(o, DCg.timeLabel(o, dd.block_minutes))).join('')}</div>`;
    }).join('');
  const can = Object.values(st.current).filter(v => v === 'si' || v === 'tal_vez').length;
  const status = st.dirty ? `${can ? `Puedes en ${plural(can, 'opción', 'opciones')}` : 'No marcas ninguna'} · <strong>sin guardar todavía</strong>`
    : st.justSaved ? 'Guardado. Puedes cambiarlo cuando quieras hasta que se decida.'
      : dd.responded ? `Respondiste el ${esc(when(dd.responded_at))}.` : 'Todavía no has respondido.';
  return `<div class="card g-doodle" id="gd-${dd.id}">
    <p class="g-section-title">📅 ${esc(dd.title)}</p>
    ${dd.message ? `<p style="margin-top:0;white-space:pre-wrap">${esc(dd.message)}</p>` : ''}
    <div class="gd-head"><strong>¿Cuándo puedes?</strong><span class="hint">Han respondido ${answered} de ${dd.participants}</span></div>
    <p class="hint" style="margin-top:4px">Toca cada opción: una vez, <strong>puedo</strong>; dos, <strong>tal vez</strong>; tres, <strong>no puedo</strong>. Lo que dejes sin marcar cuenta como «no puedo». A la derecha, cuántas personas han marcado cada cosa (nunca quién).${allDay ? '' : ' Las horas son de Madrid.'}</p>
    <div class="gd-list">${days}</div>
    <div class="field" style="margin-top:12px"><label for="gd-c-${dd.id}">¿Algo que deba saber quien organiza? (opcional)</label>
      <textarea id="gd-c-${dd.id}" rows="2" maxlength="1000">${esc(st.comment ?? dd.comment ?? '')}</textarea></div>
    ${D.me.consented ? '' : `<label class="check consent"><input type="checkbox" id="gd-consent-${dd.id}"${form.consent ? ' checked' : ''}> <span>Acepto que ${organizerText()} use mis datos sólo para organizar este evento (más información arriba, en «Información sobre protección de datos»).</span></label>`}
    <div class="g-sticky gd-bar"><div class="gd-status">${status}</div>
      <button class="btn btn-primary btn-lg" type="button" data-gd-save="${dd.id}">${can ? 'Guardar mi disponibilidad' : 'Guardar: no puedo ninguna'}</button></div>
  </div>`;
}

function redrawDoodle(id) {
  const dd = (D.doodles || []).find(x => x.id === id);
  const card = document.getElementById(`gd-${id}`);
  if (!dd || !card) return;
  const ta = card.querySelector('textarea'); if (ta) DS.get(id).comment = ta.value;
  card.outerHTML = doodleHtml(dd);
  wireDoodle(id);
}

function wireDoodle(id) {
  const card = document.getElementById(`gd-${id}`);
  if (!card) return;
  const st = DS.get(id);
  const ta = card.querySelector('textarea');
  if (ta) ta.addEventListener('input', () => { st.comment = ta.value; });
  const cons = card.querySelector(`#gd-consent-${id}`);
  if (cons) cons.addEventListener('change', () => { form.consent = cons.checked; });
  card.querySelectorAll('[data-gd]').forEach(b => b.addEventListener('click', () => {
    const oid = Number(b.dataset.gd.split(':')[1]);
    const next = DCg.nextValue(st.current[oid]);
    if (next) st.current[oid] = next; else delete st.current[oid];
    st.dirty = true; st.justSaved = false;
    redrawDoodle(id);
  }));
  card.querySelectorAll('[data-gd-day]').forEach(b => b.addEventListener('click', () => {
    const day = b.dataset.gdDay.split(':')[1];
    const dd = D.doodles.find(x => x.id === id);
    dd.options.filter(o => DCg.dayOf(o.start) === day).forEach(o => { st.current[o.id] = 'si'; });
    st.dirty = true; st.justSaved = false;
    redrawDoodle(id);
  }));
  const save = card.querySelector('[data-gd-save]');
  if (save) save.addEventListener('click', async () => {
    readForm();
    if (!D.me.consented && !form.consent) return toast('Para guardar, acepta el uso de tus datos para este evento', true);
    save.disabled = true; save.textContent = 'Guardando…';
    try {
      const r = await api(`/doodles/${id}`, { answers: st.current, comment: st.comment ?? (ta ? ta.value : ''), ...(D.me.consented ? {} : { consent: true }) });
      DS.set(id, { current: {}, dirty: false, justSaved: true, base: null });
      D = { ...D, ...r };
      keepScroll(render);
      toast('¡Disponibilidad guardada! 🙌');
    } catch (e) { toast(e.message, true); save.disabled = false; save.textContent = 'Guardar mi disponibilidad'; }
  });
}

// ─── Interacción ───────────────────────────────────────────────────────────────
function readForm() {
  const msg = $('#g-msg'); if (msg) form.guest_message = msg.value;
  const amt = $('#g-amount'); if (amt) form.gift_amount = amt.value;
  // Puede haber varias casillas de aceptación (la de la respuesta y la de cada Doodle):
  // basta con una marcada, y repintar las deja todas igual.
  const cs = $$('#g-consent, #s-consent, [id^="gd-consent-"]');
  if (cs.length) form.consent = cs.some(c => c.checked);
}
function keepScroll(fn) { const y = window.scrollY; fn(); window.scrollTo(0, y); }
function rerender() { readForm(); keepScroll(render); }

function wire() {
  $$('[data-rsvp]').forEach(b => b.addEventListener('click', () => { readForm(); form.rsvp = b.dataset.rsvp; keepScroll(render); }));
  $$('[data-gift]').forEach(b => b.addEventListener('click', () => { readForm(); form.gift = b.dataset.gift; keepScroll(render); }));
  (D.doodles || []).forEach(dd => { if (!dd.decided) wireDoodle(dd.id); });
  const share = $('#g-share');
  if (share) share.addEventListener('click', () => copyText(D.event.public_url, 'Enlace para apuntarse copiado'));

  const signup = $('#g-signup');
  if (signup) {
    for (const id of ['s-first', 's-last', 's-phone', 's-email', 's-rel', 's-group-other']) {
      const el = $('#' + id);
      if (el) el.addEventListener('input', () => { typed[id] = el.value; });
    }
    $$('input[name="s-group"]').forEach(r => r.addEventListener('change', () => {
      typed['s-group'] = r.value;
      $$('.g-radio').forEach(l => l.classList.toggle('on', l.contains(r)));
      const other = $('#s-group-other');
      other.hidden = r.value !== '__other';
      if (!other.hidden) other.focus();
    }));
    signup.addEventListener('submit', submitSignup);
  }
  const save = $('#g-save');
  if (save) save.addEventListener('click', saveAnswer);
  const forget = $('#g-forget');
  if (forget) forget.addEventListener('click', forgetMe);

  $$('[data-vote]').forEach(b => b.addEventListener('click', async () => {
    const id = Number(b.dataset.vote);
    const choices = $$(`input[name="poll-${id}"]:checked`).map(i => Number(i.value));
    if (!choices.length) return toast('Elige una opción', true);
    try { readForm(); D = { ...D, ...await api('/vote', { poll_id: id, choices }) }; keepScroll(render); toast('¡Voto guardado!'); }
    catch (e) { toast(e.message, true); }
  }));
  $$('[data-revote]').forEach(b => b.addEventListener('click', () => {
    D.polls.find(x => x.id === Number(b.dataset.revote)).mine = []; rerender();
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

async function saveAnswer() {
  readForm();
  if (!form.rsvp) return toast('Dinos primero si vienes', true);
  if (!D.me.consented && !form.consent) return toast('Para guardar, acepta el uso de tus datos para este evento', true);
  const btn = $('#g-save'); btn.disabled = true; btn.textContent = 'Guardando…';
  try {
    D = { ...D, ...await api('/respond', {
      rsvp: form.rsvp, gift: form.gift, gift_amount: form.gift === 'yes' ? form.gift_amount : null,
      guest_message: form.guest_message, ...(D.me.consented ? {} : { consent: true }),
    }) };
    keepScroll(render);
    toast(form.rsvp === 'yes' ? '¡Genial, te esperamos! 🎉' : form.rsvp === 'no' ? 'Gracias por avisar 💛' : 'Guardado. ¡Avísanos cuando lo sepas!');
  } catch (e) { toast(e.message, true); btn.disabled = false; btn.textContent = 'Guardar mi respuesta'; }
}

async function forgetMe() {
  if (!confirm('Se borrarán tu nombre, móvil, email, respuesta, votos y mensajes de este evento. Si quieres volver a apuntarte, tendrás que hacerlo desde el principio. ¿Seguro?')) return;
  try {
    await api('', undefined, 'DELETE');
    root.innerHTML = `<div class="wrap" style="max-width:520px;padding-top:18vh"><div class="card empty"><span class="big">🗑️</span><h2>Tus datos se han borrado</h2>
      <p>Ya no estás en la lista de «${esc(D.event.title)}». Hemos avisado a quien organiza.</p></div></div>`;
  } catch (e) { toast(e.message, true); }
}

async function submitSignup(e) {
  e.preventDefault();
  readForm();
  const v = id => $('#' + id).value.trim();
  const missing = [['s-first', 'tu nombre'], ['s-last', 'tus apellidos'], ['s-phone', 'tu móvil'], ['s-email', 'tu email'], ['s-rel', `tu relación con ${D.event.honoree_name || 'quien celebra'}`]]
    .filter(([id]) => !v(id));
  if (missing.length) { $('#' + missing[0][0]).focus(); return toast(`Falta ${missing[0][1]}`, true); }
  let group = '';
  if ((D.event.signup_groups || []).length) {
    const pick = typed['s-group'] || '';
    group = pick === '__other' ? v('s-group-other') : pick;
    if (!pick) { $('#s-groups').scrollIntoView({ block: 'center', behavior: 'smooth' }); return toast('Elige en qué grupo encajas mejor', true); }
    if (!group) { $('#s-group-other').focus(); return toast('Escribe tu grupo en «Otro»', true); }
  }
  if (!form.consent) { $('#s-consent').focus(); return toast('Para apuntarte, acepta el uso de tus datos para este evento', true); }
  const btn = $('#s-go'); btn.disabled = true; btn.textContent = 'Apuntando…';
  try {
    const r = await api('/signup', {
      first_name: v('s-first'), last_name: v('s-last'), phone: v('s-phone'), email: v('s-email'), relationship: v('s-rel'), group_name: group, consent: true,
    });
    if (r.status === 'created') { location.href = `/organizer/i/${r.token}?nuevo=1`; return; }
    $('#s-out').innerHTML = `<div class="notice ${r.emailed ? 'ok' : 'err'}" style="margin-top:12px">${r.emailed
      ? 'Ya estabas en la lista 😊 Te hemos mandado por email tu enlace personal: ábrelo para confirmar o cambiar tu respuesta.'
      : 'Ya estabas en la lista, pero no hemos podido mandarte el enlace por email. Pídeselo a quien organiza.'}</div>`;
    btn.disabled = false; btn.textContent = 'Apuntarme';
  } catch (err) { toast(err.message, true); btn.disabled = false; btn.textContent = 'Apuntarme'; }
}

load();
