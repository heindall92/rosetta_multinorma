/* Regresión de accesibilidad: axe-core (WCAG 2.2 A/AA) en las 12 vistas (y la pestaña «Acerca de»), claro y oscuro, escritorio y móvil.
 * Umbral: cero violaciones. La CSP se omite solo en este test para poder inyectar axe. */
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
const VIEWS = ['inicio', 'ajustes', 'ayuda', 'panel', 'traductor', 'controles', 'normas', 'brechas', 'plan', 'mapa', 'alcance', 'exportar', 'ayuda:acerca'];

let browser;
before(async () => { browser = await chromium.launch({ headless: true, executablePath: process.env.PW_CHROMIUM || undefined }); });
after(async () => { await browser?.close(); });

for (const theme of ['light', 'dark']) for (const width of [1440, 390]) {
  test(`axe sin violaciones · tema ${theme} · ${width} px`, async () => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme, bypassCSP: true, reducedMotion: 'reduce' });
    await ctx.route(/^https?:\/\//, (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(URL_APP); await p.waitForFunction(() => window.__ROSETTA__);
    if (theme === 'dark') await p.evaluate(() => document.querySelector('[data-act="toggle-theme"]').click()); // por defecto es claro
    await p.addScriptTag({ content: AXE });
    const fallos = [];
    for (const v of VIEWS) {
      await p.evaluate((x) => { if (x !== 'inicio' && !window.__ROSETTA__.state) window.__ROSETTA__.openCase('techserv'); const [vw, tab] = x.split(':'); if (tab) window.__ROSETTA__.ui.helpTab = tab; window.__ROSETTA__.go(vw); document.getElementById('toast').hidden = true; }, v);
      await p.waitForTimeout(200);
      const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'], resultTypes: ['violations'] }))
        .violations.flatMap((x) => x.nodes.map((n) => `${x.id} · ${n.target.join(' ')}`)));
      for (const f of r) fallos.push(`${v}: ${f}`);
    }
    await ctx.close();
    assert.deepEqual(fallos, []);
  });
}

/* 2.4.0: Alcance con perfil regulatorio, Part-IS y el editor de mapeo de un marco propio abierto; Resumen con cinco anillos */
for (const theme of ['light', 'dark']) for (const width of [1440, 390]) {
  test(`axe sin violaciones en perfil, Part-IS y marcos propios · tema ${theme} · ${width} px`, async () => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme, bypassCSP: true, reducedMotion: 'reduce' });
    await ctx.route(/^https?:\/\//, (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(URL_APP); await p.waitForFunction(() => window.__ROSETTA__);
    if (theme === 'dark') await p.evaluate(() => document.querySelector('[data-act="toggle-theme"]').click());
    await p.evaluate(() => {
      const R = window.__ROSETTA__; R.openCase('alas'); const s = R.state;
      s.marcos.push({ id: 'mp-acme', nombre: 'Política ACME', descripcion: 'Ejemplo ficticio', tipo: 'propio', importado: '2026-10-08', requisitos: [
        { id: 'A-01', titulo: 'Autenticación multifactor en los accesos remotos', texto: 'Texto de prueba', grupo: '', controles: [{ control: 'ACC-07', w: 1 }] },
        { id: 'A-02', titulo: 'Copias de seguridad cifradas', texto: '', grupo: '', controles: [] }] });
      s.alcance['mp-acme'] = { on: true }; s.alcance.ens.on = true; s.alcance.iso42001.on = true; s.alcance.ria.on = true; s.alcance.cra.on = true; s.exclusiones['mp-acme'] = {};
      R.ui.mpOpen = 'mp-acme'; R.go('alcance');
    });
    await p.addScriptTag({ content: AXE });
    const fallos = [];
    for (const v of ['alcance', 'panel', 'normas']) {
      await p.evaluate((x) => { if (x === 'normas') window.__ROSETTA__.ui.normaFw = 'partis'; window.__ROSETTA__.go(x); }, v);
      await p.waitForTimeout(250);
      const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'], resultTypes: ['violations'] }))
        .violations.flatMap((x) => x.nodes.map((n) => `${x.id} · ${n.target.join(' ')}`)));
      for (const f of r) fallos.push(`${v}: ${f}`);
    }
    await ctx.close();
    assert.deepEqual(fallos, []);
  });
}

