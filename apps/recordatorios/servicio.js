// Lo que une la base de datos con la lógica: a quién toca escribir, con qué
// mensaje, el calendario y los recuentos.

const d = require('./db');
const L = require('./logica');

const TONOS = ['personal', 'cercano', 'general'];

// El mensaje que le toca por defecto: el de su tono; si la ocasión no tiene
// ninguno de ese tono, el general; y si no, el primero que haya.
// A quien se le escribe a través de otra persona le tocan los mensajes «para
// transmitir», y a los demás los directos; solo si no hubiera ninguno de los
// suyos se echa mano de los otros.
const porOtro = (p) => !!String((p && p.via_telefono) || '').trim();
// El teléfono al que de verdad se manda el WhatsApp.
const telefonoDe = (p) => (porOtro(p) ? p.via_telefono : p.telefono);
// En un cumpleaños redondo (18, 30, 40…) mandan los mensajes «redondos» si
// los hay; el resto de los años esos mensajes no salen nunca por defecto.
// Los mensajes «para grupo» no salen nunca como mensaje directo.
// `paraOtro` dice para quién es el texto: para la propia persona (false) o para
// quien se lo transmite (true). Si no se dice, el que le toca según su ficha.
function mensajePara(ocasion, persona, edad = null, paraOtro = porOtro(persona)) {
  const deGrupo = (ocasion.mensajes || []).filter((m) => m.grupo);
  const todos = (ocasion.mensajes || []).filter((m) => !m.grupo);
  if (!todos.length) return deGrupo[0] || null;
  const suyos = todos.filter((m) => !!m.via === !!paraOtro);
  const grupo = suyos.length ? suyos : todos;
  const redondos = L.esRedondo(edad) ? grupo.filter((m) => m.redondo) : [];
  const corrientes = grupo.filter((m) => !m.redondo);
  const ms = redondos.length ? redondos : corrientes.length ? corrientes : grupo;
  const de = (tono) => ms.find((m) => m.tono === tono && m.por_defecto) || ms.find((m) => m.tono === tono);
  return de(persona.tono) || de('general') || ms[0] || null;
}

// El mensaje que iría al grupo de esa persona: el «para grupo» de su tono, o
// el general, o el primero que haya. Sin grupo en su ficha, o sin mensajes
// «para grupo» en la ocasión, no hay.
function mensajeDeGrupo(ocasion, persona) {
  if (!String((persona && persona.grupo) || '').trim()) return null;
  const ms = (ocasion.mensajes || []).filter((m) => m.grupo);
  const de = (tono) => ms.find((m) => m.tono === tono && m.por_defecto) || ms.find((m) => m.tono === tono);
  return de(persona.tono) || de('general') || ms[0] || null;
}

function cumpleEn(persona, fecha) {
  if (!persona.nac_mes || !persona.nac_dia) return false;
  const c = L.diaDelCumple(persona.nac_mes, persona.nac_dia, fecha.anio);
  return c.mes === fecha.mes && c.dia === fecha.dia;
}

function tocaHoy(ocasion, fecha) {
  if (!ocasion.activa) return false;
  if (ocasion.tipo === 'cumple') return true;
  return ocasion.mes === fecha.mes && ocasion.dia === fecha.dia && (!ocasion.anio || ocasion.anio === fecha.anio);
}

// A quién se escribe en esta ocasión ese día. Quien tiene «no escribirle»
// no entra nunca: ni en la tanda, ni en el aviso, ni en los recuentos.
function destinatarios(uid, ocasion, fecha, todas = d.personas(uid)) {
  const prefijo = d.ajuste(uid, 'prefijo', '34');
  const enviados = new Map(d.enviosDe(ocasion.id, fecha.anio).map((e) => [e.persona_id, e]));
  return todas
    .filter((p) => !p.no_escribir)
    .filter((p) => ocasion.tipo === 'cumple'
      ? cumpleEn(p, fecha)
      : (!ocasion.lista_id || p.listas.includes(ocasion.lista_id)))
    .map((p) => {
      const edad = ocasion.tipo === 'cumple' ? L.edadQueCumple(p.nac_anio, fecha.anio) : null;
      // Hasta tres caminos, cada uno con su mensaje: a la propia persona, a
      // quien se lo transmite y al grupo. Faltan los que no tienen con qué.
      const m = mensajePara(ocasion, p, edad, false);
      const mv = porOtro(p) ? mensajePara(ocasion, p, edad, true) : null;
      const e = enviados.get(p.id);
      const mg = mensajeDeGrupo(ocasion, p);
      return {
        id: p.id, nombre: p.nombre, apellidos: p.apellidos, tono: p.tono, genero: p.genero,
        telefono: p.telefono, pais: L.paisDelTelefono(p.telefono, prefijo), wa: L.telefonoWa(p.telefono, prefijo), tieneWhatsapp: !!L.telefonoWa(p.telefono, prefijo),
        via: porOtro(p) ? {
          nombre: p.via_nombre, relacion: p.via_relacion, telefono: p.via_telefono, wa: L.telefonoWa(p.via_telefono, prefijo),
          mensaje_id: mv ? mv.id : null, mensaje: mv ? mv.titulo : '', texto: mv ? L.resolverFrase(mv.texto, p, edad) : ''
        } : null,
        grupo: mg ? { nombre: p.grupo, mensaje_id: mg.id, mensaje: mg.titulo, texto: L.resolverFrase(mg.texto, p, edad) } : null,
        email: p.email, notas: p.notas, edad,
        mensaje_id: m ? m.id : null,
        mensaje: m ? m.titulo : '',
        texto: m ? L.resolverFrase(m.texto, p, edad) : '',
        enviado: e ? { hecho_en: e.hecho_en, canal: e.canal, texto: e.texto } : null
      };
    });
}

