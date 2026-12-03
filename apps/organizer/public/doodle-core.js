// ─── Organizer — reglas del Doodle (servidor Y navegador) ───────────────────────
// Un solo fichero para los dos lados, como el paquete `shared` de Universidad: lo que
// cuenta la página en vivo y lo que guarda el servidor no pueden calcularse distinto.
// Las horas son SIEMPRE de Madrid y se guardan «ingenuas»: 'YYYY-MM-DDTHH:MM'.
(function (root) {
  'use strict';

  const TZ = 'Europe/Madrid';
  const MAX_BLOCKS = 200;
  const SIZES = [1440, 60, 30];                       // día entero, 1 h, 30 min
  const VALUES = ['si', 'tal_vez', 'no'];
  const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
    'septiembre', 'octubre', 'noviembre', 'diciembre'];

  // Un toque: sin marcar → puedo → tal vez → no puedo → sin marcar.
  function nextValue(v) {
    if (v === 'si') return 'tal_vez';
    if (v === 'tal_vez') return 'no';
    if (v === 'no') return null;
    return 'si';
  }

  const pad = n => String(n).padStart(2, '0');
  function parse(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(s || ''));
    return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : null;
  }
  function fmt(ms) {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  }
  function addMinutes(s, min) { return fmt(parse(s) + min * 60000); }
  function dayOf(s) { return String(s).slice(0, 10); }
  function isValidStart(s, size) {
    const t = parse(s);
    if (t === null || !SIZES.includes(size)) return false;
    const minutes = new Date(t).getUTCHours() * 60 + new Date(t).getUTCMinutes();
    return minutes % (size === 1440 ? 1440 : size) === 0;
  }
  function blockEnd(start, size) { return addMinutes(start, size); }

  // «Ahora» en Madrid, para no dejar marcar ni ofrecer lo que ya ha pasado.
  function madridNow(date) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date || new Date()).map(x => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  }
  // Un bloque ha pasado cuando ya empezó (un día entero: cuando ya es ese día o después).
  function isPast(start, size, now) {
    return size === 1440 ? dayOf(start) <= dayOf(now) : start <= now;
  }

  // Cambiar el tamaño no pierde lo marcado: 1 h → sus dos medias; media → la hora de
  // cualquiera de sus mitades; a día entero → el día de cualquiera de sus bloques. De día
  // entero a horas no hay forma razonable de adivinar las horas: se empieza de cero.
  function convertBlocks(starts, from, to) {
    if (from === to) return starts.slice(0, MAX_BLOCKS);
    let out = [];
    if (to === 1440) out = starts.map(s => `${dayOf(s)}T00:00`);
    else if (from === 1440) out = [];
    else if (from === 60 && to === 30) out = starts.flatMap(s => [s, addMinutes(s, 30)]);
    else if (from === 30 && to === 60) out = starts.map(s => `${s.slice(0, 13)}:00`);
    return [...new Set(out)].sort().slice(0, MAX_BLOCKS);
  }

  function sortOptions(options) { return options.slice().sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0)); }

  // Desde un bloque, los que le siguen sin hueco y el mismo día (para «¿Hasta qué hora?»).
  function consecutive(options, fromId) {
    const sorted = sortOptions(options);
    const i = sorted.findIndex(o => o.id === fromId);
    if (i < 0) return [];
    const run = [sorted[i]];
    for (let j = i + 1; j < sorted.length; j++) {
      const prev = run[run.length - 1], next = sorted[j];
      if (next.start !== prev.end || dayOf(next.start) !== dayOf(sorted[i].start)) break;
      run.push(next);
    }
    return run;
  }

  // Por días, los bloques juntados en tramos: «9:00 – 13:00 · 16:00 – 18:00».
  function tramosByDay(options) {
    const days = new Map();
    for (const o of sortOptions(options)) {
      const d = dayOf(o.start);
      if (!days.has(d)) days.set(d, []);
      const list = days.get(d), last = list[list.length - 1];
      if (last && o.start <= last.end) { if (o.end > last.end) last.end = o.end; }
      else list.push({ start: o.start, end: o.end });
    }
    return [...days].map(([day, tramos]) => ({ day, tramos }));
  }

  // Recuento por bloque. Quien no ha respondido suma a «sin responder»; quien sí, su valor
  // y, si ese bloque no lo marcó, «no puedo».
  function countAnswers(options, participants, answersByAttendee, respondedIds) {
    const responded = new Set(respondedIds);
    return options.map(o => {
      const c = { id: o.id, start: o.start, end: o.end, si: 0, tal_vez: 0, no: 0, sin: 0 };
      for (const pid of participants) {
        if (!responded.has(pid)) { c.sin++; continue; }
        const v = (answersByAttendee[pid] || {})[o.id];
        c[VALUES.includes(v) ? v : 'no']++;
      }
      c.pueden = c.si + c.tal_vez;
      return c;
    });
  }

  // De la mejor a la peor: más personas que pueden (puedo + tal vez), luego más «puedo»
  // seguros, luego la que cae antes.
  function rank(counts) {
    return counts.slice().sort((a, b) => (b.pueden - a.pueden) || (b.si - a.si) || (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  }
  function bestIds(ranked) {
    const top = ranked[0];
    if (!top || !top.pueden) return [];
    return ranked.filter(c => c.pueden === top.pueden && c.si === top.si).map(c => c.id);
  }

  // Recuento EN VIVO para la página del invitado: se quita lo que tenía guardado y se pone
  // lo que tiene en pantalla, lo haya guardado o no. Nunca baja de cero.
  function liveCounts(serverCounts, { responded, saved, current, counting }) {
    return serverCounts.map(c0 => {
      const c = { ...c0 };
      if (responded) { const v = saved[c.id]; c[VALUES.includes(v) ? v : 'no']--; }
      else c.sin--;
      if (counting) { const v = current[c.id]; c[VALUES.includes(v) ? v : 'no']++; }
      else c.sin++;
      for (const k of ['si', 'tal_vez', 'no', 'sin']) c[k] = Math.max(0, c[k]);
      c.pueden = c.si + c.tal_vez;
      return c;
    });
  }

  // ─── Textos ──────────────────────────────────────────────────────────────────
  function dayLabel(day) {
    const t = parse(`${day}T00:00`);
    if (t === null) return '';
    const d = new Date(t);
    const s = `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`;
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function hm(s) { return `${+s.slice(11, 13)}:${s.slice(14, 16)}`; }
  function timeLabel(o, size) {
    if (size === 1440) return 'Todo el día';
    return `${hm(o.start)} – ${o.end.slice(11) === '00:00' && dayOf(o.end) !== dayOf(o.start) ? '24:00' : hm(o.end)}`;
  }
  function sizeLabel(size) { return { 1440: 'día entero', 60: '1 hora', 30: 'media hora' }[size] || ''; }
  // «Del 30 de noviembre al 4 de diciembre» (el mes del primero sólo si cambia).
  function weekLabel(firstDay, lastDay) {
    const a = new Date(parse(`${firstDay}T00:00`)), b = new Date(parse(`${lastDay}T00:00`));
    const sameMonth = a.getUTCMonth() === b.getUTCMonth();
    return `Del ${a.getUTCDate()}${sameMonth ? '' : ` de ${MONTHS[a.getUTCMonth()]}`} al ${b.getUTCDate()} de ${MONTHS[b.getUTCMonth()]}`;
  }
  // Lunes de la semana de un día.
  function mondayOf(day) {
    const t = parse(`${day}T00:00`);
    const wd = (new Date(t).getUTCDay() + 6) % 7;
    return fmt(t - wd * 86400000).slice(0, 10);
  }
  function addDays(day, n) { return fmt(parse(`${day}T00:00`) + n * 86400000).slice(0, 10); }

  const api = {
    TZ, MAX_BLOCKS, SIZES, VALUES, nextValue, parse, fmt, addMinutes, dayOf, isValidStart, blockEnd,
    madridNow, isPast, convertBlocks, sortOptions, consecutive, tramosByDay, countAnswers, rank, bestIds,
    liveCounts, dayLabel, hm, timeLabel, sizeLabel, weekLabel, mondayOf, addDays,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DoodleCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
