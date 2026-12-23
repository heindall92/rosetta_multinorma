/* ---------- Calendario del plan ----------
 * Adapted from Pin UI (MIT, © Rachit Thakur, github.com/shadcn-labs/Pin-UI): Calendar Card. De ahí vienen la tarjeta con
 * el mes que se desliza al cambiar, el día activo como pastilla y los eventos como marcas bajo el número.
 * Reúne dos clases de fechas: las acciones del plan con fecha y la revisión de cada control, que vence 12 meses después de
 * la última (la misma regla que CO-09). No guarda nada nuevo: todo sale del estado del proyecto. */
const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fechaDe = (iso) => new Date(iso + 'T00:00:00');
const masDias = (iso, n) => { const d = fechaDe(iso); d.setDate(d.getDate() + n); return isoDe(d); };
/* 365 días, como la regla CO-09 del motor (sumar un año natural fallaría en los bisiestos) */
const venceRevision = (iso) => masDias(iso, 365);

/** Vencimientos del proyecto por fecha: { fecha: { acciones: [acción…], revisiones: [idControl…] } } */
function agenda() {
  const m = {}; const en = (f) => (m[f] = m[f] || { acciones: [], revisiones: [] });
  for (const a of plan) if (a.fecha && laneOf(a) !== 'Hecha') en(a.fecha).acciones.push(a);
  for (const c of CAT.controls) {
    const cc = calc.controles[c.id]; const rev = state.controles[c.id].revision;
    if (cc.relevante && (cc.estado === 'implantado' || cc.estado === 'parcial') && dateOk(rev)) en(venceRevision(rev)).revisiones.push(c.id);
  }
  return m;
}
const nEventos = (e) => (e ? e.acciones.length + (e.revisiones.length ? 1 : 0) : 0);

