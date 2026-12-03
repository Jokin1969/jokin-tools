const { test } = require('node:test');
const assert = require('node:assert');
const m = require('../apps/organizer/messages');

test('fecha larga en castellano con el día de la semana', () => {
  assert.equal(m.longDate('2027-03-14'), 'domingo 14 de marzo de 2027');
  assert.equal(m.longDate('2026-12-31'), 'jueves 31 de diciembre de 2026');
  assert.equal(m.longDate(''), '');
  assert.equal(m.longDate('14/03/2027'), '');
});

test('teléfono → número de wa.me', () => {
  assert.equal(m.normalizePhone('600 11 22 33'), '34600112233', 'móvil español sin prefijo');
  assert.equal(m.normalizePhone('+34 600-112-233'), '34600112233');
  assert.equal(m.normalizePhone('0034600112233'), '34600112233');
  assert.equal(m.normalizePhone('+44 7700 900123'), '447700900123', 'extranjero con +');
  assert.equal(m.normalizePhone('944 123 456'), '34944123456', 'fijo español');
  assert.equal(m.normalizePhone('12345'), null);
  assert.equal(m.normalizePhone(''), null);
});

test('enlaces de WhatsApp: a una persona y al selector (para grupos)', () => {
  assert.equal(m.whatsappUrl('600112233', 'Hola & adiós'), 'https://wa.me/34600112233?text=Hola%20%26%20adi%C3%B3s');
  assert.equal(m.whatsappUrl('123', 'x'), null);
  assert.equal(m.whatsappShareUrl('¡Hola!'), 'https://wa.me/?text=%C2%A1Hola!');
});

test('mailto: no deja colar una dirección rara', () => {
  assert.equal(m.mailtoUrl('ana@x.com', 'Hola', 'a b'), 'mailto:ana@x.com?subject=Hola&body=a%20b');
  assert.equal(m.mailtoUrl('no es email', 'Hola'), 'mailto:?subject=Hola');
});

test('Google Maps: el enlace pegado gana; si no, búsqueda por dirección', () => {
  assert.equal(m.mapsUrl({ maps_url: 'https://maps.app.goo.gl/abc', place_address: 'x' }), 'https://maps.app.goo.gl/abc');
  assert.equal(m.mapsUrl({ place_name: 'Bar Pepe', place_address: 'Calle Mayor 1, Bilbao' }),
    'https://www.google.com/maps/search/?api=1&query=Calle%20Mayor%201%2C%20Bilbao');
  assert.equal(m.mapsUrl({ maps_url: 'javascript:alert(1)' }), '');
});

test('horario: fin al día siguiente si acaba antes de empezar; sin hora, día completo', () => {
  assert.deepEqual(m.eventSpan({ event_date: '2027-03-14', start_time: '21:00', end_time: '02:30' }),
    { allDay: false, start: '20270314T210000', end: '20270315T023000' });
  assert.deepEqual(m.eventSpan({ event_date: '2027-12-31', start_time: '22:30' }),
    { allDay: false, start: '20271231T223000', end: '20280101T013000' }, 'sin fin: tres horas');
  assert.deepEqual(m.eventSpan({ event_date: '2027-02-28' }), { allDay: true, start: '20270228', end: '20270301' });
  assert.equal(m.eventSpan({}), null);
});

test('.ics válido: zona horaria, escapes y líneas de 75 octetos como mucho', () => {
  const ics = m.buildIcs({
    id: 7, title: 'Cumpleaños de Ana; 40, ¡olé!', summary: 'Línea 1\nLínea 2',
    event_date: '2027-03-14', start_time: '20:00', end_time: '23:30',
    place_name: 'Bar Pepe', place_address: 'Calle Mayor 1, Bilbao',
  }, { url: 'https://x.test/organizer/e/abc', now: new Date('2027-01-01T10:00:00Z') });
  assert.match(ics, /DTSTART;TZID=Europe\/Madrid:20270314T200000\r\n/);
  assert.match(ics, /DTEND;TZID=Europe\/Madrid:20270314T233000\r\n/);
  assert.match(ics, /SUMMARY:Cumpleaños de Ana\\; 40\\, ¡olé!\r\n/);
  assert.match(ics, /BEGIN:VTIMEZONE/);
  assert.match(ics, /DTSTAMP:20270101T100000Z/);
  for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  const unfolded = ics.replace(/\r\n /g, '');
  assert.match(unfolded, /DESCRIPTION:Línea 1\\nLínea 2\\n\\nhttps:\/\/x\.test\/organizer\/e\/abc/);
});

