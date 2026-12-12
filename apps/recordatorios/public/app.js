// Recordatorios — la pantalla. Sin librerías: el servidor da los datos ya
// calculados y aquí se pintan. Todo texto de una persona pasa por esc().

const API = '/recordatorios/api';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const TONOS = { personal: 'Muy personal', cercano: 'Cercano', general: 'General' };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const dos = (n) => String(n).padStart(2, '0');

const estado = { vista: 'panel', panel: null, personas: [], listas: [], ocasiones: [], diaSel: null, filtro: { q: '', lista: '', tono: '', grupo: '' }, marcadas: new Set(), gruposCerrados: new Set(), gruposALaVista: [], omitidas: new Set(), verOmitidas: false };
// Las personas omitidas del listado se recuerdan mientras dure la pestaña del
// navegador; es solo una ayuda para la vista, no cambia nada de la persona.
try { JSON.parse(sessionStorage.getItem('rec-omitidas') || '[]').forEach((id) => estado.omitidas.add(Number(id))); } catch (_) { /* sin memoria de sesión */ }
function guardarOmitidas() { try { sessionStorage.setItem('rec-omitidas', JSON.stringify([...estado.omitidas])); } catch (_) { /* da igual */ } }

async function api(ruta, opciones = {}) {
  const r = await fetch(API + ruta, {
    method: opciones.method || 'GET',
    headers: opciones.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opciones.body ? JSON.stringify(opciones.body) : undefined
  });
  if (r.status === 401) { location.reload(); throw new Error('Hay que entrar.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Algo ha fallado.');
  return j;
}

let avisoT;
function avisar(texto, mal) {
  const a = $('#aviso');
  a.textContent = texto; a.className = 'aviso' + (mal ? ' mal' : ''); a.hidden = false;
  clearTimeout(avisoT); avisoT = setTimeout(() => { a.hidden = true; }, mal ? 6000 : 2800);
}
const intentar = (f) => async (...a) => { try { return await f(...a); } catch (e) { avisar(e.message, true); } };

function abrirModal(html, ancha) {
  const c = $('#modal-caja');
  c.className = 'modal-caja' + (ancha ? ' ancha' : '');
  c.innerHTML = html;
  $('#modal').hidden = false;
  return c;
}
function cerrarModal() { $('#modal').hidden = true; $('#modal-caja').innerHTML = ''; }
$('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal' && !$('#modal-caja').dataset.fijo) cerrarModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) cerrarModal(); });

