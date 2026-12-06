import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { Matrix4, Vector3 } from '../dist/vendor/three.module.min.js';
import { evidenceNames, parts, progressNames, sources, stockListings, taiwanMilestones } from '../dist/data.js';
import { estimateFabric } from '../dist/optical-guide.js';

const threeUrl = new URL('../dist/vendor/three.module.min.js', import.meta.url).href;
const rendererUrl = 'data:text/javascript,' + encodeURIComponent(`
  export * from ${JSON.stringify(threeUrl)};
  export const fixture = {};
  export class WebGLRenderer {
    constructor() { this.domElement = fixture.canvas; fixture.renderer = this; }
    setPixelRatio() {}
    setSize() {}
    setAnimationLoop(frame) { this.frame = frame; }
    render(scene, camera) {
      this.scene = scene;
      this.camera = camera;
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
    }
  }
`);
// Keep the real Three.js geometry, raycaster and OrbitControls in the test.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === 'three' ? rendererUrl : specifier, context);
  },
});
const { fixture } = await import(rendererUrl);
const { createModel } = await import('../dist/model.js');
hooks.deregister();

function modelFixture(width, height) {
  const ink = { fillText() {}, fillRect() {}, createRadialGradient: () => ({ addColorStop() {} }) };
  const document = Object.assign(new EventTarget(), { createElement: () => ({ getContext: () => ink }) });
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument: document, style: {}, clientHeight: height,
    getRootNode: () => document,
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
    setPointerCapture() {}, releasePointerCapture() {},
  });
  Object.assign(globalThis, {
    document, window: { devicePixelRatio: 1 }, matchMedia: () => ({ matches: false }),
    ResizeObserver: class { observe() {} },
  });
  fixture.canvas = canvas;
  const picks = [];
  const model = createModel({ append() {}, clientWidth: width, clientHeight: height }, {
    select: id => picks.push(id), project() {}, available() {},
  });
  const renderer = fixture.renderer;
  renderer.frame();

  function fire(target, type, x, y) {
    target.dispatchEvent(Object.assign(new Event(type), {
      button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y,
    }));
  }

  function gesture(x, y, endX = x, endY = y) {
    picks.length = 0;
    fire(canvas, 'pointerdown', x, y);
    fire(canvas, 'pointermove', endX, endY);
    fire(document, 'pointermove', endX, endY);
    fire(canvas, 'pointerup', endX, endY);
    fire(document, 'pointerup', endX, endY);
    return picks;
  }

  return { gesture, model, renderer };
}

test('visible PIC and EIC win over decorative traces at the reported coordinates', () => {
  const desktop = modelFixture(808, 415);
  assert.deepEqual(desktop.gesture(165, 215), ['asic']);
  assert.deepEqual(desktop.gesture(433, 120), ['fau']);
  const lab = modelFixture(810, 410);
  assert.deepEqual(lab.gesture(405, 182), ['eic']);
  assert.deepEqual(lab.gesture(210, 130), []);
  const narrow = modelFixture(362, 355);
  assert.deepEqual(narrow.gesture(75, 190), ['asic']);
  // These two PIC points cross the substrate traces at 25% spread.
  for (const { model, renderer } of [desktop, narrow]) {
    model.spread(25);
    for (let frame = 0; frame < 50; frame++) renderer.frame();
  }
  assert.deepEqual(desktop.gesture(430, 280), ['pic']);
  assert.deepEqual(narrow.gesture(155, 210), ['pic']);
  assert.deepEqual(narrow.gesture(155, 210, 190, 230), []);
});

test('reset cancels a drag still settling and restores the initial zoom', () => {
  const { model, renderer, gesture } = modelFixture(808, 415);
  const initial = renderer.camera.position.clone();
  model.view('in');
  gesture(270, 240, 330, 252);
  renderer.frame();
  assert.ok(renderer.camera.position.distanceTo(initial) > .1);
  assert.ok(renderer.camera.zoom > 1);
  model.view('reset');
  for (let frame = 0; frame < 75; frame++) renderer.frame();
  assert.ok(renderer.camera.position.distanceTo(initial) < 1e-7);
  assert.equal(renderer.camera.zoom, 1);
});

function hasChannelAt(group, position) {
  const instances = group.children.find(child => child.visible).children.find(child => child.isInstancedMesh);
  const transform = new Matrix4();
  const center = new Vector3();
  for (let index = 0; index < instances.count; index++) {
    instances.getMatrixAt(index, transform);
    instances.localToWorld(center.setFromMatrixPosition(transform));
    if (center.distanceTo(position) < 1e-6) return true;
  }
  return false;
}

test('the lit path follows real coupler and dFAU channels when switching either way', () => {
  const { model, renderer } = modelFixture(808, 415);
  model.light(true);
  const scene = renderer.scene;
  const coupler = scene.children.find(child => child.userData.part === 'coupler');
  const fau = scene.children.find(child => child.userData.part === 'fau');
  const rays = scene.children.find(child => child.isGroup && !child.userData.part);
  for (const [variant, expectedRows] of [['linear', 1], ['matrix', 4], ['linear', 1]]) {
    model.variant(variant);
    renderer.frame();
    const beams = rays.children.slice(0, 4).map(child => child.geometry.parameters.path.points);
    assert.equal(beams.length, 4);
    assert.equal(new Set(beams.map(points => points[0].z)).size, expectedRows);
    for (const points of beams) {
      assert.ok(hasChannelAt(coupler, points[0]));
      assert.ok(hasChannelAt(fau, points.at(-1)));
    }
  }
});