/** Junta varias fechas en una sola entrada, para no listar días sueltos con un control cada uno */
const junta = (ev, fechas) => ({ acciones: fechas.flatMap((f) => ev[f].acciones), revisiones: fechas.flatMap((f) => ev[f].revisiones) });
const lunesDe = (iso) => masDias(iso, -((fechaDe(iso).getDay() + 6) % 7));
const diaMes = (iso) => fmtD({ day: 'numeric', month: 'short' }).format(fechaDe(iso));
/** Bloques de la lista: lo vencido, junto; después, por semanas */
function agendaBloques(ev, hoy, tope) {
  const fechas = Object.keys(ev).sort(); const out = []; const tarde = fechas.filter((f) => f < hoy);
  if (tarde.length) out.push({ id: 'vencido', titulo: t('ag.overdue'), tarde: true, e: junta(ev, tarde) });
  const sem = {}; for (const f of fechas) if (f >= hoy && f <= tope) (sem[lunesDe(f)] = sem[lunesDe(f)] || []).push(f);
  for (const l of Object.keys(sem).sort()) out.push({ id: l, titulo: `${diaMes(l)} – ${diaMes(masDias(l, 6))}`, e: junta(ev, sem[l]) });
  return out;
}
function agendaBloque({ id, titulo, tarde, e }) {
  const LIM = 6; const abierto = ui.agMas === id; const revs = abierto ? e.revisiones : e.revisiones.slice(0, LIM);
  return `<li class="ag-day${tarde ? ' late' : ''}"><h3>${tarde ? icon('triangle-alert', 15) : ''}${esc(titulo)}</h3>
    <div class="ag-evs">${e.acciones.map((a) => `<div class="ag-ev act"><span class="tiny muted">${esc(t('ag.accion'))} · ${esc(diaMes(a.fecha))}${a.responsable ? ` · ${esc(a.responsable)}` : ''}</span><b>${esc(cT(a.id))}</b><div class="chips">${ucChip(a.id)}</div></div>`).join('')}
    ${e.revisiones.length ? `<div class="ag-ev rev"><span class="tiny muted">${esc(t('ag.revision'))}</span><b>${esc(t('ag.revN', e.revisiones.length))}</b><div class="chips">${revs.map(ucChip).join('')}${e.revisiones.length > revs.length ? `<button type="button" class="linkish tiny" data-act="ag-mas" data-v="${id}">${esc(t('ag.more', e.revisiones.length - revs.length))}</button>` : ''}</div></div>` : ''}</div></li>`;
}
function vAgenda() {
  const ev = agenda(); const hoy = today();
  const mes = /^\d{4}-\d{2}$/.test(ui.agMes || '') ? ui.agMes : hoy.slice(0, 7); const [y, m] = mes.split('-').map(Number);
  const uno = new Date(y, m - 1, 1); const hueco = (uno.getDay() + 6) % 7; const n = new Date(y, m, 0).getDate();
  const sel = ui.agDia && ui.agDia.startsWith(mes) ? ui.agDia : null;
  const foco = sel || (hoy.startsWith(mes) ? hoy : `${mes}-01`); // foco itinerante: una sola parada de tabulador
  const semana = Array.from({ length: 7 }, (_, i) => fmtD({ weekday: 'narrow' }).format(new Date(2024, 0, 1 + i)));
  const dias = Array.from({ length: n }, (_, i) => {
    const f = `${mes}-${String(i + 1).padStart(2, '0')}`; const e = ev[f]; const k = nEventos(e);
    return `<button type="button" class="ag-d${f < hoy ? ' past' : ''}${k && f < hoy ? ' late' : ''}" data-act="ag-dia" data-v="${f}"${f === hoy ? ' aria-current="date"' : ''} aria-pressed="${f === sel}" tabindex="${f === foco ? 0 : -1}" aria-label="${esc(fmtD({ weekday: 'long', day: 'numeric', month: 'long' }).format(fechaDe(f)))}${k ? ', ' + esc(t('ag.nEv', k)) : ''}"${i === 0 ? ` style="grid-column-start:${hueco + 1}"` : ''}><span class="num">${i + 1}</span><i aria-hidden="true">${e && e.acciones.length ? '<u class="act"></u>' : ''}${e && e.revisiones.length ? '<u class="rev"></u>' : ''}</i></button>`;
  }).join('');
  const lista = sel ? (ev[sel] ? [{ id: sel, titulo: t('ag.nEv', nEventos(ev[sel])), tarde: sel < hoy, e: ev[sel] }] : []) : agendaBloques(ev, hoy, masDias(hoy, 90));
  const sin = plan.filter((a) => !a.fecha && laneOf(a) !== 'Hecha').length;
  return `<div class="agenda">
    <section class="glass pane ag-cal" aria-label="${esc(t('ag.title'))}">
      <div class="ag-h"><h2 id="ag-mes" aria-live="polite">${esc(fmtD({ month: 'long', year: 'numeric' }).format(uno))}</h2><div class="row"><button type="button" class="ibtn sm" data-act="ag-mes" data-dir="-1" aria-label="${esc(t('ag.prev'))}">${icon('chevron-left', 16)}</button><button type="button" class="btn sm" data-act="ag-hoy">${esc(t('ag.hoy'))}</button><button type="button" class="ibtn sm" data-act="ag-mes" data-dir="1" aria-label="${esc(t('ag.next'))}">${icon('chevron-right', 16)}</button></div></div>
      <div class="ag-w" aria-hidden="true">${semana.map((x) => `<span>${esc(x)}</span>`).join('')}</div>
      <div class="ag-grid" id="ag-${mes}" role="group" aria-labelledby="ag-mes" style="--dir:${ui.agDir || 0}">${dias}</div>
      <div class="legend"><span><i class="ag-k act"></i>${esc(t('ag.accion'))}</span><span><i class="ag-k rev"></i>${esc(t('ag.revision'))}</span></div>
      <p class="hint">${esc(t('ag.hint'))}</p>
    </section>
    <section class="glass pane ag-list"><div class="pane-h"><div><h2>${sel ? esc(fmtD({ weekday: 'long', day: 'numeric', month: 'long' }).format(fechaDe(sel))) : esc(t('ag.upcoming'))}</h2>${sin && !sel ? `<p>${esc(t('ag.sinFecha', sin))}</p>` : ''}</div>${sel ? `<button type="button" class="btn sm ghost" data-act="ag-clear">${esc(t('ag.clear'))}</button>` : ''}</div>
      ${lista.length ? `<ol>${lista.map(agendaBloque).join('')}</ol>` : empty('calendar', '', esc(t(sel ? 'ag.noneDay' : 'ag.none')))}</section></div>`;
}
/** Mueve el mes visible y, con él, la animación (hacia donde se avanza) */
function agMes(dir) {
  const [y, m] = (ui.agMes || today().slice(0, 7)).split('-').map(Number);
  ui.agMes = isoDe(new Date(y, m - 1 + dir, 1)).slice(0, 7); ui.agDia = null; ui.agDir = dir; render();
}
/* Flechas dentro del calendario: día, semana, y Re Pág / Av Pág por mes */
function agTecla(ev, b) {
  const paso = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[ev.key]; const f = b.dataset.v; let g = null;
  if (paso) g = masDias(f, paso);
  else if (ev.key === 'PageUp' || ev.key === 'PageDown') { const d = fechaDe(f); const dir = ev.key === 'PageUp' ? -1 : 1; g = isoDe(new Date(d.getFullYear(), d.getMonth() + dir, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth() + dir + 1, 0).getDate()))); }
  else return false;
  ev.preventDefault();
  if (g.slice(0, 7) !== f.slice(0, 7)) { ui.agDir = g > f ? 1 : -1; ui.agMes = g.slice(0, 7); ui.agDia = null; render(); }
  document.querySelectorAll('.ag-d').forEach((x) => { x.tabIndex = x.dataset.v === g ? 0 : -1; if (x.dataset.v === g) x.focus(); });
  return true;
}

