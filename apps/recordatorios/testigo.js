// El testigo del botón del correo: dice ocasión, persona y año, y va firmado
// con una clave que solo está en la base de datos. Ni el nombre ni el teléfono
// viajan en la dirección, y un testigo no se puede inventar ni retocar.

const crypto = require('crypto');
const d = require('./db');

function firmar(base) {
  return crypto.createHmac('sha256', d.claveDeFirma()).update(`envio|${base}`).digest('hex').slice(0, 32);
}
function testigo(ocasionId, personaId, anio) {
  const base = `${ocasionId}-${personaId}-${anio}`;
  return `${base}-${firmar(base)}`;
}
function leerTestigo(t) {
  const m = String(t || '').match(/^(\d+)-(\d+)-(\d{4})-([0-9a-f]{32})$/);
  if (!m) return null;
  const base = `${m[1]}-${m[2]}-${m[3]}`;
  const a = Buffer.from(m[4]), b = Buffer.from(firmar(base));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return { ocasionId: Number(m[1]), personaId: Number(m[2]), anio: Number(m[3]) };
}

module.exports = { testigo, leerTestigo };
