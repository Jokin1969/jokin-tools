// La puerta de Recordatorios. Aquí hay nombres, teléfonos y fechas de
// nacimiento, así que no se entra sin contraseña: RECORDATORIOS_PASSWORD.
// Sin esa variable la app no se abre, a propósito.

const crypto = require('crypto');

const COOKIE = 'rec_sesion';
const DIAS = 30;

function password() {
  return process.env.RECORDATORIOS_PASSWORD || '';
}
function configurada() {
  return password().length >= 8;
}
// La clave de firma sale de la contraseña: cambiarla cierra las sesiones y
// deja sin valor los enlaces de los correos anteriores.
function clave() {
  return crypto.createHash('sha256')
    .update(`recordatorios|${password()}|${process.env.RECORDATORIOS_SECRET || process.env.DEACTIVATION_SECRET || ''}`)
    .digest();
}
function firmar(texto) {
  return crypto.createHmac('sha256', clave()).update(texto).digest('hex').slice(0, 32);
}
function iguales(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

function leerCookie(req) {
  const cab = req.headers.cookie || '';
  for (const trozo of cab.split(';')) {
    const i = trozo.indexOf('=');
    if (i > 0 && trozo.slice(0, i).trim() === COOKIE) return decodeURIComponent(trozo.slice(i + 1).trim());
  }
  return null;
}
function haEntrado(req) {
  if (!configurada()) return false;
  const v = leerCookie(req);
  if (!v) return false;
  const [caduca, firma] = v.split('.');
  if (!caduca || !firma || Number(caduca) < Date.now()) return false;
  return iguales(firma, firmar(`sesion|${caduca}`));
}
function abrirSesion(res) {
  const caduca = Date.now() + DIAS * 86400000;
  const seguro = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie',
    `${COOKIE}=${caduca}.${firmar(`sesion|${caduca}`)}; Path=/recordatorios; HttpOnly; SameSite=Lax; Max-Age=${DIAS * 86400}${seguro}`);
}
function cerrarSesion(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/recordatorios; HttpOnly; SameSite=Lax; Max-Age=0`);
}

// Diez intentos fallidos por IP cada quince minutos.
const fallos = new Map();
function bloqueada(ip) {
  const f = fallos.get(ip);
  if (!f) return false;
  if (Date.now() - f.desde > 15 * 60000) { fallos.delete(ip); return false; }
  return f.n >= 10;
}
function apuntarFallo(ip) {
  const f = fallos.get(ip);
  if (!f || Date.now() - f.desde > 15 * 60000) fallos.set(ip, { n: 1, desde: Date.now() });
  else f.n++;
}
function comprobar(intento) {
  return configurada() && iguales(intento || '', password());
}

// El testigo del botón del correo: dice ocasión, persona y año, y va firmado.
// Ni el nombre ni el teléfono viajan en la dirección.
function testigo(ocasionId, personaId, anio) {
  const base = `${ocasionId}-${personaId}-${anio}`;
  return `${base}-${firmar(`envio|${base}`)}`;
}
function leerTestigo(t) {
  const m = String(t || '').match(/^(\d+)-(\d+)-(\d{4})-([0-9a-f]{32})$/);
  if (!m || !configurada()) return null;
  const base = `${m[1]}-${m[2]}-${m[3]}`;
  if (!iguales(m[4], firmar(`envio|${base}`))) return null;
  return { ocasionId: Number(m[1]), personaId: Number(m[2]), anio: Number(m[3]) };
}

module.exports = {
  configurada, haEntrado, abrirSesion, cerrarSesion, comprobar, bloqueada, apuntarFallo, testigo, leerTestigo
};
