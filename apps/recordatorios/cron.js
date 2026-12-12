// El reloj de los avisos. Mira cada minuto, en hora de España, qué ocasiones
// de cada usuario han llegado a su hora y manda un correo por ocasión y día.
// El día se apunta en la base ANTES de mandar y con la condición de que no
// esté ya: así un reinicio del servidor no repite el aviso.

const cron = require('node-cron');
const d = require('./db');
const L = require('./logica');
const S = require('./servicio');
const { enviarAviso } = require('./correo');

async function revisar(ahora = L.ahoraEnMadrid(), enviar = enviarAviso) {
  const enviados = [];
  for (const uid of d.usuarios()) {
    for (const o of S.ocasionesDelDia(uid, ahora)) {
      if (o.hora > ahora.hora) continue;                       // todavía no es la hora
      if (!o.destinatarios.some((x) => !x.enviado)) continue;  // nadie a quien escribir: no se manda nada
      if (!d.pedirTurnoDeAviso(o.id, ahora.iso)) continue;     // ya salió hoy
      try {
        await enviar(uid, o, ahora, o.destinatarios);
        enviados.push(o.id);
        console.log(`[recordatorios] Aviso enviado: ocasión ${o.id} (${ahora.iso})`);
      } catch (err) {
        console.error(`[recordatorios] No se pudo mandar el aviso de la ocasión ${o.id}:`, err.message);
      }
    }
  }
  return enviados;
}

let tarea = null;
function startCron() {
  if (tarea) return;
  tarea = cron.schedule('* * * * *', () => { revisar().catch((e) => console.error('[recordatorios]', e)); },
    { timezone: L.ZONA });
  console.log('[recordatorios] Reloj de avisos en marcha (cada minuto, Europe/Madrid)');
}
function stopCron() {
  if (tarea) { tarea.stop(); tarea = null; }
}

module.exports = { revisar, startCron, stopCron };