function ocasionesDelDia(uid, fecha, todas = d.personas(uid)) {
  return d.ocasiones(uid)
    .filter((o) => tocaHoy(o, fecha))
    .map((o) => ({ ...o, avisado: d.avisoEnviado(o.id, fecha.iso), destinatarios: destinatarios(uid, o, fecha, todas) }))
    .filter((o) => o.tipo === 'fecha' || o.destinatarios.length);
}

// El mes de hoy y el siguiente, día a día: quién cumple y qué ocasiones caen.
function calendario(uid, hoy, todas = d.personas(uid)) {
  const prefijo = d.ajuste(uid, 'prefijo', '34');
  const ocasiones = d.ocasiones(uid).filter((o) => o.activa);
  const cumple = ocasiones.find((o) => o.tipo === 'cumple');
  const meses = [];
  let anio = hoy.anio, mes = hoy.mes;
  for (let k = 0; k < 2; k++) {
    const diasDelMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
    const dias = [];
    for (let dia = 1; dia <= diasDelMes; dia++) {
      const f = { anio, mes, dia, iso: `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}` };
      const personas = cumple
        ? todas.filter((p) => !p.no_escribir && cumpleEn(p, f))
            .map((p) => ({ id: p.id, nombre: p.nombre, apellidos: p.apellidos, edad: L.edadQueCumple(p.nac_anio, anio), pais: L.paisDelTelefono(p.telefono, prefijo) }))
        : [];
      const fijas = ocasiones.filter((o) => o.tipo === 'fecha' && tocaHoy(o, f))
        .map((o) => ({ id: o.id, nombre: o.nombre, hora: o.hora }));
      dias.push({ dia, iso: f.iso, cumples: personas, ocasiones: fijas });
    }
    // 0 = lunes: las semanas empiezan en lunes.
    const primerDia = (new Date(Date.UTC(anio, mes - 1, 1)).getUTCDay() + 6) % 7;
    meses.push({ anio, mes, primerDia, dias });
    mes++; if (mes > 12) { mes = 1; anio++; }
  }
  return meses;
}

// Los números de arriba: a cuántas personas se felicita en el año y cómo va.
function resumen(uid, hoy, todas = d.personas(uid)) {
  const cumple = d.ocasiones(uid).find((o) => o.tipo === 'cumple');
  const hechos = new Set(cumple ? d.enviosDe(cumple.id, hoy.anio).map((e) => e.persona_id) : []);
  const conFecha = todas.filter((p) => p.nac_mes && p.nac_dia);
  const felicitables = conFecha.filter((p) => !p.no_escribir);
  const yaCumplio = (p) => {
    const c = L.diaDelCumple(p.nac_mes, p.nac_dia, hoy.anio);
    return c.mes < hoy.mes || (c.mes === hoy.mes && c.dia < hoy.dia);
  };
  const atrasados = felicitables.filter((p) => yaCumplio(p) && !hechos.has(p.id)).map((p) => {
    const c = L.diaDelCumple(p.nac_mes, p.nac_dia, hoy.anio);
    return {
      id: p.id, nombre: p.nombre, apellidos: p.apellidos, mes: c.mes, dia: c.dia,
      iso: `${hoy.anio}-${String(c.mes).padStart(2, '0')}-${String(c.dia).padStart(2, '0')}`,
      edad: L.edadQueCumple(p.nac_anio, hoy.anio)
    };
  }).sort((a, b) => b.iso.localeCompare(a.iso));
  const porMes = Array.from({ length: 12 }, () => 0);
  for (const p of felicitables) porMes[L.diaDelCumple(p.nac_mes, p.nac_dia, hoy.anio).mes - 1]++;
  const prefijo = d.ajuste(uid, 'prefijo', '34');
  return {
    personas: todas.length,
    felicitables: felicitables.length,
    felicitadas: felicitables.filter((p) => hechos.has(p.id)).length,
    atrasados,
    sinFecha: todas.filter((p) => !p.nac_mes).length,
    sinTelefono: todas.filter((p) => !p.no_escribir && !L.telefonoWa(telefonoDe(p), prefijo)).length,
    noEscribir: todas.filter((p) => p.no_escribir).length,
    porMes
  };
}

module.exports = { TONOS, porOtro, telefonoDe, mensajePara, mensajeDeGrupo, cumpleEn, tocaHoy, destinatarios, ocasionesDelDia, calendario, resumen };
