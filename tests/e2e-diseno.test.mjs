/* E2E del diseño (2.16.0): matrices, móvil, tema sin destello, buscador, zona para soltar, calendario y tarjetas del plan.
 * Las matrices se comprueban con geometría real: leer el texto no basta, porque con 10 normas los números estaban en el HTML
 * en su orden y en pantalla quedaban bajo la norma equivocada. */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const URL_APP = pathToFileURL(join(ROOT, 'dist/index.html')).href;
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
let browser;
before(async () => { browser = await chromium.launch({ headless: true, executablePath: process.env.PW_CHROMIUM || undefined }); });
after(async () => { await browser?.close(); });

/** Abre la aplicación en una página nueva; falla si hay errores de consola */
async function abre({ width = 1440, height = 900, caso = null, vista = null, motion = 'reduce', ajustes = null, csp = false, ...ctxOpts } = {}, fn) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: motion, bypassCSP: csp, ...ctxOpts });
  await ctx.route(/^https?:\/\//, (r) => r.abort());
  if (ajustes) await ctx.addInitScript((a) => { if (!localStorage.getItem('rosetta/v1/ws')) localStorage.setItem('rosetta/v1/ws', JSON.stringify({ settings: { def: 2, ...a }, onboarded: true })); }, ajustes);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(URL_APP); await p.waitForFunction(() => window.__ROSETTA__);
  if (caso) await p.evaluate(([c, v]) => { window.__ROSETTA__.openCase(c); if (v) window.__ROSETTA__.go(v); }, [caso, vista]);
  else if (vista) await p.evaluate((v) => window.__ROSETTA__.go(v), vista);
  await p.waitForTimeout(100);
  try { await fn(p); assert.deepEqual(errs, []); } finally { await ctx.close(); }
}
const suelta = (p, zona, ficheros) => p.evaluate(([z, fs]) => {
  const dt = new DataTransfer(); for (const [n, t] of fs) dt.items.add(new File([t], n));
  const el = document.querySelector(z); for (const tipo of ['dragover', 'drop']) el.dispatchEvent(new DragEvent(tipo, { bubbles: true, cancelable: true, dataTransfer: dt }));
}, [zona, ficheros]);

/* Cada celda tiene que caer dentro de la columna de su cabecera, y cada fila en una sola línea */
const geometria = (sel) => {
  const T = document.querySelector(sel); const filas = [...T.querySelectorAll(':scope > [role="row"]')].map((r) => [...r.children].map((c) => c.getBoundingClientRect()));
  const cab = filas[0]; const fallos = [];
  filas.forEach((f, i) => { if (f.length !== cab.length) fallos.push(`fila ${i}: ${f.length} celdas y ${cab.length} cabeceras`);
    f.forEach((c, j) => { if (Math.abs(c.left - cab[j].left) > 1 || Math.abs(c.right - cab[j].right) > 1) fallos.push(`fila ${i}, columna ${j}: fuera de su cabecera`); if (Math.abs(c.top - f[0].top) > 1) fallos.push(`fila ${i}, columna ${j}: salta de línea`); }); });
  return { fallos: fallos.slice(0, 5), columnas: cab.length, filas: filas.length };
};
for (const width of [1440, 390]) {
  test(`las matrices alinean cada número con su norma · ${width} px`, () => abre({ width, caso: 'austral', vista: 'mapa' }, async (p) => {
    const nFwv = () => p.evaluate(() => window.__ROSETTA__.FWV.length);
    let g = await p.evaluate(geometria, '.dgrid'); assert.deepEqual(g.fallos, []); assert.equal(g.columnas, (await p.evaluate(() => window.__ROSETTA__.calc.alcance.length)) + 2);
    await p.locator('#mapa-solo').evaluate((e) => e.click()); await p.waitForTimeout(100);
    g = await p.evaluate(geometria, '.dgrid'); assert.deepEqual(g.fallos, []); assert.equal(g.columnas, (await nFwv()) + 2); assert.ok(g.columnas > 6, 'más de cuatro normas');
    await p.evaluate(() => { window.__ROSETTA__.ui.helpTab = 'metodo'; window.__ROSETTA__.go('ayuda'); });
    g = await p.evaluate(geometria, '.overlap'); assert.deepEqual(g.fallos, []); assert.equal(g.columnas, (await nFwv()) + 1);
    await p.evaluate(() => window.__ROSETTA__.go('panel'));
    g = await p.evaluate(geometria, '.overlap'); assert.deepEqual(g.fallos, []);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'la página no se desborda');
  }));
}

