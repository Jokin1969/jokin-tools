'use strict';
// ─── Organizer — pestaña «Fechas»: el Doodle del organizador ───────────────────
// Usa lo de app.js (S, api, act, openModal…) y las reglas de doodle-core.js.
/* global S, $, $$, esc, api, toast, copyText, openModal, closeModal, modalEl, renderEvent, setBundle, go, plural, when, ICON, DoodleCore */
const DCx = window.DoodleCore;
const DD = { details: new Map(), open: new Set() };       // detalle por Doodle; filas desplegadas

const VALUE_UI = {
  si: { icon: '✓', word: 'Puedo', cls: 'si' },
  tal_vez: { icon: '?', word: 'Tal vez', cls: 'tv' },
  no: { icon: '✗', word: 'No puedo', cls: 'no' },
  sin: { icon: '·', word: 'Sin responder', cls: 'sin' },
};
const STATUS_UI = { abierta: ['Abierto', 'yes'], decidida: ['Decidido', 'maybe'], cerrada: ['Cerrado', 'pending'] };

function optLabel(o, size) { return `${DCx.dayLabel(DCx.dayOf(o.start))} · ${DCx.timeLabel(o, size)}`; }
function shortOpt(o, size) {
  const d = DCx.dayLabel(DCx.dayOf(o.start)).split(',');
  return `${d[0].slice(0, 3)} ${d[1].trim().split(' ')[0]}${size === 1440 ? '' : ` · ${DCx.hm(o.start)}`}`;
}

// ─── La pestaña ────────────────────────────────────────────────────────────────
function tabDates(el) {
  const ds = S.bundle.doodles;
  if (!ds.length) {
    el.innerHTML = `<div class="card empty"><span class="big">📅</span>
      <h2>¿Qué día os viene mejor a todos?</h2>
      <p>Propón días u horas y que cada persona de la lista marque desde su enlace cuándo puede: <strong>✓ puedo</strong>, <strong>? tal vez</strong> o <strong>✗ no puedo</strong>. Verás dónde puede más gente y, al decidir, se pone como fecha del evento.</p>
      <button class="btn btn-primary btn-lg" type="button" id="dd-new">Crear un Doodle</button></div>`;
    $('#dd-new', el).addEventListener('click', () => openDoodleEditor(null));
    return;
  }
  el.innerHTML = `<div class="toolbar"><span class="grow muted">Participa toda la lista: cada persona responde desde su enlace personal (también quien se apunte más tarde).</span>
      <button class="btn btn-ghost btn-sm" type="button" id="dd-new">+ Otro Doodle</button></div>
    ${ds.slice().reverse().map(d => doodleCard(d)).join('')}`;
  $('#dd-new', el).addEventListener('click', () => openDoodleEditor(null));
  for (const d of ds) wireDoodleCard(d);
}

function doodleCard(d) {
  const [label, cls] = STATUS_UI[d.status];
  const pct = d.participants ? Math.round((d.responded / d.participants) * 100) : 0;
  return `<div class="card dd-card" id="dd-card-${d.id}">
    <div class="dd-card-h">
      <div><h2 style="margin:0">${esc(d.title)}</h2>
        <div class="dd-meta"><span class="pill ${cls}">${label}</span> <span class="chip">Bloques de ${DCx.sizeLabel(d.block_minutes)}</span> <span class="hint">${plural(d.options, 'opción', 'opciones')}</span></div></div>
      <div class="dd-actions">
        ${d.status === 'abierta' ? `<button class="btn btn-primary btn-sm" type="button" data-dd-notify="${d.id}">Avisar a todos</button>
          <button class="btn btn-ghost btn-sm" type="button" data-dd-edit="${d.id}">Editar bloques</button>
          <button class="btn btn-ghost btn-sm" type="button" data-dd-decide="${d.id}">Decidir…</button>` : ''}
        ${d.status === 'decidida' ? `<button class="btn btn-ghost btn-sm" type="button" data-dd-decide="${d.id}">Cambiarla</button>` : ''}
        <button class="btn btn-ghost btn-sm" type="button" data-dd-status="${d.id}" data-to="${d.status === 'cerrada' ? 'abierta' : 'cerrada'}">${d.status === 'cerrada' ? 'Reabrir' : 'Cerrar'}</button>
        <button class="icon-btn" type="button" data-dd-del="${d.id}" title="Borrar">${ICON.trash}</button>
      </div>
    </div>
    ${d.decided ? `<div class="dd-decided">🎉 <strong>Decidido:</strong> ${esc(d.decided.date_text)}${d.decided.time_text ? `, ${esc(d.decided.time_text)}` : ''}</div>` : ''}
    <div class="dd-progress"><span>Han respondido <strong>${d.responded} de ${d.participants}</strong></span><div class="bar"><span style="width:${pct}%"></span></div></div>
    <div id="dd-detail-${d.id}"><p class="hint">Cargando resultados…</p></div>
  </div>`;
}