/* ---------- Exportación iCalendar (RFC 5545) ----------
 * Eventos de día completo con aviso una semana antes. Los UID son estables: al volver a importar, el calendario actualiza
 * los eventos en vez de duplicarlos. Lo vencido va junto en un aviso para hoy: un evento en el pasado no avisa a nadie. Las líneas se pliegan a 75 octetos sin partir un carácter. */
const icsTxt = (v) => String(v ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function icsPliega(l) {
  const enc = new TextEncoder(); let out = '', n = 0;
  for (const ch of l) { const k = enc.encode(ch).length; if (n + k > 75) { out += '\r\n '; n = 1; } out += ch; n += k; }
  return out;
}
function planIcs(ahora = new Date()) {
  const ev = agenda(); const todas = Object.keys(ev).sort(); if (!todas.length) return null;
  const hoy = isoDe(ahora); const fechas = todas.filter((f) => f >= hoy); const tarde = todas.filter((f) => f < hoy);
  const f8 = (iso) => iso.replace(/-/g, ''); const sello = ahora.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const org = state.proyecto.organizacion || state.proyecto.nombre || ''; const pid = String(ws.activeId).replace(/[^\w-]/g, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Yoandy Ramirez Delgado//Rosetta multinorma//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsTxt(`Rosetta · ${org}`)}`];
  const evento = (uidv, fecha, titulo, desc) => L.push('BEGIN:VEVENT', `UID:${uidv}@rosetta`, `DTSTAMP:${sello}`, `DTSTART;VALUE=DATE:${f8(fecha)}`, `DTEND;VALUE=DATE:${f8(masDias(fecha, 1))}`, `SUMMARY:${icsTxt(titulo)}`, `DESCRIPTION:${icsTxt(desc)}`, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsTxt(titulo)}`, 'TRIGGER:-P7D', 'END:VALARM', 'END:VEVENT');
  if (tarde.length) { const e = junta(ev, tarde); evento(`${pid}-vencido`, hoy, `Rosetta · ${t('ag.overdue')}: ${t('ag.nEv', e.acciones.length + e.revisiones.length)}`, [org, ...e.acciones.map((a) => a.id), ...e.revisiones].map((x) => (IX.ucMap[x] ? `${x} · ${cT(x)}` : x)).filter(Boolean).join('\n')); }
  for (const f of fechas) {
    for (const a of ev[f].acciones) evento(`${pid}-accion-${a.id}`, f, `${t('ag.icsAct')} ${a.id}: ${cT(a.id)}`, [org, a.responsable ? `${t('owner')}: ${a.responsable}` : '', a.normas.map(fwLbl).join(', ')].filter(Boolean).join('\n'));
    const r = ev[f].revisiones; if (r.length) evento(`${pid}-revision-${f8(f)}`, f, `${t('ag.icsRev')}: ${t('ag.revN', r.length)}`, [org, ...r.map((id) => `${id} · ${cT(id)}`)].filter(Boolean).join('\n'));
  }
  L.push('END:VCALENDAR');
  return L.map(icsPliega).join('\r\n') + '\r\n';
}