test('en escritorio, los diez grupos de normas caben sin desplazar la tabla', () => abre({ caso: 'techserv', vista: 'mapa' }, async (p) => {
  await p.locator('#mapa-solo').evaluate((e) => e.click()); await p.waitForTimeout(100);
  assert.equal(await p.locator('.dgrid [role="columnheader"]').count(), await p.evaluate(() => window.__ROSETTA__.FWV.length) + 1);
  assert.ok(await p.locator('.dgrid').evaluate((e) => e.parentElement.scrollWidth <= e.parentElement.clientWidth + 1));
}));

test('correspondencias: los dominios se pliegan y el filtro abre lo que coincide', () => abre({ caso: 'techserv', vista: 'mapa' }, async (p) => {
  const filas = () => p.locator('.xw tbody tr:not(.dom)').count();
  const uno = await filas(); assert.ok(uno > 0 && uno < 30, `${uno} filas al entrar`);
  await p.click('[data-act="mapa-todo"]'); assert.equal(await p.locator('.xw [aria-expanded="false"]').count(), 0); assert.ok(await filas() > 90);
  await p.click('[data-act="mapa-todo"]'); assert.equal(await filas(), 0);
  await p.click('[data-act="mapa-dom"][data-id="ACC"]'); assert.ok(await filas() > 0);
  await p.fill('#mapa-q', 'op.acc.6'); await p.waitForTimeout(250);
  assert.match(await p.locator('.xw').innerText(), /op\.acc\.6/);
}));

test('móvil: los títulos de Controles se leen enteros y el estado se cambia con el dedo', () => abre({ width: 390, height: 844, caso: 'techserv', vista: 'controles', hasTouch: true }, async (p) => {
  const cortados = await p.evaluate(() => [...document.querySelectorAll('.uc-li .li-open')].filter((e) => e.scrollWidth > e.clientWidth + 1).length);
  assert.equal(cortados, 0);
  const b = await p.locator('.uc-li .stsw button').first().boundingBox(); assert.ok(b.width >= 40 && b.height >= 36, JSON.stringify(b));
  await p.evaluate(() => window.__ROSETTA__.go('normas'));
  assert.ok((await p.locator('.lens-row').boundingBox()).height < 140, 'las normas van en una tira, no apiladas');
  assert.ok(await p.locator('.lens-row').evaluate((e) => e.hasAttribute('data-r')), 'la tira indica que sigue');
}));

test('móvil: ninguna pantalla ni pestaña de la ayuda se desborda a lo ancho, y las normas de las matrices se leen enteras', () => abre({ width: 390, height: 844, caso: 'hospital' }, async (p) => {
  const mide = (n) => p.evaluate((x) => (document.documentElement.scrollWidth > innerWidth ? [`${x}: ${document.documentElement.scrollWidth} px`] : []).concat([...document.querySelectorAll('.overlap .fwt-l, .dgrid .h .fwt-l')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => `${x}: «${e.textContent}» cortada`)), n);
  const fallos = [];
  for (const v of ['inicio', 'panel', 'traductor', 'controles', 'normas', 'brechas', 'plan', 'mapa', 'alcance', 'exportar', 'nuevo', 'perfil', 'ajustes']) { await p.evaluate((x) => { window.__ROSETTA__.ui.mapaSolo = false; window.__ROSETTA__.go(x); }, v); await p.waitForTimeout(60); fallos.push(...await mide(v)); }
  await p.evaluate(() => { window.__ROSETTA__.ui.planTab = 'calendario'; window.__ROSETTA__.go('plan'); }); fallos.push(...await mide('calendario'));
  for (const h of ['inicio', 'metodo', 'glosario', 'reglas', 'atajos', 'refs', 'acerca']) { await p.evaluate((x) => { window.__ROSETTA__.ui.helpTab = x; window.__ROSETTA__.go('ayuda'); }, h); await p.waitForTimeout(60); fallos.push(...await mide(`ayuda/${h}`)); }
  assert.deepEqual(fallos, []);
}));