test('supplier relationships and variant data stay explicit', () => {
  const byId = new Map(parts.map(part => [part.id, part]));
  const fau = byId.get('fau').vendors;
  assert.equal(fau.find(row => row.company === 'SUNA').relation, '側邊耦合對照');
  assert.equal(fau.find(row => row.company === 'SUNA').variant, 'linear');
  assert.equal(fau.find(row => row.company === 'AGC').variant, 'matrix');
  assert.match(fau.find(row => row.company === '住友電工').role, /2 × 12/);
  assert.ok(byId.get('substrate').vendors.every(row => !row.company.includes('SPIL')));
  assert.equal(byId.get('eic').vendors.find(row => row.company.includes('SPIL')).relation, '相關封裝服務');
  for (const row of parts.flatMap(part => part.vendors)) {
    assert.ok(evidenceNames[row.evidence] && sources[row.source]);
    assert.ok(!row.variant || row.variant === 'linear' || row.variant === 'matrix');
  }
});

test('Taiwan supplier roles use the supported part and evidence type', () => {
  const taiwan = parts.flatMap(part => part.vendors
    .filter(row => row.region === '台灣')
    .map(row => ({ ...row, part: part.id })));
  const roles = taiwan.map(({ company, part, evidence, source }) => [company, part, evidence, source]);
  for (const expected of [
    ['上詮 FOCI', 'fau', 'collaboration', 'fociHimax'],
    ['波若威 Browave', 'fau', 'capability', 'browaveFau'],
    ['波若威 Browave', 'fiber', 'collaboration', 'partners'],
    ['日月光 ASE', 'fau', 'collaboration', 'lightmatter'],
    ['光聖 EZconn', 'fiber', 'capability', 'ezconnMpo'],
    ['光聖 EZconn', 'els', 'collaboration', 'ezconnIet'],
    ['華星光 LuxNet', 'els', 'capability', 'luxnet'],
    ['聯亞 LandMark', 'els', 'capability', 'landmark'],
  ]) {
    assert.deepEqual(roles.find(([company, part]) => company === expected[0] && part === expected[1]), expected);
  }
  assert.deepEqual(taiwan.filter(row => row.evidence === 'supply').map(row => row.company).sort(), ['台積電 TSMC', '矽品 SPIL']);
  for (const [company, relation] of [
    ['日月光 ASE', '相關光引擎封裝'],
    ['光聖 EZconn', '面板與配線端產品'],
    ['華星光 LuxNet', '發射光次模組'],
    ['聯亞 LandMark', '上游磊晶材料'],
  ]) {
    assert.ok(taiwan.some(row => row.company === company && row.relation === relation));
  }
});

test('every Taiwan role has a stock label and dated progress with a source', () => {
  const rows = parts.flatMap(part => part.vendors.map(vendor => ({ ...vendor, part: part.id })));
  for (const { company, region, progress } of rows) {
    if (region !== '台灣') {
      assert.equal(progress, undefined);
      continue;
    }
    assert.match(stockListings[company], /\b\d{4}\b/);
    assert.ok(progressNames[progress.stage] && sources[progress.source]);
    assert.match(progress.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(new Date(progress.date).toISOString().slice(0, 10), progress.date);
    assert.ok(progress.note);
  }
  assert.equal(stockListings['日月光 ASE'], '投控 3711 · 原 2311');
  assert.equal(stockListings['矽品 SPIL'], '投控 3711 · 原 2325');
  const ezconn = rows.filter(row => row.company === '光聖 EZconn');
  assert.equal(ezconn.find(row => row.part === 'fiber').progress.stage, 'undisclosed');
  assert.equal(ezconn.find(row => row.part === 'els').progress.stage, 'development');
  assert.equal(rows.find(row => row.company === '矽品 SPIL').progress.label, '已小量生產');
});

test('the integrated guide retains topology bounds and endpoint calculations', () => {
  assert.deepEqual(estimateFabric(9216, 144, 8, 'cpo'), {
    layers: 2, links: 18432, fibers: 147456, pluggableEnds: 9216, engineEnds: 27648,
  });
  assert.deepEqual(estimateFabric(65537, 64, 8, 'cpo'), { capacity: 65536 });
  assert.equal(estimateFabric(0, 144, 8, 'cpo'), null);
});

test('the Taiwan timeline stays chronological and links to the matching supplier and part', () => {
  const dates = taiwanMilestones.map(event => event.date);
  assert.deepEqual(dates, [...dates].sort());
  assert.equal(dates[0], '2023');
  assert.equal(taiwanMilestones[0].source, 'luxnet');
  assert.deepEqual(new Set(taiwanMilestones.map(event => event.company)), new Set(Object.keys(stockListings)));
  for (const event of taiwanMilestones) {
    const vendor = parts.find(part => part.id === event.partId)?.vendors
      .find(row => row.company === event.company && row.variant === event.variant);
    assert.equal(vendor?.region, '台灣');
    assert.ok(event.title && event.note && sources[event.source]);
    assert.ok(progressNames[event.stage] && event.stage !== 'undisclosed');
    assert.match(event.date, /^\d{4}(?:-\d{2}-\d{2})?$/);
  }
  assert.deepEqual(taiwanMilestones.filter(event => event.company === '台積電 TSMC' && event.partId === 'eic')
    .map(event => event.stage), ['development', 'production']);
  assert.deepEqual(taiwanMilestones.filter(event => event.company === '上詮 FOCI' && event.partId === 'fau')
    .map(event => event.stage), ['development', 'validation']);
});
