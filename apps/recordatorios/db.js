// Tablas de Recordatorios. Comparte el fichero SQLite del hub (volumen /data)
// con sus propias tablas, todas con el prefijo rec_. Todo es de un usuario: las
// personas, listas y ocasiones llevan user_id, y cada función lo pide para que
// nadie pueda leer ni tocar lo de otro.

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DB_PATH || '/data/jokin_tools.db';
if (DB_PATH !== ':memory:') {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS rec_personas (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    nombre      TEXT NOT NULL,
    apellidos   TEXT NOT NULL DEFAULT '',
    telefono    TEXT NOT NULL DEFAULT '',
    email       TEXT NOT NULL DEFAULT '',
    nac_dia     INTEGER,
    nac_mes     INTEGER,
    nac_anio    INTEGER,
    genero      TEXT CHECK (genero IN ('f','m')),
    -- el tono con el que se le escribe; decide qué mensaje sale por defecto
    tono        TEXT NOT NULL DEFAULT 'general' CHECK (tono IN ('personal','cercano','general')),
    no_escribir INTEGER NOT NULL DEFAULT 0,
    motivo      TEXT NOT NULL DEFAULT '',
    notas       TEXT NOT NULL DEFAULT '',
    creado_en   DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS rec_listas (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    nombre  TEXT NOT NULL,
    UNIQUE (user_id, nombre)
  );

  CREATE TABLE IF NOT EXISTS rec_lista_persona (
    lista_id   INTEGER NOT NULL REFERENCES rec_listas(id) ON DELETE CASCADE,
    persona_id INTEGER NOT NULL REFERENCES rec_personas(id) ON DELETE CASCADE,
    PRIMARY KEY (lista_id, persona_id)
  );

  -- tipo 'cumple': una fecha por persona, la de su cumpleaños (hay una sola).
  -- tipo 'fecha': el mismo día para una lista de personas (o para todas).
  CREATE TABLE IF NOT EXISTS rec_ocasiones (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id  INTEGER NOT NULL,
    tipo     TEXT NOT NULL CHECK (tipo IN ('cumple','fecha')),
    nombre   TEXT NOT NULL,
    mes      INTEGER,
    dia      INTEGER,
    anio     INTEGER,                       -- NULL: todos los años
    hora     TEXT NOT NULL DEFAULT '09:00', -- a partir de cuándo se avisa (hora de España)
    lista_id INTEGER REFERENCES rec_listas(id) ON DELETE SET NULL,
    activa   INTEGER NOT NULL DEFAULT 1
  );

  -- Los mensajes de cada ocasión: varios, editables, cada uno con su tono
  -- (muy personal, cercano, general) y uno por defecto en cada tono.
  CREATE TABLE IF NOT EXISTS rec_mensajes (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    ocasion_id    INTEGER NOT NULL REFERENCES rec_ocasiones(id) ON DELETE CASCADE,
    titulo        TEXT NOT NULL,
    texto         TEXT NOT NULL,
    tono          TEXT NOT NULL DEFAULT 'general' CHECK (tono IN ('personal','cercano','general')),
    por_defecto   INTEGER NOT NULL DEFAULT 0,
    orden         INTEGER NOT NULL DEFAULT 0
  );

  -- Lo enviado: una vez por persona, ocasión y año. Lo impide el índice único
  -- y no un «comprobar antes de insertar» que dos pestañas se saltan.
  CREATE TABLE IF NOT EXISTS rec_envios (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    ocasion_id INTEGER NOT NULL REFERENCES rec_ocasiones(id) ON DELETE CASCADE,
    persona_id INTEGER NOT NULL REFERENCES rec_personas(id) ON DELETE CASCADE,
    anio       INTEGER NOT NULL,
    canal      TEXT NOT NULL DEFAULT 'whatsapp',
    texto      TEXT NOT NULL DEFAULT '',
    mensaje    TEXT NOT NULL DEFAULT '',   -- título del mensaje del que se partió
    hecho_en   DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (ocasion_id, persona_id, anio)
  );

  -- El turno del aviso: un correo por ocasión y día, aunque el servidor se
  -- reinicie o haya dos instancias.
  CREATE TABLE IF NOT EXISTS rec_avisos (
    ocasion_id INTEGER NOT NULL REFERENCES rec_ocasiones(id) ON DELETE CASCADE,
    fecha      TEXT NOT NULL,
    enviado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (ocasion_id, fecha)
  );

  CREATE TABLE IF NOT EXISTS rec_ajustes (
    user_id INTEGER NOT NULL,
    clave   TEXT NOT NULL,
    valor   TEXT NOT NULL,
    PRIMARY KEY (user_id, clave)
  );

  -- La clave con la que se firman los botones de los correos. Se genera sola la
  -- primera vez y vive en la base, no en una variable de entorno.
  CREATE TABLE IF NOT EXISTS rec_clave (
    id    INTEGER PRIMARY KEY CHECK (id = 1),
    clave TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS rec_personas_user ON rec_personas(user_id);
  CREATE INDEX IF NOT EXISTS rec_ocasiones_user ON rec_ocasiones(user_id);
`);

// Columnas que llegaron después de la primera versión. Quien ya tenía la base
// las recibe aquí; repetirlo no cambia nada.
function columnaNueva(tabla, columna, definicion) {
  if (!db.prepare(`PRAGMA table_info(${tabla})`).all().some((c) => c.name === columna)) {
    db.exec(`ALTER TABLE ${tabla} ADD COLUMN ${columna} ${definicion}`);
  }
}
// A quien no se le escribe directamente (un menor, alguien sin móvil): el
// mensaje va a otra persona —su madre, su padre, un familiar— para que se lo
// transmita. Vacío: se le escribe a la propia persona.
columnaNueva('rec_personas', 'via_nombre', `TEXT NOT NULL DEFAULT ''`);
columnaNueva('rec_personas', 'via_relacion', `TEXT NOT NULL DEFAULT ''`);
columnaNueva('rec_personas', 'via_telefono', `TEXT NOT NULL DEFAULT ''`);
// Si el intermediario es otra persona de la lista, se apunta cuál: su nombre y
// su teléfono se leen de SU ficha, así que si cambia de número vale para todos.
columnaNueva('rec_personas', 'via_persona_id', `INTEGER`);
// Los mensajes «para transmitir» son los que se mandan a ese intermediario.
columnaNueva('rec_mensajes', 'via', `INTEGER NOT NULL DEFAULT 0`);
// Los mensajes «redondos» salen solo en los cumpleaños redondos (18, 30, 40…).
columnaNueva('rec_mensajes', 'redondo', `INTEGER NOT NULL DEFAULT 0`);
// A quien se le felicita (también) en un grupo de WhatsApp: el nombre del grupo.
columnaNueva('rec_personas', 'grupo', `TEXT NOT NULL DEFAULT ''`);
// Los mensajes «para grupo» son los que se mandan a ese grupo: cortos, y en
// tercera persona porque los lee todo el mundo.
columnaNueva('rec_mensajes', 'grupo', `INTEGER NOT NULL DEFAULT 0`);
const SEMILLA_GRUPO = '¡Felicidades, #nombre#! 🎉';
const SEMILLA_REDONDA = '¡Muchísimas felicidades, #nombre#! #edad# años no se cumplen todos los días: espero que lo celebres a lo grande. Un abrazo muy fuerte.';

const SEMILLA_VIA = {
  cumple: '¡Hola, #destinatario#! Hoy es el cumpleaños de #nombre#. ¿Le das un abrazo muy fuerte de mi parte y le dices que le deseo un día estupendo? ¡Muchas gracias!',
  fecha: '¡Hola, #destinatario#! ¿Le das a #nombre# un abrazo muy fuerte de mi parte? ¡Muchas gracias!'
};
const SEMILLA = {
  cumple: [
    ['General', 'general', '¡Feliz cumpleaños, #nombre#! Te deseo que pases un día estupendo. Un saludo.'],
    ['Cercano', 'cercano', '¡Muchas felicidades, #nombre#! Espero que pases un gran día y que lo celebres como te mereces. Un abrazo.'],
    ['Muy personal', 'personal', '¡Felicidades, #nombre#! Me he acordado mucho de ti hoy. A ver si nos vemos pronto y lo celebramos. Un abrazo muy fuerte.']
  ],
  fecha: [
    ['General', 'general', 'Hola, #nombre#. Te deseo lo mejor. Un saludo.'],
    ['Cercano', 'cercano', '¡Hola, #nombre#! Me acuerdo de ti y te deseo lo mejor. Un abrazo.'],
    ['Muy personal', 'personal', '#nombre#, un abrazo muy fuerte de mi parte. ¡A ver si nos vemos pronto!']
  ]
};
function sembrarMensajes(ocasionId, tipo) {
  const ins = db.prepare(
    `INSERT INTO rec_mensajes (ocasion_id, titulo, texto, tono, por_defecto, orden) VALUES (?,?,?,?,1,?)`
  );
  SEMILLA[tipo].forEach(([titulo, tono, texto], i) => ins.run(ocasionId, titulo, texto, tono, i));
  sembrarVia(ocasionId, tipo);
  unaVez('redondo', ocasionId, () => sembrarRedondo(ocasionId, tipo));
  unaVez('grupo', ocasionId, () => sembrarGrupo(ocasionId, tipo));
}
// Toda ocasión tiene al menos un mensaje «para transmitir».
function sembrarVia(ocasionId, tipo) {
  if (db.prepare(`SELECT 1 FROM rec_mensajes WHERE ocasion_id = ? AND via = 1`).get(ocasionId)) return;
  const orden = db.prepare(`SELECT COALESCE(MAX(orden), -1) + 1 AS n FROM rec_mensajes WHERE ocasion_id = ?`).get(ocasionId).n;
  db.prepare(
    `INSERT INTO rec_mensajes (ocasion_id, titulo, texto, tono, por_defecto, orden, via) VALUES (?, 'Para transmitir', ?, 'general', 1, ?, 1)`
  ).run(ocasionId, SEMILLA_VIA[tipo] || SEMILLA_VIA.fecha, orden);
}
// Los cumpleaños tienen además un mensaje para los años redondos.
function sembrarRedondo(ocasionId, tipo) {
  if (tipo !== 'cumple') return;
  if (db.prepare(`SELECT 1 FROM rec_mensajes WHERE ocasion_id = ? AND redondo = 1`).get(ocasionId)) return;
  const orden = db.prepare(`SELECT COALESCE(MAX(orden), -1) + 1 AS n FROM rec_mensajes WHERE ocasion_id = ?`).get(ocasionId).n;
  db.prepare(
    `INSERT INTO rec_mensajes (ocasion_id, titulo, texto, tono, por_defecto, orden, redondo) VALUES (?, 'Cumpleaños redondo', ?, 'general', 1, ?, 1)`
  ).run(ocasionId, SEMILLA_REDONDA, orden);
}
// …y otro, corto, para felicitar en un grupo.
function sembrarGrupo(ocasionId, tipo) {
  if (tipo !== 'cumple') return;
  if (db.prepare(`SELECT 1 FROM rec_mensajes WHERE ocasion_id = ? AND grupo = 1`).get(ocasionId)) return;
  const orden = db.prepare(`SELECT COALESCE(MAX(orden), -1) + 1 AS n FROM rec_mensajes WHERE ocasion_id = ?`).get(ocasionId).n;
  db.prepare(
    `INSERT INTO rec_mensajes (ocasion_id, titulo, texto, tono, por_defecto, orden, grupo) VALUES (?, 'Para el grupo', ?, 'general', 1, ?, 1)`
  ).run(ocasionId, SEMILLA_GRUPO, orden);
}
// Sembrar una sola vez por ocasión: lo que luego se borre no vuelve por su cuenta.
function unaVez(marca, ocasionId, sembrar) {
  const clave = `${marca}-sembrado-${ocasionId}`;
  if (db.prepare(`SELECT 1 FROM rec_ajustes WHERE user_id = 0 AND clave = ?`).get(clave)) return;
  sembrar();
  db.prepare(`INSERT OR IGNORE INTO rec_ajustes (user_id, clave, valor) VALUES (0, ?, '1')`).run(clave);
}
// Las ocasiones que ya existían antes de haber estos mensajes. Solo la primera
// vez: si luego se borra el mensaje redondo, no vuelve a aparecer por su cuenta.
for (const o of db.prepare(`SELECT id, tipo FROM rec_ocasiones`).all()) {
  sembrarVia(o.id, o.tipo);
  unaVez('redondo', o.id, () => sembrarRedondo(o.id, o.tipo));
  unaVez('grupo', o.id, () => sembrarGrupo(o.id, o.tipo));
}

// La ocasión de los cumpleaños existe siempre para quien usa la app: se crea,
// con sus tres mensajes de partida, la primera vez que entra.
const asegurarUsuario = db.transaction((uid) => {
  if (db.prepare(`SELECT 1 FROM rec_ocasiones WHERE user_id = ? AND tipo = 'cumple'`).get(uid)) return;
  const id = db.prepare(
    `INSERT INTO rec_ocasiones (user_id, tipo, nombre, hora) VALUES (?, 'cumple', 'Cumpleaños', '08:30')`
  ).run(uid).lastInsertRowid;
  sembrarMensajes(id, 'cumple');
});
// Quién usa la app: a quién hay que mirarle los avisos.
function usuarios() {
  return db.prepare(`SELECT DISTINCT user_id FROM rec_ocasiones`).all().map((f) => f.user_id);
}

function claveDeFirma() {
  let f = db.prepare(`SELECT clave FROM rec_clave WHERE id = 1`).get();
  if (!f) {
    db.prepare(`INSERT OR IGNORE INTO rec_clave (id, clave) VALUES (1, ?)`).run(require('crypto').randomBytes(32).toString('hex'));
    f = db.prepare(`SELECT clave FROM rec_clave WHERE id = 1`).get();
  }
  return f.clave;
}

// ─── Ajustes ─────────────────────────────────────────────────────────────────
function ajuste(uid, clave, porDefecto = '') {
  const f = db.prepare(`SELECT valor FROM rec_ajustes WHERE user_id = ? AND clave = ?`).get(uid, clave);
  return f ? f.valor : porDefecto;
}
function guardarAjuste(uid, clave, valor) {
  db.prepare(
    `INSERT INTO rec_ajustes (user_id, clave, valor) VALUES (?, ?, ?)
     ON CONFLICT(user_id, clave) DO UPDATE SET valor = excluded.valor`
  ).run(uid, clave, String(valor));
}

// ─── Personas ────────────────────────────────────────────────────────────────
const CAMPOS_PERSONA = ['nombre', 'apellidos', 'telefono', 'email', 'nac_dia', 'nac_mes', 'nac_anio',
  'genero', 'tono', 'no_escribir', 'motivo', 'notas', 'via_nombre', 'via_relacion', 'via_telefono', 'via_persona_id', 'grupo'];
const SIN_VIA = { via_nombre: '', via_relacion: '', via_telefono: '', via_persona_id: null, grupo: '' };
// El intermediario elegido de la lista manda sobre lo que se guardó al elegirlo.
// Si esa persona ya no existe, queda lo guardado, como si se hubiera escrito a mano.
function conIntermediario(p, buscar) {
  if (!p || !p.via_persona_id) return p;
  const q = buscar(p.via_persona_id);
  if (q) { p.via_nombre = q.nombre; p.via_telefono = q.telefono; } else p.via_persona_id = null;
  return p;
}

// Orden alfabético en español: Ángela va con la A y Óscar con la O (SQLite, por
// su cuenta, manda las vocales con tilde al final).
const comparador = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
const alfabetico = (a, b) => comparador.compare(a || '', b || '');

function personas(uid) {
  const filas = db.prepare(
    `SELECT * FROM rec_personas WHERE user_id = ? ORDER BY nombre COLLATE NOCASE, apellidos COLLATE NOCASE`
  ).all(uid).sort((a, b) => alfabetico(a.nombre, b.nombre) || alfabetico(a.apellidos, b.apellidos));
  const listas = db.prepare(
    `SELECT lp.lista_id, lp.persona_id FROM rec_lista_persona lp JOIN rec_listas l ON l.id = lp.lista_id WHERE l.user_id = ?`
  ).all(uid);
  const porPersona = new Map();
  for (const l of listas) {
    if (!porPersona.has(l.persona_id)) porPersona.set(l.persona_id, []);
    porPersona.get(l.persona_id).push(l.lista_id);
  }
  for (const p of filas) p.listas = porPersona.get(p.id) || [];
  const porId = new Map(filas.map((p) => [p.id, { nombre: p.nombre, telefono: p.telefono }]));
  for (const p of filas) conIntermediario(p, (id) => porId.get(id));
  return filas;
}
function persona(uid, id) {
  const una = (i) => db.prepare(`SELECT * FROM rec_personas WHERE id = ? AND user_id = ?`).get(i, uid);
  return conIntermediario(una(id), una);
}
// Solo se enlaza con listas del mismo usuario.
function ponerListas(uid, personaId, listas) {
  db.prepare(`DELETE FROM rec_lista_persona WHERE persona_id = ?`).run(personaId);
  const ins = db.prepare(
    `INSERT OR IGNORE INTO rec_lista_persona (lista_id, persona_id)
     SELECT id, ? FROM rec_listas WHERE id = ? AND user_id = ?`
  );
  for (const l of listas || []) ins.run(personaId, l, uid);
}
const crearPersona = db.transaction((uid, datos) => {
  const id = db.prepare(
    `INSERT INTO rec_personas (user_id, ${CAMPOS_PERSONA.join(',')}) VALUES (@user_id, ${CAMPOS_PERSONA.map((c) => '@' + c).join(',')})`
  ).run({ ...SIN_VIA, ...datos, user_id: uid }).lastInsertRowid;
  if (datos.listas) ponerListas(uid, id, datos.listas);
  return id;
});
const actualizarPersona = db.transaction((uid, id, datos) => {
  const r = db.prepare(
    `UPDATE rec_personas SET ${CAMPOS_PERSONA.map((c) => `${c} = @${c}`).join(', ')} WHERE id = @id AND user_id = @user_id`
  ).run({ ...SIN_VIA, ...datos, id, user_id: uid });
  if (r.changes && datos.listas) ponerListas(uid, id, datos.listas);
  return r.changes === 1;
});
// Los teléfonos ya guardados, escritos todos igual (con su prefijo). Se pasa al
// entrar; lo que ya está bien no se toca, así que repetirlo no cambia nada.
function normalizarTelefonos(uid, bonito) {
  const cambiar = db.prepare(`UPDATE rec_personas SET telefono = ? WHERE id = ? AND user_id = ?`);
  let n = 0;
  for (const p of db.prepare(`SELECT id, telefono FROM rec_personas WHERE user_id = ? AND telefono <> ''`).all(uid)) {
    const nuevo = bonito(p.telefono);
    if (nuevo !== p.telefono) { cambiar.run(nuevo, p.id, uid); n++; }
  }
  return n;
}
function borrarPersona(uid, id) {
  db.prepare(`DELETE FROM rec_personas WHERE id = ? AND user_id = ?`).run(id, uid);
}
function ponerTono(uid, id, tono) {
  return db.prepare(`UPDATE rec_personas SET tono = ? WHERE id = ? AND user_id = ?`).run(tono, id, uid).changes === 1;
}

// ─── Listas ──────────────────────────────────────────────────────────────────
function listas(uid) {
  return db.prepare(
    `SELECT l.id, l.nombre, COUNT(lp.persona_id) AS personas
       FROM rec_listas l LEFT JOIN rec_lista_persona lp ON lp.lista_id = l.id
      WHERE l.user_id = ? GROUP BY l.id ORDER BY l.nombre COLLATE NOCASE`
  ).all(uid).sort((a, b) => alfabetico(a.nombre, b.nombre));
}
function lista(uid, id) {
  return db.prepare(`SELECT * FROM rec_listas WHERE id = ? AND user_id = ?`).get(id, uid);
}
function crearLista(uid, nombre) {
  return db.prepare(`INSERT INTO rec_listas (user_id, nombre) VALUES (?, ?)`).run(uid, nombre).lastInsertRowid;
}
function renombrarLista(uid, id, nombre) {
  db.prepare(`UPDATE rec_listas SET nombre = ? WHERE id = ? AND user_id = ?`).run(nombre, id, uid);
}
function borrarLista(uid, id) {
  db.prepare(`DELETE FROM rec_listas WHERE id = ? AND user_id = ?`).run(id, uid);
}
const cambiarMiembros = db.transaction((uid, listaId, ids, dentro) => {
  if (!lista(uid, listaId)) return false;
  const meter = db.prepare(
    `INSERT OR IGNORE INTO rec_lista_persona (lista_id, persona_id)
     SELECT ?, id FROM rec_personas WHERE id = ? AND user_id = ?`
  );
  const sacar = db.prepare(`DELETE FROM rec_lista_persona WHERE lista_id = ? AND persona_id = ?`);
  for (const id of ids) dentro ? meter.run(listaId, id, uid) : sacar.run(listaId, id);
  return true;
});

// ─── Ocasiones y mensajes ────────────────────────────────────────────────────
function ocasiones(uid) {
  const filas = db.prepare(
    `SELECT * FROM rec_ocasiones WHERE user_id = ? ORDER BY (tipo = 'cumple') DESC, mes, dia, nombre COLLATE NOCASE`
  ).all(uid);
  const mensajes = db.prepare(
    `SELECT m.* FROM rec_mensajes m JOIN rec_ocasiones o ON o.id = m.ocasion_id WHERE o.user_id = ? ORDER BY m.orden, m.id`
  ).all(uid);
  for (const o of filas) o.mensajes = mensajes.filter((m) => m.ocasion_id === o.id);
  return filas;
}
function ocasion(uid, id) {
  return ocasiones(uid).find((o) => o.id === Number(id)) || null;
}
const crearOcasion = db.transaction((uid, d) => {
  const id = db.prepare(
    `INSERT INTO rec_ocasiones (user_id, tipo, nombre, mes, dia, anio, hora, lista_id, activa)
     VALUES (@user_id, 'fecha', @nombre, @mes, @dia, @anio, @hora, @lista_id, @activa)`
  ).run({ ...d, user_id: uid }).lastInsertRowid;
  sembrarMensajes(id, 'fecha');
  return id;
});
function actualizarOcasion(uid, id, d) {
  db.prepare(
    `UPDATE rec_ocasiones SET nombre = @nombre, mes = @mes, dia = @dia, anio = @anio,
            hora = @hora, lista_id = @lista_id, activa = @activa WHERE id = @id AND user_id = @user_id`
  ).run({ ...d, id, user_id: uid });
}
function borrarOcasion(uid, id) {
  db.prepare(`DELETE FROM rec_ocasiones WHERE id = ? AND user_id = ? AND tipo = 'fecha'`).run(id, uid);
}

// En cada ocasión, un mensaje por defecto por tono, y siempre alguno. Los
// directos y los «para transmitir» llevan cada grupo su por defecto.
function asegurarPorDefecto(ocasionId) {
  for (const grupo of [0, 1]) for (const redondo of [0, 1]) for (const via of [0, 1]) for (const tono of ['personal', 'cercano', 'general']) {
    const clase = `ocasion_id = ? AND tono = ? AND via = ? AND redondo = ? AND grupo = ?`;
    const hay = db.prepare(`SELECT COUNT(*) AS n, SUM(por_defecto) AS d FROM rec_mensajes WHERE ${clase}`).get(ocasionId, tono, via, redondo, grupo);
    if (hay.n && !hay.d) {
      db.prepare(
        `UPDATE rec_mensajes SET por_defecto = 1 WHERE id = (SELECT id FROM rec_mensajes WHERE ${clase} ORDER BY orden, id LIMIT 1)`
      ).run(ocasionId, tono, via, redondo, grupo);
    }
  }
}
const guardarMensaje = db.transaction((ocasionId, datos, id) => {
  const d = { ...datos, via: datos.via ? 1 : 0, redondo: datos.redondo ? 1 : 0, grupo: datos.grupo ? 1 : 0 };
  if (d.por_defecto) {
    db.prepare(`UPDATE rec_mensajes SET por_defecto = 0 WHERE ocasion_id = ? AND tono = ? AND via = ? AND redondo = ? AND grupo = ?`).run(ocasionId, d.tono, d.via, d.redondo, d.grupo);
  }
  if (id) {
    db.prepare(
      `UPDATE rec_mensajes SET titulo = @titulo, texto = @texto, tono = @tono, por_defecto = @por_defecto, via = @via, redondo = @redondo, grupo = @grupo
        WHERE id = @id AND ocasion_id = @ocasion_id`
    ).run({ ...d, id, ocasion_id: ocasionId });
  } else {
    const orden = db.prepare(`SELECT COALESCE(MAX(orden), -1) + 1 AS n FROM rec_mensajes WHERE ocasion_id = ?`).get(ocasionId).n;
    id = db.prepare(
      `INSERT INTO rec_mensajes (ocasion_id, titulo, texto, tono, por_defecto, orden, via, redondo, grupo)
       VALUES (@ocasion_id, @titulo, @texto, @tono, @por_defecto, @orden, @via, @redondo, @grupo)`
    ).run({ ...d, ocasion_id: ocasionId, orden }).lastInsertRowid;
  }
  asegurarPorDefecto(ocasionId);
  return id;
});
const borrarMensaje = db.transaction((ocasionId, id) => {
  db.prepare(`DELETE FROM rec_mensajes WHERE id = ? AND ocasion_id = ?`).run(id, ocasionId);
  asegurarPorDefecto(ocasionId);
});

// ─── Envíos ──────────────────────────────────────────────────────────────────
// Lo ya apuntado no se pisa: si se vuelve a marcar, queda la primera vez.
function apuntarEnvio(ocasionId, personaId, anio, canal, texto, mensaje) {
  return db.prepare(
    `INSERT OR IGNORE INTO rec_envios (ocasion_id, persona_id, anio, canal, texto, mensaje) VALUES (?,?,?,?,?,?)`
  ).run(ocasionId, personaId, anio, canal || 'whatsapp', texto || '', mensaje || '').changes === 1;
}
function quitarEnvio(ocasionId, personaId, anio) {
  db.prepare(`DELETE FROM rec_envios WHERE ocasion_id = ? AND persona_id = ? AND anio = ?`).run(ocasionId, personaId, anio);
}
function enviosDe(ocasionId, anio) {
  return db.prepare(`SELECT * FROM rec_envios WHERE ocasion_id = ? AND anio = ?`).all(ocasionId, anio);
}
function historialDe(uid, personaId) {
  return db.prepare(
    `SELECT e.id, e.ocasion_id, e.anio, e.canal, e.texto, e.mensaje, e.hecho_en, o.nombre AS ocasion, o.tipo
       FROM rec_envios e JOIN rec_ocasiones o ON o.id = e.ocasion_id
      WHERE e.persona_id = ? AND o.user_id = ? ORDER BY e.hecho_en DESC, e.id DESC`
  ).all(personaId, uid);
}
// Todo lo enviado, para el registro y para exportarlo.
function registro(uid) {
  return db.prepare(
    `SELECT e.id, e.persona_id, e.ocasion_id, e.anio, e.canal, e.texto, e.mensaje, e.hecho_en,
            o.nombre AS ocasion, o.tipo, p.nombre, p.apellidos
       FROM rec_envios e
       JOIN rec_ocasiones o ON o.id = e.ocasion_id
       JOIN rec_personas p ON p.id = e.persona_id
      WHERE o.user_id = ?
      ORDER BY e.hecho_en DESC, e.id DESC`
  ).all(uid);
}
// Cuántas veces se ha escrito a cada persona, y cuántas por su cumpleaños.
function recuentos(uid) {
  return db.prepare(
    `SELECT e.persona_id, COUNT(*) AS total, SUM(o.tipo = 'cumple') AS cumples, MAX(e.hecho_en) AS ultima
       FROM rec_envios e JOIN rec_ocasiones o ON o.id = e.ocasion_id
      WHERE o.user_id = ? GROUP BY e.persona_id`
  ).all(uid);
}

// ─── Turno del aviso ─────────────────────────────────────────────────────────
function pedirTurnoDeAviso(ocasionId, fechaIso) {
  return db.prepare(`INSERT OR IGNORE INTO rec_avisos (ocasion_id, fecha) VALUES (?, ?)`).run(ocasionId, fechaIso).changes === 1;
}
function avisoEnviado(ocasionId, fechaIso) {
  return !!db.prepare(`SELECT 1 FROM rec_avisos WHERE ocasion_id = ? AND fecha = ?`).get(ocasionId, fechaIso);
}

module.exports = {
  db, asegurarUsuario, usuarios, claveDeFirma, ajuste, guardarAjuste,
  personas, persona, crearPersona, actualizarPersona, borrarPersona, ponerTono, normalizarTelefonos,
  listas, lista, crearLista, renombrarLista, borrarLista, cambiarMiembros,
  ocasiones, ocasion, crearOcasion, actualizarOcasion, borrarOcasion,
  guardarMensaje, borrarMensaje,
  apuntarEnvio, quitarEnvio, enviosDe, historialDe, registro, recuentos,
  pedirTurnoDeAviso, avisoEnviado
};