// Los mismos marcadores que resuelve el servidor (logica.js).
function resolver(frase, p) {
  const vocal = p.genero === 'f' ? 'a' : p.genero === 'm' ? 'o' : '@';
  return String(frase || '')
    .replace(/#nombre#/gi, (p.nombre || '').trim())
    .replace(/#destinatario#/gi, ((p.via && p.via.nombre) || '').trim())
    .replace(/#edad#/gi, p.edad != null ? String(p.edad) : '')
    .replace(/#/g, vocal).replace(/[ \t]{2,}/g, ' ').trim();
}
const nombreDe = (p) => `${p.nombre} ${p.apellidos || ''}`.trim();
const fechaNac = (p) => p.nac_dia ? `${dos(p.nac_dia)}/${dos(p.nac_mes)}${p.nac_anio ? '/' + p.nac_anio : ''}` : '';
function cuando(utc) {
  if (!utc) return '';
  const d = new Date(utc.replace(' ', 'T') + 'Z');
  return d.toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
// La banderita de quien no es de España, según el prefijo de su teléfono.
function bandera(pais) {
  if (!pais || pais.iso === 'ES') return '';
  const emoji = String.fromCodePoint(...[...pais.iso].map((c) => 0x1F1E6 + c.charCodeAt(0) - 65));
  return ` <span class="bandera" title="${esc(pais.nombre)} (+${esc(pais.prefijo)})">${emoji}</span>`;
}
// Cada lista lleva un color suave fijo: el que le toca por orden de creación.
const N_COLORES = 10;
const colorLista = (id) => {
  const orden = estado.listas.map((l) => l.id).sort((a, b) => a - b).indexOf(Number(id));
  return orden < 0 ? '' : ` color-lista c${orden % N_COLORES}`;
};
const pastillaTono = (t) => `<span class="pastilla ${esc(t)}">${TONOS[t] || esc(t)}</span>`;

// ─── Navegación ──────────────────────────────────────────────────────────────
const VISTAS = { panel: verPanel, personas: verPersonas, ocasiones: verOcasiones, registro: verRegistro, ajustes: verAjustes };
async function ir(vista) {
  estado.vista = vista;
  $$('#pestanas button').forEach((b) => b.classList.toggle('activa', b.dataset.vista === vista));
  await intentar(VISTAS[vista])();
}
$('#pestanas').addEventListener('click', (e) => { if (e.target.dataset.vista) ir(e.target.dataset.vista); });

// ─── Panel ───────────────────────────────────────────────────────────────────
async function verPanel() {
  const p = estado.panel = await api('/panel');
  const r = p.resumen;
  const tarjeta = (num, rot, alerta) => `<div class="tarjeta${alerta && num ? ' alerta' : ''}"><div class="num">${num}</div><div class="rot">${rot}</div></div>`;
  const porHacerHoy = p.ocasionesHoy.reduce((n, o) => n + o.destinatarios.filter((x) => !x.enviado).length, 0);
  const max = Math.max(1, ...r.porMes);

  let html = `<div class="tarjetas">
    ${tarjeta(porHacerHoy, 'Por escribir hoy', true)}
    ${tarjeta(r.felicitables, `Personas a felicitar en ${p.hoy.anio}`)}
    ${tarjeta(r.felicitadas, 'Ya felicitadas este año')}
    ${tarjeta(r.atrasados.length, 'Ya pasó y sin felicitar', true)}
    ${tarjeta(r.sinFecha, 'Sin fecha de nacimiento')}
    ${tarjeta(r.sinTelefono, 'Sin teléfono válido')}
  </div>`;

  html += `<h2>Hoy, ${p.hoy.dia} de ${MESES[p.hoy.mes - 1]}</h2>`;
  if (!p.ocasionesHoy.length) html += `<p class="apagado">Hoy no hay nada que recordar.</p>`;
  for (const o of p.ocasionesHoy) html += cajaOcasionDelDia(o, p.hoy.iso);

  html += `<h2>Calendario</h2><div class="meses">${p.calendario.map((m) => pintarMes(m, p.hoy)).join('')}</div><div id="dia-detalle"></div>`;

  html += `<h2>Cumpleaños por mes</h2><div class="caja"><div class="barras">${r.porMes.map((n, i) =>
    `<div title="${n} en ${MESES[i]}"><span>${n || ''}</span><i style="height:${Math.round(n / max * 100)}%"></i>${MESES[i].slice(0, 3)}</div>`).join('')}</div></div>`;

  if (r.atrasados.length) {
    html += `<h2>Ya pasó y sin felicitar</h2><div class="caja"><ul class="lista-dest" style="margin:0">${r.atrasados.map((a) =>
      `<li><span class="quien"><b>${esc(nombreDe(a))}</b> <span class="apagado">· ${a.dia} de ${MESES[a.mes - 1]}${a.edad != null ? ` · ${a.edad} años` : ''}</span>${decada(a.edad)}</span>
        <button class="btn" data-atrasado="${a.iso}" data-persona="${a.id}">Escribirle</button></li>`).join('')}</ul></div>`;
  }
  $('#vista').innerHTML = html;
  if (estado.diaSel) pintarDia(estado.diaSel);
}

function cajaOcasionDelDia(o, iso) {
  const pend = o.destinatarios.filter((x) => !x.enviado);
  const hechos = o.destinatarios.length - pend.length;
  const filas = o.destinatarios.slice(0, 12).map((x) =>
    `<li><span class="quien"><b>${esc(nombreDe(x))}</b>${bandera(x.pais)}${x.edad != null ? ` <span class="apagado">· cumple ${x.edad}</span>` : ''}${decada(x.edad)}</span>
      ${pastillaTono(x.tono)} ${x.enviado ? `<span class="pastilla hecho">Enviado ${esc(cuando(x.enviado.hecho_en))}</span>` : (x.wa ? '' : '<span class="pastilla ambar">Sin teléfono</span>')}</li>`).join('');
  return `<div class="caja">
    <div class="caja-cab">
      <h3>${esc(o.nombre)}</h3>
      <span class="pastilla">aviso a las ${esc(o.hora)}${o.avisado ? ' · enviado' : ''}</span>
      <span class="apagado">${pend.length} por escribir${hechos ? ` · ${hechos} hechos` : ''}</span>
      <span class="hueco"></span>
      ${o.destinatarios.length ? `<button class="btn verde" data-tanda="${o.id}" data-fecha="${iso}">${pend.length ? 'Empezar a escribir' : 'Repasar'}</button>` : ''}
    </div>
    ${o.destinatarios.length ? `<ul class="lista-dest">${filas}</ul>` : '<p class="apagado">No hay nadie en su lista.</p>'}
    ${o.destinatarios.length > 12 ? `<p class="apagado">… y ${o.destinatarios.length - 12} más.</p>` : ''}
  </div>`;
}

function pintarMes(m, hoy) {
  let celdas = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<div class="ds">${d}</div>`).join('');
  celdas += '<div></div>'.repeat(m.primerDia);
  for (const d of m.dias) {
    const n = d.cumples.length;
    const con = n || d.ocasiones.length;
    const puntos = (n > 3 ? `<b>${n}</b>` : '<span class="punto"></span>'.repeat(n)) + (d.ocasiones.length ? '<span class="punto oc"></span>' : '');
    const cls = ['dia', con ? 'con' : '', d.iso === hoy.iso ? 'hoy' : '', d.iso < hoy.iso ? 'pasado' : '', estado.diaSel === d.iso ? 'sel' : ''].join(' ');
    const titulo = [n ? `${n} cumpleaños` : '', ...d.ocasiones.map((o) => o.nombre)].filter(Boolean).join(' · ');
    celdas += `<button class="${cls}" ${con ? `data-dia="${d.iso}"` : 'tabindex="-1"'} title="${esc(titulo)}"><span class="n">${d.dia}</span><span class="puntos">${puntos}</span></button>`;
  }
  return `<div class="mes"><h3>${MESES[m.mes - 1]} de ${m.anio}</h3><div class="rejilla">${celdas}</div></div>`;
}

function pintarDia(iso) {
  let dia = null;
  for (const m of estado.panel.calendario) for (const d of m.dias) if (d.iso === iso) dia = d;
  const caja = $('#dia-detalle');
  if (!dia || !caja) return;
  const [a, me, di] = iso.split('-').map(Number);
  const cumpleId = (estado.panel.ocasionesHoy.find((o) => o.tipo === 'cumple') || {}).id || estado.cumpleId;
  caja.innerHTML = `<div class="caja" style="margin-top:14px">
    <div class="caja-cab"><h3>${di} de ${MESES[me - 1]} de ${a}</h3><span class="hueco"></span>
      ${dia.cumples.length && iso <= estado.panel.hoy.iso ? `<button class="btn" data-tanda-cumple data-fecha="${iso}">Escribirles</button>` : ''}
      <button class="btn enlace" data-dia="${iso}">Cerrar</button></div>
    <ul class="lista-dest">
      ${dia.cumples.map((c) => `<li><span class="quien">🎂 <b>${esc(nombreDe(c))}</b>${bandera(c.pais)}${c.edad != null ? ` <span class="apagado">· cumple ${c.edad}</span>` : ''}${decada(c.edad)}</span></li>`).join('')}
      ${dia.ocasiones.map((o) => `<li><span class="quien">📅 <b>${esc(o.nombre)}</b> <span class="apagado">· aviso a las ${esc(o.hora)}</span></span></li>`).join('')}
    </ul></div>`;
}

$('#vista').addEventListener('click', intentar(async (e) => {
  const b = e.target.closest('button, a');
  if (!b) return;
  const d = b.dataset;
  if (d.tanda) return abrirTanda(Number(d.tanda), d.fecha);
  if ('tandaCumple' in d) return abrirTanda(await idCumple(), d.fecha);
  if (d.atrasado) return abrirTanda(await idCumple(), d.atrasado, Number(d.persona));
  if (d.dia) {
    estado.diaSel = estado.diaSel === d.dia ? null : d.dia;
    $$('.dia.sel').forEach((x) => x.classList.remove('sel'));
    if (estado.diaSel) { $$(`.dia[data-dia="${d.dia}"]`).forEach((x) => x.classList.add('sel')); pintarDia(d.dia); }
    else $('#dia-detalle').innerHTML = '';
    return;
  }
  if (d.accion && ACCIONES[d.accion]) return ACCIONES[d.accion](d, b);
}));

async function idCumple() {
  if (!estado.ocasiones.length) estado.ocasiones = await api('/ocasiones');
  return estado.ocasiones.find((o) => o.tipo === 'cumple').id;
}

// ─── La tanda: una a una, viendo lo que se manda ─────────────────────────────
async function abrirTanda(ocasionId, fechaIso, soloPersona) {
  const t = await api(`/tanda/${ocasionId}${fechaIso ? `?fecha=${fechaIso}` : ''}`);
  let cola = t.destinatarios;
  if (soloPersona) cola = cola.filter((x) => x.id === soloPersona);
  if (!cola.length) return avisar('No hay nadie a quien escribir en esta ocasión.', true);
  let i = Math.max(0, cola.findIndex((x) => !x.enviado));
  const caja = abrirModal('', false);
  caja.dataset.fijo = '1';
  const cerrar = () => { delete caja.dataset.fijo; cerrarModal(); ir(estado.vista); };

  // Los caminos por los que se puede felicitar a alguien: a la propia persona,
  // a quien se lo transmite (su padre, su madre…) y a un grupo. Cada uno lleva
  // su mensaje; se elige uno, se ve el texto y se envía.
  function caminosDe(x) {
    if (x._caminos) return x._caminos;
    const redondoVale = (m) => !m.redondo || esRedondo(x.edad);
    const lista = [];
    if (x.wa) lista.push({ id: 'directo', canal: 'whatsapp', wa: x.wa, rotulo: `A ${x.nombre}`, boton: `Enviar por WhatsApp a ${x.nombre}`, texto: x.texto, mid: x.mensaje_id, vale: (m) => !m.grupo && !m.via && redondoVale(m) });
    if (x.via && x.via.wa) lista.push({ id: 'via', canal: 'via', wa: x.via.wa, rotulo: `A ${x.via.nombre}${x.via.relacion ? `, ${x.via.relacion}` : ''}`, boton: `Enviar por WhatsApp a ${x.via.nombre}`, texto: x.via.texto, mid: x.via.mensaje_id, vale: (m) => !m.grupo && !!m.via && redondoVale(m) });
    if (x.grupo) lista.push({ id: 'grupo', canal: 'grupo', wa: '', rotulo: `Al grupo «${x.grupo.nombre}»`, boton: `Enviar al grupo «${x.grupo.nombre}»`, texto: x.grupo.texto, mid: x.grupo.mensaje_id, vale: (m) => !!m.grupo });
    // Sin teléfono por ningún lado: se ve el mensaje, pero no hay a dónde enviarlo.
    if (!lista.length) lista.push({ id: 'nada', canal: 'otro', wa: null, rotulo: '', boton: '', texto: x.texto, mid: x.mensaje_id, vale: (m) => !m.grupo && !m.via && redondoVale(m) });
    // Lo que ya consta enviado se enseña tal como salió, en su camino.
    const hecho = x.enviado && lista.find((c) => c.canal === x.enviado.canal);
    if (hecho && x.enviado.texto) hecho.texto = x.enviado.texto;
    // De entrada, el que se preparó en la ficha: por el intermediario si lo hay.
    x._camino = (hecho || lista.find((c) => c.id === 'via') || lista[0]).id;
    x._caminos = lista;
    return lista;
  }
  const caminoDe = (x) => caminosDe(x).find((c) => c.id === x._camino);

  function pintar() {
    const x = cola[i];
    const hechos = cola.filter((c) => c.enviado).length;
    const caminos = caminosDe(x), c = caminoDe(x);
    const suyos = t.ocasion.mensajes.filter(c.vale);
    const opciones = suyos.map((m) =>
      `<button data-mid="${m.id}" class="${m.id === c.mid ? 'activa' : ''}" title="${esc(TONOS[m.tono])}">${m.redondo ? '🎉 ' : ''}${esc(m.titulo)}</button>`).join('');
    caja.innerHTML = `
      <div class="caja-cab"><h3>${esc(t.ocasion.nombre)}</h3><span class="apagado">${i + 1} de ${cola.length} · ${hechos} enviados</span><span class="hueco"></span>
        <button class="btn enlace" data-t="cerrar">Cerrar</button></div>
      <div class="tanda-progreso"><i style="width:${Math.round(hechos / cola.length * 100)}%"></i></div>
      <div class="tanda-nombre">${esc(nombreDe(x))}${bandera(x.pais)}</div>
      <div class="apagado">${pastillaTono(x.tono)}${x.edad != null ? ` · cumple <b>${x.edad}</b> años` : ''}${decada(x.edad)}${x.telefono ? ` · <span class="mono">${esc(x.telefono)}</span>` : ''}</div>
      ${x.notas ? `<div class="nota-previa"><b>Antes de escribirle:</b> ${esc(x.notas)}</div>` : ''}
      ${x.enviado ? `<div class="nota-previa" style="background:#DDF3E4;border-color:#1FA855">Ya consta enviado el ${esc(cuando(x.enviado.hecho_en))}${{ via: ', a través de otra persona', grupo: ', en el grupo' }[x.enviado.canal] || ''}.</div>` : ''}
      ${caminos.length > 1 ? `<label>A quién se lo mando</label>
        <div class="caminos">${caminos.map((k) => `<button data-camino="${k.id}" class="${k.id === c.id ? 'activa' : ''}">${k.id === 'grupo' ? ICONO_GRUPO + ' ' : ''}${esc(k.rotulo)}</button>`).join('')}</div>` : ''}
      ${c.id === 'via' ? `<div class="nota-previa via">Se le escribe a <b>${esc(x.via.nombre)}</b>${x.via.relacion ? ` (${esc(x.via.relacion)})` : ''} para que se lo transmita.</div>` : ''}
      ${c.id === 'grupo' ? `<div class="nota-previa via">WhatsApp se abre con este texto ya escrito; el grupo lo eliges tú allí.</div>` : ''}
      <label>Qué mensaje mando</label>
      <div class="opciones">${opciones}</div>
      <textarea id="t-texto" rows="${c.id === 'grupo' ? 3 : 5}">${esc(c.texto)}</textarea>
      <div class="tanda-acciones">
        ${c.wa != null ? `<a class="btn ${c.id === 'grupo' ? 'azul' : 'verde'} grande" id="t-wa" target="_blank" rel="noopener" href="#">${x.enviado ? 'Abrir WhatsApp otra vez' : esc(c.boton)}</a>`
               : `<span class="pastilla ambar">No tiene un teléfono válido</span>`}
        ${x.enviado ? `<button class="btn peligro" data-t="deshacer">Quitar del registro</button>`
                    : `<button class="btn" data-t="otro">Ya le escribí por otro sitio</button>`}
      </div>
      <div class="modal-pie">
        <button class="btn" data-t="ant" ${i === 0 ? 'disabled' : ''}>← Anterior</button>
        <span class="hueco"></span>
        <button class="btn" data-t="sig">${i === cola.length - 1 ? 'Terminar' : 'Siguiente →'}</button>
      </div>`;
    const ta = $('#t-texto', caja), wa = $('#t-wa', caja);
    const enlazar = () => { c.texto = ta.value; if (wa) wa.href = `https://wa.me/${c.wa}?text=${encodeURIComponent(ta.value)}`; };
    ta.addEventListener('input', enlazar); enlazar();
  }

  const titulo = (mid) => (t.ocasion.mensajes.find((m) => m.id === mid) || {}).titulo || '';
  async function apuntar(x, canal) {
    const c = caminoDe(x);
    await api('/envios', { method: 'POST', body: { ocasion_id: t.ocasion.id, persona_id: x.id, anio: t.fecha.anio, canal, texto: c.texto, mensaje: titulo(c.mid) } });
    if (!x.enviado) x.enviado = { hecho_en: new Date().toISOString().slice(0, 19).replace('T', ' '), canal, texto: c.texto };
  }
  const avanzar = () => {
    const sig = cola.findIndex((c, k) => k > i && !c.enviado);
    if (sig >= 0) i = sig; else if (i < cola.length - 1) i++;
    pintar();
  };

  caja.onclick = intentar(async (e) => {
    const x = cola[i];
    const cam = e.target.closest('[data-camino]');
    if (cam) { x._camino = cam.dataset.camino; return pintar(); }
    const op = e.target.closest('[data-mid]');
    if (op) {
      const m = t.ocasion.mensajes.find((mm) => mm.id === Number(op.dataset.mid));
      const c = caminoDe(x);
      c.mid = m.id; c.texto = resolver(m.texto, x);
      return pintar();
    }
    // El botón abre WhatsApp por sí mismo; aquí solo se apunta, por el camino elegido.
    if (e.target.closest('#t-wa')) {
      await apuntar(x, caminoDe(x).canal);
      return avanzar();
    }
    const a = e.target.closest('[data-t]');
    if (!a) return;
    if (a.dataset.t === 'cerrar') return cerrar();
    if (a.dataset.t === 'ant') { i = Math.max(0, i - 1); return pintar(); }
    if (a.dataset.t === 'sig') { if (i === cola.length - 1) return cerrar(); i++; return pintar(); }
    if (a.dataset.t === 'otro') { await apuntar(x, 'otro'); return avanzar(); }
    if (a.dataset.t === 'deshacer') {
      await api(`/envios/${t.ocasion.id}/${x.id}/${t.fecha.anio}`, { method: 'DELETE' });
      x.enviado = null; return pintar();
    }
  });
  pintar();
}

// ─── Personas ────────────────────────────────────────────────────────────────
async function verPersonas() {
  [estado.personas, estado.listas] = await Promise.all([api('/personas'), api('/listas')]);
  const f = estado.filtro;
  $('#vista').innerHTML = `
    <div class="fijo" id="p-fijo">
    <div class="listas-tarjetas" id="p-listas">
      <button class="tarjeta-lista${f.lista ? '' : ' activa'}" data-ver-lista=""><span class="num">${estado.personas.length}</span><span class="rot">Todas</span></button>
      ${estado.listas.map((l) => `<button class="tarjeta-lista${colorLista(l.id)}${String(l.id) === f.lista ? ' activa' : ''}" data-ver-lista="${l.id}" data-soltar="${l.id}" title="Pulsa para ver solo esta lista. Arrastra personas aquí para meterlas."><span class="num">${l.personas}</span><span class="rot">${esc(l.nombre)}</span></button>`).join('')}
      ${estado.listas.length ? `<button class="tarjeta-lista sin-lista${f.lista === 'ninguna' ? ' activa' : ''}" data-ver-lista="ninguna" title="Personas que todavía no están en ninguna lista"><span class="num">${estado.personas.filter((p) => !p.listas.length).length}</span><span class="rot">Sin lista</span></button>` : ''}
      <button class="tarjeta-lista nueva" data-accion="listas" title="Crear, renombrar o borrar listas"><span class="num">+</span><span class="rot">Nueva lista</span></button>
    </div>
    ${estado.listas.length ? `<p class="apagado pista">Para llenar una lista, arrastra a una persona por los seis puntitos <span class="asa-muestra">${ICONO_ASA}</span> y suéltala sobre la tarjeta. Si hay varias marcadas, van todas juntas.</p>` : ''}
    <div class="barra">
      <input id="p-q" type="search" placeholder="Buscar: (ana OR luis) ruiz NOT marta…" title="Busca por nombre, apellidos, correo o teléfono. Varias palabras seguidas (o con AND) tienen que estar todas; con OR basta una; NOT excluye; los paréntesis agrupan." value="${esc(f.q)}" style="min-width:230px;flex:1 1 230px;max-width:340px">
      <select id="p-tono"><option value="">Todos los tonos</option>${Object.entries(TONOS).map(([k, v]) => `<option value="${k}" ${k === f.tono ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <span class="agrupar"><span class="apagado">Agrupar por</span><button class="btn${f.grupo === 'mes' ? ' primario' : ''}" data-grupo="mes" title="Agrupa el listado por el mes del cumpleaños">meses</button>
      <button class="btn${f.grupo === 'lista' ? ' primario' : ''}" data-grupo="lista" title="Agrupa el listado por listas; quien está en varias sale en cada una">listas</button>
      <button class="btn${f.grupo === 'nombre' ? ' primario' : ''}" data-grupo="nombre" title="Agrupa el listado por la inicial del nombre">nombre</button>
      <button class="btn${f.grupo === 'apellido' ? ' primario' : ''}" data-grupo="apellido" title="Agrupa el listado por la inicial del primer apellido">apellido</button></span>
      <button class="btn colapsar" id="p-plegar" title="Deja solo las cabeceras, todas juntas, o las vuelve a abrir" ${f.grupo ? '' : 'hidden'}></button>
      <span class="hueco"></span>
      <button class="btn" data-accion="listas">Listas</button>
      <button class="btn" data-accion="importar">Importar</button>
      <button class="btn primario" data-accion="persona">Añadir persona</button>
    </div>
    <div id="p-estado"></div>
    </div>
    <div id="p-tabla"></div>`;
  ajustarFijo();
  $('#p-q').addEventListener('input', (e) => { f.q = e.target.value; tablaPersonas(); });
  $$('[data-ver-lista]').forEach((t) => {
    t.addEventListener('click', () => {
      f.lista = t.dataset.verLista;
      $$('[data-ver-lista]').forEach((x) => x.classList.toggle('activa', x === t));
      tablaPersonas();
    });
  });
  $$('[data-soltar]').forEach((t) => {
    t.addEventListener('dragover', (e) => { if (!arrastradas.length) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; t.classList.add('encima'); });
    t.addEventListener('dragleave', () => t.classList.remove('encima'));
    t.addEventListener('drop', intentar(async (e) => {
      e.preventDefault(); t.classList.remove('encima');
      const ids = arrastradas; arrastradas = [];
      if (!ids.length) return;
      const lista = estado.listas.find((l) => l.id === Number(t.dataset.soltar));
      const nuevas = ids.filter((id) => !estado.personas.find((p) => p.id === id).listas.includes(lista.id));
      if (!nuevas.length) return avisar(`Ya ${ids.length === 1 ? 'estaba' : 'estaban'} en «${lista.nombre}».`);
      await api(`/listas/${lista.id}/personas`, { method: 'POST', body: { ids: nuevas, dentro: true } });
      avisar(`${nuevas.length === 1 ? nombreDe(estado.personas.find((p) => p.id === nuevas[0])) + ' añadida' : nuevas.length + ' personas añadidas'} a «${lista.nombre}».`);
      await verPersonas();
    }));
  });
  $('#p-tono').addEventListener('change', (e) => { f.tono = e.target.value; tablaPersonas(); });
  $$('[data-grupo]').forEach((boton) => boton.addEventListener('click', () => {
    f.grupo = f.grupo === boton.dataset.grupo ? '' : boton.dataset.grupo;
    $$('[data-grupo]').forEach((x) => x.classList.toggle('primario', x.dataset.grupo === f.grupo));
    $('#p-plegar').hidden = !f.grupo;
    tablaPersonas();
  }));
  // Pliega todos los grupos a la vista (quedan solo las cabeceras) o los vuelve a abrir.
  $('#p-plegar').addEventListener('click', () => {
    const claves = estado.gruposALaVista;
    if (claves.some((k) => estado.gruposCerrados.has(k))) claves.forEach((k) => estado.gruposCerrados.delete(k));
    else claves.forEach((k) => estado.gruposCerrados.add(k));
    tablaPersonas();
  });
  tablaPersonas();
}

const plano = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// La búsqueda admite AND, OR, NOT y paréntesis (o «Y», «O», «NO» en mayúsculas).
// Sin nada entre dos palabras se entiende AND: «(ana OR luis) ruiz NOT marta».
// Mientras se escribe puede estar a medias (paréntesis sin cerrar, operador
// suelto): lo que falta se ignora en vez de dar error.
function arbolDeBusqueda(q) {
  const esNumero = (t) => /^[\d+.-]+$/.test(t);
  const fichas = [];
  for (const pieza of String(q || '').replace(/([()])/g, ' $1 ').trim().split(/\s+/).filter(Boolean)) {
    if (pieza === '(' || pieza === ')') fichas.push({ op: pieza });
    else if (/^or$/i.test(pieza) || pieza === 'O') fichas.push({ op: 'or' });
    else if (/^and$/i.test(pieza) || pieza === 'Y') fichas.push({ op: 'and' });
    else if (/^not$/i.test(pieza) || pieza === 'NO') fichas.push({ op: 'not' });
    else {
      // Un teléfono escrito a trozos («600 11 22») se busca como un solo número.
      const anterior = fichas[fichas.length - 1];
      if (anterior && anterior.t && esNumero(anterior.t) && esNumero(pieza)) anterior.t += pieza;
      else fichas.push({ t: pieza });
    }
  }
  let i = 0;
  const mira = () => fichas[i];
  const unir = (tipo, lados) => { const v = lados.filter(Boolean); return v.length > 1 ? { tipo, lados: v } : v[0] || null; };
  function disyuncion() {
    const lados = [conjuncion()];
    while (mira() && mira().op === 'or') { i++; lados.push(conjuncion()); }
    return unir('or', lados);
  }
  function conjuncion() {
    const lados = [];
    while (mira() && mira().op !== 'or' && mira().op !== ')') {
      if (mira().op === 'and') { i++; continue; }
      lados.push(negacion());
    }
    return unir('and', lados);
  }
  function negacion() {
    const f = mira();
    if (f.op === 'not') { i++; const dentro = mira() && mira().op !== 'or' && mira().op !== ')' && mira().op !== 'and' ? negacion() : null; return dentro ? { tipo: 'not', dentro } : null; }
    if (f.op === '(') { i++; const dentro = disyuncion(); if (mira() && mira().op === ')') i++; return dentro; }
    i++;
    return { tipo: 'termino', t: f.t };
  }
  const lados = [];
  while (i < fichas.length) { if (mira().op === ')') { i++; continue; } lados.push(disyuncion()); }
  return unir('and', lados);
}
function cumpleBusqueda(p, arbol) {
  if (!arbol) return true;
  const txt = plano(`${p.nombre} ${p.apellidos} ${p.email}`);
  const tel = p.telefono.replace(/\D/g, '');
  const vale = (n) => {
    if (n.tipo === 'or') return n.lados.some(vale);
    if (n.tipo === 'and') return n.lados.every(vale);
    if (n.tipo === 'not') return !vale(n.dentro);
    const cifras = /^[\d+.-]+$/.test(n.t) ? n.t.replace(/\D/g, '') : '';
    return txt.includes(plano(n.t)) || (cifras.length >= 3 && tel.includes(cifras));
  };
  return vale(arbol);
}
function personasFiltradas() {
  const f = estado.filtro;
  const arbol = arbolDeBusqueda(f.q);
  return estado.personas.filter((p) => {
    if (f.lista === 'ninguna') { if (p.listas.length) return false; }
    else if (f.lista && !p.listas.includes(Number(f.lista))) return false;
    if (f.tono && p.tono !== f.tono) return false;
    if (estado.omitidas.has(p.id) && !estado.verOmitidas) return false;
    return cumpleBusqueda(p, arbol);
  });
}

// Las décadas redondas (30, 40, 50…) se señalan para poder mencionarlo en el mensaje.
const esRedondo = (edad) => Number.isInteger(edad) && edad > 0 && (edad === 18 || edad % 10 === 0);
const decada = (edad) => (!esRedondo(edad) ? '' : ` <span class="pastilla decada" title="Cumpleaños redondo: le sale por defecto el mensaje de cumpleaños redondo">🎉 ${edad === 18 ? 'mayoría de edad: 18' : `cambia de década: ${edad}`}</span>`);
const ICONO_ASA = '<svg viewBox="0 0 16 24" width="12" height="18" fill="currentColor"><circle cx="4" cy="5" r="2"/><circle cx="12" cy="5" r="2"/><circle cx="4" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="4" cy="19" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
let arrastradas = [];   // ids de las personas que se están arrastrando ahora
// Las tarjetas de listas y la barra de búsqueda se quedan pegadas bajo la
// cabecera al bajar por el listado; la altura de la cabecera cambia con el ancho.
function ajustarFijo() {
  const cab = document.querySelector('.cabecera');
  if (cab) document.documentElement.style.setProperty('--alto-cabecera', `${cab.offsetHeight}px`);
}
window.addEventListener('resize', ajustarFijo);
const ICONO_RELEVO = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h9"/><path d="M10 7l5 5-5 5"/><path d="M20 5v14"/></svg>';
const ICONO_GRUPO = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9" r="2.6"/><path d="M17 14.2a5 5 0 0 1 4.6 5.3"/></svg>';
const ICONO_OJO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const ICONO_OJO_TACHADO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.9 5.2A9.6 9.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-2.6 3.5M6.5 6.6C3.6 8.5 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M3 3l18 18"/></svg>';
const ICONO_LAPIZ = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const ICONO_PAPELERA = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>';

async function borrarPersona(p) {
  if (!confirm(`¿Borrar definitivamente a ${nombreDe(p)}? Se borra también lo que consta que se le ha enviado. No se puede deshacer.`)) return false;
  await api(`/personas/${p.id}`, { method: 'DELETE' });
  estado.marcadas.delete(p.id);
  avisar('Persona borrada.');
  return true;
}

function tablaPersonas() {
  const filas = personasFiltradas();
  const marcadas = estado.marcadas;
  const selTono = (p) => `<select data-tono="${p.id}">${Object.entries(TONOS).map(([k, v]) => `<option value="${k}" ${p.tono === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
  const nombresListas = (p) => p.listas.map((id) => estado.listas.find((l) => l.id === id)).filter(Boolean).map((l) => `<button type="button" class="pastilla quitar-lista${colorLista(l.id)}" data-quitar-de="${l.id}" data-persona="${p.id}" title="Pulsa para sacar a ${esc(p.nombre)} de la lista «${esc(l.nombre)}»">${esc(l.nombre)}<span class="equis" aria-hidden="true">×</span></button>`).join(' ');
  const enLista = (p) => {
    const nombres = p.listas.map((id) => (estado.listas.find((l) => l.id === id) || {}).nombre).filter(Boolean);
    return nombres.length ? ` <span class="en-lista" title="Ya está en: ${esc(nombres.join(', '))}" aria-label="Ya está en: ${esc(nombres.join(', '))}">✓</span>` : '';
  };
  const fila = (p) => `<tr class="${p.no_escribir ? 'no-escribir' : ''}${estado.omitidas.has(p.id) ? ' omitida' : ''}">
        <td class="col-asa"><span class="asa" draggable="true" data-asa="${p.id}" title="Arrastra hasta la tarjeta de una lista">${ICONO_ASA}</span><input type="checkbox" data-marca="${p.id}" ${marcadas.has(p.id) ? 'checked' : ''}></td>
        <td class="col-nombre"><button class="btn enlace" data-accion="persona" data-id="${p.id}" style="padding:0;text-align:left"><b>${esc(nombreDe(p))}</b></button>${bandera(p.pais)}${enLista(p)}${p.via_telefono ? ` <span class="por-otro" title="Se le escribe a través de ${esc(p.via_nombre)}${p.via_relacion ? ` (${esc(p.via_relacion)})` : ''}" aria-label="Se le escribe a través de ${esc(p.via_nombre)}">${ICONO_RELEVO}</span>` : ''}${p.grupo ? ` <span class="en-grupo" title="Se le felicita en el grupo: ${esc(p.grupo)}" aria-label="Se le felicita en el grupo: ${esc(p.grupo)}">${ICONO_GRUPO}</span>` : ''}
            ${p.no_escribir ? `<br><span class="pastilla ambar" title="${esc(p.motivo)}">No escribirle: ${esc(p.motivo)}</span>` : ''}</td>
        <td class="mono">${esc(fechaNac(p)) || '<span class="apagado">—</span>'}</td>
        <td>${p.edad != null ? p.edad : ''}</td>
        <td class="mono col-tel">${esc(p.telefono) || '<span class="apagado">—</span>'}</td>
        <td class="col-correo">${p.email ? `<a href="mailto:${esc(p.email)}" title="${esc(p.email)}">${esc(p.email)}</a>` : '<span class="apagado">—</span>'}</td>
        <td>${selTono(p)}</td>
        <td>${nombresListas(p)}</td>
        <td class="acc"><button class="icono${estado.omitidas.has(p.id) ? ' gris' : ''}" data-omitir="${p.id}" title="${estado.omitidas.has(p.id) ? 'Recuperar para el listado' : 'Omitir del listado por ahora'}" aria-label="${estado.omitidas.has(p.id) ? 'Recuperar a' : 'Omitir a'} ${esc(nombreDe(p))}">${estado.omitidas.has(p.id) ? ICONO_OJO_TACHADO : ICONO_OJO}</button><button class="icono" data-accion="persona" data-id="${p.id}" title="Editar" aria-label="Editar a ${esc(nombreDe(p))}">${ICONO_LAPIZ}</button><button class="icono rojo" data-accion="borrarPersona" data-id="${p.id}" title="Borrar definitivamente" aria-label="Borrar a ${esc(nombreDe(p))}">${ICONO_PAPELERA}</button></td>
      </tr>`;
  // Grupos del listado: por mes de cumpleaños o por lista. Cada uno lleva una
  // clave ('m3', 'l12'…) con la que se recuerda si está plegado.
  let grupos = null;
  if (estado.filtro.grupo === 'mes') {
    // Dentro de cada mes, por el día; quien no tiene fecha, al final.
    grupos = Array.from({ length: 13 }, (_, i) => ({ clave: `m${i}`, rotulo: i < 12 ? MESES[i][0].toUpperCase() + MESES[i].slice(1) : 'Sin fecha de nacimiento', gente: [] }));
    for (const p of filas) grupos[p.nac_mes ? p.nac_mes - 1 : 12].gente.push(p);
    grupos.forEach((g) => g.gente.sort((a, b) => (a.nac_dia || 0) - (b.nac_dia || 0)));
  } else if (estado.filtro.grupo === 'lista') {
    // Quien está en varias listas sale en cada una; quien en ninguna, al final.
    grupos = estado.listas.map((l) => ({ clave: `l${l.id}`, color: colorLista(l.id), rotulo: esc(l.nombre), gente: filas.filter((p) => p.listas.includes(l.id)) }));
    grupos.push({ clave: 'l0', rotulo: 'Sin lista', gente: filas.filter((p) => !p.listas.length) });
  } else if (estado.filtro.grupo === 'nombre' || estado.filtro.grupo === 'apellido') {
    // Por la inicial, sin tildes (Ángela va a la A) y con la Ñ como letra propia.
    const porApellido = estado.filtro.grupo === 'apellido';
    const orden = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
    const inicial = (texto) => {
      const c = String(texto || '').trim().charAt(0).toUpperCase();
      if (!c) return '';
      if (c === 'Ñ') return 'Ñ';
      const sinTilde = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return /[A-Z]/.test(sinTilde) ? sinTilde : '#';
    };
    const sinLetra = porApellido ? 'Sin apellido' : 'Sin nombre';
    const porLetra = new Map();
    for (const p of filas) {
      const letra = inicial(porApellido ? p.apellidos : p.nombre);
      if (!porLetra.has(letra)) porLetra.set(letra, []);
      porLetra.get(letra).push(p);
    }
    const peso = (l) => (l === '' ? 2 : l === '#' ? 1 : 0);
    grupos = [...porLetra.keys()].sort((a, b) => peso(a) - peso(b) || orden.compare(a, b))
      .map((l) => ({ clave: `${porApellido ? 'a' : 'n'}${l || '-'}`, rotulo: l === '' ? sinLetra : l === '#' ? 'Otros' : l, gente: porLetra.get(l) }));
    if (porApellido) grupos.forEach((g) => g.gente.sort((a, b) => orden.compare(a.apellidos || '', b.apellidos || '') || orden.compare(a.nombre, b.nombre)));
  }
  let cuerpoTabla;
  if (grupos) {
    grupos = grupos.filter((g) => g.gente.length);
    estado.gruposALaVista = grupos.map((g) => g.clave);
    cuerpoTabla = grupos.map((g) => {
      const cerrado = estado.gruposCerrados.has(g.clave);
      return `<tr class="grupo${g.color || ''}" data-clave="${g.clave}" tabindex="0" role="button" aria-expanded="${!cerrado}" title="${cerrado ? 'Desplegar' : 'Plegar'}"><td colspan="9"><input type="checkbox" data-marca-grupo="${g.clave}" ${g.gente.every((p) => marcadas.has(p.id)) ? 'checked' : ''} title="Marcar o desmarcar a todo este bloque" aria-label="Marcar a todo el bloque ${g.rotulo}"><span class="flecha">${cerrado ? '▸' : '▾'}</span> ${g.rotulo} <span class="apagado">· ${g.gente.length}${g.gente.some((p) => marcadas.has(p.id)) ? ` · ${g.gente.filter((p) => marcadas.has(p.id)).length} con marca` : ''}</span></td></tr>` + (cerrado ? '' : g.gente.map(fila).join(''));
    }).join('');
  } else { estado.gruposALaVista = []; cuerpoTabla = filas.map(fila).join(''); }
  // Solo cuentan las omitidas que siguen existiendo.
  const vivas = new Set(estado.personas.map((p) => p.id));
  for (const id of [...estado.omitidas]) if (!vivas.has(id)) estado.omitidas.delete(id);
  const nOmitidas = estado.omitidas.size;
  if (!nOmitidas) estado.verOmitidas = false;
  // El recuento y los controles de marcadas y omitidas van en el bloque fijo.
  const destino = $('#p-a-lista') ? $('#p-a-lista').value : '';
  $('#p-estado').innerHTML = `
    <div class="barra"><span class="apagado">${filas.length} de ${estado.personas.length} personas</span>
      ${nOmitidas ? `<span class="pastilla ambar">${nOmitidas} ${nOmitidas === 1 ? 'omitida' : 'omitidas'}</span>
        <button class="btn enlace" id="p-ver-omitidas">${estado.verOmitidas ? 'Esconderlas' : 'Verlas'}</button>
        <button class="btn enlace" id="p-recuperar">Recuperar todas</button>` : ''}
      ${marcadas.size ? `<span class="hueco"></span><span>${marcadas.size} ${marcadas.size === 1 ? 'marcada' : 'marcadas'}:</span>
        <select id="p-a-lista"><option value="">Elegir lista…</option>${estado.listas.map((l) => `<option value="${l.id}" ${String(l.id) === destino ? 'selected' : ''}>${esc(l.nombre)}</option>`).join('')}</select>
        <button class="btn" data-accion="meter">Añadir a la lista</button><button class="btn" data-accion="sacar">Quitar de la lista</button>` : ''}
    </div>`;
  $('#p-tabla').innerHTML = `
    <div class="tabla-ancha"><table>
      <thead><tr><th><input type="checkbox" id="p-todas" ${filas.length && filas.every((p) => marcadas.has(p.id)) ? 'checked' : ''}></th>
        <th>Nombre</th><th>Nacimiento</th><th>Edad</th><th>Teléfono</th><th>Correo</th><th>Tono del mensaje</th><th>Listas</th><th></th></tr></thead>
      <tbody>${cuerpoTabla || '<tr><td colspan="9" class="apagado" style="text-align:center;padding:24px">No hay personas. Añade una o importa una lista.</td></tr>'}</tbody>
    </table></div>`;
  $$('[data-quitar-de]').forEach((b) => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    const lista = estado.listas.find((l) => l.id === Number(b.dataset.quitarDe));
    const p = estado.personas.find((x) => x.id === Number(b.dataset.persona));
    if (!lista || !p) return;
    b.disabled = true;
    try {
      await api(`/listas/${lista.id}/personas`, { method: 'POST', body: { ids: [p.id], dentro: false } });
      avisar(`${p.nombre} ya no está en «${lista.nombre}».`);
      verPersonas();
    } catch (err) { b.disabled = false; avisar(err.message || 'No se pudo quitar de la lista.', true); }
  }));
  $$('[data-omitir]').forEach((o) => o.addEventListener('click', () => {
    const id = Number(o.dataset.omitir);
    estado.omitidas.has(id) ? estado.omitidas.delete(id) : estado.omitidas.add(id);
    estado.marcadas.delete(id);
    guardarOmitidas(); tablaPersonas();
  }));
  if ($('#p-ver-omitidas')) $('#p-ver-omitidas').onclick = () => { estado.verOmitidas = !estado.verOmitidas; tablaPersonas(); };
  if ($('#p-recuperar')) $('#p-recuperar').onclick = () => { estado.omitidas.clear(); guardarOmitidas(); tablaPersonas(); };
  const plegar = $('#p-plegar');
  if (plegar) plegar.textContent = estado.gruposALaVista.some((k) => estado.gruposCerrados.has(k)) ? '▾ Desplegar todo' : '▸ Colapsar todo';
  // La casilla de la cabecera marca (o desmarca) solo a la gente de ese bloque,
  // esté desplegado o no; pulsarla no pliega el bloque.
  $$('[data-marca-grupo]').forEach((c) => {
    const gente = (grupos || []).find((g) => g.clave === c.dataset.marcaGrupo).gente;
    const algunas = gente.filter((p) => marcadas.has(p.id)).length;
    c.indeterminate = algunas > 0 && algunas < gente.length;
    c.addEventListener('click', (e) => e.stopPropagation());
    c.addEventListener('keydown', (e) => e.stopPropagation());
    c.addEventListener('change', () => { gente.forEach((p) => (c.checked ? marcadas.add(p.id) : marcadas.delete(p.id))); tablaPersonas(); });
  });
  $$('tr.grupo[data-clave]').forEach((g) => {
    const cambiar = () => { const k = g.dataset.clave; estado.gruposCerrados.has(k) ? estado.gruposCerrados.delete(k) : estado.gruposCerrados.add(k); tablaPersonas(); };
    g.addEventListener('click', cambiar);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cambiar(); } });
  });
  $$('[data-asa]').forEach((a) => {
    a.addEventListener('dragstart', (e) => {
      const id = Number(a.dataset.asa);
      arrastradas = marcadas.has(id) && marcadas.size > 1 ? [...marcadas] : [id];
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('text/plain', arrastradas.length === 1 ? nombreDe(estado.personas.find((p) => p.id === id)) : `${arrastradas.length} personas`);
      const tr = a.closest('tr'); tr.classList.add('arrastrando');
      e.dataTransfer.setDragImage(tr, 20, tr.offsetHeight / 2);
      document.body.classList.add('hay-arrastre');
    });
    a.addEventListener('dragend', () => { arrastradas = []; a.closest('tr').classList.remove('arrastrando'); document.body.classList.remove('hay-arrastre'); $$('.encima').forEach((x) => x.classList.remove('encima')); });
  });
  $('#p-todas').addEventListener('change', (e) => { filas.forEach((p) => e.target.checked ? marcadas.add(p.id) : marcadas.delete(p.id)); tablaPersonas(); });
  $$('[data-marca]').forEach((c) => c.addEventListener('change', () => { c.checked ? marcadas.add(Number(c.dataset.marca)) : marcadas.delete(Number(c.dataset.marca)); tablaPersonas(); }));
  $$('[data-tono]').forEach((s) => s.addEventListener('change', intentar(async () => {
    await api(`/personas/${s.dataset.tono}/tono`, { method: 'PATCH', body: { tono: s.value } });
    estado.personas.find((p) => p.id === Number(s.dataset.tono)).tono = s.value;
    avisar('Tono guardado.');
  })));
}

const ACCIONES = {
  async persona(d) { await fichaPersona(d.id ? estado.personas.find((p) => p.id === Number(d.id)) : null); },
  async borrarPersona(d) { const p = estado.personas.find((x) => x.id === Number(d.id)); if (p && await borrarPersona(p)) verPersonas(); },
  async meter() { await moverMarcadas(true); },
  async sacar() { await moverMarcadas(false); },
  async importar() { ventanaImportar(); },
  async listas() { ventanaListas(); },
  async ocasion(d) { ventanaOcasion(d.id ? estado.ocasiones.find((o) => o.id === Number(d.id)) : null); },
  async mensaje(d) { ventanaMensaje(Number(d.ocasion), d.id ? Number(d.id) : null); },
  async 'borrar-mensaje'(d) {
    if (!confirm('¿Borrar este mensaje?')) return;
    await api(`/ocasiones/${d.ocasion}/mensajes/${d.id}`, { method: 'DELETE' }); verOcasiones();
  },
  async probar(d) {
    const r = await api(`/ocasiones/${d.id}/aviso`, { method: 'POST' });
    avisar(`Aviso enviado a ${r.para}.`);
  },
  async guardarAjustes() {
    await api('/ajustes', { method: 'PUT', body: { email_to: $('#a-email').value, prefijo: $('#a-prefijo').value } });
    avisar('Ajustes guardados.');
  }
};

async function moverMarcadas(dentro) {
  const lista = $('#p-a-lista').value;
  if (!lista) return avisar('Elige primero la lista.', true);
  await api(`/listas/${lista}/personas`, { method: 'POST', body: { ids: [...estado.marcadas], dentro } });
  estado.marcadas.clear();
  avisar(dentro ? 'Añadidas a la lista.' : 'Quitadas de la lista.');
  verPersonas();
}

async function fichaPersona(p) {
  const historial = p ? await api(`/personas/${p.id}/historial`) : [];
  const felicitaciones = historial.filter((h) => h.tipo === 'cumple');
  const resumenFelicitada = !p ? '' : felicitaciones.length
    ? `<p class="felicitada si">🎂 Felicitada por su cumpleaños <b>${felicitaciones.length} ${felicitaciones.length === 1 ? 'vez' : 'veces'}</b>: ${felicitaciones.map((h) => `${h.anio} <span class="apagado">(${esc(cuando(h.hecho_en))})</span>`).join(' · ')}</p>`
    : '<p class="felicitada no">Todavía no se le ha felicitado ningún cumpleaños.</p>';
  const v = p || { nombre: '', apellidos: '', telefono: '', email: '', genero: '', tono: 'general', notas: '', motivo: '', no_escribir: 0, listas: [], via_nombre: '', via_relacion: '', via_telefono: '', via_persona_id: null, grupo: '' };
  const caja = abrirModal(`
    <h3>${p ? esc(nombreDe(p)) : 'Añadir persona'}</h3>
    ${resumenFelicitada}
    <div class="fila"><div><label>Nombre (como le llamas)</label><input id="f-nombre" value="${esc(v.nombre)}"></div>
      <div><label>Apellidos</label><input id="f-apellidos" value="${esc(v.apellidos)}"></div></div>
    <div class="fila"><div><label>Fecha de nacimiento</label><input id="f-nac" placeholder="12/03/1956, o 12/03 sin año" value="${esc(fechaNac(v))}"></div>
      <div><label>Teléfono (WhatsApp)</label><input id="f-tel" value="${esc(v.telefono)}"></div></div>
    <div class="fila"><div><label>Correo</label><input id="f-email" value="${esc(v.email)}"></div>
      <div><label>Género (para «querid#»)</label><select id="f-genero"><option value="">No consta</option><option value="f" ${v.genero === 'f' ? 'selected' : ''}>Mujer</option><option value="m" ${v.genero === 'm' ? 'selected' : ''}>Hombre</option></select></div>
      <div><label>Tono del mensaje</label><select id="f-tono">${Object.entries(TONOS).map(([k, t]) => `<option value="${k}" ${v.tono === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
    ${estado.listas.length ? `<label>Listas</label><div class="opciones">${estado.listas.map((l) => `<label style="margin:0;font-family:inherit;font-size:14px;color:inherit"><input type="checkbox" data-lista="${l.id}" ${v.listas.includes(l.id) ? 'checked' : ''}> ${esc(l.nombre)}</label>`).join('')}</div>` : ''}
    <label>Notas (salen antes de escribirle)</label><textarea id="f-notas" rows="2">${esc(v.notas)}</textarea>
    <label>Grupo de WhatsApp donde se le felicita <span class="apagado" style="font-family:var(--serif)">· opcional</span></label>
    <input id="f-grupo" value="${esc(v.grupo || '')}" placeholder="Familia, Compañeros del laboratorio…" style="width:100%" list="f-grupos">
    <datalist id="f-grupos">${[...new Set(estado.personas.map((q) => q.grupo).filter(Boolean))].map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
    <p class="apagado" style="font-size:13.5px;margin:4px 0 0">Si pones un grupo, además del botón de escribirle directamente tendrás otro para felicitarle en el grupo, con el mensaje «para grupo».</p>
    <details class="via-bloque" ${v.via_telefono ? 'open' : ''}>
      <summary>Se le escribe a través de otra persona ${v.via_telefono ? `<span class="pastilla azul">${esc(v.via_nombre)}</span>` : '<span class="apagado">· para menores o quien no tiene móvil</span>'}</summary>
      <p class="apagado" style="font-size:14px;margin:6px 0 0">El WhatsApp se manda a esa persona —su madre, su padre, un familiar— para que se lo transmita, con los mensajes «para transmitir». Déjalo vacío para escribirle directamente.</p>
      <label>Elegirla entre mis personas</label>
      <select id="f-via-persona" style="width:100%"><option value="">— No está en mi lista: la escribo a mano —</option>${estado.personas.filter((q) => !p || q.id !== p.id).map((q) => `<option value="${q.id}" data-nombre="${esc(q.nombre)}" data-telefono="${esc(q.telefono)}" ${v.via_persona_id === q.id ? 'selected' : ''}>${esc(nombreDe(q))}${q.telefono ? '' : ' (sin teléfono)'}</option>`).join('')}</select>
      <div class="fila"><div><label>A quién se le escribe (nombre)</label><input id="f-via-nombre" value="${esc(v.via_nombre || '')}" placeholder="Marta"></div>
        <div><label>Quién es</label><input id="f-via-relacion" value="${esc(v.via_relacion || '')}" placeholder="su madre" list="f-via-relaciones">
          <datalist id="f-via-relaciones"><option value="su madre"><option value="su padre"><option value="su abuela"><option value="su abuelo"><option value="su hermana"><option value="su hermano"><option value="su pareja"><option value="un familiar"></datalist></div>
        <div><label>Su teléfono (WhatsApp)</label><input id="f-via-telefono" value="${esc(v.via_telefono || '')}" inputmode="tel"></div></div>
    </details>
    <label style="font-family:inherit;font-size:15px;color:inherit"><input type="checkbox" id="f-no" ${v.no_escribir ? 'checked' : ''}> No escribirle (no saldrá en avisos ni en tandas)</label>
    <input id="f-motivo" placeholder="Motivo (obligatorio si se marca)" value="${esc(v.motivo)}" style="width:100%">
    ${p ? `<h3 style="margin-top:20px">Lo que se le ha enviado · ${historial.length}</h3>
      ${historial.length ? `<div class="tabla-ancha" style="margin-top:8px"><table><thead><tr><th>Cuándo</th><th>Ocasión</th><th>Canal</th><th>Texto</th></tr></thead><tbody>${historial.map((h) =>
        `<tr><td class="mono">${esc(cuando(h.hecho_en))}</td><td>${esc(h.ocasion)} ${h.anio}</td><td>${esc(h.canal)}</td><td>${h.mensaje ? `<span class="pastilla">${esc(h.mensaje)}</span> ` : ''}${esc(h.texto)}</td></tr>`).join('')}</tbody></table></div>`
        : '<p class="apagado">Todavía nada.</p>'}` : ''}
    <div class="modal-pie">${p ? '<button class="btn peligro" id="f-borrar">Borrar</button>' : ''}<span class="hueco"></span>
      <button class="btn" id="f-cancelar">Cancelar</button><button class="btn primario" id="f-guardar">Guardar</button></div>`, !!p);
  $('#f-cancelar', caja).onclick = cerrarModal;
  $('#f-guardar', caja).onclick = intentar(async () => {
    const body = {
      nombre: $('#f-nombre').value, apellidos: $('#f-apellidos').value, nacimiento: $('#f-nac').value, telefono: $('#f-tel').value,
      email: $('#f-email').value, genero: $('#f-genero').value, tono: $('#f-tono').value, notas: $('#f-notas').value,
      no_escribir: $('#f-no').checked, motivo: $('#f-motivo').value,
      via_nombre: $('#f-via-nombre').value, via_relacion: $('#f-via-relacion').value, via_telefono: $('#f-via-telefono').value, via_persona_id: $('#f-via-persona').value, grupo: $('#f-grupo').value,
      listas: $$('[data-lista]', caja).filter((c) => c.checked).map((c) => Number(c.dataset.lista))
    };
    await api(p ? `/personas/${p.id}` : '/personas', { method: p ? 'PUT' : 'POST', body });
    cerrarModal(); avisar('Guardado.'); verPersonas();
  });
  // Al elegir a alguien de la lista, su nombre y su teléfono vienen de su ficha
  // y no se teclean; al volver a «a mano», se pueden escribir otra vez.
  const elegirVia = (alCambiar) => {
    const op = $('#f-via-persona', caja).selectedOptions[0];
    const elegida = !!op.value;
    if (elegida) { $('#f-via-nombre', caja).value = op.dataset.nombre; $('#f-via-telefono', caja).value = op.dataset.telefono; }
    else if (alCambiar) { $('#f-via-nombre', caja).value = ''; $('#f-via-telefono', caja).value = ''; }
    for (const id of ['#f-via-nombre', '#f-via-telefono']) { $(id, caja).readOnly = elegida; $(id, caja).classList.toggle('de-ficha', elegida); }
  };
  $('#f-via-persona', caja).onchange = () => elegirVia(true); elegirVia(false);
  if (p) $('#f-borrar', caja).onclick = intentar(async () => {
    if (await borrarPersona(p)) { cerrarModal(); verPersonas(); }
  });
}

// De un vCard solo sale del navegador lo que se usa: las fotos y las notas de
// la agenda no se envían al servidor.
function vcardReducido(texto) {
  const sirve = /^(?:[^:;.]*\.)?(BEGIN|END|N|FN|TEL|EMAIL|BDAY|GENDER)(?:[;:])/i;
  const lineas = texto.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const fuera = [];
  for (let i = 0; i < lineas.length; i++) {
    let l = lineas[i];
    const qp = /QUOTED-PRINTABLE/i.test(l.split(':')[0]);
    while (qp && /=$/.test(l) && i + 1 < lineas.length) l = l.slice(0, -1) + lineas[++i];
    if (sirve.test(l)) fuera.push(l);
  }
  return fuera.join('\n');
}

function ventanaImportar() {
  const caja = abrirModal(`
    <h3>Importar personas</h3>
    <p class="apagado"><b>Desde un vCard:</b> exporta los contactos (en iPhone o Mac, «Exportar vCard»; en Google Contactos, «Exportar → vCard») y elige aquí el fichero <span class="mono">.vcf</span>.
      Se toman el nombre, los apellidos, el móvil, el correo y el cumpleaños; las fotos y las notas no salen de tu equipo.</p>
    <input type="file" id="i-fichero" accept=".vcf,.vcard,text/vcard,text/x-vcard">
    <p class="apagado" style="margin-top:14px"><b>O pegando una tabla</b> copiada de Excel. Con cabecera se reconocen las columnas por su nombre;
      sin ella, el orden es: nombre, apellidos, teléfono, fecha de nacimiento, correo, género.</p>
    <textarea id="i-texto" rows="6" placeholder="Nombre&#9;Apellidos&#9;Teléfono&#9;Nacimiento"></textarea>
    <div class="fila"><div><label>Tono para todas</label><select id="i-tono">${Object.entries(TONOS).map(([k, t]) => `<option value="${k}" ${k === 'general' ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div><label>Meterlas en la lista</label><select id="i-lista"><option value="">Ninguna</option>${estado.listas.map((l) => `<option value="${l.id}">${esc(l.nombre)}</option>`).join('')}</select></div></div>
    <label style="font-family:inherit;font-size:15px;color:inherit"><input type="checkbox" id="i-confecha"> Solo quienes tienen fecha de nacimiento</label>
    <div id="i-previa"></div>
    <div class="modal-pie"><button class="btn" id="i-cancelar">Cancelar</button><button class="btn" id="i-probar">Comprobar</button>
      <button class="btn primario" id="i-hacer" disabled>Importar</button></div>`, true);
  let vcard = null;
  const cuerpo = (probar) => ({ texto: vcard || $('#i-texto').value, tono: $('#i-tono').value, lista_id: $('#i-lista').value, solo_con_fecha: $('#i-confecha').checked, probar });
  const caduca = () => { $('#i-hacer').disabled = true; };
  $('#i-cancelar', caja).onclick = cerrarModal;
  $('#i-texto', caja).oninput = () => { vcard = null; $('#i-fichero').value = ''; caduca(); };
  $('#i-confecha', caja).onchange = caduca;
  $('#i-fichero', caja).onchange = intentar(async (e) => {
    const f = e.target.files[0];
    caduca();
    if (!f) { vcard = null; return; }
    vcard = vcardReducido(await f.text());
    if (!/^BEGIN:VCARD/i.test(vcard)) { vcard = null; throw new Error('Ese fichero no parece un vCard (.vcf).'); }
    if (vcard.length > 850000) { vcard = null; throw new Error('Son demasiados contactos para una sola vez: expórtalos en dos tandas.'); }
    $('#i-texto').value = '';
    $('#i-confecha').checked = true;      // de una agenda entera, lo habitual
    $('#i-probar').click();
  });
  $('#i-probar', caja).onclick = intentar(async () => {
    const r = await api('/personas/importar', { method: 'POST', body: cuerpo(true) });
    $('#i-previa').innerHTML = `<p><b>${r.nuevas.length}</b> personas nuevas · ${r.repetidas} ya estaban · ${r.sinFecha} sin fecha de nacimiento${$('#i-confecha').checked && r.sinFecha ? ' (no entran)' : ''} · ${r.errores.length} con error</p>
      ${r.errores.slice(0, 5).map((e) => `<p class="error">${vcard ? 'Tarjeta' : 'Línea'} ${e.linea}: ${esc(e.error)}</p>`).join('')}
      ${r.nuevas.length ? `<div class="tabla-ancha"><table><thead><tr><th>Nombre</th><th>Apellidos</th><th>Teléfono</th><th>Nacimiento</th><th>Correo</th></tr></thead><tbody>${r.nuevas.slice(0, 8).map((p) =>
        `<tr><td>${esc(p.nombre)}${bandera(p.pais)}</td><td>${esc(p.apellidos)}</td><td class="mono">${esc(p.telefono)}</td><td class="mono">${esc(fechaNac(p))}</td><td>${esc(p.email)}</td></tr>`).join('')}</tbody></table></div>
        ${r.nuevas.length > 8 ? `<p class="apagado">… y ${r.nuevas.length - 8} más.</p>` : ''}` : ''}`;
    $('#i-hacer').disabled = !r.nuevas.length;
  });
  $('#i-hacer', caja).onclick = intentar(async () => {
    const r = await api('/personas/importar', { method: 'POST', body: cuerpo(false) });
    cerrarModal(); avisar(`${r.nuevas} personas importadas.`); verPersonas();
  });
}

function ventanaListas() {
  const pintar = () => {
    const caja = abrirModal(`
      <h3>Listas</h3>
      <p class="apagado">Una lista es un grupo de personas al que se dirige una ocasión: «Año Nuevo», «Familia»…</p>
      <ul class="lista-dest">${estado.listas.map((l) => `<li><span class="quien"><span class="pastilla${colorLista(l.id)}">${esc(l.nombre)}</span> <span class="apagado">· ${l.personas} personas</span></span>
        <button class="btn enlace" data-renombrar="${l.id}">Renombrar</button><button class="btn enlace peligro" data-borrar="${l.id}">Borrar</button></li>`).join('') || '<li class="apagado">Todavía no hay listas.</li>'}</ul>
      <div class="fila" style="margin-top:12px"><div><input id="l-nombre" placeholder="Nombre de la lista nueva"></div><button class="btn primario" id="l-crear">Crear</button></div>
      <div class="modal-pie"><button class="btn" id="l-cerrar">Cerrar</button></div>`);
    $('#l-cerrar', caja).onclick = () => { cerrarModal(); verPersonas(); };
    const recargar = async () => { estado.listas = await api('/listas'); pintar(); };
    $('#l-crear', caja).onclick = intentar(async () => { await api('/listas', { method: 'POST', body: { nombre: $('#l-nombre').value } }); await recargar(); });
    $$('[data-renombrar]', caja).forEach((b) => b.onclick = intentar(async () => {
      const nombre = prompt('Nuevo nombre de la lista:'); if (!nombre) return;
      await api(`/listas/${b.dataset.renombrar}`, { method: 'PUT', body: { nombre } }); await recargar();
    }));
    $$('[data-borrar]', caja).forEach((b) => b.onclick = intentar(async () => {
      if (!confirm('¿Borrar la lista? Las personas no se borran.')) return;
      await api(`/listas/${b.dataset.borrar}`, { method: 'DELETE' }); await recargar();
    }));
  };
  pintar();
}

// ─── Ocasiones y mensajes ────────────────────────────────────────────────────
async function verOcasiones() {
  [estado.ocasiones, estado.listas] = await Promise.all([api('/ocasiones'), api('/listas')]);
  const lista = (id) => (estado.listas.find((l) => l.id === id) || {}).nombre;
  $('#vista').innerHTML = `
    <div class="barra"><span class="apagado">Cada ocasión avisa por correo a su hora y tiene sus mensajes. En el texto, <span class="mono">#nombre#</span> es el nombre,
      <span class="mono">#edad#</span> los años que cumple y una <span class="mono">#</span> suelta la vocal del género («querid#»). En los mensajes «para transmitir»,
      <span class="mono">#destinatario#</span> es la persona a la que se le escribe (su madre, su padre…).</span>
      <span class="hueco"></span><button class="btn primario" data-accion="ocasion">Nueva ocasión</button></div>
    ${estado.ocasiones.map((o) => `<div class="caja">
      <div class="caja-cab"><h3>${esc(o.nombre)}</h3>
        <span class="pastilla">${o.tipo === 'cumple' ? 'el día de cada cumpleaños' : `${o.dia} de ${MESES[o.mes - 1]}${o.anio ? ' de ' + o.anio : ', cada año'}`}</span>
        <span class="pastilla">aviso a las ${esc(o.hora)}</span>
        ${o.tipo === 'fecha' ? `<span class="pastilla">${o.lista_id ? 'lista: ' + esc(lista(o.lista_id) || '?') : 'a todas las personas'}</span>` : ''}
        ${o.activa ? '' : '<span class="pastilla ambar">Desactivada</span>'}
        <span class="hueco"></span>
        ${o.tipo === 'fecha' ? `<button class="btn" data-tanda="${o.id}">Ver la tanda</button>` : ''}
        <button class="btn" data-accion="probar" data-id="${o.id}" title="Manda ahora el correo de aviso de hoy">Mandarme el aviso</button>
        <button class="btn" data-accion="ocasion" data-id="${o.id}">Editar</button></div>
      ${o.mensajes.map((m) => `<div class="mensaje"><div class="caja-cab"><b>${esc(m.titulo)}</b> ${pastillaTono(m.tono)}
          ${m.redondo ? '<span class="pastilla decada" title="Sale por defecto solo cuando cumple 18, 30, 40, 50…">🎉 Cumpleaños redondo</span>' : ''}
          ${m.grupo ? '<span class="pastilla azul" title="Es el que se manda al grupo de WhatsApp de quien tiene un grupo en su ficha">👥 Para grupo</span>' : ''}
          ${m.via ? '<span class="pastilla azul" title="Se manda a otra persona (su madre, su padre…) para que se lo transmita">Para transmitir</span>' : ''}
          ${m.por_defecto ? '<span class="pastilla hecho">Por defecto para ese tono</span>' : ''}<span class="hueco"></span>
          <button class="btn enlace" data-accion="mensaje" data-ocasion="${o.id}" data-id="${m.id}">Editar</button>
          <button class="btn enlace peligro" data-accion="borrar-mensaje" data-ocasion="${o.id}" data-id="${m.id}">Borrar</button></div>
        <p>${esc(m.texto)}</p></div>`).join('')}
      <p style="margin:12px 0 0"><button class="btn" data-accion="mensaje" data-ocasion="${o.id}">Añadir mensaje</button></p>
    </div>`).join('')}`;
}

function ventanaOcasion(o) {
  const cumple = o && o.tipo === 'cumple';
  const v = o || { nombre: '', dia: 31, mes: 12, anio: null, hora: '12:00', lista_id: null, activa: 1 };
  const caja = abrirModal(`
    <h3>${o ? esc(o.nombre) : 'Nueva ocasión'}</h3>
    ${cumple ? '<p class="apagado">Los cumpleaños salen de la fecha de nacimiento de cada persona. Aquí se decide a qué hora llega el aviso de cada día.</p>' : `
    <label>Nombre</label><input id="o-nombre" value="${esc(v.nombre)}" placeholder="Año Nuevo" style="width:100%">
    <div class="fila"><div><label>Día</label><input id="o-dia" type="number" min="1" max="31" value="${v.dia}"></div>
      <div><label>Mes</label><select id="o-mes">${MESES.map((m, i) => `<option value="${i + 1}" ${v.mes === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
      <div><label>Año (vacío: todos)</label><input id="o-anio" type="number" min="2024" max="2100" value="${v.anio || ''}"></div></div>
    <label>A quién</label><select id="o-lista" style="width:100%"><option value="">A todas las personas</option>${estado.listas.map((l) => `<option value="${l.id}" ${v.lista_id === l.id ? 'selected' : ''}>Lista: ${esc(l.nombre)} (${l.personas})</option>`).join('')}</select>`}
    <label>Avisarme por correo a partir de las (hora de España)</label>
    <input id="o-hora" type="time" value="${esc(v.hora)}" style="width:150px">
    <label class="casilla"><input type="checkbox" id="o-activa" ${v.activa ? 'checked' : ''}> Activa <span class="apagado">· si la desmarcas, no llega el aviso</span></label>
    <div class="modal-pie">${o && !cumple ? '<button class="btn peligro" id="o-borrar">Borrar</button>' : ''}<span class="hueco"></span>
      <button class="btn" id="o-cancelar">Cancelar</button><button class="btn primario" id="o-guardar">Guardar</button></div>`);
  $('#o-cancelar', caja).onclick = cerrarModal;
  $('#o-guardar', caja).onclick = intentar(async () => {
    const body = { hora: $('#o-hora').value, activa: $('#o-activa').checked };
    if (!cumple) Object.assign(body, { nombre: $('#o-nombre').value, dia: $('#o-dia').value, mes: $('#o-mes').value, anio: $('#o-anio').value, lista_id: $('#o-lista').value });
    await api(o ? `/ocasiones/${o.id}` : '/ocasiones', { method: o ? 'PUT' : 'POST', body });
    cerrarModal(); avisar('Guardado.'); verOcasiones();
  });
  if (o && !cumple) $('#o-borrar', caja).onclick = intentar(async () => {
    if (!confirm(`¿Borrar «${o.nombre}»? Se borra también el registro de lo enviado en ella.`)) return;
    await api(`/ocasiones/${o.id}`, { method: 'DELETE' }); cerrarModal(); verOcasiones();
  });
}

function ventanaMensaje(ocasionId, id) {
  const o = estado.ocasiones.find((x) => x.id === ocasionId);
  const m = id ? o.mensajes.find((x) => x.id === id) : { titulo: '', texto: '', tono: 'general', por_defecto: 0, via: 0, redondo: 0, grupo: 0 };
  const caja = abrirModal(`
    <h3>${id ? 'Editar mensaje' : 'Nuevo mensaje'} · ${esc(o.nombre)}</h3>
    <div class="fila"><div><label>Título (solo lo ves tú)</label><input id="m-titulo" value="${esc(m.titulo)}" placeholder="Para la familia"></div>
      <div><label>Tono</label><select id="m-tono">${Object.entries(TONOS).map(([k, t]) => `<option value="${k}" ${m.tono === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
    <label>Texto</label><textarea id="m-texto" rows="5">${esc(m.texto)}</textarea>
    <p class="apagado" style="font-size:14px;margin:6px 0">Así queda: <span id="m-f"></span><br>y así: <span id="m-m"></span></p>
    ${o.tipo === 'cumple' ? `<label class="casilla"><input type="checkbox" id="m-redondo" ${m.redondo ? 'checked' : ''}> 🎉 Es para cumpleaños redondos: sale solo cuando cumple 18, 30, 40, 50… <span class="apagado">· usa #edad#</span></label>` : ''}
    <label class="casilla" style="margin-top:8px"><input type="checkbox" id="m-grupo" ${m.grupo ? 'checked' : ''}> 👥 Es «para grupo»: el que se manda al grupo de WhatsApp, a la vista de todos</label>
    <label class="casilla" style="margin-top:8px"><input type="checkbox" id="m-via" ${m.via ? 'checked' : ''}> Es «para transmitir»: se manda a otra persona (su madre, su padre…) para que se lo diga <span class="apagado">· usa #destinatario#</span></label>
    <label class="casilla" style="margin-top:8px"><input type="checkbox" id="m-defecto" ${m.por_defecto ? 'checked' : ''}> Es el que sale por defecto para las personas de este tono</label>
    <div class="modal-pie"><button class="btn" id="m-cancelar">Cancelar</button><button class="btn primario" id="m-guardar">Guardar</button></div>`);
  const previa = () => {
    const via = $('#m-via').checked ? { nombre: 'Marta' } : null;
    const redondo = $('#m-redondo') && $('#m-redondo').checked;
    $('#m-f').textContent = resolver($('#m-texto').value, { nombre: 'Ana', genero: 'f', edad: via ? (redondo ? 18 : 11) : (redondo ? 50 : 47), via });
    $('#m-m').textContent = resolver($('#m-texto').value, { nombre: 'Luis', genero: 'm', edad: via ? (redondo ? 10 : 9) : (redondo ? 40 : 52), via });
  };
  $('#m-texto', caja).oninput = previa; $('#m-via', caja).onchange = previa; if ($('#m-redondo', caja)) $('#m-redondo', caja).onchange = previa; previa();
  $('#m-cancelar', caja).onclick = cerrarModal;
  $('#m-guardar', caja).onclick = intentar(async () => {
    const body = { titulo: $('#m-titulo').value, texto: $('#m-texto').value, tono: $('#m-tono').value, por_defecto: $('#m-defecto').checked, via: $('#m-via').checked, redondo: !!($('#m-redondo') && $('#m-redondo').checked), grupo: $('#m-grupo').checked };
    await api(`/ocasiones/${ocasionId}/mensajes${id ? '/' + id : ''}`, { method: id ? 'PUT' : 'POST', body });
    cerrarModal(); avisar('Mensaje guardado.'); verOcasiones();
  });
}

// ─── Registro ────────────────────────────────────────────────────────────────
async function verRegistro() {
  const filas = await api('/registro');
  $('#vista').innerHTML = `
    <div class="barra"><span class="apagado">${filas.length} mensajes enviados. Queda todo: a quién, cuándo, por dónde y qué texto.</span><span class="hueco"></span>
      <a class="btn" href="${API}/registro.csv">Exportar a Excel (CSV)</a></div>
    <div class="tabla-ancha"><table><thead><tr><th>Cuándo</th><th>Persona</th><th>Ocasión</th><th>Canal</th><th>Texto</th></tr></thead>
    <tbody>${filas.map((e) => `<tr><td class="mono">${esc(cuando(e.hecho_en))}</td><td><b>${esc(nombreDe(e))}</b></td><td>${esc(e.ocasion)} ${e.anio}</td><td>${esc(e.canal)}</td>
      <td>${e.mensaje ? `<span class="pastilla">${esc(e.mensaje)}</span> ` : ''}${esc(e.texto)}</td></tr>`).join('')
      || '<tr><td colspan="5" class="apagado" style="text-align:center;padding:24px">Todavía no se ha enviado nada.</td></tr>'}</tbody></table></div>`;
}

// ─── Ajustes ─────────────────────────────────────────────────────────────────
async function verAjustes() {
  const a = await api('/ajustes');
  $('#vista').innerHTML = `<div class="caja" style="max-width:560px">
    <h3>El aviso por correo</h3>
    <label>Dirección a la que llega el aviso</label>
    <input id="a-email" type="email" value="${esc(a.email_to)}" placeholder="${esc(a.email_por_defecto || 'tu@correo.com')}" style="width:100%">
    <p class="apagado" style="font-size:14px">${a.email_por_defecto ? `Vacío: se usa ${esc(a.email_por_defecto)}.` : ''}
      ${a.smtp ? '' : '<span class="error">El servidor no tiene configurado el envío de correo (SMTP_USER y SMTP_PASS).</span>'}</p>
    <label>Prefijo de país para los teléfonos sin prefijo</label>
    <input id="a-prefijo" value="${esc(a.prefijo)}" style="width:90px">
    <p class="apagado" style="font-size:14px">La hora de cada aviso se pone en su ocasión, en «Ocasiones y mensajes».</p>
    <div class="modal-pie"><button class="btn primario" data-accion="guardarAjustes">Guardar</button></div></div>`;
}

// ─── Arranque ────────────────────────────────────────────────────────────────
(async function () {
  await ir('panel');
  // El correo de aviso trae #tanda=ID&fecha=AAAA-MM-DD: se abre directamente.
  const m = location.hash.match(/tanda=(\d+)(?:&fecha=(\d{4}-\d{2}-\d{2}))?/);
  if (m) { history.replaceState(null, '', location.pathname); intentar(abrirTanda)(Number(m[1]), m[2]); }
})();