test('sin nombre, el avatar es un icono; con nombre, las iniciales', () => abre({}, async (p) => {
  assert.equal(await p.locator('#dock .avatar svg').count(), 1); assert.ok(!/··/.test(await p.locator('#dock').innerText()));
  await p.evaluate(() => window.__ROSETTA__.go('perfil')); await p.fill('#pf-n', 'Ana López'); await p.waitForTimeout(100);
  assert.equal(await p.locator('#dock .avatar').innerText(), 'AL');
}));

test('un solo botón principal por pantalla', () => abre({ caso: 'techserv' }, async (p) => {
  for (const v of ['inicio', 'panel', 'normas', 'brechas', 'plan', 'mapa', 'exportar']) {
    await p.evaluate((x) => window.__ROSETTA__.go(x), v);
    const n = await p.evaluate(() => [...document.querySelectorAll('#view .btn.primary')].filter((b) => b.offsetParent).length);
    assert.ok(n <= 1, `${v}: ${n} botones principales`);
  }
}));

test('tema, acento e idioma se aplican antes de pintar', async () => {
  const ctx = await browser.newContext({ colorScheme: 'light' });
  await ctx.addInitScript(() => {
    localStorage.setItem('rosetta/v1/ws', JSON.stringify({ settings: { def: 2, tema: 'oscuro', acento: 'verde', lang: 'en' } }));
    // Lo primero que existe en <body>: en ese momento la aplicación aún no se ha ejecutado
    new MutationObserver((_, o) => { if (document.body) { const r = document.documentElement; window.__pronto = [r.dataset.theme, r.dataset.accent, r.lang, !!window.RosettaEngine]; o.disconnect(); } }).observe(document, { childList: true, subtree: true });
  });
  const p = await ctx.newPage(); await p.goto(URL_APP);
  assert.deepEqual(await p.evaluate(() => window.__pronto), ['dark', 'verde', 'en', false]);
  await ctx.close();
});

for (const fx of ['drop', 'rain', 'fade']) {
  test(`cambio de tema con efecto «${fx}»: termina limpio y dos pulsaciones seguidas dejan el tema de partida`, () => abre({ motion: 'no-preference', ajustes: { tema: 'claro', fx } }, async (p) => {
    const sw = '.acts [data-act="toggle-theme"]'; const tema = () => p.evaluate(() => document.documentElement.dataset.theme);
    await p.click(sw); await p.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    await p.waitForFunction(() => !document.querySelector('.fx-layer') && !document.documentElement.classList.contains('fx-vt'), null, { timeout: 8000 });
    await p.evaluate((s) => { const b = document.querySelector(s); b.click(); b.click(); }, sw); await p.waitForTimeout(900);
    assert.equal(await tema(), 'dark'); assert.equal(await p.locator(sw).getAttribute('aria-checked'), 'true');
    assert.equal(await p.evaluate(() => window.__ROSETTA__.ws.settings.tema), 'oscuro'); assert.equal(await p.locator('.fx-layer').count(), 0);
  }));
}

test('buscador: recientes, categorías, Supr, borrar y restaurar', () => abre({ caso: 'techserv' }, async (p) => {
  const q = async (x) => { await p.keyboard.press('Control+k'); await p.fill('#pal-q', x); await p.keyboard.press('Enter'); await p.waitForTimeout(80); };
  await q('op.acc.6'); assert.match(await p.locator('#insp').innerText(), /op\.acc\.6/i); await p.keyboard.press('Escape');
  await q('GOB-01'); await p.keyboard.press('Escape');
  await p.keyboard.press('Control+k');
  assert.match(await p.locator('#pal-list').innerText(), /^Recientes\s+GOB-01[\s\S]*op\.acc\.6/i);
  await p.keyboard.press('Delete'); assert.deepEqual(await p.evaluate(() => window.__ROSETTA__.ws.recientes), ['req:ens:op.acc.6']);
  await p.click('[data-act="pal-clear"]'); assert.ok(!/Recientes/i.test(await p.locator('#pal-list').innerText()));
  await p.click('[data-act="pal-restore"]'); assert.match(await p.locator('#pal-list').innerText(), /op\.acc\.6/i);
  await p.click('[data-act="pal-cat"][data-v="casos"]'); assert.equal(await p.locator('.pal-i').count(), 9);
  assert.equal(await p.evaluate(() => document.activeElement.id), 'pal-q');
  await p.keyboard.press('Tab'); assert.ok(await p.evaluate(() => !!document.activeElement.closest('.pal-foot')), 'el foco llega a las categorías sin salir del diálogo');
  await p.keyboard.press('Escape'); assert.equal(await p.locator('#palette').isHidden(), true);
}));
test('buscador sin proyecto: un control lleva a la vista que explica cómo empezar', () => abre({}, async (p) => {
  await p.keyboard.press('Control+k'); await p.fill('#pal-q', 'GOB-01'); await p.keyboard.press('Enter');
  assert.match(await p.locator('#view').innerText(), /Sin proyecto abierto/i);
}));