function wireDoodleCard(d) {
  const card = $(`#dd-card-${d.id}`);
  const on = (sel, fn) => { const b = $(sel, card); if (b) b.addEventListener('click', fn); };
  on(`[data-dd-notify="${d.id}"]`, () => {
    const t = S.bundle.templates.find(x => x.kind === 'doodle');
    S.msg.tplId = t ? t.id : null; S.msg.audience = 'all'; S.msg.queue = null;
    go('mensajes');
  });
  on(`[data-dd-edit="${d.id}"]`, () => openDoodleEditor(d));
  on(`[data-dd-decide="${d.id}"]`, () => withDetail(d.id, det => openDecide(det)));
  on(`[data-dd-status="${d.id}"]`, async e => {
    try {
      const r = await api('PUT', `/events/${S.bundle.event.id}/doodles/${d.id}`, { status: e.currentTarget.dataset.to });
      DD.details.set(d.id, r.detail); setBundle(r.bundle); renderEvent();
    } catch (err) { toast(err.message, true); }
  });
  on(`[data-dd-del="${d.id}"]`, async () => {
    if (!confirm(`¿Borrar «${d.title}» con todas sus respuestas?`)) return;
    try { setBundle(await api('DELETE', `/events/${S.bundle.event.id}/doodles/${d.id}`)); DD.details.delete(d.id); renderEvent(); toast('Doodle borrado'); }
    catch (err) { toast(err.message, true); }
  });
  loadDetail(d.id);
}

async function loadDetail(id) {
  try {
    const det = await api('GET', `/events/${S.bundle.event.id}/doodles/${id}`);
    DD.details.set(id, det);
    drawDetail(id);
  } catch (e) { const box = $(`#dd-detail-${id}`); if (box) box.innerHTML = `<p class="notice err">${esc(e.message)}</p>`; }
}
async function withDetail(id, fn) {
  if (!DD.details.has(id)) await loadDetail(id);
  if (DD.details.has(id)) fn(DD.details.get(id));
}

// ─── Resultados ────────────────────────────────────────────────────────────────
function stackBar(c) {
  const total = c.si + c.tal_vez + c.no + c.sin || 1;
  const seg = (n, cls) => (n ? `<span class="${cls}" style="flex:${n / total}"></span>` : '');
  return `<div class="dd-stack">${seg(c.si, 'si')}${seg(c.tal_vez, 'tv')}${seg(c.no, 'no')}${seg(c.sin, 'sin')}</div>`;
}
function countsText(c) {
  return `<strong>${c.pueden} ${c.pueden === 1 ? 'puede' : 'pueden'}</strong>${c.tal_vez ? ` (${c.tal_vez} tal vez)` : ''} · ${c.no} no · ${c.sin} sin responder`;
}
function level(n) { return Math.min(3, n || 0); }

