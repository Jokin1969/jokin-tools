// ─── Recordatorios: rutas ──────────────────────────────────────────────────────
// Se monta SIN puerta en server.js porque tiene una ruta pública: el botón de
// los correos de aviso (/enviar/:testigo), que se pulsa desde el móvil sin haber
// entrado. Va PRIMERO; todo lo demás queda detrás de requireApp('recordatorios').
// Añadir una ruta por encima de esa línea la deja abierta sin login.
const express = require('express');
const path = require('path');

const d = require('./db');
const L = require('./logica');
const S = require('./servicio');
const correo = require('./correo');
const { leerTestigo } = require('./testigo');
const { requireApp } = require('../auth/middleware');
const { rateLimit } = require('../auth/rate-limit');

const router = express.Router();
const PUBLICO = path.join(__dirname, 'public');
const limiteDelBoton = rateLimit({ windowMs: 15 * 60 * 1000, max: 300, message: 'Demasiadas peticiones. Espera unos minutos.' });

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const pagina = (titulo, cuerpo) => `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(titulo)}</title>
<style>body{font-family:Georgia,serif;background:#F2EDE3;color:#1A2535;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:20px}
div{background:#FEFCF7;border:1px solid #D4C9B5;border-radius:12px;padding:28px;max-width:440px}</style>
</head><body><div>${cuerpo}</div></body></html>`;

// ─── El botón del correo (PÚBLICO) ───────────────────────────────────────────
// Apunta el envío y DESPUÉS redirige a WhatsApp con el mensaje puesto. Es lo
// único que se puede hacer sin haber entrado: marcar que a esa persona se le
// ha escrito este año. No devuelve ningún dato de nadie, y vuelve a mirar la
// ficha por si entretanto cambió algo.
router.get('/enviar/:testigo', limiteDelBoton, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
  const t = leerTestigo(req.params.testigo);
  const hoy = L.ahoraEnMadrid();
  const fila = t && t.anio === hoy.anio
    ? d.db.prepare(`SELECT user_id FROM rec_ocasiones WHERE id = ?`).get(t.ocasionId) : null;
  const uid = fila ? fila.user_id : null;
  const ocasion = uid ? d.ocasion(uid, t.ocasionId) : null;
  const persona = ocasion ? d.persona(uid, t.personaId) : null;
  if (!persona) return res.status(404).send(pagina('No encontrado', '<h2>Este enlace ya no vale</h2>'));
  if (persona.no_escribir) {
    return res.status(409).send(pagina('No escribirle', '<h2>No se le escribe</h2><p>Esta persona está marcada como «no escribirle». No se ha abierto WhatsApp.</p>'));
  }
  const edad = ocasion.tipo === 'cumple' ? L.edadQueCumple(persona.nac_anio, t.anio) : null;
  const m = S.mensajePara(ocasion, persona, edad);
  const texto = m ? L.resolverFrase(m.texto, persona, edad) : '';
  const enlace = L.enlaceWa(S.telefonoDe(persona), texto, d.ajuste(uid, 'prefijo', '34'));
  if (!enlace) return res.status(409).send(pagina('Sin teléfono', '<h2>No tiene un teléfono válido</h2><p>Corrígelo en Recordatorios.</p>'));
  d.apuntarEnvio(ocasion.id, persona.id, t.anio, 'whatsapp', texto, m ? m.titulo : '');
  res.redirect(303, enlace);
});

