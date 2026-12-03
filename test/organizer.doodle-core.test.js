const { test } = require('node:test');
const assert = require('node:assert');
const D = require('../apps/organizer/public/doodle-core');

const opt = (id, start, size = 60) => ({ id, start, end: D.blockEnd(start, size) });

test('un toque, el siguiente: sin marcar → puedo → tal vez → no puedo → sin marcar', () => {
  let v = null; const seen = [];
  for (let i = 0; i < 5; i++) { v = D.nextValue(v); seen.push(v); }
  assert.deepEqual(seen, ['si', 'tal_vez', 'no', null, 'si']);
  assert.equal(D.nextValue(undefined), 'si');
});

test('cambiar el tamaño no pierde lo marcado', () => {
  assert.deepEqual(D.convertBlocks(['2027-03-20T10:00'], 60, 30), ['2027-03-20T10:00', '2027-03-20T10:30']);
  assert.deepEqual(D.convertBlocks(['2027-03-20T10:30', '2027-03-20T11:00', '2027-03-20T11:30'], 30, 60),
    ['2027-03-20T10:00', '2027-03-20T11:00'], 'una hora queda si estaba cualquiera de sus mitades');
  assert.deepEqual(D.convertBlocks(['2027-03-20T10:00', '2027-03-20T18:00', '2027-03-21T09:00'], 60, 1440), ['2027-03-20T00:00', '2027-03-21T00:00']);
  assert.deepEqual(D.convertBlocks(['2027-03-20T00:00'], 1440, 60), [], 'de día entero a horas, de cero');
  const many = Array.from({ length: 150 }, (_, i) => D.addMinutes('2027-03-20T00:00', i * 60));
  assert.equal(D.convertBlocks(many, 60, 30).length, D.MAX_BLOCKS, 'nunca pasa del tope');
});

test('bloques seguidos: sólo sin hueco y el mismo día', () => {
  const o = [opt(1, '2027-03-20T22:00'), opt(2, '2027-03-20T23:00'), opt(3, '2027-03-21T00:00'), opt(4, '2027-03-20T10:00'), opt(5, '2027-03-20T12:00')];
  assert.deepEqual(D.consecutive(o, 1).map(x => x.id), [1, 2], 'a medianoche cambia el día');
  assert.deepEqual(D.consecutive(o, 4).map(x => x.id), [4], 'con hueco no sigue');
});

test('tramos por día', () => {
  const o = [opt(1, '2027-03-20T09:00'), opt(2, '2027-03-20T10:00'), opt(3, '2027-03-20T16:00'), opt(4, '2027-03-21T11:00', 30)];
  assert.deepEqual(D.tramosByDay(o), [
    { day: '2027-03-20', tramos: [{ start: '2027-03-20T09:00', end: '2027-03-20T11:00' }, { start: '2027-03-20T16:00', end: '2027-03-20T17:00' }] },
    { day: '2027-03-21', tramos: [{ start: '2027-03-21T11:00', end: '2027-03-21T11:30' }] },
  ]);
});

test('recuento y orden: quien respondió y no marcó un bloque, «no puedo»; sin responder aparte', () => {
  const o = [opt(1, '2027-03-20T10:00'), opt(2, '2027-03-20T11:00'), opt(3, '2027-03-19T11:00')];
  const answers = { 10: { 1: 'si', 2: 'si' }, 11: { 1: 'tal_vez', 2: 'si', 3: 'si' }, 12: { 3: 'si' } };
  const c = D.countAnswers(o, [10, 11, 12, 13], answers, [10, 11, 12]);
  assert.deepEqual(c.map(x => [x.id, x.si, x.tal_vez, x.no, x.sin, x.pueden]), [[1, 1, 1, 1, 1, 2], [2, 2, 0, 1, 1, 2], [3, 2, 0, 1, 1, 2]]);
  const r = D.rank(c);
  assert.deepEqual(r.map(x => x.id), [3, 2, 1], 'mismos «pueden»: más «puedo»; empate: la que cae antes');
  assert.deepEqual(D.bestIds(r), [3, 2]);
  assert.deepEqual(D.bestIds(D.rank(D.countAnswers(o, [10], {}, []))), [], 'si nadie puede, ninguna es «la mejor»');
});

test('recuento en vivo: lo de la pantalla sustituye a lo guardado, sin bajar de cero', () => {
  const server = [{ id: 1, si: 1, tal_vez: 0, no: 0, sin: 2, pueden: 1 }];
  const sinGuardar = D.liveCounts(server, { responded: false, saved: {}, current: { 1: 'tal_vez' }, counting: true });
  assert.deepEqual([sinGuardar[0].si, sinGuardar[0].tal_vez, sinGuardar[0].sin], [1, 1, 1]);
  const cambio = D.liveCounts(server, { responded: true, saved: { 1: 'si' }, current: { 1: 'no' }, counting: true });
  assert.deepEqual([cambio[0].si, cambio[0].no, cambio[0].sin], [0, 1, 2]);
  const sinTocar = D.liveCounts(server, { responded: false, saved: {}, current: {}, counting: false });
  assert.deepEqual(sinTocar[0], { ...server[0] });
});

test('lo pasado no se marca; textos de días, horas y semanas', () => {
  assert.equal(D.isPast('2027-03-20T10:00', 60, '2027-03-20T10:00'), true);
  assert.equal(D.isPast('2027-03-20T11:00', 60, '2027-03-20T10:59'), false);
  assert.equal(D.isPast('2027-03-20T00:00', 1440, '2027-03-20T08:00'), true, 'un día entero, ya ese mismo día');
  assert.equal(D.dayLabel('2027-03-20'), 'Sábado, 20 de marzo');
  assert.equal(D.timeLabel(opt(1, '2027-03-20T09:30', 30), 30), '9:30 – 10:00');
  assert.equal(D.timeLabel(opt(1, '2027-03-20T23:00'), 60), '23:00 – 24:00');
  assert.equal(D.weekLabel('2026-11-30', '2026-12-06'), 'Del 30 de noviembre al 6 de diciembre');
  assert.equal(D.weekLabel('2027-03-15', '2027-03-21'), 'Del 15 al 21 de marzo');
  assert.equal(D.mondayOf('2027-03-21'), '2027-03-15');
  assert.match(D.madridNow(new Date('2026-07-01T10:00:00Z')), /^2026-07-01T12:00$/, 'verano: UTC+2');
  assert.match(D.madridNow(new Date('2026-12-01T10:00:00Z')), /^2026-12-01T11:00$/, 'invierno: UTC+1');
});