function drawDetail(id) {
  const box = $(`#dd-detail-${id}`);
  const det = DD.details.get(id);
  if (!box || !det) return;
  const d = det.doodle, size = d.block_minutes;
  const pending = det.people.filter(p => !p.responded_at);
  const minLevel = pending.length ? Math.min(...pending.map(p => level(p.reminders))) : 0;
  box.innerHTML = `
    <h3 class="dd-sub">Dónde puede más gente</h3>
    <p class="hint" style="margin-top:-8px">De la mejor a la peor. Toca una para ver quién puede y quién no.</p>
    <ol class="dd-rank">${det.ranked.map((c, i) => `<li class="dd-opt${DD.open.has(`${id}:${c.id}`) ? ' open' : ''}">
      <button type="button" class="dd-opt-h" data-dd-toggle="${id}:${c.id}">
        <span class="dd-n">${i + 1}</span>
        <span class="dd-when"><strong>${esc(DCx.dayLabel(DCx.dayOf(c.start)))}</strong> · ${esc(DCx.timeLabel(c, size))}
          ${c.best ? '<span class="chip dd-best">★ La mejor</span>' : ''}${c.chosen ? '<span class="pill yes">Elegida</span>' : ''}</span>
        <span class="dd-ct">${countsText(c)}</span>
        ${stackBar(c)}
      </button>
      <div class="dd-who">${['si', 'tal_vez', 'no', 'sin'].map(k => c.who[k].length ? `<div><span class="dd-tag ${VALUE_UI[k].cls}">${VALUE_UI[k].icon} ${k === 'si' ? 'Pueden' : k === 'tal_vez' ? 'Tal vez' : k === 'no' ? 'No pueden' : 'Sin responder'}:</span> ${esc(c.who[k].join(', '))}</div>` : '').join('')}
        ${d.status !== 'cerrada' ? `<button class="btn btn-primary btn-sm" type="button" data-dd-choose="${c.id}" style="margin-top:8px">Elegir esta</button>` : ''}</div>
    </li>`).join('')}</ol>
    <details class="dd-table-box"><summary>Ver la tabla completa (personas × ${size === 1440 ? 'días' : 'horas'})</summary>
      <div class="scroll-x"><table class="dd-table"><thead><tr><th>Persona</th>${det.options.map(o => `<th title="${esc(optLabel(o, size))}">${esc(shortOpt(o, size))}</th>`).join('')}</tr></thead>
      <tbody>${det.people.map(p => `<tr><th>${esc(p.name)}</th>${det.options.map(o => { const v = VALUE_UI[p.values[o.id]]; return `<td class="${v.cls}" title="${v.word}">${v.icon}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
    </details>
    <h3 class="dd-sub">Personas <span class="hint">(${det.people.length - pending.length} de ${det.people.length} han respondido)</span></h3>
    ${pending.length && d.status === 'abierta' ? `<p><button class="btn btn-sm dd-remind lvl${minLevel}" type="button" data-dd-remind-all>⏰ Recordar a quien falta (${pending.length}) por email</button></p>` : ''}
    <ul class="dd-people">${det.people.map(p => `<li>
      <span><strong>${esc(p.name)}</strong> <span class="hint">${p.responded_at ? `respondió ${esc(when(p.responded_at))}` : 'sin responder'}</span>
        ${p.comment ? `<div class="hint">💬 «${esc(p.comment)}»</div>` : ''}</span>
      <span class="dd-p-actions">
        <button class="btn btn-ghost btn-sm" type="button" data-copy-link="${esc(p.personal_url)}">Su enlace</button>
        ${!p.responded_at && d.status === 'abierta' ? `${p.has_email ? `<button class="btn btn-sm dd-remind lvl${level(p.reminders)}" type="button" data-dd-remind="${p.id}" title="${p.reminders ? `Ya se le han enviado ${p.reminders} recordatorio${p.reminders > 1 ? 's' : ''}` : 'Sin recordatorios todavía'}">✉ Recordar</button>` : ''}
          ${p.wa_reminder_url ? `<a class="btn btn-sm dd-remind lvl${level(p.reminders)} dd-wa" href="${esc(p.wa_reminder_url)}" target="_blank" rel="noopener" data-dd-wa="${p.id}">WhatsApp</a>` : ''}` : ''}
      </span></li>`).join('')}</ul>`;

  $$('[data-dd-toggle]', box).forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.ddToggle; DD.open.has(k) ? DD.open.delete(k) : DD.open.add(k);
    b.parentElement.classList.toggle('open');
  }));
  $$('[data-dd-choose]', box).forEach(b => b.addEventListener('click', () => openDecide(det, Number(b.dataset.ddChoose))));
  $$('[data-copy-link]', box).forEach(b => b.addEventListener('click', () => copyText(b.dataset.copyLink, 'Enlace personal copiado')));
  const remind = async ids => {
    try {
      const r = await api('POST', `/events/${S.bundle.event.id}/doodles/${id}/remind`, ids ? { attendee_ids: ids } : {});
      DD.details.set(id, r.detail); drawDetail(id);
      const skipped = r.results.filter(x => !x.ok);
      toast(`${plural(r.sent, 'recordatorio enviado', 'recordatorios enviados')}${skipped.length ? ` · ${skipped.map(x => `${x.name}: ${x.skipped || x.error}`).join(' · ')}` : ''}`, !r.sent && skipped.length);
    } catch (e) { toast(e.message, true); }
  };
  const all = $('[data-dd-remind-all]', box);
  if (all) all.addEventListener('click', () => remind(null));
  $$('[data-dd-remind]', box).forEach(b => b.addEventListener('click', () => remind([Number(b.dataset.ddRemind)])));
  $$('[data-dd-wa]', box).forEach(a => a.addEventListener('click', () => {
    fetch(`/organizer/api/events/${S.bundle.event.id}/doodles/${id}/remind-mark`, {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ attendee_id: Number(a.dataset.ddWa) }),
    }).then(r => r.json()).then(det2 => { if (det2 && det2.people) { DD.details.set(id, det2); drawDetail(id); } }).catch(() => {});
  }));
}