// El otro botón del correo, para quien tiene un grupo en su ficha: apunta el
// envío y abre WhatsApp con el mensaje «para grupo» escrito; el grupo se elige allí.
router.get('/enviar-grupo/:testigo', limiteDelBoton, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
  const t = leerTestigo(req.params.testigo);
  const hoy = L.ahoraEnMadrid();
  const fila = t && t.anio === hoy.anio
    ? d.db.prepare(`SELECT user_id FROM rec_ocasiones WHERE id = ?`).get(t.ocasionId) : null;
  const uid = fila ? fila.user_id : null;
  const ocasion = uid ? d.ocasion(uid, t.ocasionId) : null;
  const persona = ocasion ? d.persona(uid, t.personaId) : null;
  if (!persona) return res.status(404).send(pagina('No encontrado', '<h2>Este enlace ya no vale</h2>'));
  if (persona.no_escribir) {
    return res.status(409).send(pagina('No escribirle', '<h2>No se le escribe</h2><p>Esta persona está marcada como «no escribirle». No se ha abierto WhatsApp.</p>'));
  }
  const m = S.mensajeDeGrupo(ocasion, persona);
  if (!m) return res.status(409).send(pagina('Sin grupo', '<h2>Ya no tiene grupo</h2><p>En su ficha no consta un grupo, o la ocasión no tiene mensaje «para grupo».</p>'));
  const edad = ocasion.tipo === 'cumple' ? L.edadQueCumple(persona.nac_anio, t.anio) : null;
  const texto = L.resolverFrase(m.texto, persona, edad);
  d.apuntarEnvio(ocasion.id, persona.id, t.anio, 'grupo', texto, m.titulo);
  res.redirect(303, L.enlaceGrupo(texto));
});

// Estilos y código de la pantalla: no llevan datos de nadie.
router.use('/static', express.static(PUBLICO, { index: false }));

// ─── De aquí para abajo, todo pide haber entrado y tener la app ──────────────
router.use(requireApp('recordatorios'));

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  d.asegurarUsuario(req.user.id);
  next();
});

// Al abrir la pantalla, los teléfonos guardados se dejan escritos todos igual.
router.get('/', (req, res, next) => {
  const prefijo = d.ajuste(req.user.id, 'prefijo', '34');
  d.normalizarTelefonos(req.user.id, (t) => L.telefonoBonito(t, prefijo));
  next();
});

router.get('/', (req, res) => res.sendFile(path.join(PUBLICO, 'index.html')));

const envolver = (f) => (req, res) => {
  try { f(req, res, req.user.id); } catch (err) {
    if (err && err.status) return res.status(err.status).json({ error: err.message });
    if (err && /UNIQUE/.test(err.message)) return res.status(409).json({ error: 'Ya existe uno con ese nombre.' });
    console.error('[recordatorios]', err);
    res.status(500).json({ error: 'Error interno.' });
  }
};
const fallo = (status, message) => Object.assign(new Error(message), { status });
const texto = (v, max = 500) => String(v == null ? '' : v).trim().slice(0, max);
const entero = (v) => (v === '' || v == null ? null : Number.isInteger(Number(v)) ? Number(v) : NaN);

function fechaDe(iso, hoy) {
  if (!iso) return hoy;
  const f = L.parseFecha(iso);
  if (!f || !f.anio || Math.abs(f.anio - hoy.anio) > 1) throw fallo(400, 'Fecha no válida.');
  return { ...f, iso: `${f.anio}-${String(f.mes).padStart(2, '0')}-${String(f.dia).padStart(2, '0')}` };
}
function ocasionDe(uid, id) {
  const o = d.ocasion(uid, id);
  if (!o) throw fallo(404, 'No existe esa ocasión.');
  return o;
}

// ─── Panel: hoy, calendario y números ────────────────────────────────────────
router.get('/api/panel', envolver((req, res, uid) => {
  const hoy = L.ahoraEnMadrid();
  const todas = d.personas(uid);
  res.json({
    hoy,
    ocasionesHoy: S.ocasionesDelDia(uid, hoy, todas),
    calendario: S.calendario(uid, hoy, todas),
    resumen: S.resumen(uid, hoy, todas)
  });
}));

// La tanda: una ocasión, un día, y a quién hay que escribir, con sus mensajes.
router.get('/api/tanda/:id', envolver((req, res, uid) => {
  const hoy = L.ahoraEnMadrid();
  const ocasion = ocasionDe(uid, req.params.id);
  const fecha = fechaDe(req.query.fecha, hoy);
  res.json({ ocasion, fecha, destinatarios: S.destinatarios(uid, ocasion, fecha) });
}));