/* 2.11.0: evidencia de CTEM-Nexus en Exportar (panel del ecosistema) y en la ficha de un control con contradicción (CO-23) */
const CTEM = readFileSync(join(ROOT, 'tests/fixtures/ctem-a-rosetta.json'), 'utf8');
for (const theme of ['light', 'dark']) for (const width of [1440, 390]) {
  test(`axe sin violaciones con evidencia de CTEM-Nexus · tema ${theme} · ${width} px`, async () => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme, bypassCSP: true, reducedMotion: 'reduce' });
    await ctx.route(/^https?:\/\//, (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(URL_APP); await p.waitForFunction(() => window.__ROSETTA__);
    if (theme === 'dark') await p.evaluate(() => document.querySelector('[data-act="toggle-theme"]').click());
    await p.evaluate((txt) => {
      const R = window.__ROSETTA__; R.openCase('techserv');
      R.state.ctem = { ...JSON.parse(txt), controles: Object.fromEntries(JSON.parse(txt).datos.map((d) => [d.control, d])), generado: '2026-09-16T09:00:00Z', importado: '2026-10-09', resumen: { indice: 90, abiertos: 12 } };
      R.go('exportar');
    }, CTEM);
    await p.addScriptTag({ content: AXE });
    const fallos = [];
    for (const paso of ['exportar', 'ficha']) {
      if (paso === 'ficha') await p.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'insp-uc'; b.dataset.id = 'OPE-04'; b.hidden = true; document.body.append(b); b.click(); b.remove(); });
      await p.waitForTimeout(250);
      const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'], resultTypes: ['violations'] }))
        .violations.flatMap((x) => x.nodes.map((n) => `${x.id} · ${n.target.join(' ')}`)));
      for (const f of r) fallos.push(`${paso}: ${f}`);
    }
    assert.ok(await p.locator('[data-testid="ctem-blk"]').count(), 'la ficha muestra la exposición técnica');
    await ctx.close();
    assert.deepEqual(fallos, []);
  });
}

/* 2.13.0: refuerzos del ENS en la ficha de la medida (casillas, papeles y texto del BOE desplegado) y en Requisitos */
for (const theme of ['light', 'dark']) for (const width of [1440, 390]) {
  test(`axe sin violaciones con los refuerzos del ENS · tema ${theme} · ${width} px`, async () => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme, bypassCSP: true, reducedMotion: 'reduce' });
    await ctx.route(/^https?:\/\//, (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(URL_APP); await p.waitForFunction(() => window.__ROSETTA__);
    if (theme === 'dark') await p.evaluate(() => document.querySelector('[data-act="toggle-theme"]').click());
    await p.evaluate(() => { const R = window.__ROSETTA__; R.openCase('techserv'); R.ui.normaFw = 'ens'; R.go('normas'); });
    await p.addScriptTag({ content: AXE });
    const fallos = [];
    for (const paso of ['requisitos', 'ficha', 'alcance']) {
      if (paso === 'ficha') await p.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'insp-req'; b.dataset.fw = 'ens'; b.dataset.id = 'op.acc.6'; b.hidden = true; document.body.append(b); b.click(); b.remove(); document.querySelectorAll('#insp details').forEach((d) => { d.open = true; }); });
      if (paso === 'alcance') await p.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'insp-close'; b.hidden = true; document.body.append(b); b.click(); b.remove(); window.__ROSETTA__.go('alcance'); });
      await p.waitForTimeout(250);
      const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'], resultTypes: ['violations'] }))
        .violations.flatMap((x) => x.nodes.map((n) => `${x.id} · ${n.target.join(' ')}`)));
      for (const f of r) fallos.push(`${paso}: ${f}`);
      if (paso === 'ficha') assert.equal(await p.locator('#insp .ref-list li').count(), 9);
    }
    await ctx.close();
    assert.deepEqual(fallos, []);
  });
}

