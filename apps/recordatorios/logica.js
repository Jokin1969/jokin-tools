// Lógica pura de Recordatorios: fechas, edades, frases y teléfonos.
// Sin base de datos ni red, para poder probarla: un error aquí es escribir a
// alguien el día que no es.

const ZONA = 'Europe/Madrid';

function esBisiesto(anio) {
  return (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
}

// Quien nació el 29 de febrero se felicita el 28 los años que no lo tienen.
function diaDelCumple(mes, dia, anio) {
  if (mes === 2 && dia === 29 && !esBisiesto(anio)) return { mes: 2, dia: 28 };
  return { mes, dia };
}

// La edad la decide el año, no el día en que se escribe.
function edadQueCumple(anioNacimiento, anio) {
  if (!anioNacimiento) return null;
  const edad = anio - anioNacimiento;
  return edad >= 0 && edad < 130 ? edad : null;
}

function fechaValida(dia, mes, anio) {
  if (!Number.isInteger(dia) || !Number.isInteger(mes)) return false;
  if (mes < 1 || mes > 12 || dia < 1) return false;
  const tope = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mes - 1];
  if (dia > tope) return false;
  if (anio != null) {
    if (!Number.isInteger(anio) || anio < 1900 || anio > 2100) return false;
    if (mes === 2 && dia === 29 && !esBisiesto(anio)) return false;
  }
  return true;
}

// Acepta 12/03/1956, 12-3-1956, 12.03.56, 1956-03-12 y también 12/03 (sin año).
function parseFecha(texto) {
  if (texto == null) return null;
  const t = String(texto).trim();
  if (!t) return null;
  let dia, mes, anio = null;
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    anio = Number(m[1]); mes = Number(m[2]); dia = Number(m[3]);
  } else {
    m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2}|\d{4}))?$/);
    if (!m) return null;
    dia = Number(m[1]); mes = Number(m[2]);
    if (m[3] != null) {
      anio = Number(m[3]);
      if (m[3].length === 2) anio += anio <= 29 ? 2000 : 1900;
    }
  }
  return fechaValida(dia, mes, anio) ? { dia, mes, anio } : null;
}

function vocalDeGenero(genero) {
  if (genero === 'f') return 'a';
  if (genero === 'm') return 'o';
  return '@';
}

// #nombre# es el nombre; #edad# los años que cumple; una almohadilla suelta
// es la vocal del género: «querid#» sale «querida», «querido» o «querid@».
function resolverFrase(frase, persona, edad) {
  const nombre = String((persona && persona.nombre) || '').trim();
  return String(frase || '')
    .replace(/#nombre#/gi, nombre)
    .replace(/#edad#/gi, edad != null ? String(edad) : '')
    .replace(/#/g, vocalDeGenero(persona && persona.genero))
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

// El número como lo quiere wa.me: solo cifras y con prefijo de país.
function telefonoWa(telefono, prefijo = '34') {
  if (!telefono) return null;
  const crudo = String(telefono).trim();
  let cifras = crudo.replace(/\D/g, '');
  if (!cifras) return null;
  if (crudo.startsWith('+')) {
    // ya trae prefijo
  } else if (cifras.startsWith('00')) {
    cifras = cifras.slice(2);
  } else if (cifras.length === 9) {
    cifras = String(prefijo).replace(/\D/g, '') + cifras;
  }
  return cifras.length >= 8 && cifras.length <= 15 ? cifras : null;
}

function enlaceWa(telefono, texto, prefijo) {
  const n = telefonoWa(telefono, prefijo);
  if (!n) return null;
  return `https://wa.me/${n}?text=${encodeURIComponent(texto || '')}`;
}

// El servidor va en UTC; «las doce» son las doce de España.
function ahoraEnMadrid(fecha = new Date()) {
  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(fecha);
  const v = {};
  for (const p of partes) v[p.type] = p.value;
  const anio = Number(v.year), mes = Number(v.month), dia = Number(v.day);
  return {
    anio, mes, dia,
    hora: `${v.hour}:${v.minute}`,
    iso: `${v.year}-${v.month}-${v.day}`
  };
}

function sumarDias(fecha, n) {
  const d = new Date(Date.UTC(fecha.anio, fecha.mes - 1, fecha.dia + n));
  const anio = d.getUTCFullYear(), mes = d.getUTCMonth() + 1, dia = d.getUTCDate();
  const dos = (x) => String(x).padStart(2, '0');
  return { anio, mes, dia, iso: `${anio}-${dos(mes)}-${dos(dia)}` };
}

function horaValida(h) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h || ''));
}

// ─── Importar personas pegando una tabla ─────────────────────────────────────
// Columnas separadas por tabulador, punto y coma o coma. Con cabecera se
// reconocen por su nombre; sin ella: nombre, apellidos, teléfono, nacimiento,
// correo, género.

const sinTildes = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const CABECERAS = [
  ['nombre', /^(nombre|name|nombre de pila)$/],
  ['apellidos', /^(apellidos?|surname|last ?name)$/],
  ['telefono', /(telefono|movil|whatsapp|phone|tlf|tel)/],
  ['nacimiento', /(nacimiento|cumple|birth|fecha)/],
  ['email', /(correo|e-?mail)/],
  ['genero', /(genero|sexo|gender)/]
];

function partirLinea(linea, sep) {
  if (sep !== ',' && sep !== ';') return linea.split(sep).map((c) => c.trim());
  const celdas = [];
  let actual = '', comillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (c === '"') {
      if (comillas && linea[i + 1] === '"') { actual += '"'; i++; } else comillas = !comillas;
    } else if (c === sep && !comillas) {
      celdas.push(actual.trim()); actual = '';
    } else actual += c;
  }
  celdas.push(actual.trim());
  return celdas;
}