// ─── Envíos ──────────────────────────────────────────────────────────────────
router.post('/api/envios', envolver((req, res, uid) => {
  const b = req.body || {};
  const hoy = L.ahoraEnMadrid();
  const anio = entero(b.anio) || hoy.anio;
  if (Math.abs(anio - hoy.anio) > 1) throw fallo(400, 'Año no válido.');
  const ocasion = ocasionDe(uid, b.ocasion_id);
  const persona = d.persona(uid, b.persona_id);
  if (!persona) throw fallo(404, 'No existe esa persona.');
  if (persona.no_escribir) throw fallo(409, 'Esta persona está marcada como «no escribirle».');
  const canal = ['whatsapp', 'grupo', 'correo', 'otro'].includes(b.canal) ? b.canal : 'whatsapp';
  const mensaje = texto(b.texto, 4000);
  const nuevo = d.apuntarEnvio(ocasion.id, persona.id, anio, canal, mensaje, texto(b.mensaje, 120));
  const wa = canal === 'whatsapp' ? L.enlaceWa(S.telefonoDe(persona), mensaje, d.ajuste(uid, 'prefijo', '34')) : null;
  res.json({ ok: true, nuevo, wa });
}));
router.delete('/api/envios/:ocasion/:persona/:anio', envolver((req, res, uid) => {
  const ocasion = ocasionDe(uid, req.params.ocasion);
  d.quitarEnvio(ocasion.id, Number(req.params.persona), Number(req.params.anio));
  res.json({ ok: true });
}));

// El registro de todo lo enviado, y su exportación.
router.get('/api/registro', envolver((req, res, uid) => { res.json(d.registro(uid)); }));
router.get('/api/registro.csv', envolver((req, res, uid) => {
  const celda = (v) => {
    let s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;   // que la hoja de cálculo no lo tome por fórmula
    return `"${s.replace(/"/g, '""')}"`;
  };
  const filas = [['Fecha y hora (UTC)', 'Nombre', 'Apellidos', 'Ocasión', 'Año', 'Canal', 'Mensaje', 'Texto']]
    .concat(d.registro(uid).map((e) => [e.hecho_en, e.nombre, e.apellidos, e.ocasion, e.anio, e.canal, e.mensaje, e.texto]));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="recordatorios-registro.csv"');
  res.send('﻿' + filas.map((f) => f.map(celda).join(';')).join('\r\n'));
}));

