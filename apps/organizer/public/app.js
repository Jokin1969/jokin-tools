'use strict';
// ─── Organizer — panel del organizador ─────────────────────────────────────────
const API = '/organizer/api';
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const app = $('#app');

const S = {
  meta: null, bundle: null, tab: 'resumen',
  people: { q: '', group: '', status: '' },
  selected: new Set(),
  quickTplId: null, quick: new Map(),           // attendee_id → mensaje ya personalizado
  msg: { tplId: null, audience: 'all', waDone: new Set(), queue: null },
};

// ─── Utilidades ────────────────────────────────────────────────────────────────
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function api(method, path, body) {
  const opts = { method, headers: {} };
  if (body instanceof FormData) opts.body = body;
  else if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  const r = await fetch(API + path, opts);
  if (r.status === 401) { location.href = '/auth/login?next=' + encodeURIComponent('/organizer' + location.hash); throw new Error('Sesión caducada'); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}

let toastTimer = null;
function toast(text, err = false) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.toggle('err', !!err);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), err ? 4200 : 2200);
}

async function copyText(text, what = 'Copiado') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } finally { ta.remove(); }
  }
  toast(`${what} ✓`);
}

function when(ts) {
  if (!ts) return '';
  const d = new Date(String(ts).replace(' ', 'T') + (String(ts).includes('Z') ? '' : 'Z'));
  return d.toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function money(n) { return Number.isFinite(Number(n)) && n !== null && n !== '' ? `${Number(n).toLocaleString('es-ES', { maximumFractionDigits: 2 })} €` : ''; }
function plural(n, one, many) { return `${n} ${n === 1 ? one : many}`; }

const ICON = {
  wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2a9.9 9.9 0 0 0-8.5 15l-1.4 5.1 5.24-1.37A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.18-1.15l-.3-.18-3.1.82.83-3.03-.2-.31a8.2 8.2 0 1 1 6.95 3.85Zm4.5-6.14c-.25-.12-1.47-.72-1.7-.8-.22-.08-.39-.12-.55.13-.17.24-.64.8-.78.96-.14.17-.29.19-.53.06a6.7 6.7 0 0 1-3.32-2.9c-.25-.43.25-.4.71-1.33.08-.16.04-.3-.02-.43-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47a.9.9 0 0 0-.65.3 2.74 2.74 0 0 0-.86 2.04 4.76 4.76 0 0 0 1 2.53 10.9 10.9 0 0 0 4.17 3.69c1.55.67 2.16.73 2.94.61.47-.07 1.47-.6 1.67-1.18.21-.58.21-1.08.15-1.18-.06-.1-.22-.17-.47-.29Z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
};

const RSVP = { pending: 'Sin responder', yes: 'Viene', no: 'No viene', maybe: 'Quizá' };
const GIFT = { pending: 'Regalo: ?', yes: 'Regalo: sí', no: 'Regalo: no' };
const TYPE_ICON = { cumpleanos: '🎂', cena: '🍽️', despedida: '🥂', boda: '💍', viaje: '🧳', reunion: '🤝' };

// ─── Modal (uno a la vez: abrir otro cierra el anterior) ───────────────────────
let modalEl = null;
function closeModal() { if (modalEl) { modalEl.remove(); modalEl = null; document.removeEventListener('keydown', onEsc); } }
function onEsc(e) { if (e.key === 'Escape') closeModal(); }
function openModal({ title, body, footer = '', wide = false, onMount }) {
  closeModal();
  modalEl = document.createElement('div');
  modalEl.className = 'modal-back';
  modalEl.innerHTML = `<div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true">
    <div class="modal-h"><h3>${esc(title)}</h3><button class="x" type="button" aria-label="Cerrar">×</button></div>
    <div class="modal-b">${body}</div>${footer ? `<div class="modal-f">${footer}</div>` : ''}</div>`;
  modalEl.addEventListener('mousedown', e => { if (e.target === modalEl) closeModal(); });
  $('.x', modalEl).addEventListener('click', closeModal);
  document.body.appendChild(modalEl);
  document.addEventListener('keydown', onEsc);
  if (onMount) onMount(modalEl);
  const first = $('input:not([type=checkbox]):not([type=file]), textarea, select', modalEl);
  if (first) first.focus();
  return modalEl;
}

// ─── Arranque y rutas (#/  ·  #/e/ID/pestaña) ───────────────────────────────────
async function boot() {
  try { S.meta = await api('GET', '/meta'); } catch (e) { app.innerHTML = `<p class="notice err">${esc(e.message)}</p>`; return; }
  $('#btn-new').addEventListener('click', openNewEvent);
  window.addEventListener('hashchange', route);
  route();
}

async function route() {
  const m = /^#\/e\/(\d+)(?:\/(\w+))?/.exec(location.hash);
  closeModal();
  if (!m) { S.bundle = null; return renderList(); }
  const id = Number(m[1]);
  S.tab = m[2] || 'resumen';
  if (!S.bundle || S.bundle.event.id !== id) {
    app.innerHTML = '<p class="empty">Cargando…</p>';
    try { setBundle(await api('GET', `/events/${id}`)); }
    catch (e) { app.innerHTML = `<p class="notice err">${esc(e.message)}</p><p><a href="#/">← Volver</a></p>`; return; }
    S.selected.clear(); S.quickTplId = null; S.quick.clear(); S.msg = { tplId: null, audience: 'all', waDone: new Set(), queue: null };
    S.people = { q: '', group: '', status: '' };
    renderEvent();
    return;
  }
  renderEvent();
  refreshBundle();
}

// La gente se apunta mientras el panel está abierto: al cambiar de pestaña o volver a
// la ventana se piden los datos otra vez. Con un modal abierto no se repinta, para no
// pisar lo que se esté escribiendo.
let refreshing = false;
async function refreshBundle() {
  if (!S.bundle || refreshing) return;
  refreshing = true;
  try {
    const fresh = await api('GET', `/events/${S.bundle.event.id}`);
    if (S.bundle && fresh.event.id === S.bundle.event.id && JSON.stringify(fresh) !== JSON.stringify(S.bundle)) {
      setBundle(fresh);
      if (!modalEl) renderEvent();
    }
  } catch { /* sin red: se queda lo que había */ }
  finally { refreshing = false; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshBundle(); });

function setBundle(b) {
  S.bundle = b;
  const ids = new Set(b.attendees.map(a => a.id));
  for (const id of [...S.selected]) if (!ids.has(id)) S.selected.delete(id);
}

function go(tab) { location.hash = `#/e/${S.bundle.event.id}/${tab}`; }

// ─── Lista de eventos ──────────────────────────────────────────────────────────
async function renderList() {
  app.innerHTML = '<p class="empty">Cargando…</p>';
  let events;
  try { events = await api('GET', '/events'); } catch (e) { app.innerHTML = `<p class="notice err">${esc(e.message)}</p>`; return; }
  if (!events.length) {
    app.innerHTML = `<div class="card empty"><span class="big">🎈</span>
      <h2>Aún no hay eventos</h2><p>Empieza por un cumpleaños: invitados por grupos, confirmaciones, regalo y mensajes por email o WhatsApp.</p>
      <button class="btn btn-primary btn-lg" type="button" id="empty-new">Crear el primer evento</button></div>`;
    $('#empty-new').addEventListener('click', openNewEvent);
    return;
  }
  app.innerHTML = `<div class="events">${events.map(e => `
    <a class="card ev-card" href="#/e/${e.id}">
      <span class="avatar">${e.photo_url ? `<img src="${esc(e.photo_url)}" alt="">` : TYPE_ICON[e.type] || '🎉'}</span>
      <span style="min-width:0">
        <div class="ev-title">${esc(e.title)}</div>
        <div class="ev-meta">${esc(e.date_text || 'Sin fecha')}${e.place_name ? ' · ' + esc(e.place_name) : ''}</div>
        <div class="ev-nums"><span class="chip">${plural(e.invited, 'persona', 'personas')} en la lista</span><span class="pill yes">${plural(e.yes, 'viene', 'vienen')}</span></div>
        <button class="btn btn-ghost btn-sm ev-copy" type="button" data-copy-url="${esc(e.public_url)}">${ICON.copy.replace('<svg', '<svg width="14" height="14"')} Copiar enlace para apuntarse</button>
      </span>
    </a>`).join('')}</div>`;
  $$('[data-copy-url]').forEach(btn => btn.addEventListener('click', ev => {
    ev.preventDefault(); ev.stopPropagation();
    copyText(btn.dataset.copyUrl, 'Enlace para apuntarse copiado');
  }));
}

// ─── Nuevo evento: tipo → «¿de quién?» ─────────────────────────────────────────
function openNewEvent() {
  openModal({
    title: 'Nuevo evento', wide: true,
    body: `<p class="muted" style="margin-top:0">¿Qué vas a organizar?</p><div class="types">${S.meta.types.map(t => `
      <button class="type" type="button" data-type="${esc(t.id)}" ${t.enabled ? '' : 'disabled'}>
        <span class="e">${t.icon}</span><span class="t">${esc(t.name)}</span>${t.enabled ? '' : '<small>Próximamente</small>'}
      </button>`).join('')}</div>`,
    onMount: el => $$('.type', el).forEach(b => b.addEventListener('click', () => openNewBirthday(b.dataset.type))),
  });
}

function openNewBirthday(type) {
  let photoFile = null;
  openModal({
    title: '🎂 ¿De quién es el cumpleaños?',
    body: `<form id="f-new" autocomplete="off">
      <div class="field"><label for="n-name">Nombre y apellidos de quien cumple *</label><input type="text" id="n-name" required maxlength="120" placeholder="Ana García López"></div>
      <div class="row">
        <div class="field"><label for="n-age">¿Cuántos cumple?</label><input type="number" id="n-age" min="1" max="150" placeholder="40"></div>
        <div class="field"><label for="n-date">Fecha de la celebración</label><input type="date" id="n-date"></div>
      </div>
      <div class="field"><label>Foto</label>
        <div class="photo-pick"><span class="avatar" id="n-prev">🎂</span>
          <span><button class="btn btn-ghost btn-sm" type="button" id="n-photo-btn">Elegir foto</button>
          <input type="file" id="n-photo" accept="image/*,.heic,.heif" hidden><div class="hint">Opcional. Sale en la invitación y en los emails.</div></span>
        </div>
      </div>
      <label class="check"><input type="checkbox" id="n-surprise"> <span>🤫 <strong>Es una sorpresa</strong>: no sabe nada. Se avisará a todo el mundo de que no le digan nada.</span></label>
      <div class="field"><label for="n-summary">Descripción breve</label><textarea id="n-summary" rows="2" maxlength="600" placeholder="Opcional"></textarea>
        <div class="hint">Por ejemplo: «Celebramos por sorpresa los 40 de Ana con una cena y fiesta».</div></div>
    </form>`,
    footer: '<button class="btn btn-ghost" type="button" id="n-back">← Tipo</button><button class="btn btn-primary" type="submit" form="f-new" id="n-go">Crear evento</button>',
    onMount: el => {
      const name = $('#n-name', el), age = $('#n-age', el), summary = $('#n-summary', el);
      const suggest = () => {
        const n = name.value.trim(); const a = age.value.trim();
        summary.placeholder = n ? `Celebración ${a ? `de los ${a} años` : 'del cumpleaños'} de ${n.split(/\s+/)[0]}` : 'Opcional';
      };
      name.addEventListener('input', suggest); age.addEventListener('input', suggest);
      $('#n-back', el).addEventListener('click', openNewEvent);
      $('#n-photo-btn', el).addEventListener('click', () => $('#n-photo', el).click());
      $('#n-photo', el).addEventListener('change', e => {
        photoFile = e.target.files[0] || null;
        if (photoFile) $('#n-prev', el).innerHTML = `<img src="${URL.createObjectURL(photoFile)}" alt="">`;
      });
      $('#f-new', el).addEventListener('submit', async e => {
        e.preventDefault();
        const btn = $('#n-go', el); btn.disabled = true; btn.textContent = 'Creando…';
        try {
          const b = await api('POST', '/events', {
            type, honoree_name: name.value, honoree_age: age.value || null,
            event_date: $('#n-date', el).value || null, summary: summary.value || null,
            is_surprise: $('#n-surprise', el).checked,
          });
          let bundle = b;
          if (photoFile) {
            const fd = new FormData(); fd.append('photo', photoFile);
            try { bundle = await api('POST', `/events/${b.event.id}/photo`, fd); }
            catch (err) { toast('Evento creado, pero la foto no: ' + err.message, true); }
          }
          setBundle(bundle);
          closeModal();
          location.hash = `#/e/${bundle.event.id}/resumen`;
          toast('¡Evento creado! Copia el enlace y pásalo para que se apunten 🎉');
        } catch (err) { toast(err.message, true); btn.disabled = false; btn.textContent = 'Crear evento'; }
      });
    },
  });
}

// ─── Vista de un evento ────────────────────────────────────────────────────────
const TABS = [['resumen', 'Resumen'], ['invitados', 'Invitados'], ['fechas', 'Fechas'], ['mensajes', 'Mensajes'], ['votaciones', 'Votaciones'], ['opiniones', 'Opiniones'], ['detalles', 'Detalles']];

function shareText(b) {
  const p = b.preview;
  return [`🎉 ${p.title}`, p.surprise_text, p.summary, p.date_text && `📅 ${p.date_text}${p.time_text ? ', ' + p.time_text : ''}`,
    (p.place_name || p.place_address) && `📍 ${[p.place_name, p.place_address].filter(Boolean).join(', ')}`,
    '', `Toda la información y para apuntarte: ${p.public_url}`].filter(x => x !== null && x !== undefined && x !== false).join('\n');
}

function renderEvent() {
  const b = S.bundle, ev = b.event, p = b.preview, s = b.stats;
  const counts = { invitados: s.invited, fechas: (b.doodles || []).filter(d => d.status === 'abierta').length, votaciones: b.polls.length, opiniones: b.comments.length };
  app.innerHTML = `
    <a class="back" href="#/">← Todos los eventos</a>
    <div class="ev-head">
      <label class="avatar" title="Cambiar foto">${ev.photo_url ? `<img src="${esc(ev.photo_url)}?v=${esc(ev.honoree_photo || '')}" alt="">` : TYPE_ICON[ev.type] || '🎉'}
        <input type="file" id="head-photo" accept="image/*,.heic,.heif" hidden></label>
      <div class="ev-head-info">
        <h1>${esc(ev.title)}</h1>
        <div class="ev-head-meta">
          <span>📅 ${esc(p.date_text || 'Sin fecha')}${p.time_text ? ' · ' + esc(p.time_text) : ''}</span>
          ${p.place_name || p.place_address ? `<span>📍 ${esc(p.place_name || p.place_address)}</span>` : ''}
          ${ev.is_surprise ? '<span class="chip surprise-chip" title="La persona homenajeada no sabe nada">🤫 Sorpresa</span>' : ''}
        </div>
      </div>
      <div class="ev-head-actions">
        <button class="btn btn-primary btn-sm" type="button" id="copy-public">${ICON.copy.replace('<svg', '<svg width="16" height="16"')} Copiar enlace para apuntarse</button>
        <a class="btn btn-ghost btn-sm" href="${esc(ev.public_url)}" target="_blank" rel="noopener">Ver la página ↗</a>
        <a class="btn btn-wa btn-sm" href="https://wa.me/?text=${encodeURIComponent(shareText(b))}" target="_blank" rel="noopener" title="Abre WhatsApp y eliges el grupo">${ICON.wa.replace('<svg', '<svg width="16" height="16"')} Compartir</a>
        <a class="btn btn-ghost btn-sm" href="${API}/events/${ev.id}/export.csv">⬇ Excel</a>
      </div>
    </div>
    <nav class="tabs">${TABS.map(([k, label]) => `<a class="tab${S.tab === k ? ' on' : ''}" href="#/e/${ev.id}/${k}">${label}${counts[k] ? ` <span class="n">${counts[k]}</span>` : ''}</a>`).join('')}</nav>
    <section id="tab"></section>`;
  $('#copy-public').addEventListener('click', () => copyText(ev.public_url, 'Enlace para apuntarse copiado'));
  $('#head-photo').addEventListener('change', e => uploadPhoto(e.target.files[0]));
  ({ resumen: tabSummary, invitados: tabPeople, fechas: tabDates, mensajes: tabMessages, votaciones: tabPolls, opiniones: tabComments, detalles: tabDetails }[S.tab] || tabSummary)($('#tab'));
}

async function uploadPhoto(file) {
  if (!file) return;
  const fd = new FormData(); fd.append('photo', file);
  toast('Subiendo foto…');
  try { setBundle(await api('POST', `/events/${S.bundle.event.id}/photo`, fd)); renderEvent(); toast('Foto actualizada ✓'); }
  catch (e) { toast(e.message, true); }
}

// Recarga el bundle tras una acción y repinta (sin perder la pestaña).
async function act(method, path, body, okText) {
  try {
    const r = await api(method, `/events/${S.bundle.event.id}${path}`, body);
    setBundle(r.bundle || r);
    renderEvent();
    if (okText) toast(okText);
    return r;
  } catch (e) { toast(e.message, true); return null; }
}

// ─── Resumen ───────────────────────────────────────────────────────────────────
function tabSummary(el) {
  const b = S.bundle, s = b.stats, ev = b.event;
  const responded = s.yes + s.no;
  const pct = s.invited ? Math.round((responded / s.invited) * 100) : 0;
  const uncontacted = b.attendees.filter(a => !a.last_contacted_at).length;
  const giftPendingYes = b.attendees.filter(a => a.rsvp === 'yes' && a.gift === 'pending').length;
  const step = (done, text, btn) => `<li><span>${done ? '<span class="done-mark">✓</span>' : '○'} ${text}</span>${!done && btn ? btn : ''}</li>`;
  const msgBtn = (tpl, aud, label) => `<button class="btn btn-ghost btn-sm" type="button" data-go-msg="${tpl}" data-aud="${aud}">${label}</button>`;

  el.innerHTML = `
    <div class="card share-card">
      <div><h2 style="margin-bottom:4px">Enlace para que la gente se apunte</h2>
        <p class="muted" style="margin:0 0 10px">Pásalo por WhatsApp o por donde quieras. Lleva a la página del evento, aunque falten datos por decidir: cada persona se apunta con su nombre, móvil, email y relación con ${esc(ev.honoree_name || 'quien celebra')}. Si alguien viene con otra persona, esa también se apunta.</p></div>
      <div class="share-row"><input class="input" type="text" readonly value="${esc(ev.public_url)}" id="share-url" aria-label="Enlace para apuntarse">
        <button class="btn btn-primary" type="button" id="share-copy">${ICON.copy.replace('<svg', '<svg width="16" height="16"')} Copiar</button>
        <a class="btn btn-wa" href="https://wa.me/?text=${encodeURIComponent(shareText(b))}" target="_blank" rel="noopener">${ICON.wa.replace('<svg', '<svg width="16" height="16"')} WhatsApp</a></div>
    </div>
    <div class="kpis">
      <div class="kpi hl"><div class="k">Vienen</div><div class="v">${s.yes}</div><div class="s">${s.invited ? `de ${plural(s.invited, 'persona', 'personas')} en la lista` : 'Aún nadie'}</div></div>
      <div class="kpi"><div class="k">Invitados</div><div class="v">${s.invited}</div><div class="s">${pct}% ha respondido</div></div>
      <div class="kpi"><div class="k">No vienen</div><div class="v">${s.no}</div></div>
      <div class="kpi"><div class="k">Sin responder</div><div class="v">${s.pending + s.maybe}</div><div class="s">${s.maybe ? `${s.maybe} con «quizá»` : '&nbsp;'}</div></div>
      ${ev.gift_enabled ? `<div class="kpi"><div class="k">Regalo</div><div class="v">${money(s.gift_total) || '0 €'}</div><div class="s">${plural(s.gift_yes, 'participa', 'participan')}${ev.gift_suggested_amount ? ' · aprox.' : ''}</div></div>` : ''}
    </div>
    <div class="card"><h3>Respuestas</h3><div class="bar" title="${pct}%"><span style="width:${pct}%"></span></div></div>
    <div class="two" style="margin-top:16px">
      <div class="card"><h2>Siguientes pasos</h2><ul class="todo">
        ${step(ev.event_date && ev.start_time, 'Fecha y hora', '<button class="btn btn-ghost btn-sm" type="button" data-go="detalles">Ponerlas</button>')}
        ${step(ev.place_name || ev.place_address, 'Sitio con su mapa', '<button class="btn btn-ghost btn-sm" type="button" data-go="detalles">Ponerlo</button>')}
        ${step(s.invited > 0, 'Lista de invitados', '<button class="btn btn-ghost btn-sm" type="button" data-go="invitados">Añadir</button>')}
        ${s.invited ? step(!uncontacted, uncontacted ? `${plural(uncontacted, 'invitado sin', 'invitados sin')} recibir nada` : 'Todos han recibido algún mensaje', msgBtn('invitacion', 'uncontacted', 'Mandar invitación')) : ''}
        ${s.invited ? step(!(s.pending + s.maybe), s.pending + s.maybe ? `${s.pending + s.maybe} aún no han confirmado` : 'Todos han respondido', msgBtn('recordatorio', 'pending', 'Recordárselo')) : ''}
        ${ev.gift_enabled && s.yes ? step(!giftPendingYes, giftPendingYes ? `${plural(giftPendingYes, 'asistente no ha', 'asistentes no han')} dicho nada del regalo` : 'Regalo respondido por todos los que vienen', msgBtn('regalo', 'gift_pending', 'Preguntar')) : ''}
        ${s.yes ? `<li><span>📍 Mandar la información final a quienes vienen</span>${msgBtn('info', 'yes', 'Preparar')}</li>` : ''}
      </ul></div>
      <div class="card"><h2>Por grupos</h2>${s.groups.length ? `<div class="scroll-x"><table class="simple">
        <thead><tr><th>Grupo</th><th class="num">Invitados</th><th class="num">Vienen</th><th class="num">No</th><th class="num">Sin resp.</th>${ev.gift_enabled ? '<th class="num">Regalo</th>' : ''}</tr></thead>
        <tbody>${s.groups.map(g => `<tr><td><span class="chip">${esc(g.group)}</span></td><td class="num">${g.invited}</td><td class="num"><strong>${g.people}</strong></td><td class="num">${g.no}</td><td class="num">${g.pending + g.maybe}</td>${ev.gift_enabled ? `<td class="num">${g.gift_yes} · ${money(g.gift_total) || '0 €'}</td>` : ''}</tr>`).join('')}</tbody>
      </table></div>` : '<p class="muted">Cuando añadas invitados con su grupo (familia, amigos de la carrera, del pueblo…) verás aquí el reparto.</p>'}</div>
    </div>`;
  $('#share-copy', el).addEventListener('click', () => copyText(ev.public_url, 'Enlace para apuntarse copiado'));
  $('#share-url', el).addEventListener('focus', e => e.target.select());
  $$('[data-go]', el).forEach(btn => btn.addEventListener('click', () => go(btn.dataset.go)));
  $$('[data-go-msg]', el).forEach(btn => btn.addEventListener('click', () => {
    const t = S.bundle.templates.find(x => x.kind === btn.dataset.goMsg);
    S.msg.tplId = t ? t.id : null; S.msg.audience = btn.dataset.aud; S.msg.queue = null;
    go('mensajes');
  }));
}

// ─── Invitados ─────────────────────────────────────────────────────────────────
function filteredPeople() {
  const { q, group, status } = S.people;
  const needle = q.trim().toLowerCase();
  return S.bundle.attendees.filter(a => {
    if (group === '__none' ? a.group_name : group && (a.group_name || '').toLowerCase() !== group.toLowerCase()) return false;
    if (status) {
      if (status.startsWith('gift_') ? a.gift !== status.slice(5) : a.rsvp !== status) return false;
    }
    if (needle && ![a.name, a.email, a.phone, a.group_name, a.relationship].some(v => (v || '').toLowerCase().includes(needle))) return false;
    return true;
  });
}

function tabPeople(el) {
  const b = S.bundle;
  if (!S.quickTplId && b.templates.length) S.quickTplId = (b.templates.find(t => t.kind === 'invitacion') || b.templates[0]).id;
  el.innerHTML = `
    <div class="toolbar">
      <input class="grow" type="search" id="pq" placeholder="Buscar por nombre, móvil, email, relación…" value="${esc(S.people.q)}">
      <select id="pstatus">
        <option value="">Todas las respuestas</option>
        ${Object.entries(RSVP).map(([k, v]) => `<option value="${k}"${S.people.status === k ? ' selected' : ''}>${v}</option>`).join('')}
        ${b.event.gift_enabled ? `<option value="gift_yes"${S.people.status === 'gift_yes' ? ' selected' : ''}>Participan en el regalo</option><option value="gift_pending"${S.people.status === 'gift_pending' ? ' selected' : ''}>Regalo sin responder</option>` : ''}
      </select>
      <button class="btn btn-primary btn-sm" type="button" id="padd">+ Añadir</button>
      <button class="btn btn-ghost btn-sm" type="button" id="ppaste">Pegar lista</button>
    </div>
    <div class="group-chips" id="pgroups"></div>
    ${b.templates.length ? `<div class="quick-tpl">${ICON.wa.replace('<svg', '<svg width="16" height="16" style="color:var(--wa)"')}
      Mensaje para los botones de WhatsApp y email:
      <select id="quick-tpl">${b.templates.map(t => `<option value="${t.id}"${t.id === S.quickTplId ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
      <span class="hint">Cada uno lleva su enlace personal.</span></div>` : ''}
    <div id="plist"></div>
    <div id="bulk"></div>`;

  $('#pq', el).addEventListener('input', e => { S.people.q = e.target.value; drawPeople(); });
  $('#pstatus', el).addEventListener('change', e => { S.people.status = e.target.value; drawPeople(); });
  $('#padd', el).addEventListener('click', () => openPerson(null));
  $('#ppaste', el).addEventListener('click', openPaste);
  const qt = $('#quick-tpl', el);
  if (qt) qt.addEventListener('change', e => { S.quickTplId = Number(e.target.value); loadQuick(); });
  drawPeople();
  loadQuick();
}

function drawGroupChips() {
  const b = S.bundle, box = $('#pgroups');
  if (!box) return;
  const none = b.attendees.filter(a => !a.group_name).length;
  const chip = (val, label, n) => `<span class="chip${S.people.group === val ? ' on' : ''}" data-g="${esc(val)}">${esc(label)} · ${n}</span>`;
  box.innerHTML = b.attendees.length ? chip('', 'Todos', b.attendees.length) + b.groups.map(g => chip(g.name, g.name, g.n)).join('') + (none && b.groups.length ? chip('__none', 'Sin grupo', none) : '') : '';
  $$('.chip', box).forEach(c => c.addEventListener('click', () => { S.people.group = c.dataset.g; drawPeople(); }));
}

function drawPeople() {
  drawGroupChips();
  const list = $('#plist');
  const b = S.bundle;
  if (!b.attendees.length) {
    list.innerHTML = `<div class="card empty"><span class="big">👥</span><p>Añade a la gente: nombre, teléfono, email y grupo (familia, amigos del pueblo, de la carrera…).<br>Si la tienes en una hoja o en el móvil, usa <strong>Pegar lista</strong>.</p></div>`;
    drawBulk();
    return;
  }
  const rows = filteredPeople();
  const allSel = rows.length && rows.every(a => S.selected.has(a.id));
  list.innerHTML = `<div class="people">
    <div class="person head"><input type="checkbox" id="psel-all" ${allSel ? 'checked' : ''} aria-label="Seleccionar todos"><div>Nombre</div><div>Teléfono</div><div>Email</div><div>Asiste</div><div>${b.event.gift_enabled ? 'Regalo' : ''}</div><div></div></div>
    ${rows.map(personRow).join('') || '<p class="empty">Nadie coincide con el filtro.</p>'}
  </div>`;
  const sa = $('#psel-all', list);
  if (sa) sa.addEventListener('change', () => { rows.forEach(a => sa.checked ? S.selected.add(a.id) : S.selected.delete(a.id)); drawPeople(); });
  $$('[data-sel]', list).forEach(c => c.addEventListener('change', () => {
    const id = Number(c.dataset.sel); c.checked ? S.selected.add(id) : S.selected.delete(id); drawBulk();
  }));
  $$('[data-copy]', list).forEach(btn => btn.addEventListener('click', () => copyText(btn.dataset.copy, btn.dataset.what)));
  $$('[data-rsvp]', list).forEach(sel => sel.addEventListener('change', () => updatePerson(Number(sel.dataset.rsvp), { rsvp: sel.value })));
  $$('[data-gift]', list).forEach(sel => sel.addEventListener('change', () => updatePerson(Number(sel.dataset.gift), { gift: sel.value })));
  $$('[data-mail]', list).forEach(btn => btn.addEventListener('click', () => openCompose([Number(btn.dataset.mail)])));
  $$('[data-edit]', list).forEach(btn => btn.addEventListener('click', () => openPerson(b.attendees.find(a => a.id === Number(btn.dataset.edit)))));
  $$('[data-del]', list).forEach(btn => btn.addEventListener('click', () => {
    const a = b.attendees.find(x => x.id === Number(btn.dataset.del));
    if (confirm(`¿Quitar a ${a.name} de la lista? Se borran también sus respuestas y votos.`)) act('DELETE', `/attendees/${a.id}`, undefined, 'Quitado de la lista');
  }));
  $$('a[data-wa]', list).forEach(a => a.addEventListener('click', () => {
    logContact(Number(a.dataset.wa), 'whatsapp');
    a.classList.add('done');
  }));
  applyQuick();
  drawBulk();
}

function kindLabel(id) { return (S.meta.link_kinds.find(k => k.id === id) || { label: id }).label; }
function linksOf(attendeeId) {
  return S.bundle.links.filter(l => l.attendee_id === attendeeId).map(l => `${kindLabel(l.kind).toLowerCase()} ${l.other_name}`);
}

function personRow(a) {
  const gift = S.bundle.event.gift_enabled;
  const sub = [
    a.relationship || '',
    ...linksOf(a.id),
    a.source === 'signup' ? 'se apuntó por el enlace' : '',
    a.last_contacted_at ? `contactado ${when(a.last_contacted_at)}` : '',
  ].filter(Boolean).join(' · ');
  const contact = (val, what, cls) => val
    ? `<div class="p-contact ${cls}"><span title="${esc(val)}">${esc(val)}</span><button class="copy" type="button" data-copy="${esc(val)}" data-what="${what} copiado" title="Copiar">${ICON.copy}</button></div>`
    : `<div class="p-contact ${cls} muted">—</div>`;
  return `<div class="person">
    <input type="checkbox" data-sel="${a.id}" ${S.selected.has(a.id) ? 'checked' : ''} aria-label="Seleccionar ${esc(a.name)}">
    <div class="p-name">${esc(a.name)} ${a.group_name ? `<span class="chip">${esc(a.group_name)}</span>` : ''}${sub ? `<small>${esc(sub)}</small>` : ''}${a.guest_message ? `<small>💬 «${esc(a.guest_message)}»</small>` : ''}</div>
    ${contact(a.phone, 'Teléfono', 'p-phone')}
    ${contact(a.email, 'Email', 'p-email')}
    <div class="p-status"><select class="${a.rsvp}" data-rsvp="${a.id}" aria-label="Asistencia">${Object.entries(RSVP).map(([k, v]) => `<option value="${k}"${a.rsvp === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
    <div class="p-status">${gift ? `<select data-gift="${a.id}" aria-label="Regalo">${Object.entries(GIFT).map(([k, v]) => `<option value="${k}"${a.gift === k ? ' selected' : ''}>${v}</option>`).join('')}</select>${a.gift === 'yes' && Number.isFinite(a.gift_amount) ? ` <span class="hint">${money(a.gift_amount)}</span>` : ''}` : ''}</div>
    <div class="p-actions">
      <a class="icon-btn wa${a.wa_number ? '' : ' is-disabled'}" data-wa="${a.id}" target="_blank" rel="noopener" title="${a.wa_number ? 'Abrir WhatsApp con el mensaje' : 'Sin teléfono válido'}" ${a.wa_number ? `href="https://wa.me/${a.wa_number}"` : ''}>${ICON.wa}</a>
      <button class="icon-btn mail" type="button" data-mail="${a.id}" title="Escribir email">${ICON.mail}</button>
      <button class="icon-btn" type="button" data-copy="${esc(a.personal_url)}" data-what="Enlace personal" title="Copiar su enlace personal">${ICON.link}</button>
      <button class="icon-btn" type="button" data-edit="${a.id}" title="Editar">${ICON.edit}</button>
      <button class="icon-btn" type="button" data-del="${a.id}" title="Quitar">${ICON.trash}</button>
    </div>
  </div>`;
}

// Los mensajes ya personalizados se piden de una vez y se ponen en el href: abrir
// WhatsApp DESPUÉS de un fetch lo bloquea Safari en el iPhone.
async function loadQuick() {
  if (!S.quickTplId) return;
  try {
    const r = await api('POST', `/events/${S.bundle.event.id}/render`, { template_id: S.quickTplId });
    S.quick = new Map(r.attendees.map(x => [x.attendee_id, { ...x, name: r.name }]));
    applyQuick();
  } catch (e) { toast(e.message, true); }
}

function applyQuick() {
  $$('a[data-wa]').forEach(a => {
    const m = S.quick.get(Number(a.dataset.wa));
    if (m && m.whatsapp_url) a.href = m.whatsapp_url;
  });
}

function logContact(attendeeId, channel, templateName) {
  const name = templateName || (S.quick.get(attendeeId) || {}).name || '';
  fetch(`${API}/events/${S.bundle.event.id}/log`, {
    method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ attendee_id: attendeeId, channel, template_name: name }),
  }).catch(() => {});
}

function drawBulk() {
  const box = $('#bulk');
  if (!box) return;
  const n = S.selected.size;
  if (!n) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="bulkbar"><strong>${plural(n, 'seleccionado', 'seleccionados')}</strong>
    <button class="btn btn-primary btn-sm" type="button" id="bulk-mail">✉ Email</button>
    <button class="btn btn-wa btn-sm" type="button" id="bulk-wa">WhatsApp uno a uno</button>
    <button class="btn btn-ghost btn-sm" type="button" id="bulk-group">Cambiar grupo</button>
    <button class="btn btn-ghost btn-sm" type="button" id="bulk-clear">Quitar selección</button></div>`;
  $('#bulk-mail').addEventListener('click', () => openCompose([...S.selected]));
  $('#bulk-wa').addEventListener('click', () => { S.msg.audience = 'selected'; S.msg.tplId = S.quickTplId; S.msg.queue = null; go('mensajes'); });
  $('#bulk-clear').addEventListener('click', () => { S.selected.clear(); drawPeople(); });
  $('#bulk-group').addEventListener('click', async () => {
    const g = prompt('Nuevo grupo para los seleccionados (vacío = sin grupo):', '');
    if (g === null) return;
    for (const id of S.selected) {
      try { setBundle(await api('PUT', `/events/${S.bundle.event.id}/attendees/${id}`, { group_name: g })); }
      catch (e) { toast(e.message, true); break; }
    }
    renderEvent(); toast('Grupo cambiado ✓');
  });
}

async function updatePerson(id, fields) {
  try { setBundle(await api('PUT', `/events/${S.bundle.event.id}/attendees/${id}`, fields)); drawPeople(); toast('Guardado ✓'); }
  catch (e) { toast(e.message, true); }
}

function groupOptions() { return S.bundle.groups.map(g => `<option value="${esc(g.name)}">`).join(''); }

function openPerson(a) {
  const ed = !!a; a = a || { rsvp: 'pending', gift: 'pending' };
  const b = S.bundle, gift = b.event.gift_enabled;
  const links = ed ? b.links.filter(l => l.attendee_id === a.id) : [];
  const others = ed ? b.attendees.filter(x => x.id !== a.id) : [];
  openModal({
    title: ed ? `Editar · ${a.name}` : 'Añadir persona',
    body: `<form id="f-person" autocomplete="off">
      <div class="row">
        <div class="field"><label for="pp-first">Nombre *</label><input type="text" id="pp-first" required maxlength="60" value="${esc(a.first_name || '')}"></div>
        <div class="field"><label for="pp-last">Apellidos</label><input type="text" id="pp-last" maxlength="90" value="${esc(a.last_name || '')}"></div>
      </div>
      <div class="row">
        <div class="field"><label for="pp-phone">Móvil</label><input type="tel" id="pp-phone" maxlength="40" value="${esc(a.phone || '')}" placeholder="600 11 22 33"><span class="hint">Sin prefijo se entiende +34.</span></div>
        <div class="field"><label for="pp-email">Email</label><input type="email" id="pp-email" maxlength="200" value="${esc(a.email || '')}"></div>
      </div>
      <div class="field"><label for="pp-rel">Relación con ${esc(b.event.honoree_name || 'quien celebra')}</label><input type="text" id="pp-rel" maxlength="120" value="${esc(a.relationship || '')}" placeholder="Hermana, amigo de la carrera, compañera de trabajo…"></div>
      <div class="field"><label for="pp-group">Grupo (para ordenar)</label><input type="text" id="pp-group" list="pp-groups" maxlength="60" value="${esc(a.group_name || '')}" placeholder="Familia, Amigos del pueblo, Carrera…"><datalist id="pp-groups">${groupOptions()}</datalist></div>
      <div class="row">
        <div class="field"><label for="pp-rsvp">¿Viene?</label><select id="pp-rsvp">${Object.entries(RSVP).map(([k, v]) => `<option value="${k}"${a.rsvp === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
        ${gift ? `<div class="field"><label for="pp-gift">Regalo</label><select id="pp-gift">${Object.entries({ pending: 'Sin responder', yes: 'Participa', no: 'No participa' }).map(([k, v]) => `<option value="${k}"${a.gift === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
        <div class="field"><label for="pp-amount">Aportación (€)</label><input type="number" id="pp-amount" min="0" step="0.5" value="${Number.isFinite(a.gift_amount) ? a.gift_amount : ''}"></div>` : ''}
      </div>
      <div class="field"><label for="pp-notes">Notas privadas</label><textarea id="pp-notes" rows="2" maxlength="1000">${esc(a.notes || '')}</textarea><span class="hint">Sólo las ves tú.</span></div>
    </form>
    ${ed ? `<div class="field"><span class="label">Vínculos con otras personas de la lista</span>
      <div id="pp-links">${links.map(l => `<div class="link-row"><span>${esc(kindLabel(l.kind))} <strong>${esc(l.other_name)}</strong></span><button class="copy" type="button" data-unlink="${l.id}" title="Quitar">✕</button></div>`).join('') || '<p class="hint" style="margin:2px 0 8px">Ninguno. Por ejemplo: «Acompañante de Luis», «Amigo/a de Marta».</p>'}</div>
      ${others.length ? `<div class="link-add"><select id="pp-kind">${S.meta.link_kinds.map(k => `<option value="${k.id}">${esc(k.label)}</option>`).join('')}</select>
        <select id="pp-other">${others.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>
        <button class="btn btn-ghost btn-sm" type="button" id="pp-link">Añadir vínculo</button></div>` : ''}
    </div>
    <div class="notice">${a.consent_at ? `🔒 Aceptó el uso de sus datos el ${esc(when(a.consent_at))}.` : '🔓 Aún no ha aceptado el uso de sus datos: se le pedirá la primera vez que abra su enlace.'}<br>
      Su enlace personal: <a href="${esc(a.personal_url)}" target="_blank" rel="noopener">${esc(a.personal_url)}</a></div>` : ''}`,
    footer: `<button class="btn btn-ghost" type="button" data-close>Cancelar</button><button class="btn btn-primary" type="submit" form="f-person">${ed ? 'Guardar' : 'Añadir'}</button>`,
    onMount: el => {
      $('[data-close]', el).addEventListener('click', closeModal);
      $$('[data-unlink]', el).forEach(x => x.addEventListener('click', async () => {
        if (await act('DELETE', `/links/${x.dataset.unlink}`)) openPerson(S.bundle.attendees.find(z => z.id === a.id));
      }));
      const add = $('#pp-link', el);
      if (add) add.addEventListener('click', async () => {
        if (await act('POST', '/links', { attendee_id: a.id, other_id: Number($('#pp-other', el).value), kind: $('#pp-kind', el).value }, 'Vínculo añadido ✓')) {
          openPerson(S.bundle.attendees.find(z => z.id === a.id));
        }
      });
      $('#f-person', el).addEventListener('submit', async e => {
        e.preventDefault();
        const body = {
          first_name: $('#pp-first', el).value, last_name: $('#pp-last', el).value,
          phone: $('#pp-phone', el).value, email: $('#pp-email', el).value, relationship: $('#pp-rel', el).value,
          group_name: $('#pp-group', el).value, rsvp: $('#pp-rsvp', el).value, notes: $('#pp-notes', el).value,
        };
        if (gift) { body.gift = $('#pp-gift', el).value; body.gift_amount = $('#pp-amount', el).value; }
        const who = [body.first_name, body.last_name].filter(Boolean).join(' ');
        const r = await act(ed ? 'PUT' : 'POST', ed ? `/attendees/${a.id}` : '/attendees', body, ed ? 'Guardado ✓' : `${who} añadido ✓`);
        if (r) { if (ed) closeModal(); else openPerson(null); }
      });
    },
  });
}

function openPaste() {
  openModal({
    title: 'Pegar una lista de invitados', wide: true,
    body: `<p class="muted" style="margin-top:0">Una persona por línea. Los datos separados por <strong>;</strong>, tabulador (copiado de Excel) o coma, en el orden que sea: se reconoce qué es el email y qué el teléfono. Lo primero que no sea ni una cosa ni otra es el nombre, y lo siguiente, el grupo.</p>
      <div class="field"><textarea id="paste-text" rows="9" placeholder="Ana García; 600 11 22 33; ana@correo.com; Familia&#10;Luis Pérez; luis@correo.com&#10;Marta Ruiz; 611 222 333"></textarea></div>
      <div class="field"><label for="paste-group">Grupo para quien no traiga uno</label><input type="text" id="paste-group" list="paste-groups" maxlength="60"><datalist id="paste-groups">${groupOptions()}</datalist></div>
      <div id="paste-out"></div>`,
    footer: '<button class="btn btn-ghost" type="button" data-close>Cerrar</button><button class="btn btn-primary" type="button" id="paste-go">Añadir a la lista</button>',
    onMount: el => {
      $('[data-close]', el).addEventListener('click', closeModal);
      $('#paste-go', el).addEventListener('click', async () => {
        try {
          const r = await api('POST', `/events/${S.bundle.event.id}/attendees/bulk`, { text: $('#paste-text', el).value, group_name: $('#paste-group', el).value });
          setBundle(r.bundle);
          if (r.skipped.length) {
            $('#paste-out', el).innerHTML = `<div class="notice">Añadidos: <strong>${r.added}</strong>. No añadidas:<ul>${r.skipped.map(s => `<li>línea ${s.line}: ${esc(s.reason)}</li>`).join('')}</ul></div>`;
            renderEventKeepModal();
          } else { closeModal(); renderEvent(); toast(`${plural(r.added, 'persona añadida', 'personas añadidas')} ✓`); }
        } catch (e) { toast(e.message, true); }
      });
    },
  });
}

// Repinta el fondo dejando el modal abierto.
function renderEventKeepModal() { const m = modalEl; modalEl = null; renderEvent(); modalEl = m; }

// ─── Componer email (uno o varios) ─────────────────────────────────────────────
function openCompose(ids, presetTplId) {
  const b = S.bundle;
  const people = b.attendees.filter(a => ids.includes(a.id));
  const noEmail = people.filter(a => !a.email);
  const tpl = b.templates.find(t => t.id === (presetTplId || S.quickTplId)) || b.templates[0] || { id: '', subject: '', body: '' };
  const hasDate = !!b.event.event_date;
  openModal({
    title: people.length === 1 ? `Email a ${people[0].name}` : `Email a ${plural(people.length, 'persona', 'personas')}`, wide: true,
    body: `<div class="two">
      <div>
        <div class="field"><label for="c-tpl">Plantilla</label><select id="c-tpl">${b.templates.map(t => `<option value="${t.id}"${t.id === tpl.id ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}<option value="">— En blanco —</option></select></div>
        <div class="field"><label for="c-subj">Asunto</label><input type="text" id="c-subj" value="${esc(tpl.subject)}"></div>
        <div class="field"><label for="c-body">Texto</label><textarea id="c-body" rows="12">${esc(tpl.body)}</textarea></div>
        <div class="vars" id="c-vars">${varButtons()}</div>
        ${hasDate ? '<label class="check"><input type="checkbox" id="c-ics" checked> Adjuntar la cita para el calendario (.ics)</label>' : ''}
        ${noEmail.length ? `<div class="notice err">${plural(noEmail.length, 'persona no tiene', 'personas no tienen')} email: ${esc(noEmail.map(a => a.name).join(', '))}.</div>` : ''}
        ${S.meta.smtp ? '' : '<div class="notice err">El servidor no tiene el envío de emails configurado: usa «Abrir en mi correo».</div>'}
      </div>
      <div><span class="label">Así le llega a ${esc(people[0] ? people[0].name : '')}</span><div class="preview" style="background:#F3F4F6;margin-top:6px"><div class="bubble" style="background:#fff" id="c-prev">…</div></div></div>
    </div><div id="c-result"></div>`,
    footer: `${people.length === 1 && people[0].email ? '<a class="btn btn-ghost" id="c-mailto" href="#">Abrir en mi correo</a>' : ''}
      <button class="btn btn-primary" type="button" id="c-send" ${S.meta.smtp && people.length > noEmail.length ? '' : 'disabled'}>Enviar desde la app (${people.length - noEmail.length})</button>`,
    onMount: el => {
      const subj = $('#c-subj', el), body = $('#c-body', el);
      let lastFocus = body;
      [subj, body].forEach(x => x.addEventListener('focus', () => { lastFocus = x; }));
      wireVarButtons($('#c-vars', el), () => lastFocus, () => refresh());
      $('#c-tpl', el).addEventListener('change', e => {
        const t = b.templates.find(x => x.id === Number(e.target.value));
        subj.value = t ? t.subject : ''; body.value = t ? t.body : ''; refresh();
      });
      let timer = null, current = null;
      const refresh = () => { clearTimeout(timer); timer = setTimeout(async () => {
        try {
          const r = await api('POST', `/events/${b.event.id}/render`, { subject: subj.value, body: body.value, attendee_ids: [people[0].id] });
          current = r.attendees[0];
          $('#c-prev', el).innerHTML = `<div class="preview-subj">${esc(current.subject)}</div>${esc(current.body)}`;
          const mt = $('#c-mailto', el); if (mt) mt.href = current.mailto_url;
        } catch (e) { $('#c-prev', el).textContent = e.message; }
      }, 250); };
      [subj, body].forEach(x => x.addEventListener('input', refresh));
      refresh();
      const mt = $('#c-mailto', el);
      if (mt) mt.addEventListener('click', () => logContact(people[0].id, 'email', $('#c-tpl', el).selectedOptions[0].textContent));
      $('#c-send', el).addEventListener('click', async e => {
        const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Enviando…';
        const tplId = Number($('#c-tpl', el).value) || undefined;
        try {
          const r = await api('POST', `/events/${b.event.id}/send-email`, {
            template_id: tplId, subject: subj.value, body: body.value, attendee_ids: people.map(a => a.id),
            attach_ics: hasDate ? $('#c-ics', el).checked : false,
          });
          setBundle(r.bundle); renderEventKeepModal();
          $('#c-result', el).innerHTML = `<div class="notice ${r.failed ? 'err' : 'ok'}" style="margin-top:12px">Enviados: <strong>${r.sent}</strong>${r.failed ? ` · Fallidos: <strong>${r.failed}</strong><ul>${r.results.filter(x => !x.ok).map(x => `<li>${esc(x.name)}: ${esc(x.error)}</li>`).join('')}</ul>` : ''}</div>`;
          btn.textContent = 'Enviado ✓';
        } catch (err) { toast(err.message, true); btn.disabled = false; btn.textContent = 'Enviar desde la app'; }
      });
    },
  });
}

function varButtons() { return S.meta.variables.map(([k, d]) => `<button type="button" data-var="${k}" title="${esc(d)}">{${k}}</button>`).join(''); }
function wireVarButtons(box, getTarget, after) {
  $$('button[data-var]', box).forEach(btn => btn.addEventListener('mousedown', e => {
    e.preventDefault();
    const t = getTarget(); const ins = `{${btn.dataset.var}}`;
    const s = t.selectionStart ?? t.value.length, en = t.selectionEnd ?? t.value.length;
    t.value = t.value.slice(0, s) + ins + t.value.slice(en);
    t.focus(); t.selectionStart = t.selectionEnd = s + ins.length;
    if (after) after();
  }));
}

// ─── Mensajes ──────────────────────────────────────────────────────────────────
function audienceList() {
  const b = S.bundle, aud = S.msg.audience;
  const all = b.attendees;
  if (aud === 'selected') return all.filter(a => S.selected.has(a.id));
  if (aud === 'pending') return all.filter(a => a.rsvp === 'pending' || a.rsvp === 'maybe');
  if (aud === 'yes') return all.filter(a => a.rsvp === 'yes');
  if (aud === 'no') return all.filter(a => a.rsvp === 'no');
  if (aud === 'gift_pending') return all.filter(a => a.rsvp !== 'no' && a.gift === 'pending');
  if (aud === 'uncontacted') return all.filter(a => !a.last_contacted_at);
  if (aud.startsWith('group:')) return all.filter(a => (a.group_name || '') === aud.slice(6));
  return all;
}

function tabMessages(el) {
  const b = S.bundle;
  const isNew = S.msg.tplId === -1 || !b.templates.length;
  if (!isNew && !b.templates.find(t => t.id === S.msg.tplId)) S.msg.tplId = b.templates[0].id;
  const t = (!isNew && b.templates.find(x => x.id === S.msg.tplId)) || { id: null, name: '', subject: '', body: '' };
  const audiences = [['all', 'Todos'], ['uncontacted', 'Aún sin contactar'], ['pending', 'Sin confirmar'], ['yes', 'Los que vienen'], ['no', 'Los que no vienen'],
    ...(b.event.gift_enabled ? [['gift_pending', 'Sin responder al regalo']] : []),
    ...b.groups.map(g => [`group:${g.name}`, `Grupo: ${g.name}`]),
    ...(S.selected.size ? [['selected', `Seleccionados en Invitados (${S.selected.size})`]] : [])];
  if (!audiences.find(([k]) => k === S.msg.audience)) S.msg.audience = 'all';

  el.innerHTML = `<div class="two">
    <div class="card"><h2>Plantillas</h2>
      <div class="tpl-list">${b.templates.map(x => `<button class="tpl-item${x.id === t.id ? ' on' : ''}" type="button" data-tpl="${x.id}"><span>${esc(x.name)}</span><span class="hint">${esc(x.subject).slice(0, 40)}</span></button>`).join('')}
        <button class="tpl-item${isNew ? ' on' : ''}" type="button" id="tpl-new"><span>+ Nueva plantilla</span></button></div>
      <form id="f-tpl">
        <div class="field"><label for="t-name">Nombre</label><input type="text" id="t-name" maxlength="80" value="${esc(t.name)}" required></div>
        <div class="field"><label for="t-subj">Asunto (email)</label><input type="text" id="t-subj" maxlength="200" value="${esc(t.subject)}"></div>
        <div class="field"><label for="t-body">Texto</label><textarea id="t-body" rows="12" maxlength="5000">${esc(t.body)}</textarea>
          <span class="hint">Pulsa una variable para insertarla. Una línea cuyo dato esté vacío no sale.</span></div>
        <div class="vars" id="t-vars">${varButtons()}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary btn-sm" type="submit">${t.id ? 'Guardar plantilla' : 'Crear plantilla'}</button>
          ${t.id ? '<button class="btn btn-danger btn-sm" type="button" id="tpl-del">Borrar</button>' : ''}</div>
      </form>
    </div>
    <div>
      <div class="card"><h2>Enviar «${esc(t.name || '…')}»</h2>
        <div class="field"><label for="m-aud">A quién</label><select id="m-aud">${audiences.map(([k, v]) => `<option value="${esc(k)}"${k === S.msg.audience ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
        <p class="muted" id="m-count"></p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary" type="button" id="m-mail">✉ Email…</button>
          <button class="btn btn-wa" type="button" id="m-wa">${ICON.wa.replace('<svg', '<svg width="16" height="16"')} WhatsApp uno a uno</button>
        </div>
        <div id="m-queue" style="margin-top:14px"></div>
      </div>
      <div class="card"><h3>Mandarlo a un grupo de WhatsApp</h3>
        <p class="muted" style="margin-top:0">WhatsApp no deja que una web escriba directamente en un grupo. Este botón abre WhatsApp con el mensaje ya escrito y <strong>tú eliges el grupo</strong>. Al grupo va el enlace de la página pública, no los personales.</p>
        <div class="preview"><div class="bubble" id="m-gprev">…</div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <a class="btn btn-wa btn-sm" id="m-gwa" target="_blank" rel="noopener" href="#">Abrir WhatsApp y elegir grupo</a>
          <button class="btn btn-ghost btn-sm" type="button" id="m-gcopy">Copiar texto</button>
        </div>
      </div>
      <div class="card"><h3>Últimos mensajes</h3>${b.messages.length ? `<div class="log"><ul>${b.messages.map(m => `<li>${m.channel === 'email' ? '✉' : '🟢'} ${esc(when(m.created_at))} · <strong>${esc(m.attendee_name || 'grupo')}</strong> · ${esc(m.template_name || '')} ${m.status === 'error' ? `<span class="pill no" title="${esc(m.error || '')}">error</span>` : m.status === 'opened' ? '<span class="hint">abierto WhatsApp/correo</span>' : '<span class="pill yes">enviado</span>'}</li>`).join('')}</ul></div>` : '<p class="muted">Todavía nada.</p>'}</div>
    </div>
  </div>`;

  $$('[data-tpl]', el).forEach(btn => btn.addEventListener('click', () => { S.msg.tplId = Number(btn.dataset.tpl); S.msg.queue = null; renderEvent(); }));
  $('#tpl-new', el).addEventListener('click', () => { S.msg.tplId = -1; S.msg.queue = null; renderEvent(); $('#t-name').focus(); });
  const body = $('#t-body', el), subj = $('#t-subj', el);
  let lastFocus = body;
  [subj, body].forEach(x => x.addEventListener('focus', () => { lastFocus = x; }));
  wireVarButtons($('#t-vars', el), () => lastFocus);
  $('#f-tpl', el).addEventListener('submit', async e => {
    e.preventDefault();
    const payload = { name: $('#t-name', el).value, subject: subj.value, body: body.value };
    const r = t.id ? await act('PUT', `/templates/${t.id}`, payload, 'Plantilla guardada ✓') : await act('POST', '/templates', payload, 'Plantilla creada ✓');
    if (r && !t.id) { S.msg.tplId = S.bundle.templates[S.bundle.templates.length - 1].id; renderEvent(); }
  });
  const del = $('#tpl-del', el);
  if (del) del.addEventListener('click', () => { if (confirm(`¿Borrar la plantilla «${t.name}»?`)) act('DELETE', `/templates/${t.id}`, undefined, 'Plantilla borrada'); });

  $('#m-aud', el).addEventListener('change', e => { S.msg.audience = e.target.value; S.msg.queue = null; renderEvent(); });
  const people = audienceList();
  const withMail = people.filter(a => a.email).length, withWa = people.filter(a => a.wa_number).length;
  $('#m-count', el).textContent = `${plural(people.length, 'persona', 'personas')} · ${withMail} con email · ${withWa} con WhatsApp`;
  $('#m-mail', el).disabled = !t.id || !people.length;
  $('#m-wa', el).disabled = !t.id || !withWa;
  $('#m-mail', el).addEventListener('click', () => openCompose(people.map(a => a.id), t.id));
  $('#m-wa', el).addEventListener('click', () => buildQueue(t, people));
  if (S.msg.queue) drawQueue();

  if (t.id) {
    api('POST', `/events/${b.event.id}/render`, { template_id: t.id, attendee_ids: [] }).then(r => {
      $('#m-gprev', el).textContent = r.group.body;
      $('#m-gwa', el).href = r.group.whatsapp_url;
      $('#m-gwa', el).addEventListener('click', () => logContact(null, 'whatsapp', t.name));
      $('#m-gcopy', el).addEventListener('click', () => copyText(r.group.body, 'Texto copiado'));
    }).catch(e2 => { $('#m-gprev', el).textContent = e2.message; });
  }
}

async function buildQueue(t, people) {
  try {
    const r = await api('POST', `/events/${S.bundle.event.id}/render`, { template_id: t.id, attendee_ids: people.map(a => a.id) });
    S.msg.queue = { name: r.name, rows: r.attendees };
    drawQueue();
  } catch (e) { toast(e.message, true); }
}

function drawQueue() {
  const box = $('#m-queue');
  if (!box || !S.msg.queue) return;
  const byId = new Map(S.bundle.attendees.map(a => [a.id, a]));
  const rows = S.msg.queue.rows;
  const done = rows.filter(r => S.msg.waDone.has(r.attendee_id)).length;
  box.innerHTML = `<p class="hint">Pulsa cada botón: se abre WhatsApp con su mensaje y su enlace; dale a enviar y vuelve aquí. Hechos: ${done} de ${rows.filter(r => r.whatsapp_url).length}.</p>
    <div class="queue">${rows.map(r => {
      const a = byId.get(r.attendee_id) || { name: '?' };
      const ok = S.msg.waDone.has(r.attendee_id);
      return `<div class="queue-row${ok ? ' done' : ''}"><span><strong>${esc(a.name)}</strong> ${a.group_name ? `<span class="chip">${esc(a.group_name)}</span>` : ''}</span>
        ${r.whatsapp_url ? `<a class="btn btn-wa btn-sm" href="${esc(r.whatsapp_url)}" target="_blank" rel="noopener" data-q="${r.attendee_id}">${ok ? 'Abrir otra vez' : 'Abrir WhatsApp'}</a>` : '<span class="hint">sin teléfono</span>'}</div>`;
    }).join('')}</div>`;
  $$('a[data-q]', box).forEach(a => a.addEventListener('click', () => {
    const id = Number(a.dataset.q);
    S.msg.waDone.add(id);
    logContact(id, 'whatsapp', S.msg.queue.name);
    setTimeout(drawQueue, 50);
  }));
}

// ─── Votaciones ────────────────────────────────────────────────────────────────
function pollHtml(p, owner) {
  const max = Math.max(1, ...p.options.map(o => o.votes));
  const total = p.options.reduce((s, o) => s + o.votes, 0);
  return `<div class="poll"><div class="poll-q">${esc(p.question)} ${p.multiple ? '<span class="chip">varias respuestas</span>' : ''} ${p.closed ? '<span class="pill pending">cerrada</span>' : ''}</div>
    ${p.options.map(o => `<div class="poll-opt"><span class="poll-text">${esc(o.text)}</span><span class="hint">${o.votes}${total ? ` · ${Math.round((o.votes / total) * 100)}%` : ''}</span><div class="bar"><span style="width:${(o.votes / max) * 100}%"></span></div></div>`).join('')}
    <div class="hint">${plural(p.voters, 'persona ha votado', 'personas han votado')}</div>
    ${owner ? `<div style="display:flex;gap:8px;margin-top:10px"><button class="btn btn-ghost btn-sm" type="button" data-close-poll="${p.id}" data-closed="${p.closed ? 0 : 1}">${p.closed ? 'Reabrir' : 'Cerrar'}</button><button class="btn btn-danger btn-sm" type="button" data-del-poll="${p.id}">Borrar</button></div>` : ''}
  </div>`;
}

function tabPolls(el) {
  const b = S.bundle;
  el.innerHTML = `<div class="two">
    <div class="card"><h2>Nueva votación</h2>
      <form id="f-poll">
        <div class="field"><label for="po-q">Pregunta</label><input type="text" id="po-q" maxlength="300" required placeholder="¿Qué preferís: cena o comida?"></div>
        <div id="po-opts"></div>
        <button class="btn btn-ghost btn-sm" type="button" id="po-more">+ Otra opción</button>
        <label class="check"><input type="checkbox" id="po-multi"> Se puede elegir más de una</label>
        <button class="btn btn-primary" type="submit">Crear votación</button>
      </form>
      <p class="hint">Los invitados votan desde su enlace personal; cada uno cuenta una vez y puede cambiar su voto.</p>
    </div>
    <div>${b.polls.length ? b.polls.map(p => pollHtml(p, true)).join('') : '<div class="card empty"><span class="big">🗳️</span><p>Sin votaciones. Ideas: fecha, sitio, menú, qué regalar…</p></div>'}</div>
  </div>`;
  const opts = $('#po-opts', el);
  const addOpt = (v = '') => {
    const n = opts.children.length + 1;
    const d = document.createElement('div'); d.className = 'field';
    d.innerHTML = `<input type="text" maxlength="160" placeholder="Opción ${n}" value="${esc(v)}">`;
    opts.appendChild(d);
  };
  addOpt(); addOpt();
  $('#po-more', el).addEventListener('click', () => addOpt());
  $('#f-poll', el).addEventListener('submit', e => {
    e.preventDefault();
    act('POST', '/polls', { question: $('#po-q', el).value, options: $$('input', opts).map(i => i.value), multiple: $('#po-multi', el).checked }, 'Votación creada ✓');
  });
  $$('[data-close-poll]', el).forEach(btn => btn.addEventListener('click', () => act('PUT', `/polls/${btn.dataset.closePoll}`, { closed: btn.dataset.closed === '1' })));
  $$('[data-del-poll]', el).forEach(btn => btn.addEventListener('click', () => { if (confirm('¿Borrar la votación y sus votos?')) act('DELETE', `/polls/${btn.dataset.delPoll}`, undefined, 'Votación borrada'); }));
}

// ─── Opiniones ─────────────────────────────────────────────────────────────────
function tabComments(el) {
  const c = S.bundle.comments;
  el.innerHTML = c.length ? `<div class="card">${c.map(x => `<div style="padding:12px 0;border-bottom:1px solid var(--line);display:flex;gap:12px;justify-content:space-between;align-items:flex-start">
      <div><strong>${esc(x.name || 'Alguien')}</strong> ${x.group_name ? `<span class="chip">${esc(x.group_name)}</span>` : ''} <span class="hint">${esc(when(x.created_at))}</span><div style="white-space:pre-wrap;margin-top:4px">${esc(x.text)}</div></div>
      <button class="icon-btn" type="button" data-del-c="${x.id}" title="Borrar">${ICON.trash}</button></div>`).join('')}</div>`
    : '<div class="card empty"><span class="big">💬</span><p>Aún no hay opiniones. Los invitados pueden escribir desde su enlace personal: ideas, mensajes para el homenajeado, propuestas…</p></div>';
  $$('[data-del-c]', el).forEach(btn => btn.addEventListener('click', () => { if (confirm('¿Borrar esta opinión?')) act('DELETE', `/comments/${btn.dataset.delC}`, undefined, 'Borrada'); }));
}

function dateNoteSuggestion(honoree, bday, party, surprise) {
  const who = String(honoree || '').trim().split(/\s+/)[0] || 'la persona homenajeada';
  const d = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) : null; };
  const real = d(bday);
  if (real === null) return '';
  const realText = new Date(real).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(',', '');
  const diff = d(party) === null ? 0 : Math.round((real - d(party)) / 86400000);
  const words = { 1: 'un día', 7: 'una semana', 14: 'dos semanas', 21: 'tres semanas' };
  const when = diff ? `lo celebramos ${words[Math.abs(diff)] || `${Math.abs(diff)} días`} ${diff > 0 ? 'antes' : 'después'}` : 'lo celebramos otro día';
  return `📅 Aunque el cumpleaños de ${who} es el ${realText}, ${when} ${surprise ? 'para que sea una auténtica sorpresa 😉' : 'para que pueda venir más gente'}.`;
}

// ─── Detalles ──────────────────────────────────────────────────────────────────
function tabDetails(el) {
  const b = S.bundle, ev = b.event, p = b.preview;
  const v = k => esc(ev[k] == null ? '' : ev[k]);
  const ck = k => (ev[k] ? 'checked' : '');
  el.innerHTML = `<form id="f-ev">
    <div class="two">
      <div>
        <div class="card"><h2>El evento</h2>
          <div class="field"><label for="d-title">Título</label><input type="text" id="d-title" maxlength="160" value="${v('title')}" required></div>
          <div class="row">
            <div class="field"><label for="d-hon">De quién</label><input type="text" id="d-hon" maxlength="120" value="${v('honoree_name')}"></div>
            <div class="field"><label for="d-age">Años que cumple</label><input type="number" id="d-age" min="0" max="150" value="${v('honoree_age')}"></div>
          </div>
          <div class="field"><label>Foto</label><div class="photo-pick"><span class="avatar">${ev.photo_url ? `<img src="${esc(ev.photo_url)}?v=${v('honoree_photo')}" alt="">` : '🎂'}</span>
            <span style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" type="button" id="d-photo-btn">Cambiar foto</button>${ev.photo_url ? '<button class="btn btn-ghost btn-sm" type="button" id="d-photo-del">Quitar</button>' : ''}<input type="file" id="d-photo" accept="image/*,.heic,.heif" hidden></span></div></div>
          <div class="field"><label for="d-sum">Descripción breve</label><textarea id="d-sum" rows="2" maxlength="600">${v('summary')}</textarea></div>
          <div class="field"><label for="d-det">En qué consiste</label><textarea id="d-det" rows="7" maxlength="5000" placeholder="Plan, menú, si es sorpresa (¡no se lo digáis!), qué llevar, dress code, cómo aparcar…">${v('details')}</textarea></div>
        </div>
        <div class="card"><h2>🤫 Sorpresa</h2>
          <label class="check"><input type="checkbox" id="d-surprise" ${ck('is_surprise')}> <span>Es una sorpresa: ${esc(ev.honoree_name || 'la persona homenajeada')} no sabe nada</span></label>
          <div class="field"><label for="d-snote">Aviso para los invitados</label><textarea id="d-snote" rows="3" maxlength="600" placeholder="${esc(b.surprise_default)}">${v('surprise_note')}</textarea>
            <span class="hint">Déjalo vacío para usar el de ejemplo. Sale arriba en la página del evento, en una franja en los emails y donde pongas <code>{sorpresa}</code> en las plantillas.</span></div>
        </div>
        <div class="card"><h2>Cuándo</h2>
          <div class="row">
            <div class="field"><label for="d-date">Fecha</label><input type="date" id="d-date" value="${v('event_date')}"></div>
            <div class="field"><label for="d-st">Empieza</label><input type="time" id="d-st" value="${v('start_time')}"></div>
            <div class="field"><label for="d-et">Termina</label><input type="time" id="d-et" value="${v('end_time')}"></div>
          </div>
          <div class="field"><label for="d-dl">Fecha límite para confirmar</label><input type="date" id="d-dl" value="${v('rsvp_deadline')}"></div>
          <div class="field"><label for="d-bday">Fecha real del cumpleaños</label><input type="date" id="d-bday" value="${v('honoree_birthday')}">
            <span class="hint">Si la fiesta no cae el mismo día.</span></div>
          <label class="check"><input type="checkbox" id="d-dnote-on" ${ck('date_note_enabled')}> <span>Enseñar a los que se apuntan una nota sobre la fecha</span></label>
          <div class="field" id="d-dnote-box"${ev.date_note_enabled ? '' : ' hidden'}><textarea id="d-dnote" rows="3" maxlength="600" placeholder="${esc(b.date_note_default || 'Pon la fecha real del cumpleaños para ver una propuesta')}">${v('date_note')}</textarea>
            <span class="hint">Sale debajo de la fecha en la página del evento. Añade el motivo que quieras (por ejemplo, que su cumpleaños cae en Semana Santa).</span></div>
        </div>
      </div>
      <div>
        <div class="card"><h2>Dónde</h2>
          <div class="field"><label for="d-pn">Sitio</label><input type="text" id="d-pn" maxlength="160" value="${v('place_name')}" placeholder="Restaurante Txoko"></div>
          <div class="field"><label for="d-pa">Dirección</label><input type="text" id="d-pa" maxlength="300" value="${v('place_address')}" placeholder="Calle Mayor 1, Bilbao"></div>
          <div class="field"><label for="d-mu">Enlace de Google Maps (opcional)</label><input type="url" id="d-mu" maxlength="1000" value="${v('maps_url')}" placeholder="https://maps.app.goo.gl/…">
            <span class="hint">En Google Maps: Compartir → Copiar enlace. Si lo dejas vacío, se usa la dirección.</span></div>
          ${p.maps_embed ? `<iframe class="map-frame" src="${esc(p.maps_embed)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Mapa"></iframe><p><a href="${esc(p.maps_url)}" target="_blank" rel="noopener">Probar el enlace del mapa ↗</a></p>` : '<p class="hint">Pon la dirección para ver el mapa.</p>'}
        </div>
        <div class="card"><h2>Regalo</h2>
          <label class="check"><input type="checkbox" id="d-gift" ${ck('gift_enabled')}> <span>Preguntar por el regalo conjunto</span></label>
          <p class="hint" style="margin-top:0">Mientras esté desmarcado no se habla del regalo en ningún sitio: ni en la página, ni en el enlace personal, ni en los emails. Actívalo cuando quieras abrir esa fase y manda la plantilla «Regalo».</p>
          <div id="d-gift-box"${ev.gift_enabled ? '' : ' hidden'}>
            <div class="field"><label for="d-gd">Qué se regala</label><textarea id="d-gd" rows="2" maxlength="600">${v('gift_description')}</textarea></div>
            <div class="field"><label for="d-ga">Aportación sugerida por persona (€)</label><input type="number" id="d-ga" min="0" step="0.5" value="${v('gift_suggested_amount')}"></div>
          </div>
        </div>
        <div class="card"><h2>Página pública</h2>
          <label class="check"><input type="checkbox" id="d-sign" ${ck('allow_signup')}> Cualquiera con el enlace puede apuntarse</label>
          <div class="field"><label for="d-groups">Grupos para elegir al apuntarse</label>
            <textarea id="d-groups" rows="6" maxlength="1500" placeholder="Una opción por línea. Por ejemplo:&#10;Familia&#10;Amigos del pueblo&#10;Compañeros de trabajo">${esc((ev.signup_groups_list || []).join('\n'))}</textarea>
            <span class="hint">Una por línea. Al apuntarse hay que elegir una (obligatorio), y «Otro…» sale siempre al final para escribir libremente. Vacío: no se pregunta.</span></div>
          <label class="check"><input type="checkbox" id="d-list" ${ck('show_guest_list')}> Los invitados ven quién viene (sólo nombre y apellidos)</label>
          <label class="check"><input type="checkbox" id="d-notify" ${ck('notify_owner')}> Avisarme por email cuando alguien responda</label>
        </div>
      </div>
    </div>
    <div style="display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap;margin-top:16px">
      <button class="btn btn-danger" type="button" id="d-del">Borrar evento</button>
      <button class="btn btn-primary btn-lg" type="submit">Guardar cambios</button>
    </div>
  </form>`;
  // Al marcar la nota, si está vacía, se propone una con las fechas que haya ahora en el
  // formulario (aunque aún no se hayan guardado).
  $('#d-dnote-on', el).addEventListener('change', e => {
    $('#d-dnote-box', el).hidden = !e.target.checked;
    const ta = $('#d-dnote', el);
    if (e.target.checked && !ta.value.trim()) {
      ta.value = dateNoteSuggestion($('#d-hon', el).value, $('#d-bday', el).value, $('#d-date', el).value, $('#d-surprise', el).checked);
      ta.focus(); ta.setSelectionRange(ta.value.length - 1, ta.value.length - 1);
    }
  });
  $('#d-gift', el).addEventListener('change', e => { $('#d-gift-box', el).hidden = !e.target.checked; });
  $('#d-photo-btn', el).addEventListener('click', () => $('#d-photo', el).click());
  $('#d-photo', el).addEventListener('change', e => uploadPhoto(e.target.files[0]));
  const pdel = $('#d-photo-del', el);
  if (pdel) pdel.addEventListener('click', () => act('DELETE', '/photo', undefined, 'Foto quitada'));
  $('#d-del', el).addEventListener('click', async () => {
    if (!confirm(`¿Borrar «${ev.title}» con todos sus invitados, respuestas y votaciones? No se puede deshacer.`)) return;
    try { await api('DELETE', `/events/${ev.id}`); S.bundle = null; location.hash = '#/'; toast('Evento borrado'); }
    catch (e) { toast(e.message, true); }
  });
  $('#f-ev', el).addEventListener('submit', e => {
    e.preventDefault();
    const val = id => $(id, el).value;
    act('PUT', '', {
      title: val('#d-title'), honoree_name: val('#d-hon'), honoree_age: val('#d-age') || null,
      summary: val('#d-sum'), details: val('#d-det'),
      event_date: val('#d-date') || null, start_time: val('#d-st') || null, end_time: val('#d-et') || null, rsvp_deadline: val('#d-dl') || null,
      place_name: val('#d-pn'), place_address: val('#d-pa'), maps_url: val('#d-mu'),
      gift_enabled: $('#d-gift', el).checked, gift_description: val('#d-gd'), gift_suggested_amount: val('#d-ga'),
      allow_signup: $('#d-sign', el).checked, signup_groups: val('#d-groups'),
      is_surprise: $('#d-surprise', el).checked, surprise_note: val('#d-snote'),
      honoree_birthday: val('#d-bday') || null, date_note_enabled: $('#d-dnote-on', el).checked, date_note: val('#d-dnote'),
      show_guest_list: $('#d-list', el).checked, notify_owner: $('#d-notify', el).checked,
    }, 'Cambios guardados ✓');
  });
}

boot();