test('soltar un fichero: reconoce el proyecto, rechaza lo que no vale y no deja que el navegador lo abra', () => abre({ caso: 'lumen' }, async (p) => {
  const proyecto = await p.evaluate(() => JSON.stringify({ ...window.__ROSETTA__.state, caseId: undefined, proyecto: { nombre: 'Proyecto soltado', organizacion: 'Acme' } }));
  await p.evaluate(() => window.__ROSETTA__.go('inicio'));
  await suelta(p, '[data-dz="any"]', [['informe.pdf', 'x']]);
  assert.match(await p.locator('[data-dz="any"]').innerText(), /No se admite «\.pdf»/);
  await suelta(p, '[data-dz="any"]', [['a.json', '{}'], ['b.json', '{}']]); assert.match(await p.locator('[data-dz="any"]').innerText(), /un solo fichero/);
  await suelta(p, '[data-dz="any"]', [['proyecto.json', proyecto]]);
  await p.waitForFunction(() => window.__ROSETTA__.state.proyecto.nombre === 'Proyecto soltado');
  const evitado = await p.evaluate(() => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'x.json')); return !document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); });
  assert.equal(evitado, true);
}));
test('soltar un marco propio en Alcance lo importa; una copia hostil no rompe nada', () => abre({ caso: 'lumen', vista: 'alcance' }, async (p) => {
  await suelta(p, '[data-dz="marco"]', [['politica.csv', 'id;titulo\nP-1;Copias de seguridad cifradas\n']]);
  await p.waitForFunction(() => window.__ROSETTA__.state.marcos.length === 1);
  await p.evaluate(() => window.__ROSETTA__.go('ajustes'));
  await suelta(p, '[data-dz="copia"]', [['copia.json', '{"kind":"rosetta-backup","settings":{"fx":"<img src=x>","tema":"oscuro","def":2},"projects":[{"meta":{"id":"__proto__"},"state":{}}]}']]);
  await p.waitForFunction(() => window.__ROSETTA__.ws.settings.tema === 'oscuro');
  assert.equal(await p.evaluate(() => window.__ROSETTA__.ws.settings.fx), 'drop'); assert.equal(await p.evaluate(() => ({}).polluted), undefined);
}));

test('calendario: fechas del plan y revisiones a 12 meses, con ratón y con teclado', () => abre({ caso: 'techserv', vista: 'plan' }, async (p) => {
  const { hoy, key } = await p.evaluate(() => { const d = new Date(); const R = window.__ROSETTA__; return { hoy: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, key: R.plan.find((a) => a.estado === 'Pendiente').key }; });
  await p.fill(`[id="pl-d-${key}"]`, hoy); await p.locator(`[id="pl-d-${key}"]`).blur(); await p.waitForTimeout(100);
  await p.click('[data-act="plan-tab"][data-v="calendario"]');
  assert.equal(await p.locator('.ag-d[tabindex="0"]').count(), 1);
  const dia = p.locator(`.ag-d[data-v="${hoy}"]`); assert.equal(await dia.getAttribute('aria-current'), 'date'); assert.match(await dia.getAttribute('aria-label'), /vencimiento/);
  await dia.click(); assert.match(await p.locator('.ag-list').innerText(), new RegExp(key));
  await p.locator(`.ag-d[data-v="${hoy}"]`).focus(); await p.keyboard.press('ArrowRight');
  const man = await p.evaluate(() => document.activeElement.dataset.v); assert.equal((new Date(man) - new Date(hoy)) / 864e5, 1);
  await p.keyboard.press('PageDown'); assert.notEqual((await p.evaluate(() => document.activeElement.dataset.v)).slice(0, 7), man.slice(0, 7));
  // La revisión vence a los 365 días, igual que la regla CO-09 del motor
  const rev = await p.evaluate((h) => { const R = window.__ROSETTA__; const id = Object.keys(R.state.controles).find((k) => R.calc.controles[k].estado === 'implantado' && R.calc.controles[k].relevante); const d = new Date(h + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 365); R.state.controles[id].revision = d.toISOString().slice(0, 10); R.ui.agDia = h; R.ui.agMes = h.slice(0, 7); R.go('plan'); return id; }, hoy);
  assert.match(await p.locator('.ag-list').innerText(), /por revisar/); assert.ok(await p.locator(`.ag-list [data-id="${rev}"]`).count());
}));