function generoDe(texto) {
  const t = sinTildes(texto || '');
  if (t === 'mujer' || t === 'f' || t === 'femenino' || t === 'female') return 'f';
  if (t === 'm' || t === 'h' || t === 'hombre' || t === 'masculino' || t === 'male' || t === 'v' || t === 'varon') return 'm';
  return null;
}

function parsearImportacion(texto) {
  const lineas = String(texto || '').split(/\r?\n/).filter((l) => l.trim());
  if (!lineas.length) return { filas: [], errores: [] };
  const sep = lineas[0].includes('\t') ? '\t' : lineas[0].includes(';') ? ';' : ',';
  let orden = ['nombre', 'apellidos', 'telefono', 'nacimiento', 'email', 'genero'];
  let desde = 0;
  const primera = partirLinea(lineas[0], sep).map(sinTildes);
  if (primera.some((c) => /^(nombre|name)$/.test(c))) {
    orden = primera.map((c) => {
      const hit = CABECERAS.find(([, re]) => re.test(c));
      return hit ? hit[0] : null;
    });
    desde = 1;
  }
  const filas = [], errores = [];
  for (let i = desde; i < lineas.length; i++) {
    const celdas = partirLinea(lineas[i], sep);
    const f = {};
    orden.forEach((campo, j) => { if (campo && celdas[j] != null && f[campo] == null) f[campo] = celdas[j]; });
    const nombre = (f.nombre || '').trim();
    if (!nombre) { errores.push({ linea: i + 1, error: 'Falta el nombre' }); continue; }
    let nac = null;
    if (f.nacimiento && f.nacimiento.trim()) {
      nac = parseFecha(f.nacimiento);
      if (!nac) { errores.push({ linea: i + 1, error: `Fecha de nacimiento que no se entiende: «${f.nacimiento}»` }); continue; }
    }
    filas.push({
      nombre,
      apellidos: (f.apellidos || '').trim(),
      telefono: (f.telefono || '').trim(),
      email: (f.email || '').trim(),
      genero: generoDe(f.genero),
      nac_dia: nac ? nac.dia : null,
      nac_mes: nac ? nac.mes : null,
      nac_anio: nac ? nac.anio : null
    });
  }
  return { filas, errores };
}

// ─── Importar un vCard (.vcf) ────────────────────────────────────────────────
// Lo que exportan Contactos de iPhone/Mac, Google y Android. De cada tarjeta se
// toma el nombre, los apellidos, el móvil, el correo y el cumpleaños.