// ─── Editor: la rejilla de bloques ─────────────────────────────────────────────
const FROM_HOURS = [7, 8, 9, 10, 11, 12, 14, 16, 18];
const TO_HOURS = [13, 14, 16, 18, 20, 21, 22, 23, 24];

function openDoodleEditor(doodle) {
  const now = DCx.madridNow();
  const today = now.slice(0, 10);
  const st = {
    size: doodle ? doodle.block_minutes : 1440,
    starts: new Set(doodle ? doodle.starts : []),
    week: DCx.mondayOf(doodle && doodle.starts.length ? DCx.dayOf(doodle.starts.slice().sort()[0]) : today),
    weekends: true, from: 10, to: 24,
  };
  if (!doodle && new Date(`${today}T00:00Z`).getUTCDay() === 0) st.week = DCx.addDays(st.week, 7);
  let painting = null;                                    // true = marcar, false = quitar

  openModal({
    title: doodle ? `Editar «${doodle.title}»` : '📅 Nuevo Doodle', wide: true,
    body: `<div class="field"><label for="dd-title">Pregunta</label><input type="text" id="dd-title" maxlength="150" value="${esc(doodle ? doodle.title : '¿Qué día hacemos la fiesta?')}"></div>
      <div class="field"><label for="dd-msg">Unas líneas para los invitados (opcional)</label><textarea id="dd-msg" rows="2" maxlength="2000" placeholder="Por ejemplo: buscamos un sábado de marzo; marcad todos los que os vengan bien.">${esc(doodle && doodle.message || '')}</textarea></div>
      <div class="field"><span class="label">¿Cuándo podría ser?</span>
        <p class="hint" style="margin:0 0 8px">Marca todo lo que te serviría a ti: cada persona dirá en cuáles puede.</p>
        <div class="dd-controls">
          <div class="seg" role="group" aria-label="Tamaño de los bloques">${[[1440, 'Día entero'], [60, '1 hora'], [30, 'Media hora']].map(([v, l]) => `<button type="button" class="seg-b" data-size="${v}">${l}</button>`).join('')}</div>
          <span class="dd-hours" id="dd-hours">De <select id="dd-from">${FROM_HOURS.map(h => `<option value="${h}">${h}:00</option>`).join('')}</select>
            a <select id="dd-to">${TO_HOURS.map(h => `<option value="${h}">${h}:00</option>`).join('')}</select></span>
          <label class="check" style="padding:0"><input type="checkbox" id="dd-we" checked> Sábado y domingo</label>
        </div>
        <div class="dd-weeknav"><button class="icon-btn" type="button" id="dd-prev" aria-label="Semana anterior">‹</button><strong id="dd-weeklabel"></strong><button class="icon-btn" type="button" id="dd-next" aria-label="Semana siguiente">›</button></div>
        <div class="dd-gridwrap" id="dd-grid"></div>
        <p class="hint" id="dd-help">Toca un bloque para marcarlo; con el ratón puedes arrastrar. La cabecera de un día, o una hora, marca la columna o la fila entera.</p>
        <div id="dd-summary"></div>
      </div>`,
    footer: `<button class="btn btn-ghost" type="button" data-close>Cancelar</button><button class="btn btn-primary" type="button" id="dd-save">${doodle ? 'Guardar cambios' : 'Crear Doodle'}</button>`,
    onMount: el => {
      const fromSel = $('#dd-from', el), toSel = $('#dd-to', el);
      fromSel.value = String(st.from); toSel.value = String(st.to);
      $('[data-close]', el).addEventListener('click', closeModal);
      $$('[data-size]', el).forEach(b => b.addEventListener('click', () => {
        const to = Number(b.dataset.size);
        if (to === st.size) return;
        if (st.size === 1440 && st.starts.size && !confirm('Al pasar de días enteros a horas se empieza de cero. ¿Seguir?')) return;
        st.starts = new Set(DCx.convertBlocks([...st.starts], st.size, to));
        st.size = to; draw();
      }));
      fromSel.addEventListener('change', () => { st.from = Number(fromSel.value); if (st.to <= st.from) { st.to = TO_HOURS.find(h => h > st.from); toSel.value = String(st.to); } draw(); });
      toSel.addEventListener('change', () => { st.to = Number(toSel.value); if (st.to <= st.from) { st.from = FROM_HOURS.filter(h => h < st.to).pop(); fromSel.value = String(st.from); } draw(); });
      $('#dd-we', el).addEventListener('change', e => { st.weekends = e.target.checked; draw(); });
      $('#dd-prev', el).addEventListener('click', () => { st.week = DCx.addDays(st.week, -7); draw(); });
      $('#dd-next', el).addEventListener('click', () => { st.week = DCx.addDays(st.week, 7); draw(); });
      // Soltar el ratón fuera de la rejilla también termina el arrastre (y repinta el resumen).
      document.addEventListener('mouseup', () => { if (painting !== null) { painting = null; if (document.body.contains(el)) draw(); } });
      $('#dd-save', el).addEventListener('click', save);
      draw();

      function days() { return Array.from({ length: st.weekends ? 7 : 5 }, (_, i) => DCx.addDays(st.week, i)); }
      function rows() {
        if (st.size === 1440) return ['00:00'];
        const out = [];
        for (let m = st.from * 60; m < st.to * 60; m += st.size) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
        return out;
      }
      function cellStart(day, row) { return `${day}T${row}`; }
      function past(s) { return DCx.isPast(s, st.size, now); }
      function full() { return st.starts.size >= DCx.MAX_BLOCKS; }

      function draw() {
        $$('[data-size]', el).forEach(b => b.classList.toggle('on', Number(b.dataset.size) === st.size));
        $('#dd-hours', el).hidden = st.size === 1440;
        const ds = days(), rs = rows();
        $('#dd-weeklabel', el).textContent = DCx.weekLabel(ds[0], ds[ds.length - 1]);
        $('#dd-prev', el).disabled = ds.every(d => DCx.isPast(`${d}T00:00`, 1440, now));
        const visible = new Set(ds.flatMap(d => rs.map(r => cellStart(d, r))));
        const head = ds.map(d => {
          const [wd, rest] = DCx.dayLabel(d).split(', ');
          return `<th><button type="button" class="dd-colh" data-col="${d}" ${ds.length && rs.every(r => past(cellStart(d, r))) ? 'disabled' : ''}><span>${wd.slice(0, 3)}</span><strong>${rest.split(' ')[0]}</strong></button></th>`;
        }).join('');
        const body = rs.map(r => `<tr><th><button type="button" class="dd-rowh" data-row="${r}">${st.size === 1440 ? 'Todo el día' : `${+r.slice(0, 2)}:${r.slice(3)}`}</button></th>${ds.map(d => {
          const s = cellStart(d, r), on = st.starts.has(s), dis = past(s) || (!on && full());
          return `<td><button type="button" class="dd-cell${on ? ' on' : ''}" data-cell="${s}" aria-pressed="${on}" ${dis ? 'disabled' : ''} aria-label="${esc(DCx.dayLabel(d))} ${st.size === 1440 ? '' : r}">${on ? '✓' : ''}</button></td>`;
        }).join('')}</tr>`).join('');
        $('#dd-grid', el).innerHTML = `<table class="dd-grid${st.size === 1440 ? ' days' : ''}"><thead><tr><th></th>${head}</tr></thead><tbody>${body}</tbody></table>`;

        const outside = [...st.starts].filter(s => !visible.has(s)).length;
        const opts = [...st.starts].map(s => ({ start: s, end: DCx.blockEnd(s, st.size) }));
        $('#dd-summary', el).innerHTML = `
          ${full() ? `<p class="notice err">Has llegado al tope de ${DCx.MAX_BLOCKS} bloques: quita alguno para marcar otro.</p>` : ''}
          <div class="dd-sumrow"><strong>${plural(st.starts.size, `bloque de ${DCx.sizeLabel(st.size)}`, `bloques de ${DCx.sizeLabel(st.size)}`)}</strong>
            ${outside ? `<span class="hint">(${outside} fuera de lo que se ve aquí)</span>` : ''}
            ${st.starts.size ? '<button class="btn btn-ghost btn-sm" type="button" id="dd-clear">Quitar todos</button>' : ''}</div>
          ${DCx.tramosByDay(opts).map(g => `<div class="dd-tramo"><strong>${esc(DCx.dayLabel(g.day))}</strong>${st.size === 1440 ? '' : ` · ${g.tramos.map(t => `${DCx.hm(t.start)} – ${DCx.timeLabel({ start: t.end, end: t.end }, 60).split(' – ')[0]}`).join(' · ')}`}</div>`).join('')}`;
        const clr = $('#dd-clear', el);
        if (clr) clr.addEventListener('click', () => { st.starts.clear(); draw(); });

        const set = (s, on) => { if (past(s)) return; if (on && !st.starts.has(s) && full()) return; on ? st.starts.add(s) : st.starts.delete(s); };
        $$('.dd-cell', el).forEach(b => {
          b.addEventListener('mousedown', e => { if (e.button !== 0 || b.disabled) return; e.preventDefault(); painting = !st.starts.has(b.dataset.cell); set(b.dataset.cell, painting); paint(b); });
          b.addEventListener('mouseenter', () => { if (painting === null || b.disabled) return; set(b.dataset.cell, painting); paint(b); });
          b.addEventListener('click', e => { if (e.detail === 0) { set(b.dataset.cell, !st.starts.has(b.dataset.cell)); draw(); } });
          // En el móvil sólo cuenta un toque: si el dedo se ha movido, estaba desplazando la página.
          b.addEventListener('touchstart', e => { const t = e.touches[0]; b._touch = [t.clientX, t.clientY]; }, { passive: true });
          b.addEventListener('touchend', e => {
            const t = e.changedTouches[0], o = b._touch || [t.clientX, t.clientY];
            if (Math.hypot(t.clientX - o[0], t.clientY - o[1]) > 10) return;
            e.preventDefault(); if (b.disabled) return; set(b.dataset.cell, !st.starts.has(b.dataset.cell)); draw();
          });
        });
        const grid = $('#dd-grid', el);
        grid.onmouseup = () => { if (painting !== null) { painting = null; draw(); } };
        grid.onmouseleave = () => { if (painting !== null) { painting = null; draw(); } };
        const toggleMany = cells => { const free = cells.filter(s => !past(s)); const allOn = free.length && free.every(s => st.starts.has(s)); free.forEach(s => set(s, !allOn)); draw(); };
        $$('[data-col]', el).forEach(b => b.addEventListener('click', () => toggleMany(rs.map(r => cellStart(b.dataset.col, r)))));
        $$('[data-row]', el).forEach(b => b.addEventListener('click', () => toggleMany(ds.map(d => cellStart(d, b.dataset.row)))));
      }
      function paint(b) {
        const on = st.starts.has(b.dataset.cell);
        b.classList.toggle('on', on); b.textContent = on ? '✓' : ''; b.setAttribute('aria-pressed', String(on));
      }

      async function save() {
        const title = $('#dd-title', el).value.trim();
        if (!title) { $('#dd-title', el).focus(); return toast('Falta la pregunta', true); }
        if (!st.starts.size) return toast('Marca al menos un bloque', true);
        const body = { title, message: $('#dd-msg', el).value, block_minutes: st.size, starts: [...st.starts] };
        const btn = $('#dd-save', el); btn.disabled = true;
        try {
          if (doodle) {
            const r = await api('PUT', `/events/${S.bundle.event.id}/doodles/${doodle.id}`, body);
            DD.details.set(doodle.id, r.detail); setBundle(r.bundle); closeModal(); renderEvent(); toast('Doodle guardado ✓');
          } else {
            const r = await api('POST', `/events/${S.bundle.event.id}/doodles`, body);
            setBundle(r.bundle); closeModal(); renderEvent(); createdDialog();
          }
        } catch (e) { toast(e.message, true); btn.disabled = false; }
      }
    },
  });
}