test('exportación .ics válida: CRLF, líneas de 75 octetos, UID únicos y nada en el pasado', () => abre({ caso: 'hospital', vista: 'plan', acceptDownloads: true }, async (p) => {
  await p.click('[data-act="plan-tab"][data-v="calendario"]');
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="export-ics"]')]);
  assert.match(d.suggestedFilename(), /calendario_\d{4}-\d{2}-\d{2}\.ics$/);
  const txt = readFileSync(await d.path(), 'utf8');
  assert.ok(txt.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n') && txt.endsWith('END:VCALENDAR\r\n')); assert.ok(!/[^\r]\n/.test(txt));
  for (const l of txt.split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75, l);
  const L = txt.replace(/\r\n /g, '').split('\r\n'); const v = (k) => L.filter((l) => l.startsWith(k)).map((l) => l.slice(l.indexOf(':') + 1));
  const uid = v('UID'); assert.ok(uid.length > 3); assert.equal(new Set(uid).size, uid.length); assert.equal(v('DTEND').length, uid.length);
  const n = new Date(); const hoy = `${n.getFullYear()}${String(n.getMonth() + 1).padStart(2, '0')}${String(n.getDate()).padStart(2, '0')}`;
  assert.ok(v('DTSTART').every((x) => /^\d{8}$/.test(x) && x >= hoy)); assert.ok(uid.some((x) => /vencido@rosetta$/.test(x)), 'lo vencido se avisa hoy');
}));

test('la casilla de la tarjeta completa la acción y se puede volver atrás', () => abre({ caso: 'techserv', vista: 'plan' }, async (p) => {
  const key = await p.evaluate(() => window.__ROSETTA__.plan.find((a) => a.estado === 'Pendiente').key); const est = () => p.evaluate((k) => window.__ROSETTA__.state.controles[k].estado, key);
  const chk = p.locator(`.tk-chk[data-key="${key}"]`);
  await chk.click(); assert.equal(await est(), 'implantado'); assert.equal(await chk.getAttribute('aria-pressed'), 'true');
  await chk.click(); assert.equal(await est(), 'parcial'); assert.equal(await chk.getAttribute('aria-pressed'), 'false');
}));

for (const tema of ['claro', 'oscuro']) for (const width of [1440, 390]) {
  test(`axe sin violaciones en calendario, buscador, tabla abierta y avisos de la zona · ${tema} · ${width} px`, () => abre({ width, csp: true, caso: 'hospital', vista: 'plan', ajustes: { tema } }, async (p) => {
    await p.addScriptTag({ content: AXE }); const fallos = [];
    const pasa = async (n) => { await p.waitForTimeout(150); for (const x of await p.evaluate(async () => { document.getElementById('toast').hidden = true; return (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'], resultTypes: ['violations'] })).violations.flatMap((v) => v.nodes.map((q) => `${v.id} · ${q.target.join(' ')}`)); })) fallos.push(`${n}: ${x}`); };
    await p.locator('.tk-chk').first().click(); await pasa('plan');
    await p.click('[data-act="plan-tab"][data-v="calendario"]'); await pasa('calendario');
    await p.locator('.ag-d').nth(14).click(); await pasa('día');
    await p.evaluate(() => { const R = window.__ROSETTA__; R.ui.mapaSolo = false; R.go('mapa'); }); await p.click('[data-act="mapa-todo"]'); await pasa('mapa');
    await p.evaluate(() => window.__ROSETTA__.go('inicio')); await suelta(p, '[data-dz="any"]', [['x.pdf', 'x']]); await pasa('zona');
    await p.evaluate(() => { window.__ROSETTA__.ui.lensOff = true; window.__ROSETTA__.go('panel'); }); await pasa('resumen');
    await p.keyboard.press('Control+k'); await pasa('buscador');
    assert.deepEqual(fallos, []);
  }));
}
