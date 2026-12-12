const test = require('node:test');
const assert = require('node:assert');
const L = require('../apps/recordatorios/logica');

test('el 29 de febrero se felicita el 28 los años que no lo tienen', () => {
  assert.deepStrictEqual(L.diaDelCumple(2, 29, 2027), { mes: 2, dia: 28 });
  assert.deepStrictEqual(L.diaDelCumple(2, 29, 2028), { mes: 2, dia: 29 });
  assert.deepStrictEqual(L.diaDelCumple(3, 12, 2027), { mes: 3, dia: 12 });
});

test('la edad la decide el año; sin año de nacimiento no hay edad', () => {
  assert.strictEqual(L.edadQueCumple(1956, 2026), 70);
  assert.strictEqual(L.edadQueCumple(null, 2026), null);
});

test('las fechas se entienden escritas de varias maneras', () => {
  assert.deepStrictEqual(L.parseFecha('12/03/1956'), { dia: 12, mes: 3, anio: 1956 });
  assert.deepStrictEqual(L.parseFecha('1956-03-12'), { dia: 12, mes: 3, anio: 1956 });
  assert.deepStrictEqual(L.parseFecha('1-2-70'), { dia: 1, mes: 2, anio: 1970 });
  assert.deepStrictEqual(L.parseFecha('12/03'), { dia: 12, mes: 3, anio: null });
  assert.deepStrictEqual(L.parseFecha('29/02'), { dia: 29, mes: 2, anio: null });
  assert.strictEqual(L.parseFecha('31/02/1990'), null);
  assert.strictEqual(L.parseFecha('29/02/1990'), null);
  assert.strictEqual(L.parseFecha('hola'), null);
});

test('la frase resuelve el nombre, la edad y la vocal del género', () => {
  const f = '¡Felicidades, #nombre#! Querid# amig#, ya son #edad#.';
  assert.strictEqual(L.resolverFrase(f, { nombre: 'María Jesús', genero: 'f' }, 60), '¡Felicidades, María Jesús! Querida amiga, ya son 60.');
  assert.strictEqual(L.resolverFrase(f, { nombre: 'Luis', genero: 'm' }, 61), '¡Felicidades, Luis! Querido amigo, ya son 61.');
  assert.strictEqual(L.resolverFrase('Querid# #nombre#', { nombre: 'Alex', genero: null }), 'Querid@ Alex');
});

test('el teléfono sale como lo quiere WhatsApp', () => {
  assert.strictEqual(L.telefonoWa('642 21 74 64'), '34642217464');
  assert.strictEqual(L.telefonoWa('+34 642 21 74 64'), '34642217464');
  assert.strictEqual(L.telefonoWa('0033 6 12 34 56 78'), '33612345678');
  assert.strictEqual(L.telefonoWa('+1 (415) 555-0100'), '14155550100');
  assert.strictEqual(L.telefonoWa('123'), null);
  assert.strictEqual(L.telefonoWa(''), null);
  assert.strictEqual(L.enlaceWa('642217464', '¡Hola & adiós!'), 'https://wa.me/34642217464?text=%C2%A1Hola%20%26%20adi%C3%B3s!');
});

test('la hora es la de España, también en verano', () => {
  assert.strictEqual(L.ahoraEnMadrid(new Date('2026-12-31T11:00:00Z')).hora, '12:00');
  assert.strictEqual(L.ahoraEnMadrid(new Date('2026-07-01T10:00:00Z')).hora, '12:00');
  const noche = L.ahoraEnMadrid(new Date('2026-12-31T23:30:00Z'));
  assert.strictEqual(noche.iso, '2027-01-01');
  assert.strictEqual(noche.hora, '00:30');
});

test('importar: con cabecera, sin ella, y con errores', () => {
  const con = L.parsearImportacion('Apellidos\tNombre\tMóvil\tFecha de nacimiento\tSexo\nGarcía\tAna\t600111222\t12/03/1970\tMujer');
  assert.deepStrictEqual(con.filas[0], { nombre: 'Ana', apellidos: 'García', telefono: '600111222', email: '', genero: 'f', nac_dia: 12, nac_mes: 3, nac_anio: 1970 });
  const sin = L.parsearImportacion('Luis;Pérez;611222333;01/02;luis@example.com;H\n;Sin nombre;1;;;\nEva;"Ruiz, de";;99/99/1990;;');
  assert.strictEqual(sin.filas.length, 1);
  assert.strictEqual(sin.filas[0].genero, 'm');
  assert.strictEqual(sin.filas[0].nac_anio, null);
  assert.strictEqual(sin.errores.length, 2);
});