test('plantilla: variables y líneas con datos vacíos fuera', () => {
  const ev = { title: 'Cumpleaños de Ana', honoree_name: 'Ana García', public_token: 'pub', event_date: '2027-03-14',
    start_time: '20:00', gift_enabled: 1, gift_suggested_amount: 20, gift_description: '' };
  const v = m.templateVars(ev, { name: 'Luis Pérez López', token: 'tok' }, { baseUrl: 'https://h.test/', organizer: 'Jokin' });
  assert.equal(v.nombre, 'Luis');
  assert.equal(v.enlace, 'https://h.test/organizer/i/tok');
  assert.equal(v.enlace_evento, 'https://h.test/organizer/e/pub');
  assert.equal(v.importe, '20 €');
  const out = m.render('Hola {nombre}\n📅 {fecha}\n📍 {lugar}\n🎁 {regalo}\n{desconocida}\n— {organizador}', v);
  assert.equal(out, 'Hola Luis\n📅 domingo 14 de marzo de 2027\n{desconocida}\n— Jokin');
});

test('sin invitado (mensaje a un grupo) el enlace personal cae al del evento', () => {
  const v = m.templateVars({ public_token: 'pub' }, null, { baseUrl: 'https://h.test' });
  assert.equal(v.enlace, 'https://h.test/organizer/e/pub');
  assert.equal(v.nombre, '');
});

test('las plantillas por defecto sólo usan variables que existen', () => {
  const known = new Set(m.VARIABLES.map(([k]) => k));
  for (const t of m.DEFAULT_TEMPLATES) {
    for (const [, k] of `${t.subject}\n${t.body}`.matchAll(/\{([a-z_]+)\}/g)) assert.ok(known.has(k), `${t.kind}: {${k}}`);
  }
});

test('aviso de sorpresa: por defecto con el nombre de pila, propio si lo hay, y nada si no es sorpresa', () => {
  assert.equal(m.surpriseText({ honoree_name: 'Ana García' }), '');
  assert.match(m.surpriseText({ is_surprise: 1, honoree_name: 'Ana García' }), /^🤫 ¡Es una sorpresa! Ana no sabe nada\./);
  assert.equal(m.surpriseText({ is_surprise: 1, honoree_name: 'Ana', surprise_note: '  Chitón.  ' }), 'Chitón.');
  const t = m.DEFAULT_TEMPLATES.find(x => x.kind === 'invitacion');
  const plain = m.render(t.body, m.templateVars({ title: 'X', honoree_name: 'Ana' }, { name: 'Luis' }));
  assert.ok(plain.startsWith('¡Hola Luis!\n\nEstamos organizando'), 'sin sorpresa, ni rastro ni hueco');
  const secret = m.render(t.body, m.templateVars({ title: 'X', honoree_name: 'Ana', is_surprise: 1 }, { name: 'Luis' }));
  assert.ok(secret.startsWith('¡Hola Luis!\n\n🤫 ¡Es una sorpresa! Ana no sabe nada.'));
});

test('nota de la fecha: distancia en palabras y nada si no está activada', () => {
  assert.equal(m.relativeWhen(7), 'una semana antes');
  assert.equal(m.relativeWhen(3), '3 días antes');
  assert.equal(m.relativeWhen(-1), 'un día después');
  const ev = { honoree_name: 'Ana López', honoree_birthday: '2027-03-25', event_date: '2027-03-20' };
  assert.equal(m.dateNoteText(ev), '');
  assert.equal(m.dateNoteText({ ...ev, date_note_enabled: 1 }), '📅 Aunque el cumpleaños de Ana es el jueves 25 de marzo de 2027, lo celebramos 5 días antes para que pueda venir más gente.');
  assert.equal(m.dateNoteDefault({ honoree_name: 'Ana' }), '', 'sin fecha real no hay propuesta');
});