// ─── Personas ────────────────────────────────────────────────────────────────
function limpiarPersona(uid, b, propioId = null) {
  const nombre = texto(b.nombre, 80);
  if (!nombre) throw fallo(400, 'Falta el nombre.');
  let nac = { dia: null, mes: null, anio: null };
  if (texto(b.nacimiento)) {
    nac = L.parseFecha(b.nacimiento);
    if (!nac) throw fallo(400, 'La fecha de nacimiento no se entiende. Escríbela como 12/03/1956, o 12/03 si no sabes el año.');
  }
  const noEscribir = b.no_escribir ? 1 : 0;
  const motivo = texto(b.motivo, 300);
  if (noEscribir && !motivo) throw fallo(400, 'Para «no escribirle» hace falta el motivo: dentro de un año nadie se acordará de por qué.');
  const listas = Array.isArray(b.listas) ? b.listas.map(Number).filter(Number.isInteger) : undefined;
  // Escribirle a través de otra persona pide, como mínimo, su nombre y su teléfono.
  const via = { via_nombre: texto(b.via_nombre, 80), via_relacion: texto(b.via_relacion, 80), via_telefono: L.telefonoBonito(texto(b.via_telefono, 40), d.ajuste(uid, 'prefijo', '34')) };
  // Elegido de la lista: nombre y teléfono salen de la ficha de esa persona.
  via.via_persona_id = null;
  if (entero(b.via_persona_id)) {
    const q = entero(b.via_persona_id) === propioId ? null : d.persona(uid, entero(b.via_persona_id));
    if (!q) throw fallo(400, 'La persona elegida para transmitirlo no existe.');
    if (!q.telefono) throw fallo(400, `${q.nombre} no tiene teléfono en su ficha: pónselo primero.`);
    Object.assign(via, { via_persona_id: q.id, via_nombre: q.nombre, via_telefono: q.telefono });
  }
  if ((via.via_nombre || via.via_relacion) && !via.via_telefono) throw fallo(400, 'Para escribirle a través de otra persona falta el teléfono de esa persona.');
  if (via.via_telefono && !via.via_nombre) throw fallo(400, 'Falta el nombre de la persona a la que se le escribe para que se lo transmita.');
  return {
    ...via, grupo: texto(b.grupo, 80),
    nombre, apellidos: texto(b.apellidos, 120), telefono: L.telefonoBonito(texto(b.telefono, 40), d.ajuste(uid, 'prefijo', '34')), email: texto(b.email, 160),
    nac_dia: nac.dia, nac_mes: nac.mes, nac_anio: nac.anio,
    genero: ['f', 'm'].includes(b.genero) ? b.genero : null,
    tono: S.TONOS.includes(b.tono) ? b.tono : 'general',
    no_escribir: noEscribir, motivo, notas: texto(b.notas, 1000), listas
  };
}
router.get('/api/personas', envolver((req, res, uid) => {
  const rec = new Map(d.recuentos(uid).map((r) => [r.persona_id, r]));
  const hoy = L.ahoraEnMadrid();
  const prefijo = d.ajuste(uid, 'prefijo', '34');
  res.json(d.personas(uid).map((p) => {
    const r = rec.get(p.id);
    return {
      ...p,
      pais: L.paisDelTelefono(p.telefono, prefijo),
      edad: p.nac_anio ? L.edadQueCumple(p.nac_anio, hoy.anio) : null,
      veces: r ? r.total : 0, cumples: r ? r.cumples : 0, ultima: r ? r.ultima : null
    };
  }));
}));
router.get('/api/personas/:id/historial', envolver((req, res, uid) => { res.json(d.historialDe(uid, Number(req.params.id))); }));
router.post('/api/personas', envolver((req, res, uid) => {
  res.status(201).json({ id: Number(d.crearPersona(uid, { listas: [], ...limpiarPersona(uid, req.body || {}) })) });
}));
router.put('/api/personas/:id', envolver((req, res, uid) => {
  if (!d.actualizarPersona(uid, Number(req.params.id), limpiarPersona(uid, req.body || {}, Number(req.params.id)))) throw fallo(404, 'No existe esa persona.');
  res.json({ ok: true });
}));
router.patch('/api/personas/:id/tono', envolver((req, res, uid) => {
  if (!S.TONOS.includes(req.body && req.body.tono)) throw fallo(400, 'Tono no válido.');
  if (!d.ponerTono(uid, Number(req.params.id), req.body.tono)) throw fallo(404, 'No existe esa persona.');
  res.json({ ok: true });
}));
router.delete('/api/personas/:id', envolver((req, res, uid) => { d.borrarPersona(uid, Number(req.params.id)); res.json({ ok: true }); }));

