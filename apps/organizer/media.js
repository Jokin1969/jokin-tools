// ─── Organizer: foto de la persona homenajeada ─────────────────────────────────
// Se guarda en el volumen, junto a la base de datos, normalizada a JPEG: cualquier
// formato que lea sharp (también HEIC del iPhone), orientada por EXIF y reducida.
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const sharp = require('sharp');

function photoDir() {
  const dir = path.join(path.dirname(process.env.DB_PATH || '/data/jokin_tools.db'), 'organizer');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function savePhoto(buffer) {
  try { await sharp(buffer, { failOn: 'none' }).metadata(); }
  catch { const e = new Error('No se pudo leer la imagen (formato no soportado).'); e.status = 400; throw e; }
  const name = `foto-${crypto.randomBytes(10).toString('hex')}.jpg`;
  await sharp(buffer, { failOn: 'none' })
    .rotate()
    .resize({ width: 900, height: 900, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(path.join(photoDir(), name));
  return name;
}

// Sólo nombres que haya generado savePhoto: nada de rutas que lleguen de fuera.
function photoPath(name) {
  if (!/^foto-[a-f0-9]{20}\.jpg$/.test(String(name || ''))) return null;
  const p = path.join(photoDir(), name);
  return fs.existsSync(p) ? p : null;
}

function removePhoto(name) {
  const p = photoPath(name);
  if (p) fs.rmSync(p, { force: true });
}

module.exports = { savePhoto, photoPath, removePhoto };
