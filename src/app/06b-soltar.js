/* ---------- Zona para soltar ficheros ----------
 * Adapted from Pin UI (MIT, © Rachit Thakur, github.com/shadcn-labs/Pin-UI): Dynamic Drop Zone. De ahí vienen la zona que
 * reacciona al acercar el fichero, la tarjeta del fichero que se lee y la sacudida cuando el formato no vale.
 * Toda importación de Rosetta pasa por recibir(): el botón, el selector de ficheros y soltar son el mismo camino, con las
 * mismas comprobaciones de extensión y tamaño. El fichero nunca sale del navegador. */
const leerJson = (f, cb) => { if (checkSize(f, LIM.fileJson, t('fileIs'))) readText(f, cb); };
const DZ = {
  any: { act: 'import-any', exts: ['xlsx', 'json', 'csv'], run: (f) => importCualquiera(f) },
  ens: { act: 'import-ens', exts: ['xlsx', 'json'], run: (f) => importEns(f, 'nuevo') },
  'ens-actual': { act: 'import-ens-into', txt: 'ens', exts: ['xlsx', 'json'], run: (f) => importEns(f, 'actual') },
  'ens-wizard': { act: 'wz-ens-file', txt: 'ens', exts: ['xlsx', 'json'], run: (f) => importEns(f, 'wizard') },
  marco: { act: 'mp-import', exts: ['json', 'csv'], run: (f) => { if (state) mpImport(f); } },
  copia: { act: 'restore', exts: ['json'], run: (f) => leerJson(f, importProyecto) },
  ctem: { act: 'import-ctem', exts: ['json'], run: (f) => leerJson(f, (txt) => { let o = null; try { o = safeParse(txt); } catch (e) { /* no es JSON */ } if (o) importCtem(o); else toast(t('tNotCtem'), 'error'); }) }
};
const MIME = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', json: 'application/json', csv: 'text/csv' };
const dzAccept = (k) => DZ[k].exts.flatMap((x) => ['.' + x, MIME[x]]).join(',');
const extDe = (n) => { const m = /\.([a-z0-9]{1,8})$/i.exec(String(n)); return m ? m[1].toLowerCase() : ''; };

/** Fichero sin tipo declarado (portada): se reconoce por la extensión y, en los JSON, por su contenido */
function importCualquiera(f) {
  const e = extDe(f.name); const marco = () => (state ? mpImport(f) : toast(t('dzNeedProject'), 'error'));
  if (e === 'xlsx') { importEns(f, 'nuevo'); return; }
  if (e === 'csv') { marco(); return; }
  leerJson(f, (txt) => {
    let o = null; try { o = safeParse(txt); } catch (x) { toast(t('tNotProject'), 'error'); return; }
    if (isObj(o) && o.format === 'rosetta-marco') marco();
    else if (isObj(o) && (o.kind === 'rosetta-backup' || o.format === 'yrd-ecosistema' || (isObj(o.controles) && isObj(o.alcance)))) importProyecto(txt);
    else importEns(f, 'nuevo'); // proyecto de ENS Compliance Studio
  });
}
function recibir(k, f) {
  const d = DZ[k]; const e = extDe(f.name);
  if (!d.exts.includes(e)) { dzEstado(k, 'bad', t('dzBad', e ? '.' + e : f.name.slice(0, 40), d.exts.map((x) => '.' + x).join(', '))); return; }
  dzEstado(k, 'read', t('dzReading', f.name)); setTimeout(() => dzEstado(k, null), 900);
  d.run(f);
}
/* Estado visible de la zona. Va en ui para que un redibujado no lo borre; los errores se quedan hasta el siguiente intento */
function dzEstado(k, st, msg = '') {
  ui.dz = st ? { k, st, msg } : null;
  const z = document.querySelector(`[data-dz="${k}"]`);
  if (!z) { if (st === 'bad') toast(msg, 'error'); return; }
  z.classList.remove('read', 'bad', 'over'); if (st === 'bad') void z.offsetWidth; if (st) z.classList.add(st); // reinicia la sacudida si se repite
  z.querySelector('.dz-msg').textContent = msg;
}
function dzHtml(k, { chico = false, off = false } = {}) {
  const [titulo, pista] = t('dz.' + (DZ[k].txt || k)); const e = ui.dz && ui.dz.k === k ? ui.dz : null;
  return `<div class="dz${chico ? ' sm' : ''}${e ? ' ' + e.st : ''}" data-dz="${k}"><button type="button" class="dz-b" data-act="${DZ[k].act}"${off ? ' disabled' : ''}>
    <span class="dz-ic" aria-hidden="true"><i></i><i></i>${icon('file-up', chico ? 20 : 24)}</span><span class="dz-t"><b><span class="dz-idle">${esc(titulo)} <em>${esc(t('dzPick'))}</em></span><span class="dz-touch">${esc(t('dzTouch'))}</span><span class="dz-over">${esc(t('dzOver'))}</span></b><small>${esc(pista)}</small></span></button><p class="dz-msg" role="status">${esc(e ? e.msg : '')}</p></div>`;
}
/* Arrastre desde el sistema. Fuera de una zona no se hace nada, pero tampoco se deja que el navegador abra el fichero
 * en lugar de Rosetta (se perdería la vista). */
const conFicheros = (ev) => !!ev.dataTransfer && [...ev.dataTransfer.types].includes('Files');
let dzT = null;
const dzLimpia = () => { document.documentElement.classList.remove('dz-drag'); document.querySelectorAll('.dz.over').forEach((x) => x.classList.remove('over')); };
document.addEventListener('dragover', (ev) => {
  if (!conFicheros(ev)) return;
  ev.preventDefault();
  const z = ev.target.closest && ev.target.closest('.dz'); const vale = z && !z.querySelector('.dz-b').disabled;
  document.documentElement.classList.add('dz-drag'); clearTimeout(dzT); dzT = setTimeout(dzLimpia, 250); // «dragleave» no llega si se suelta fuera de la ventana
  document.querySelectorAll('.dz.over').forEach((x) => { if (x !== z) x.classList.remove('over'); });
  if (vale) z.classList.add('over');
  ev.dataTransfer.dropEffect = vale ? 'copy' : 'none';
});
document.addEventListener('drop', (ev) => {
  if (!conFicheros(ev)) return;
  ev.preventDefault(); clearTimeout(dzT); dzLimpia();
  const z = ev.target.closest && ev.target.closest('.dz'); if (!z || z.querySelector('.dz-b').disabled) return;
  const fs = ev.dataTransfer.files; const k = z.dataset.dz; if (!DZ[k] || !fs.length) return;
  if (fs.length > 1) { dzEstado(k, 'bad', t('dzMany')); return; }
  recibir(k, fs[0]);
});