// Importar pegando una tabla o subiendo un vCard (.vcf). Con probar=true solo
// dice qué entraría.
router.post('/api/personas/importar', envolver((req, res, uid) => {
  const b = req.body || {};
  const crudo = texto(b.texto, 900000);
  let { filas, errores } = L.esVCard(crudo) ? L.parsearVCard(crudo) : L.parsearImportacion(crudo);
  // De una agenda entera suelen interesar solo quienes tienen cumpleaños puesto.
  const sinFecha = filas.filter((f) => !f.nac_mes).length;
  if (b.solo_con_fecha) filas = filas.filter((f) => f.nac_mes);
  const prefijo = d.ajuste(uid, 'prefijo', '34');
  const clave = (p) => L.telefonoWa(p.telefono, prefijo) || `${p.nombre}|${p.apellidos}`.toLowerCase();
  const ya = new Set(d.personas(uid).map(clave));
  const nuevas = [], repetidas = [];
  for (const f of filas) {
    f.telefono = L.telefonoBonito(f.telefono, prefijo);
    f.pais = L.paisDelTelefono(f.telefono, prefijo);
    const k = clave(f);
    if (ya.has(k)) repetidas.push(f); else { ya.add(k); nuevas.push(f); }
  }
  if (!b.probar) {
    const tono = S.TONOS.includes(b.tono) ? b.tono : 'general';
    const lista = entero(b.lista_id);
    d.db.transaction(() => {
      for (const f of nuevas) {
        delete f.pais;
        d.crearPersona(uid, { ...f, tono, no_escribir: 0, motivo: '', notas: '', listas: lista ? [lista] : [] });
      }
    })();
  }
  res.json({ nuevas: b.probar ? nuevas : nuevas.length, repetidas: repetidas.length, sinFecha, errores, hecho: !b.probar });
}));

// ─── Listas ──────────────────────────────────────────────────────────────────
router.get('/api/listas', envolver((req, res, uid) => { res.json(d.listas(uid)); }));
router.post('/api/listas', envolver((req, res, uid) => {
  const nombre = texto(req.body && req.body.nombre, 80);
  if (!nombre) throw fallo(400, 'Falta el nombre.');
  res.status(201).json({ id: Number(d.crearLista(uid, nombre)) });
}));
router.put('/api/listas/:id', envolver((req, res, uid) => {
  const nombre = texto(req.body && req.body.nombre, 80);
  if (!nombre) throw fallo(400, 'Falta el nombre.');
  d.renombrarLista(uid, Number(req.params.id), nombre);
  res.json({ ok: true });
}));
router.delete('/api/listas/:id', envolver((req, res, uid) => { d.borrarLista(uid, Number(req.params.id)); res.json({ ok: true }); }));
router.post('/api/listas/:id/personas', envolver((req, res, uid) => {
  const ids = (Array.isArray(req.body && req.body.ids) ? req.body.ids : []).map(Number).filter(Number.isInteger);
  if (!d.cambiarMiembros(uid, Number(req.params.id), ids, req.body.dentro !== false)) throw fallo(404, 'No existe esa lista.');
  res.json({ ok: true });
}));

// ─── Ocasiones y sus mensajes ────────────────────────────────────────────────
function limpiarOcasion(uid, b, actual) {
  const hora = texto(b.hora);
  if (!L.horaValida(hora)) throw fallo(400, 'La hora va como 12:00.');
  const base = { hora, activa: b.activa === false || b.activa === 0 ? 0 : 1 };
  if (actual && actual.tipo === 'cumple') {
    return { ...base, nombre: actual.nombre, mes: null, dia: null, anio: null, lista_id: null };
  }
  const nombre = texto(b.nombre, 80);
  if (!nombre) throw fallo(400, 'Falta el nombre.');
  const dia = entero(b.dia), mes = entero(b.mes), anio = entero(b.anio);
  if (!L.fechaValida(dia, mes, anio)) throw fallo(400, 'El día no es válido.');
  const listaId = entero(b.lista_id) || null;
  if (listaId && !d.lista(uid, listaId)) throw fallo(400, 'Esa lista no existe.');
  return { ...base, nombre, dia, mes, anio, lista_id: listaId };
}
router.get('/api/ocasiones', envolver((req, res, uid) => { res.json(d.ocasiones(uid)); }));
router.post('/api/ocasiones', envolver((req, res, uid) => {
  res.status(201).json({ id: Number(d.crearOcasion(uid, limpiarOcasion(uid, req.body || {}))) });
}));
router.put('/api/ocasiones/:id', envolver((req, res, uid) => {
  const actual = ocasionDe(uid, req.params.id);
  d.actualizarOcasion(uid, actual.id, limpiarOcasion(uid, req.body || {}, actual));
  res.json({ ok: true });
}));
router.delete('/api/ocasiones/:id', envolver((req, res, uid) => { d.borrarOcasion(uid, Number(req.params.id)); res.json({ ok: true }); }));