function qpDecodificar(texto) {
  const bytes = [];
  const t = texto.replace(/=\r?\n/g, '');
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(t.slice(i + 1, i + 3))) { bytes.push(parseInt(t.slice(i + 1, i + 3), 16)); i += 2; }
    else bytes.push(...Buffer.from(t[i], 'utf8'));
  }
  return Buffer.from(bytes).toString('utf8');
}
const vcTexto = (v) => String(v || '').replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
const vcPartes = (v) => String(v || '').split(/(?<!\\);/).map(vcTexto);

// 1970-03-12, 19700312, --0312, --03-12 (sin año) y el 1604 con el que Apple
// marca «sin año».
function fechaDeVCard(valor, params) {
  const v = String(valor || '').trim().split('T')[0];
  let m = v.match(/^(\d{4})-?(\d{2})-?(\d{2})$/);
  let anio = null, mes, dia;
  if (m) { anio = Number(m[1]); mes = Number(m[2]); dia = Number(m[3]); }
  else {
    m = v.match(/^--(\d{2})-?(\d{2})$/);
    if (!m) return parseFecha(v);
    mes = Number(m[1]); dia = Number(m[2]);
  }
  if (anio === 1604 || /OMIT-YEAR/i.test(params) || (anio != null && anio < 1900)) anio = null;
  return fechaValida(dia, mes, anio) ? { dia, mes, anio } : null;
}

function parsearVCard(texto) {
  // Las líneas largas vienen partidas: la continuación empieza por espacio o tabulador.
  const lineas = String(texto || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const filas = [], errores = [];
  let c = null, n = 0;
  for (let i = 0; i < lineas.length; i++) {
    let linea = lineas[i];
    if (/^BEGIN:VCARD/i.test(linea)) { c = { tels: [] }; n++; continue; }
    if (!c) continue;
    if (/^END:VCARD/i.test(linea)) {
      const nombre = c.nombre || c.fn || '';
      if (!nombre) errores.push({ linea: n, error: 'Tarjeta sin nombre' });
      else {
        const movil = c.tels.find((t) => t.movil) || c.tels[0];
        filas.push({
          nombre, apellidos: c.nombre ? (c.apellidos || '') : '',
          telefono: movil ? movil.numero : '', email: c.email || '', genero: c.genero || null,
          nac_dia: c.nac ? c.nac.dia : null, nac_mes: c.nac ? c.nac.mes : null, nac_anio: c.nac ? c.nac.anio : null
        });
      }
      c = null; continue;
    }
    const corte = linea.indexOf(':');
    if (corte < 0) continue;
    const cabecera = linea.slice(0, corte);
    let valor = linea.slice(corte + 1);
    const [clave, ...resto] = cabecera.split(';');
    const prop = clave.replace(/^[^.]*\./, '').toUpperCase();   // «item1.TEL» es TEL
    const params = resto.join(';');
    if (/QUOTED-PRINTABLE/i.test(params)) {
      while (/=$/.test(valor) && i + 1 < lineas.length) valor = valor.slice(0, -1) + lineas[++i];
      valor = qpDecodificar(valor);
    }
    if (prop === 'N') { const p = vcPartes(valor); c.apellidos = p[0] || ''; c.nombre = [p[1], p[2]].filter(Boolean).join(' '); }
    else if (prop === 'FN') c.fn = vcTexto(valor);
    else if (prop === 'TEL' && valor.trim()) c.tels.push({ numero: valor.replace(/^tel:/i, '').trim(), movil: /CELL|MOBILE|IPHONE/i.test(params) });
    else if (prop === 'EMAIL' && !c.email) c.email = vcTexto(valor);
    else if (prop === 'BDAY') c.nac = fechaDeVCard(valor, params);
    else if (prop === 'GENDER') c.genero = /^F/i.test(valor) ? 'f' : /^M/i.test(valor) ? 'm' : null;
  }
  return { filas, errores };
}
const esVCard = (texto) => /^\s*BEGIN:VCARD/i.test(String(texto || ''));

module.exports = {
  ZONA, esBisiesto, diaDelCumple, edadQueCumple, fechaValida, parseFecha,
  vocalDeGenero, resolverFrase, telefonoWa, enlaceWa, ahoraEnMadrid, sumarDias,
  horaValida, generoDe, parsearImportacion, parsearVCard, esVCard
};
