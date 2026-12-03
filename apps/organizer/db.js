// ─── Organizer: datos ──────────────────────────────────────────────────────────
// Comparte el fichero SQLite del hub (como Bitácora), así entra en las copias de
// seguridad sin hacer nada. Todas las tablas llevan el prefijo org_.
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { DEFAULT_TEMPLATES, isEmail } = require('./messages');

const DB_PATH = process.env.DB_PATH || '/data/jokin_tools.db';
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS org_events (
    id                    INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id               INTEGER NOT NULL,
    type                  TEXT NOT NULL DEFAULT 'cumpleanos',
    title                 TEXT NOT NULL,
    honoree_name          TEXT,
    honoree_age           INTEGER,
    honoree_photo         TEXT,
    summary               TEXT,
    details               TEXT,
    event_date            TEXT,
    start_time            TEXT,
    end_time              TEXT,
    place_name            TEXT,
    place_address         TEXT,
    maps_url              TEXT,
    rsvp_deadline         TEXT,
    gift_enabled          INTEGER NOT NULL DEFAULT 1,
    gift_description      TEXT,
    gift_suggested_amount REAL,
    allow_signup          INTEGER NOT NULL DEFAULT 1,
    allow_companions      INTEGER NOT NULL DEFAULT 1,   -- sin uso: cada acompañante se apunta como persona
    show_guest_list       INTEGER NOT NULL DEFAULT 1,
    notify_owner          INTEGER NOT NULL DEFAULT 1,
    public_token          TEXT NOT NULL UNIQUE,
    created_at            DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at            DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_org_events_user ON org_events(user_id);

  CREATE TABLE IF NOT EXISTS org_attendees (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id          INTEGER NOT NULL REFERENCES org_events(id) ON DELETE CASCADE,
    name              TEXT NOT NULL,
    phone             TEXT,
    email             TEXT,
    group_name        TEXT,
    rsvp              TEXT NOT NULL DEFAULT 'pending' CHECK(rsvp IN ('pending','yes','no','maybe')),
    companions        INTEGER NOT NULL DEFAULT 0 CHECK(companions >= 0 AND companions <= 20),  -- sin uso, ídem
    gift              TEXT NOT NULL DEFAULT 'pending' CHECK(gift IN ('pending','yes','no')),
    gift_amount       REAL,
    notes             TEXT,
    guest_message     TEXT,
    token             TEXT NOT NULL UNIQUE,
    source            TEXT NOT NULL DEFAULT 'owner' CHECK(source IN ('owner','signup')),
    last_contacted_at DATETIME,
    responded_at      DATETIME,
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_org_att_event ON org_attendees(event_id);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_org_att_email ON org_attendees(event_id, lower(email))
    WHERE email IS NOT NULL AND email <> '';

  CREATE TABLE IF NOT EXISTS org_templates (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id  INTEGER NOT NULL REFERENCES org_events(id) ON DELETE CASCADE,
    kind      TEXT NOT NULL DEFAULT 'custom',
    name      TEXT NOT NULL,
    subject   TEXT NOT NULL DEFAULT '',
    body      TEXT NOT NULL DEFAULT '',
    sort      INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_org_tpl_event ON org_templates(event_id);

  CREATE TABLE IF NOT EXISTS org_polls (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id   INTEGER NOT NULL REFERENCES org_events(id) ON DELETE CASCADE,
    question   TEXT NOT NULL,
    options    TEXT NOT NULL,
    multiple   INTEGER NOT NULL DEFAULT 0,
    closed     INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_org_polls_event ON org_polls(event_id);

  CREATE TABLE IF NOT EXISTS org_votes (
    poll_id      INTEGER NOT NULL REFERENCES org_polls(id) ON DELETE CASCADE,
    attendee_id  INTEGER NOT NULL REFERENCES org_attendees(id) ON DELETE CASCADE,
    option_index INTEGER NOT NULL,
    PRIMARY KEY (poll_id, attendee_id, option_index)
  );

  CREATE TABLE IF NOT EXISTS org_comments (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id    INTEGER NOT NULL REFERENCES org_events(id) ON DELETE CASCADE,
    attendee_id INTEGER REFERENCES org_attendees(id) ON DELETE CASCADE,
    text        TEXT NOT NULL,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_org_comments_event ON org_comments(event_id);

  CREATE TABLE IF NOT EXISTS org_messages (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id      INTEGER NOT NULL REFERENCES org_events(id) ON DELETE CASCADE,
    attendee_id   INTEGER REFERENCES org_attendees(id) ON DELETE SET NULL,
    channel       TEXT NOT NULL CHECK(channel IN ('email','whatsapp')),
    template_name TEXT,
    status        TEXT NOT NULL CHECK(status IN ('sent','opened','error')),
    error         TEXT,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_org_msg_event ON org_messages(event_id, id);
`);

// ─── Migraciones: lo añadido después de la primera versión ─────────────────────
function addColumn(table, col, def) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === col)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  }
}
// Nombre y apellidos por separado; relación con la persona homenajeada; y la prueba
// de que aceptó el uso de sus datos (cuándo y con qué versión del texto).
addColumn('org_attendees', 'first_name', 'TEXT');
addColumn('org_attendees', 'last_name', 'TEXT');
addColumn('org_attendees', 'relationship', 'TEXT');
addColumn('org_attendees', 'consent_at', 'DATETIME');
addColumn('org_attendees', 'consent_version', 'TEXT');
for (const r of db.prepare('SELECT id, name FROM org_attendees WHERE first_name IS NULL').all()) {
  const n = splitName(r.name);
  db.prepare('UPDATE org_attendees SET first_name = ?, last_name = ? WHERE id = ?').run(n.first, n.last, r.id);
}

// Vínculos entre asistentes que define el organizador («acompaña a», «amiga de»…).
// Todos entran como personas de pleno derecho; esto es sólo una anotación encima.
db.exec(`
  CREATE TABLE IF NOT EXISTS org_links (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id    INTEGER NOT NULL REFERENCES org_events(id) ON DELETE CASCADE,
    attendee_id INTEGER NOT NULL REFERENCES org_attendees(id) ON DELETE CASCADE,
    other_id    INTEGER NOT NULL REFERENCES org_attendees(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL,
    UNIQUE (attendee_id, other_id, kind)
  );
  CREATE INDEX IF NOT EXISTS idx_org_links_event ON org_links(event_id);
`);

// La invitación por defecto pedía «dinos si vienes acompañado/a»: los acompañantes
// ahora se apuntan como personas. Se cambia sólo si nadie la ha tocado.
const LEGACY_INVITACION = `¡Hola {nombre}!

Estamos organizando una celebración: {evento}.
{resumen}

📅 {fecha}
🕗 {hora}
📍 {lugar}

¿Te apuntas? Confírmalo aquí (y dinos si vienes acompañado/a):
{enlace}

Confirma antes del {fecha_limite}.

¡Un abrazo!
{organizador}`;
function migrateLegacyTemplates() {
  const current = DEFAULT_TEMPLATES.find(t => t.kind === 'invitacion').body;
  return db.prepare("UPDATE org_templates SET body = ? WHERE kind = 'invitacion' AND body = ?").run(current, LEGACY_INVITACION).changes;
}
migrateLegacyTemplates();

// Evento sorpresa: la persona homenajeada no sabe nada.
addColumn('org_events', 'is_surprise', 'INTEGER NOT NULL DEFAULT 0');
addColumn('org_events', 'surprise_note', 'TEXT');
// Fecha real del cumpleaños y la nota (opcional, con su casilla) de por qué se celebra otro día.
addColumn('org_events', 'honoree_birthday', 'TEXT');
addColumn('org_events', 'date_note_enabled', 'INTEGER NOT NULL DEFAULT 0');
addColumn('org_events', 'date_note', 'TEXT');

// Migraciones de una sola vez (lo que el organizador cambie después no se vuelve a pisar).
db.exec('CREATE TABLE IF NOT EXISTS org_meta (key TEXT PRIMARY KEY, value TEXT)');
function onceOnly(key, fn) {
  if (db.prepare('SELECT 1 FROM org_meta WHERE key = ?').get(key)) return 0;
  return db.transaction(() => {
    const n = fn();
    db.prepare('INSERT INTO org_meta (key, value) VALUES (?, CURRENT_TIMESTAMP)').run(key);
    return n;
  })();
}

// Las plantillas de antes no llevaban {sorpresa}: se mete tras el saludo. Si el evento
// no es sorpresa la línea no sale, así que no cambia nada de lo que se envía.
function migrateSurpriseTemplates() {
  return onceOnly('tpl_sorpresa_v1', () => {
    const rows = db.prepare(`SELECT id, body FROM org_templates
      WHERE kind IN ('invitacion','regalo','info','recordatorio') AND body NOT LIKE '%{sorpresa}%'`).all();
    const upd = db.prepare('UPDATE org_templates SET body = ? WHERE id = ?');
    for (const r of rows) {
      const i = r.body.indexOf('\n');
      upd.run(i < 0 ? `${r.body}\n\n{sorpresa}` : `${r.body.slice(0, i)}\n\n{sorpresa}${r.body.slice(i)}`, r.id);
    }
    return rows.length;
  });
}
migrateSurpriseTemplates();

// Al principio el regalo venía ACTIVADO por defecto y se preguntaba sin haberlo
// configurado. Se apaga una vez en los eventos donde nadie llegó a configurarlo (sin
// descripción ni importe); las respuestas que hubiera se conservan, sólo dejan de verse.
function migrateGiftOff() {
  return onceOnly('gift_off_v1', () => db.prepare(`UPDATE org_events SET gift_enabled = 0
    WHERE gift_enabled = 1 AND gift_description IS NULL AND gift_suggested_amount IS NULL`).run().changes);
}
migrateGiftOff();

// Grupos entre los que elige quien se apunta (obligatorio si hay lista; «Otro» con
// texto libre va siempre al final y no se guarda aquí).
addColumn('org_events', 'signup_groups', 'TEXT');

// La lista del primer evento de verdad (el cumpleaños para el que nació la app): se
// pone UNA vez en los eventos que ya existían. Los nuevos empiezan sin lista y se
// edita en Detalles → Página pública.
const FIRST_EVENT_GROUPS = [
  'Laboratorio actual', 'Amigx de Mondragón', 'Familia', 'Amigo durante la estancia en Barcelona',
  'Antiguo Prionlab', '(ex)Compis de piso', 'Compañerxs de Deusto', 'Otros colegas del trabajo', "FPI Bilbao '16",
];
function seedSignupGroups() {
  return onceOnly('signup_groups_seed_v1', () => db.prepare('UPDATE org_events SET signup_groups = ? WHERE signup_groups IS NULL')
    .run(JSON.stringify(FIRST_EVENT_GROUPS)).changes);
}
seedSignupGroups();

console.log('[organizer] Tables ready at:', DB_PATH);

const EVENT_TYPES = [
  { id: 'cumpleanos', name: 'Cumpleaños', icon: '🎂', enabled: true },
  { id: 'cena', name: 'Cena o comida', icon: '🍽️', enabled: false },
  { id: 'despedida', name: 'Despedida', icon: '🥂', enabled: false },
  { id: 'boda', name: 'Boda', icon: '💍', enabled: false },
  { id: 'viaje', name: 'Viaje o escapada', icon: '🧳', enabled: false },
  { id: 'reunion', name: 'Reunión de antiguos', icon: '🤝', enabled: false },
];

const RSVP = ['pending', 'yes', 'no', 'maybe'];
const GIFT = ['pending', 'yes', 'no'];

// ─── Limpieza de entradas ──────────────────────────────────────────────────────
function str(v, max = 200) {
  if (v === undefined) return undefined;
  if (v === null) return null;
  const s = String(v).trim().slice(0, max);
  return s || null;
}
function date(v) {
  if (v === undefined) return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null;
}
function time(v) {
  if (v === undefined) return undefined;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || '')) ? String(v) : null;
}
function flag(v) { return v === undefined ? undefined : (v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0); }
function amount(v) {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 && n <= 100000 ? Math.round(n * 100) / 100 : null;
}
function int(v, min, max) {
  if (v === undefined) return undefined;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
}
function email(v) {
  if (v === undefined) return undefined;
  const s = str(v, 200);
  if (!s) return null;
  if (!isEmail(s)) throw httpError(400, 'El email no es válido.');
  return s.toLowerCase();
}

function httpError(status, message) { const e = new Error(message); e.status = status; return e; }
function token(bytes = 16) { return crypto.randomBytes(bytes).toString('hex'); }

// ─── Eventos ───────────────────────────────────────────────────────────────────
const EVENT_FIELDS = {
  title: v => str(v, 160), honoree_name: v => str(v, 120), honoree_age: v => int(v, 0, 150),
  summary: v => str(v, 600), details: v => str(v, 5000),
  event_date: date, start_time: time, end_time: time,
  place_name: v => str(v, 160), place_address: v => str(v, 300), maps_url: v => str(v, 1000),
  rsvp_deadline: date,
  gift_enabled: flag, gift_description: v => str(v, 600), gift_suggested_amount: amount,
  allow_signup: flag, show_guest_list: flag, notify_owner: flag,
  is_surprise: flag, surprise_note: v => str(v, 600),
  honoree_birthday: date, date_note_enabled: flag, date_note: v => str(v, 600),
  signup_groups: groupList,
};

// Una opción por línea (o un array): sin vacías ni repetidas, «Otro» lo pone la página.
function groupList(v) {
  if (v === undefined) return undefined;
  const raw = Array.isArray(v) ? v : String(v || '').split(/\r?\n/);
  const seen = new Set();
  const list = raw.map(x => String(x || '').trim().slice(0, 60))
    .filter(x => x && !/^otros?(…|\.\.\.)?$/i.test(x) && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()))
    .slice(0, 20);
  return list.length ? JSON.stringify(list) : null;
}
function signupGroups(ev) {
  try { const l = JSON.parse((ev && ev.signup_groups) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
}

function cleanEventFields(input) {
  const out = {};
  for (const [k, fn] of Object.entries(EVENT_FIELDS)) {
    if (input && k in input) { const v = fn(input[k]); if (v !== undefined) out[k] = v; }
  }
  if (out.maps_url && !/^https?:\/\//i.test(out.maps_url)) out.maps_url = null;
  return out;
}

function defaultTitle(type, honoree, age) {
  if (type === 'cumpleanos') return age ? `${age} cumpleaños de ${honoree}` : `Cumpleaños de ${honoree}`;
  return honoree || 'Nuevo evento';
}

function createEvent(userId, input) {
  const type = EVENT_TYPES.find(t => t.id === input.type && t.enabled) ? input.type : null;
  if (!type) throw httpError(400, 'Tipo de evento no disponible.');
  const f = cleanEventFields(input);
  if (!f.honoree_name) throw httpError(400, '¿De quién es el cumpleaños? Falta el nombre.');
  f.title = f.title || defaultTitle(type, f.honoree_name, f.honoree_age);
  // El regalo es otra fase: no se pregunta nada de él hasta que el organizador lo active.
  if (!('gift_enabled' in f)) f.gift_enabled = 0;

  return db.transaction(() => {
    const cols = Object.keys(f);
    const r = db.prepare(`INSERT INTO org_events (user_id, type, public_token, ${cols.join(', ')})
      VALUES (?, ?, ?, ${cols.map(() => '?').join(', ')})`).run(userId, type, token(12), ...cols.map(c => f[c]));
    const tpl = db.prepare('INSERT INTO org_templates (event_id, kind, name, subject, body, sort) VALUES (?, ?, ?, ?, ?, ?)');
    DEFAULT_TEMPLATES.forEach((t, i) => tpl.run(r.lastInsertRowid, t.kind, t.name, t.subject, t.body, i));
    return getEvent(r.lastInsertRowid, userId);
  })();
}

function getEvent(id, userId) {
  return db.prepare('SELECT * FROM org_events WHERE id = ? AND user_id = ?').get(id, userId) || null;
}
function getEventById(id) { return db.prepare('SELECT * FROM org_events WHERE id = ?').get(id) || null; }
function getEventByPublicToken(t) {
  return t ? db.prepare('SELECT * FROM org_events WHERE public_token = ?').get(String(t)) || null : null;
}

function listEvents(userId) {
  return db.prepare(`
    SELECT e.*,
      (SELECT COUNT(*) FROM org_attendees a WHERE a.event_id = e.id) AS invited,
      (SELECT COUNT(*) FROM org_attendees a WHERE a.event_id = e.id AND a.rsvp = 'yes') AS yes,
      (SELECT COUNT(*) FROM org_attendees a WHERE a.event_id = e.id AND a.rsvp = 'yes') AS people
    FROM org_events e WHERE e.user_id = ?
    ORDER BY (e.event_date IS NULL), e.event_date DESC, e.id DESC
  `).all(userId);
}

function updateEvent(id, userId, input) {
  const f = cleanEventFields(input);
  if ('title' in f && !f.title) throw httpError(400, 'El evento necesita un título.');
  const cols = Object.keys(f);
  if (cols.length) {
    db.prepare(`UPDATE org_events SET ${cols.map(c => `${c} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND user_id = ?`).run(...cols.map(c => f[c]), id, userId);
  }
  return getEvent(id, userId);
}

function setEventPhoto(id, userId, filename) {
  const prev = getEvent(id, userId);
  if (!prev) return null;
  db.prepare('UPDATE org_events SET honoree_photo = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(filename, id);
  return prev.honoree_photo;
}

function deleteEvent(id, userId) {
  const ev = getEvent(id, userId);
  if (!ev) return null;
  db.prepare('DELETE FROM org_events WHERE id = ?').run(id);
  return ev;
}

// ─── Asistentes ────────────────────────────────────────────────────────────────
function splitName(full) {
  const parts = String(full || '').trim().split(/\s+/).filter(Boolean);
  return { first: parts[0] || null, last: parts.slice(1).join(' ') || null };
}

function cleanAttendee(input) {
  const out = {};
  if ('first_name' in input || 'last_name' in input) {
    out.first_name = str(input.first_name, 60);
    out.last_name = str(input.last_name, 90);
  } else if ('name' in input) {
    const n = splitName(str(input.name, 150));
    out.first_name = n.first; out.last_name = n.last;
  }
  if ('first_name' in out) out.name = [out.first_name, out.last_name].filter(Boolean).join(' ') || null;
  if ('phone' in input) out.phone = str(input.phone, 40);
  if ('email' in input) out.email = email(input.email);
  if ('relationship' in input) out.relationship = str(input.relationship, 120);
  if ('group_name' in input) out.group_name = str(input.group_name, 60);
  if ('notes' in input) out.notes = str(input.notes, 1000);
  if ('guest_message' in input) out.guest_message = str(input.guest_message, 1000);
  if ('rsvp' in input) { if (!RSVP.includes(input.rsvp)) throw httpError(400, 'Respuesta no válida.'); out.rsvp = input.rsvp; }
  if ('gift' in input) { if (!GIFT.includes(input.gift)) throw httpError(400, 'Respuesta de regalo no válida.'); out.gift = input.gift; }
  if ('gift_amount' in input) out.gift_amount = amount(input.gift_amount);
  return out;
}

function uniqueViolation(e) { return e && /UNIQUE constraint failed: index 'idx_org_att_email'|idx_org_att_email/.test(e.message); }

function addAttendee(eventId, input, source = 'owner') {
  const f = cleanAttendee(input);
  if (!f.name) throw httpError(400, 'Falta el nombre.');
  const cols = Object.keys(f);
  try {
    const r = db.prepare(`INSERT INTO org_attendees (event_id, token, source, ${cols.join(', ')})
      VALUES (?, ?, ?, ${cols.map(() => '?').join(', ')})`).run(eventId, token(), source, ...cols.map(c => f[c]));
    return getAttendee(eventId, r.lastInsertRowid);
  } catch (e) {
    if (uniqueViolation(e)) throw httpError(409, `Ya hay alguien con el email ${f.email} en este evento.`);
    throw e;
  }
}

function getAttendee(eventId, id) {
  return db.prepare('SELECT * FROM org_attendees WHERE id = ? AND event_id = ?').get(id, eventId) || null;
}
function getAttendeeByToken(t) {
  return t ? db.prepare('SELECT * FROM org_attendees WHERE token = ?').get(String(t)) || null : null;
}
function findAttendeeByEmail(eventId, mail) {
  if (!mail) return null;
  return db.prepare('SELECT * FROM org_attendees WHERE event_id = ? AND lower(email) = lower(?)').get(eventId, mail) || null;
}

function listAttendees(eventId) {
  return db.prepare('SELECT * FROM org_attendees WHERE event_id = ? ORDER BY lower(COALESCE(group_name, \'~\')), lower(name)').all(eventId);
}

function updateAttendee(eventId, id, input) {
  const prev = getAttendee(eventId, id);
  if (!prev) return null;
  // Cambiar sólo el nombre o sólo los apellidos conserva la otra mitad.
  if (input && ('first_name' in input || 'last_name' in input)) {
    input = { first_name: prev.first_name, last_name: prev.last_name, ...input };
  }
  const f = cleanAttendee(input);
  if ('name' in f && !f.name) throw httpError(400, 'Falta el nombre.');
  const cols = Object.keys(f);
  if (!cols.length) return getAttendee(eventId, id);
  try {
    db.prepare(`UPDATE org_attendees SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ? AND event_id = ?`)
      .run(...cols.map(c => f[c]), id, eventId);
  } catch (e) {
    if (uniqueViolation(e)) throw httpError(409, `Ya hay alguien con el email ${f.email} en este evento.`);
    throw e;
  }
  return getAttendee(eventId, id);
}

function deleteAttendee(eventId, id) {
  return db.prepare('DELETE FROM org_attendees WHERE id = ? AND event_id = ?').run(id, eventId).changes > 0;
}

// Lo que un invitado puede cambiar desde su enlace personal, y nada más.
function respond(attendee, input) {
  const allowed = {};
  for (const k of ['rsvp', 'gift', 'gift_amount', 'guest_message', 'phone']) {
    if (input && k in input) allowed[k] = input[k];
  }
  const f = cleanAttendee(allowed);
  if (f.gift && f.gift !== 'yes') f.gift_amount = null;
  const cols = Object.keys(f);
  if (cols.length) {
    db.prepare(`UPDATE org_attendees SET ${cols.map(c => `${c} = ?`).join(', ')}, responded_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .run(...cols.map(c => f[c]), attendee.id);
  }
  return getAttendee(attendee.event_id, attendee.id);
}

function listGroups(eventId) {
  return db.prepare(`SELECT group_name AS name, COUNT(*) AS n FROM org_attendees
    WHERE event_id = ? AND group_name IS NOT NULL GROUP BY lower(group_name) ORDER BY lower(group_name)`).all(eventId);
}

// Cifras del evento. Cada persona cuenta por sí misma (los acompañantes se apuntan
// como uno más). Lo recaudado estima
// con la aportación sugerida a quien dijo que sí sin decir cuánto.
function stats(eventId) {
  const ev = getEventById(eventId);
  const rows = listAttendees(eventId);
  const suggested = ev && Number.isFinite(ev.gift_suggested_amount) ? ev.gift_suggested_amount : 0;
  const empty = () => ({ invited: 0, yes: 0, no: 0, maybe: 0, pending: 0, people: 0, gift_yes: 0, gift_no: 0, gift_pending: 0, gift_total: 0 });
  const total = empty();
  const byGroup = new Map();
  for (const a of rows) {
    const g = a.group_name || 'Sin grupo';
    if (!byGroup.has(g)) byGroup.set(g, { group: g, ...empty() });
    for (const s of [total, byGroup.get(g)]) {
      s.invited++;
      s[a.rsvp]++;
      if (a.rsvp === 'yes') s.people++;
      s[`gift_${a.gift}`]++;
      if (a.gift === 'yes') s.gift_total += Number.isFinite(a.gift_amount) ? a.gift_amount : suggested;
    }
  }
  const round = s => ({ ...s, gift_total: Math.round(s.gift_total * 100) / 100 });
  return { ...round(total), groups: [...byGroup.values()].map(round) };
}

// Para los invitados: quién viene (sólo nombre y grupo, nunca contacto).
function guestList(eventId) {
  return db.prepare(`SELECT name, group_name FROM org_attendees
    WHERE event_id = ? AND rsvp = 'yes' ORDER BY lower(COALESCE(group_name, '~')), lower(name)`).all(eventId);
}

function markContacted(eventId, attendeeId, channel, templateName, status = 'sent', error = null) {
  db.prepare(`INSERT INTO org_messages (event_id, attendee_id, channel, template_name, status, error)
    VALUES (?, ?, ?, ?, ?, ?)`).run(eventId, attendeeId || null, channel, templateName || null, status, error);
  if (attendeeId && status !== 'error') {
    db.prepare('UPDATE org_attendees SET last_contacted_at = CURRENT_TIMESTAMP WHERE id = ? AND event_id = ?').run(attendeeId, eventId);
  }
}

function listMessages(eventId, limit = 100) {
  return db.prepare(`SELECT m.*, a.name AS attendee_name FROM org_messages m
    LEFT JOIN org_attendees a ON a.id = m.attendee_id
    WHERE m.event_id = ? ORDER BY m.id DESC LIMIT ?`).all(eventId, limit);
}

// ─── Consentimiento ────────────────────────────────────────────────────────────
// Versión del texto legal que se enseña al apuntarse: si cambia, las aceptaciones
// anteriores siguen diciendo qué texto aceptaron.
const CONSENT_VERSION = '2026-12-v1';

function recordConsent(attendeeId) {
  db.prepare('UPDATE org_attendees SET consent_at = CURRENT_TIMESTAMP, consent_version = ? WHERE id = ? AND consent_at IS NULL')
    .run(CONSENT_VERSION, attendeeId);
}

// ─── Vínculos entre asistentes ─────────────────────────────────────────────────
const LINK_KINDS = [
  { id: 'acompanante', label: 'Acompañante de' },
  { id: 'pareja', label: 'Pareja de' },
  { id: 'amistad', label: 'Amigo/a de' },
  { id: 'familia', label: 'Familiar de' },
  { id: 'trabajo', label: 'Compañero/a de trabajo de' },
  { id: 'otro', label: 'Relacionado/a con' },
];

function addLink(eventId, attendeeId, otherId, kind) {
  if (!LINK_KINDS.some(k => k.id === kind)) throw httpError(400, 'Tipo de vínculo no válido.');
  if (Number(attendeeId) === Number(otherId)) throw httpError(400, 'Una persona no se vincula consigo misma.');
  if (!getAttendee(eventId, attendeeId) || !getAttendee(eventId, otherId)) throw httpError(404, 'Asistente no encontrado.');
  db.prepare('INSERT OR IGNORE INTO org_links (event_id, attendee_id, other_id, kind) VALUES (?, ?, ?, ?)')
    .run(eventId, attendeeId, otherId, kind);
}
function listLinks(eventId) {
  return db.prepare(`SELECT l.id, l.attendee_id, l.other_id, l.kind, o.name AS other_name FROM org_links l
    JOIN org_attendees o ON o.id = l.other_id WHERE l.event_id = ? ORDER BY l.id`).all(eventId);
}
function deleteLink(eventId, id) {
  return db.prepare('DELETE FROM org_links WHERE id = ? AND event_id = ?').run(id, eventId).changes > 0;
}

// ─── Plantillas ────────────────────────────────────────────────────────────────
function listTemplates(eventId) {
  return db.prepare('SELECT * FROM org_templates WHERE event_id = ? ORDER BY sort, id').all(eventId);
}
function getTemplate(eventId, id) {
  return db.prepare('SELECT * FROM org_templates WHERE id = ? AND event_id = ?').get(id, eventId) || null;
}
function saveTemplate(eventId, input) {
  const name = str(input.name, 80);
  if (!name) throw httpError(400, 'La plantilla necesita un nombre.');
  const subject = str(input.subject, 200) || '';
  const body = str(input.body, 5000) || '';
  if (input.id) {
    const r = db.prepare('UPDATE org_templates SET name = ?, subject = ?, body = ? WHERE id = ? AND event_id = ?')
      .run(name, subject, body, input.id, eventId);
    if (!r.changes) throw httpError(404, 'Plantilla no encontrada.');
    return getTemplate(eventId, input.id);
  }
  const { s } = db.prepare('SELECT COALESCE(MAX(sort), 0) + 1 AS s FROM org_templates WHERE event_id = ?').get(eventId);
  const r = db.prepare('INSERT INTO org_templates (event_id, kind, name, subject, body, sort) VALUES (?, \'custom\', ?, ?, ?, ?)')
    .run(eventId, name, subject, body, s);
  return getTemplate(eventId, r.lastInsertRowid);
}
function deleteTemplate(eventId, id) {
  return db.prepare('DELETE FROM org_templates WHERE id = ? AND event_id = ?').run(id, eventId).changes > 0;
}

// ─── Votaciones ────────────────────────────────────────────────────────────────
function createPoll(eventId, input) {
  const question = str(input.question, 300);
  const options = (Array.isArray(input.options) ? input.options : [])
    .map(o => str(o, 160)).filter(Boolean).slice(0, 12);
  if (!question) throw httpError(400, 'Falta la pregunta.');
  if (options.length < 2) throw httpError(400, 'Pon al menos dos opciones.');
  const r = db.prepare('INSERT INTO org_polls (event_id, question, options, multiple) VALUES (?, ?, ?, ?)')
    .run(eventId, question, JSON.stringify(options), flag(input.multiple) || 0);
  return r.lastInsertRowid;
}

function listPolls(eventId, attendeeId = null) {
  const polls = db.prepare('SELECT * FROM org_polls WHERE event_id = ? ORDER BY id').all(eventId);
  const counts = db.prepare('SELECT option_index, COUNT(*) AS n FROM org_votes WHERE poll_id = ? GROUP BY option_index');
  const voters = db.prepare('SELECT COUNT(DISTINCT attendee_id) AS n FROM org_votes WHERE poll_id = ?');
  const mine = db.prepare('SELECT option_index FROM org_votes WHERE poll_id = ? AND attendee_id = ?');
  return polls.map(p => {
    const options = JSON.parse(p.options);
    const c = new Map(counts.all(p.id).map(r => [r.option_index, r.n]));
    return {
      id: p.id, question: p.question, multiple: !!p.multiple, closed: !!p.closed,
      voters: voters.get(p.id).n,
      options: options.map((text, i) => ({ text, votes: c.get(i) || 0 })),
      mine: attendeeId ? mine.all(p.id, attendeeId).map(r => r.option_index) : [],
    };
  });
}

function vote(attendee, pollId, choices) {
  const p = db.prepare('SELECT * FROM org_polls WHERE id = ? AND event_id = ?').get(pollId, attendee.event_id);
  if (!p) throw httpError(404, 'Votación no encontrada.');
  if (p.closed) throw httpError(409, 'Esta votación ya está cerrada.');
  const n = JSON.parse(p.options).length;
  let picks = [...new Set((Array.isArray(choices) ? choices : [choices]).map(Number))]
    .filter(i => Number.isInteger(i) && i >= 0 && i < n);
  if (!p.multiple) picks = picks.slice(0, 1);
  db.transaction(() => {
    db.prepare('DELETE FROM org_votes WHERE poll_id = ? AND attendee_id = ?').run(pollId, attendee.id);
    const ins = db.prepare('INSERT INTO org_votes (poll_id, attendee_id, option_index) VALUES (?, ?, ?)');
    picks.forEach(i => ins.run(pollId, attendee.id, i));
  })();
}

function setPollClosed(eventId, pollId, closed) {
  return db.prepare('UPDATE org_polls SET closed = ? WHERE id = ? AND event_id = ?').run(closed ? 1 : 0, pollId, eventId).changes > 0;
}
function deletePoll(eventId, pollId) {
  return db.prepare('DELETE FROM org_polls WHERE id = ? AND event_id = ?').run(pollId, eventId).changes > 0;
}

// ─── Opiniones ─────────────────────────────────────────────────────────────────
function addComment(attendee, text) {
  const t = str(text, 1000);
  if (!t) throw httpError(400, 'Escribe algo antes de publicar.');
  db.prepare('INSERT INTO org_comments (event_id, attendee_id, text) VALUES (?, ?, ?)').run(attendee.event_id, attendee.id, t);
}
function listComments(eventId) {
  return db.prepare(`SELECT c.id, c.text, c.created_at, c.attendee_id, a.name, a.group_name FROM org_comments c
    LEFT JOIN org_attendees a ON a.id = c.attendee_id WHERE c.event_id = ? ORDER BY c.id DESC`).all(eventId);
}
function deleteComment(eventId, id, attendeeId = null) {
  const extra = attendeeId ? ' AND attendee_id = ?' : '';
  return db.prepare(`DELETE FROM org_comments WHERE id = ? AND event_id = ?${extra}`)
    .run(...[id, eventId, ...(attendeeId ? [attendeeId] : [])]).changes > 0;
}

module.exports = {
  db, EVENT_TYPES, RSVP, GIFT, httpError,
  createEvent, getEvent, getEventById, getEventByPublicToken, listEvents, updateEvent, setEventPhoto, deleteEvent,
  addAttendee, getAttendee, getAttendeeByToken, findAttendeeByEmail, listAttendees, updateAttendee, deleteAttendee,
  respond, listGroups, stats, guestList, markContacted, listMessages, splitName,
  CONSENT_VERSION, recordConsent, LINK_KINDS, addLink, listLinks, deleteLink, migrateLegacyTemplates, LEGACY_INVITACION, migrateSurpriseTemplates, migrateGiftOff, seedSignupGroups, FIRST_EVENT_GROUPS, signupGroups,
  listTemplates, getTemplate, saveTemplate, deleteTemplate,
  createPoll, listPolls, vote, setPollClosed, deletePoll,
  addComment, listComments, deleteComment,
};