function limpiarMensaje(b) {
  const titulo = texto(b.titulo, 80), cuerpo = texto(b.texto, 4000);
  if (!titulo || !cuerpo) throw fallo(400, 'El mensaje necesita título y texto.');
  return { titulo, texto: cuerpo, tono: S.TONOS.includes(b.tono) ? b.tono : 'general', por_defecto: b.por_defecto ? 1 : 0, via: b.via ? 1 : 0, redondo: b.redondo ? 1 : 0, grupo: b.grupo ? 1 : 0 };
}
router.post('/api/ocasiones/:id/mensajes', envolver((req, res, uid) => {
  const o = ocasionDe(uid, req.params.id);
  res.status(201).json({ id: Number(d.guardarMensaje(o.id, limpiarMensaje(req.body || {}))) });
}));
router.put('/api/ocasiones/:id/mensajes/:mid', envolver((req, res, uid) => {
  const o = ocasionDe(uid, req.params.id);
  if (!o.mensajes.some((m) => m.id === Number(req.params.mid))) throw fallo(404, 'No existe ese mensaje.');
  d.guardarMensaje(o.id, limpiarMensaje(req.body || {}), Number(req.params.mid));
  res.json({ ok: true });
}));
router.delete('/api/ocasiones/:id/mensajes/:mid', envolver((req, res, uid) => {
  const o = ocasionDe(uid, req.params.id);
  if (o.mensajes.length <= 1) throw fallo(400, 'Una ocasión necesita al menos un mensaje.');
  d.borrarMensaje(o.id, Number(req.params.mid));
  res.json({ ok: true });
}));

// «Mandarme el aviso ahora»: para ver el correo de verdad sin esperar.
router.post('/api/ocasiones/:id/aviso', (req, res) => {
  const uid = req.user.id;
  const ocasion = d.ocasion(uid, req.params.id);
  if (!ocasion) return res.status(404).json({ error: 'No existe esa ocasión.' });
  const hoy = L.ahoraEnMadrid();
  const dest = S.destinatarios(uid, ocasion, hoy);
  if (!dest.length) return res.status(400).json({ error: 'Hoy no hay nadie a quien escribir en esta ocasión, así que no hay correo que mandar.' });
  correo.enviarAviso(uid, ocasion, hoy, dest)
    .then((m) => res.json({ ok: true, para: correo.destino(uid), asunto: m.asunto }))
    .catch((err) => {
      if (!err.status) console.error('[recordatorios]', err);
      res.status(err.status || 500).json({ error: err.status ? err.message : 'No se pudo enviar el correo.' });
    });
});

// ─── Ajustes ─────────────────────────────────────────────────────────────────
router.get('/api/ajustes', envolver((req, res, uid) => {
  res.json({
    email_to: d.ajuste(uid, 'email_to', ''), email_por_defecto: req.user.email || '',
    prefijo: d.ajuste(uid, 'prefijo', '34'), smtp: correo.smtpConfigurado()
  });
}));
router.put('/api/ajustes', envolver((req, res, uid) => {
  const b = req.body || {};
  const email = texto(b.email_to, 200);
  if (email && !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email)) throw fallo(400, 'La dirección de correo no es válida.');
  const prefijo = texto(b.prefijo, 4).replace(/\D/g, '');
  if (!prefijo) throw fallo(400, 'El prefijo son cifras: 34 para España.');
  d.guardarAjuste(uid, 'email_to', email);
  d.guardarAjuste(uid, 'prefijo', prefijo);
  res.json({ ok: true });
}));

module.exports = router;