/* 2.14.0: rueda con un control enfocado por teclado y panel de acciones en bloque abierto */
for (const theme of ['light', 'dark']) for (const width of [1440, 390]) {
  test(`axe sin violaciones con la rueda enfocada y las acciones en bloque · tema ${theme} · ${width} px`, async () => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme, bypassCSP: true, reducedMotion: 'reduce' });
    await ctx.route(/^https?:\/\//, (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(URL_APP); await p.waitForFunction(() => window.__ROSETTA__);
    if (theme === 'dark') await p.evaluate(() => document.querySelector('[data-act="toggle-theme"]').click());
    await p.evaluate(() => { window.__ROSETTA__.openCase('hospital'); window.__ROSETTA__.go('panel'); }); await p.waitForTimeout(400);
    await p.addScriptTag({ content: AXE });
    const fallos = [];
    for (const paso of ['rueda', 'bloque']) {
      if (paso === 'rueda') { await p.locator('.wheel:not(.hero) .spoke[tabindex="0"]').focus(); await p.keyboard.press('ArrowRight'); }
      if (paso === 'bloque') await p.evaluate(() => { window.__ROSETTA__.ui.bulkOpen = true; window.__ROSETTA__.go('controles'); });
      await p.waitForTimeout(250);
      const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'], resultTypes: ['violations'] }))
        .violations.flatMap((x) => x.nodes.map((n) => `${x.id} · ${n.target.join(' ')}`)));
      for (const f of r) fallos.push(`${paso}: ${f}`);
    }
    assert.equal(await p.locator('.bulk[open] #bulk-estado').count(), 1);
    await ctx.close();
    assert.deepEqual(fallos, []);
  });
}

/* 2.15.0: perfil de cumplimiento del CCN en Alcance (con la condición, el aviso de CO-26 y la guía retirada), en la ficha y en el asistente */
for (const theme of ['light', 'dark']) for (const width of [1440, 390]) {
  test(`axe sin violaciones con un perfil del CCN · tema ${theme} · ${width} px`, async () => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme, bypassCSP: true, reducedMotion: 'reduce' });
    await ctx.route(/^https?:\/\//, (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(URL_APP); await p.waitForFunction(() => window.__ROSETTA__);
    if (theme === 'dark') await p.evaluate(() => document.querySelector('[data-act="toggle-theme"]').click());
    await p.evaluate(() => { window.__ROSETTA__.openCase('techserv'); window.__ROSETTA__.go('alcance'); }); await p.waitForTimeout(250);
    await p.selectOption('#set-pce', '890a');
    await p.addScriptTag({ content: AXE });
    const fallos = [];
    for (const paso of ['alcance', 'ficha', 'asistente']) {
      if (paso === 'ficha') { await p.selectOption('#set-cat', 'BÁSICA'); for (const d of ['D', 'I', 'C', 'A', 'T']) await p.selectOption(`#set-dim-${d}`, 'BAJO'); }
      if (paso === 'ficha') await p.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'insp-req'; b.dataset.fw = 'ens'; b.dataset.id = 'op.pl.1'; b.hidden = true; document.body.append(b); b.click(); b.remove(); });
      if (paso === 'asistente') await p.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'insp-close'; b.hidden = true; document.body.append(b); b.click(); b.remove(); const R = window.__ROSETTA__; R.go('nuevo'); R.ui.wizard.step = 2; R.ui.wizard.alcance.ens.perfil = '881a'; R.go('nuevo'); });
      await p.waitForTimeout(250);
      const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'], resultTypes: ['violations'] }))
        .violations.flatMap((x) => x.nodes.map((n) => `${x.id} · ${n.target.join(' ')}`)));
      for (const f of r) fallos.push(`${paso}: ${f}`);
      if (paso === 'alcance') { assert.equal(await p.locator('.perfil-ccn .callout.warn').count(), 1); assert.equal(await p.locator('#set-pce-nis2').count(), 1); }
      if (paso === 'ficha') assert.match(await p.locator('#insp').innerText(), /Criterio de la CCN-STIC 890A/);
      if (paso === 'asistente') assert.equal(await p.locator('#wz-pce-evidencia').count(), 1);
    }
    await ctx.close();
    assert.deepEqual(fallos, []);
  });
}