function createdDialog() {
  const t = S.bundle.templates.find(x => x.kind === 'doodle');
  openModal({
    title: '🎉 Doodle creado',
    body: `<p>Ya lo ve <strong>toda la lista</strong> en su enlace personal, y quien se apunte a partir de ahora lo encontrará al entrar.</p>
      <p>Ahora, avísales: por email desde la app, uno a uno por WhatsApp o con un mensaje al grupo de WhatsApp. Está preparada la plantilla «${esc(t ? t.name : 'Doodle')}».</p>`,
    footer: '<button class="btn btn-ghost" type="button" data-close>Más tarde</button><button class="btn btn-primary" type="button" id="dd-go-msg">Avisar a todos</button>',
    onMount: el => {
      $('[data-close]', el).addEventListener('click', closeModal);
      $('#dd-go-msg', el).addEventListener('click', () => { S.msg.tplId = t ? t.id : null; S.msg.audience = 'all'; S.msg.queue = null; closeModal(); go('mensajes'); });
    },
  });
}

// ─── Decidir ───────────────────────────────────────────────────────────────────
function openDecide(det, preselect) {
  const d = det.doodle, size = d.block_minutes;
  if (!det.ranked.length) return toast('Este Doodle no tiene bloques', true);
  let chosen = preselect || (det.ranked.find(c => c.chosen) || det.ranked[0]).id;
  const withEmail = det.people.filter(p => p.has_email).length;
  openModal({
    title: 'Decidir el día' + (size === 1440 ? '' : ' y la hora'), wide: true,
    body: `<div class="field"><span class="label">¿Cuándo?</span><div class="dd-radios">${det.ranked.map(c => `<label class="dd-radio"><input type="radio" name="dd-pick" value="${c.id}" ${c.id === chosen ? 'checked' : ''}>
        <span><strong>${c.best ? '★ ' : ''}${esc(optLabel(c, size))}</strong><br><span class="hint">${countsText(c)}</span></span></label>`).join('')}</div></div>
      <div class="field" id="dd-until-box"></div>
      <div class="field"><label for="dd-note">Unas líneas para el correo (opcional)</label><textarea id="dd-note" rows="2" maxlength="2000" placeholder="Por ejemplo: cena a las 21:00 y luego copas.">${esc(d.decision_note || '')}</textarea></div>
      <label class="check"><input type="checkbox" id="dd-set" checked> <span>Poner ${size === 1440 ? 'este día' : 'este día y hora'} como fecha del evento (la página dejará de decir «por confirmar»)</span></label>
      <label class="check"><input type="checkbox" id="dd-send" ${S.meta.smtp && withEmail ? 'checked' : ''} ${S.meta.smtp && withEmail ? '' : 'disabled'}> <span>Enviar ahora el correo con la decisión a ${plural(withEmail, 'persona', 'personas')} con email (con la cita para el calendario)</span></label>
      <div id="dd-preview"></div>`,
    footer: '<button class="btn btn-ghost" type="button" data-close>Cancelar</button><button class="btn btn-ghost" type="button" id="dd-pv">Ver el correo antes de enviarlo</button><button class="btn btn-primary" type="button" id="dd-ok">Decidir</button>',
    onMount: el => {
      $('[data-close]', el).addEventListener('click', closeModal);
      const until = () => { const s = $('#dd-until', el); return s ? Number(s.value) : null; };
      const drawUntil = () => {
        const run = size === 1440 ? [] : DCx.consecutive(det.options, chosen);
        $('#dd-until-box', el).innerHTML = run.length > 1 ? `<label for="dd-until">¿Hasta qué hora?</label><select id="dd-until">${run.map((o, i) => `<option value="${o.id}">${esc(DCx.timeLabel({ start: o.end, end: o.end }, 60).split(' – ')[0])} · ${i === 0 ? '1 bloque' : `${i + 1} bloques seguidos`}</option>`).join('')}</select><span class="hint">Los números de arriba son los del primer bloque.</span>` : '';
      };
      $$('input[name="dd-pick"]', el).forEach(r => r.addEventListener('change', () => { chosen = Number(r.value); drawUntil(); $('#dd-preview', el).innerHTML = ''; }));
      drawUntil();
      const payload = extra => ({ option_id: chosen, until_option_id: until(), note: $('#dd-note', el).value, set_event_date: $('#dd-set', el).checked, ...extra });
      $('#dd-pv', el).addEventListener('click', async () => {
        try {
          const p = await api('POST', `/events/${S.bundle.event.id}/doodles/${d.id}/decide`, payload({ preview: true }));
          $('#dd-preview', el).innerHTML = `<span class="label">Así le llega a ${esc(p.sample)} (y a cada uno, con su nombre y su enlace). Todavía no se ha enviado nada.</span>
            <div class="preview" style="background:#F3F4F6;margin-top:6px"><div class="bubble" style="background:#fff"><div class="preview-subj">${esc(p.subject)}</div>${esc(p.text)}</div></div>`;
        } catch (e) { toast(e.message, true); }
      });
      $('#dd-ok', el).addEventListener('click', async e => {
        const send = $('#dd-send', el).checked;
        if (send && !confirm(`Se enviará el correo a ${plural(withEmail, 'persona', 'personas')}. ¿Seguir?`)) return;
        e.currentTarget.disabled = true;
        try {
          const r = await api('POST', `/events/${S.bundle.event.id}/doodles/${d.id}/decide`, payload({ send }));
          DD.details.set(d.id, r.detail); setBundle(r.bundle); closeModal(); renderEvent();
          decidedDialog(r, send);
        } catch (err) { toast(err.message, true); e.currentTarget.disabled = false; }
      });
    },
  });
}

function decidedDialog(r, sent) {
  const info = S.bundle.templates.find(x => x.kind === 'info');
  openModal({
    title: '🎉 ¡Fecha decidida!',
    body: `${sent ? `<p>Correo enviado a <strong>${plural(r.sent, 'persona', 'personas')}</strong>${r.failed ? `; <strong>${r.failed}</strong> fallaron (lo verás en Mensajes)` : ''}.</p>` : '<p>Decisión guardada. No se ha escrito a nadie.</p>'}
      <p>¿Avisas también por WhatsApp? La plantilla «Información del evento» ya lleva la fecha nueva.</p>`,
    footer: '<button class="btn btn-ghost" type="button" data-close>Cerrar</button><button class="btn btn-wa" type="button" id="dd-wa-info">Avisar por WhatsApp</button>',
    onMount: el => {
      $('[data-close]', el).addEventListener('click', closeModal);
      $('#dd-wa-info', el).addEventListener('click', () => { S.msg.tplId = info ? info.id : null; S.msg.audience = 'all'; S.msg.queue = null; closeModal(); go('mensajes'); });
    },
  });
}
