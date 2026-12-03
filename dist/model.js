import * as T from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';

const vector = (x, y, z) => new T.Vector3(x, y, z);
const geometry = new Map();

function bevel(width, height, depth, edge) {
  const key = [width, height, depth, edge].join(',');
  if (!geometry.has(key)) {
    const x = width / 2 - edge;
    const z = depth / 2 - edge;
    const outline = new T.Shape().moveTo(-x, -z).lineTo(x, -z).lineTo(x, z).lineTo(-x, z).closePath();
    const mesh = new T.ExtrudeGeometry(outline, { depth: height - 2 * edge, bevelThickness: edge, bevelSize: edge, bevelSegments: 2, steps: 1 });
    mesh.translate(0, 0, -(height - 2 * edge) / 2);
    mesh.rotateX(-Math.PI / 2);
    geometry.set(key, mesh);
  }
  return geometry.get(key);
}

function material(color, metalness = .24, roughness = .44) {
  return new T.MeshStandardMaterial({ color, metalness, roughness });
}

function block(group, dimensions, position, finish, edge = 0) {
  const shape = edge ? bevel(...dimensions, edge) : new T.BoxGeometry(...dimensions);
  const mesh = new T.Mesh(shape, finish);
  mesh.position.set(...position);
  group.add(mesh);
  return mesh;
}

function line(points, color, opacity = 1) {
  const data = new T.BufferGeometry().setFromPoints(points);
  return new T.Line(data, new T.LineBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false }));
}

function repeated(group, shape, finish, positions) {
  const batch = new T.InstancedMesh(shape, finish, positions.length);
  const transform = new T.Matrix4();
  positions.forEach(([x, y, z], index) => batch.setMatrixAt(index, transform.makeTranslation(x, y, z)));
  group.add(batch);
  return batch;
}

function gridPositions(columns, rows, width, depth, y, centerZ = 0) {
  return Array.from({ length: columns * rows }, (_, index) => [
    (index % columns / (columns - 1) - .5) * width,
    y,
    centerZ + (Math.floor(index / columns) / Math.max(1, rows - 1) - (rows === 1 ? 0 : .5)) * depth,
  ]);
}

function plateMark(group, label, width, depth, x, y, z, color = '#ccfff5') {
  const stamp = document.createElement('canvas');
  stamp.width = 512;
  stamp.height = 144;
  const ink = stamp.getContext('2d');
  ink.fillStyle = color;
  ink.font = '600 64px monospace';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.fillText(label, 256, 72);
  const texture = new T.CanvasTexture(stamp);
  texture.colorSpace = T.SRGBColorSpace;
  const mark = new T.Mesh(new T.PlaneGeometry(width, depth), new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity: .82 }));
  mark.userData.decoration = true;
  mark.rotation.x = -Math.PI / 2;
  mark.position.set(x, y, z);
  group.add(mark);
}

function wire(group, points, radius, finish) {
  const curve = new T.CatmullRomCurve3(points);
  const strand = new T.Mesh(new T.TubeGeometry(curve, 40, radius, 6, false), finish);
  group.add(strand);
  return strand;
}

export function createModel(host, setters) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  host.append(renderer.domElement);

  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-8, 8, 4.5, -4.5, .1, 90);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  controls.enablePan = false;
  controls.enableZoom = true;
  controls.minPolarAngle = .26;
  controls.maxPolarAngle = Math.PI / 2 - .07;
  controls.minZoom = .67;
  controls.maxZoom = 3.1;
  controls.rotateSpeed = .72;
  const target = vector(.4, 1.34, -.12);
  const view = vector(8.65, 7.3, 13.2);
  controls.target.copy(target);
  camera.position.copy(view);
  controls.update();
  controls.saveState();

  scene.add(new T.HemisphereLight(0xe2f7ff, 0x31425c, 2.05));
  const key = new T.DirectionalLight(0xccedff, 3.0);
  key.position.set(-3, 9, 7);
  scene.add(key);
  const rim = new T.DirectionalLight(0x60f9d9, 2.1);
  rim.position.set(4, 5, -8);
  scene.add(rim);
  const fill = new T.DirectionalLight(0x778aff, .95);
  fill.position.set(3, 2, 6);
  scene.add(fill);

  const gridGeometry = new T.BufferGeometry();
  const gridVertices = [];
  const gridColors = [];
  const gridTint = new T.Color(0x416176);
  for (let slot = -21; slot <= 21; slot++) {
    for (let step = -21; step < 21; step++) {
      for (const [x, z] of [[slot, step], [slot, step + 1], [step, slot], [step + 1, slot]]) {
        const fade = Math.max(0, 1 - Math.hypot(x / 24, z / 20)) ** 1.5;
        gridVertices.push(x * .65, -.62, z * .65);
        gridColors.push(gridTint.r * fade, gridTint.g * fade, gridTint.b * fade);
      }
    }
  }
  gridGeometry.setAttribute('position', new T.Float32BufferAttribute(gridVertices, 3));
  gridGeometry.setAttribute('color', new T.Float32BufferAttribute(gridColors, 3));
  scene.add(new T.LineSegments(gridGeometry, new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .64, blending: T.AdditiveBlending })));

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const shadowInk = shadowCanvas.getContext('2d');
  const shadowGradient = shadowInk.createRadialGradient(64, 64, 9, 64, 64, 60);
  shadowGradient.addColorStop(0, '#000d');
  shadowGradient.addColorStop(.45, '#0009');
  shadowGradient.addColorStop(1, '#0000');
  shadowInk.fillStyle = shadowGradient;
  shadowInk.fillRect(0, 0, 128, 128);
  const shadow = new T.Mesh(new T.PlaneGeometry(13, 9), new T.MeshBasicMaterial({ map: new T.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(.2, -.608, .28);
  scene.add(shadow);

  const pieces = new Map();
  function part(id, base, separation, anchor) {
    const root = new T.Group();
    root.position.set(...base);
    root.userData.part = id;
    scene.add(root);
    pieces.set(id, { root, base: base[1], separation, anchor: vector(...anchor), highlights: [] });
    return root;
  }

  const copper = material(0xbe8a4a, .66);
  const socketMetal = material(0x9aafbb, .59, .28);
  const midnight = material(0x161e30, .33);
  const clear = new T.MeshPhysicalMaterial({ color: 0x99fff3, metalness: .12, roughness: .20, transparent: true, opacity: .34, depthWrite: false, clearcoat: .8 });

  const board = part('substrate', [-.75, -.24, .34], 0, [-3.65, .03, 2.26]);
  block(board, [9.55, .24, 5.2], [0, -.07, 0], material(0x112d2c, .34), .07);
  block(board, [9.48, .055, 5.12], [0, .067, 0], copper, .018);
  block(board, [9.42, .13, 5.05], [0, .133, 0], material(0x27645b, .33), .032);
  block(board, [9.18, .036, 4.83], [0, .205, 0], material(0x173e3b), .011);
  const pads = [
    ...gridPositions(35, 1, 8.55, 0, .229, -2.23),
    ...gridPositions(35, 1, 8.55, 0, .229, 2.23),
    ...gridPositions(2, 19, 8.9, 4.0, .229),
  ];
  repeated(board, new T.BoxGeometry(.10, .018, .068), copper, pads);
  const balls = gridPositions(33, 18, 8.9, 4.69, -.24);
  repeated(board, new T.SphereGeometry(.055, 6, 4), copper, balls.filter(([x, , z]) => Math.abs(x) > 3 || Math.abs(z) > 1.45));
  for (let i = 0; i < 25; i++) {
    const z = -.94 + i * .079;
    board.add(line([vector(-.93, .234, z), vector(.42 + i * .031, .234, z), vector(.84 + i * .031, .234, z * .84 - .31), vector(3.07, .234, z * .84 - .31)], i % 4 === 0 ? 0x75d8b8 : 0xb9915c, .58));
  }
  for (let i = 0; i < 11; i++) {
    const x = -3.94 + i * .72;
    board.add(line([vector(x, .233, 2.17), vector(x, .233, 1.96), vector(x + .24, .233, 1.71), vector(x + .24, .233, 1.58)], 0x7ab9a3, .55));
  }
  repeated(board, new T.BoxGeometry(.23, .092, .11), socketMetal, gridPositions(22, 2, 8.0, 3.68, .262));
  plateMark(board, 'CPO PACKAGE', 2.6, .60, -.31, .235, 1.97, '#aae7d5');

  const asic = part('asic', [-2.91, .24, .35], .22, [-.76, .5, .19]);
  block(asic, [3.92, .18, 3.42], [0, -.02, 0], copper, .043);
  block(asic, [3.68, .19, 3.2], [0, .13, 0], midnight, .065);
  block(asic, [3.43, .25, 2.94], [0, .267, 0], material(0x40618b, .46, .32), .074);
  block(asic, [3.10, .037, 2.62], [0, .402, 0], material(0x243b5d, .36, .35), .017);
  block(asic, [2.62, .016, 2.15], [0, .427, 0], material(0x354e73, .44), .005);
  repeated(asic, new T.BoxGeometry(.033, .011, .072), copper, gridPositions(32, 2, 3.15, 2.68, .421));
  for (let i = 0; i < 7; i++) {
    const x = -1.23 + i * .41;
    asic.add(line([vector(x, .441, -.97), vector(x, .441, .97)], 0x92badb, .19));
  }
  for (let i = 0; i < 6; i++) {
    const z = -.90 + i * .36;
    asic.add(line([vector(-1.26, .441, z), vector(1.26, .441, z)], 0x92badb, .19));
  }
  plateMark(asic, 'SWITCH ASIC', 2.72, .79, 0, .455, .05, '#e8f6ff');

  const engineX = 1.83;
  const pic = part('pic', [engineX, .145, .27], .9, [1.36, .19, .16]);
  block(pic, [3.20, .12, 3.02], [0, .04, 0], copper, .026);
  block(pic, [3.05, .23, 2.88], [0, .19, 0], material(0x5d4290, .31), .057);
  block(pic, [2.88, .032, 2.72], [0, .308, 0], material(0x7956a9, .36), .01);
  repeated(pic, new T.BoxGeometry(.06, .016, .10), copper, gridPositions(29, 2, 2.7, 2.43, .32));
  for (let i = 0; i < 16; i++) {
    const x = -1.29 + i * .17;
    pic.add(line([vector(x, .331, .59), vector(x * .95, .331, .24), vector(x * .80, .331, .02), vector(x * .76, .331, -.69)], 0xf6afe3, .49));
  }
  plateMark(pic, 'PIC', 1.2, .34, -.82, .335, 1.03);

  const eic = part('eic', [engineX, .48, -.30], 1.67, [-1.16, .24, -.30]);
  block(eic, [2.60, .11, 1.27], [0, .02, 0], copper, .027);
  block(eic, [2.48, .27, 1.18], [0, .19, 0], material(0x285fa0, .38), .057);
  for (const x of [-.68, .68]) block(eic, [1.08, .034, .86], [x, .335, 0], material(0x547da5), .012);
  repeated(eic, new T.BoxGeometry(.047, .018, .074), copper, gridPositions(22, 2, 2.31, 1.0, .336));
  plateMark(eic, 'EIC', 1.25, .33, 0, .358, 0);

  const coupler = part('coupler', [engineX, .49, .91], .9, [1.05, .035, 0]);
  const linearCoupler = new T.Group();
  const matrixCoupler = new T.Group();
  coupler.add(linearCoupler, matrixCoupler);
  const couplerChannels = {
    linear: gridPositions(40, 1, 2.45, 0, .041),
    matrix: gridPositions(10, 4, 2.04, .45, .041),
  };
  const laserMint = new T.MeshStandardMaterial({ color: 0x63d1be, emissive: 0x168c70, emissiveIntensity: .44, metalness: .27 });
  block(linearCoupler, [2.65, .061, .30], [0, 0, 0], midnight, .015);
  repeated(linearCoupler, new T.BoxGeometry(.033, .025, .155), laserMint, couplerChannels.linear);
  block(matrixCoupler, [2.45, .061, .65], [0, 0, 0], midnight, .015);
  repeated(matrixCoupler, new T.BoxGeometry(.064, .024, .063), laserMint, couplerChannels.matrix);

  const receiver = part('rcp', [engineX, .60, .91], 2.58, [-1.43, .19, .27]);
  const frameMaterial = material(0x4e848f, .59, .31);
  for (const z of [-.48, .48]) block(receiver, [3.36, .23, .19], [0, .10, z], frameMaterial, .05);
  for (const x of [-1.55, 1.55]) {
    block(receiver, [.27, .23, 1.11], [x, .10, 0], socketMetal, .049);
    block(receiver, [.11, .14, .34], [x, .27, 0], midnight, .033);
  }
  for (const x of [-1.55, 1.55]) {
    block(receiver, [.18, .11, .43], [x, .365, 0], material(0x7cbdc1, .4), .04);
  }

  const fau = part('fau', [engineX, .94, .91], 3.66, [1.21, .23, .14]);
  const linearFau = new T.Group();
  const matrixFau = new T.Group();
  fau.add(linearFau, matrixFau);
  const jade = material(0x32938a, .54, .29);
  const lightMetal = material(0x7acac0, .45, .27);
  const glassLids = [];
  for (const [version, depth] of [[linearFau, .78], [matrixFau, 1.02]]) {
    block(version, [2.91, .17, depth], [0, .02, 0], jade, .043);
    block(version, [2.77, .045, depth - .12], [0, .111, 0], material(0x214957, .34), .015);
    for (const x of [-1.33, 1.33]) block(version, [.17, .24, depth + .03], [x, .137, 0], lightMetal, .04);
    glassLids.push(block(version, [2.45, .10, depth - .08], [0, .238, 0], clear.clone(), .028));
  }
  const fauChannels = {
    linear: gridPositions(40, 1, 2.38, 0, .143),
    matrix: gridPositions(10, 4, 2.22, .64, .15),
  };
  repeated(linearFau, new T.BoxGeometry(.034, .027, .62), lightMetal, fauChannels.linear);
  repeated(matrixFau, new T.SphereGeometry(.049, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), laserMint, fauChannels.matrix);
  const mirror = block(matrixFau, [2.41, .055, .19], [0, .162, -.32], socketMetal, .016);
  mirror.rotation.x = Math.PI / 4;

  const fiber = part('fiber', [0, 0, 0], 0, [4.72, 2.06, -1.30]);
  const els = part('els', [5.35, .36, -1.95], .10, [.78, .22, -.12]);
  block(els, [2.20, .43, .82], [0, 0, 0], material(0x758695, .64), .086);
  block(els, [1.60, .067, .70], [-.14, .235, 0], material(0x8e663e, .55), .025);
  block(els, [.28, .37, .77], [.96, .04, 0], material(0xce8b4c, .42), .046);
  for (const z of [-.29, .29]) block(els, [.45, .08, .11], [1.22, .04, z], copper, .028);
  block(els, [.22, .15, .66], [1.41, .031, 0], copper, .035);
  plateMark(els, 'ELSFP', 1.37, .42, -.14, .273, 0, '#ffede0');

  const ribbonMeshes = [];
  const bundles = [
    { tail: [5.24, 1.72, -.54], color: 0x4ddcc5, name: 'Tx', count: 5 },
    { tail: [5.77, 1.57, .29], color: 0x5c9fee, name: 'Rx', count: 5 },
    { tail: [4.27, .54, -1.96], color: 0xe9a465, name: 'CW', count: 3 },
  ];
  for (const { tail, color, name } of bundles) {
    block(fiber, [.37, .20, .30], tail, material(color, .48), .038);
    plateMark(fiber, name, .32, .19, tail[0], tail[1] + .105, tail[2]);
  }
  const lightPaths = new T.Group();
  scene.add(lightPaths);
  const guideGeometry = new T.BufferGeometry();
  const guides = new T.LineSegments(guideGeometry, new T.LineDashedMaterial({ color: 0x7cf7d9, dashSize: .08, gapSize: .08, transparent: true, opacity: .39, depthWrite: false }));
  scene.add(guides);

  function rebuildCables() {
    for (const mesh of ribbonMeshes.splice(0)) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.removeFromParent();
    }
    for (const { tail, color, count } of bundles) {
      for (let index = 0; index < count; index++) {
        const offset = (index - (count - 1) / 2) * .041;
        const finish = material(color, .26, .52);
        finish.emissive.setHex(color);
        finish.emissiveIntensity = lightOn ? .57 : .13;
        ribbonMeshes.push(wire(fiber, [
          vector(engineX + .77 + offset, fau.position.y + .139, .45),
          vector(3.14 + offset, fau.position.y + .27, .18),
          vector(4.35, (fau.position.y + tail[1]) / 2 + .18, -.40 + offset),
          vector(tail[0] - .39, tail[1] + .11, tail[2] + offset),
          vector(tail[0], tail[1], tail[2] + offset),
        ], .024, finish));
      }
    }
  }

  const highlightColor = new T.Color();
  for (const piece of pieces.values()) {
    piece.root.traverse(mesh => {
      if (mesh.isMesh && mesh.material.isMeshStandardMaterial) {
        mesh.material = mesh.material.clone();
        piece.highlights.push({ finish: mesh.material, base: mesh.material.emissive.clone(), intensity: mesh.material.emissiveIntensity });
      }
    });
  }

  let spread = .76;
  let goal = spread;
  let variant = 'linear';
  let lightOn = false;
  let needsFrame = true;
  let width = 1;
  let height = 1;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const tracedChannels = { linear: [2, 9, 30, 37], matrix: [1, 13, 26, 38] };
  const traceColors = [0xf2b36b, 0x51b6ff, 0x65efd1, 0x65efd1];

  function updateGeometry() {
    for (const piece of pieces.values()) piece.root.position.y = piece.base + piece.separation * spread;
    rebuildCables();
    updateLightPaths();
  }

  function updateLightPaths() {
    for (const mesh of [...lightPaths.children]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.removeFromParent();
    }
    const routes = [];
    tracedChannels[variant].forEach((channel, index) => {
      const from = vector(...couplerChannels[variant][channel]).add(coupler.position);
      const to = vector(...fauChannels[variant][channel]).add(fau.position);
      routes.push(from, to);
      if (lightOn) {
        const color = traceColors[index];
        wire(lightPaths, [from, from.clone().lerp(to, .5), to], .023, new T.MeshBasicMaterial({ color, transparent: true, opacity: .9, depthWrite: false }));
      }
    });
    if (lightOn) {
      wire(lightPaths, [
        routes[0],
        vector(engineX - .82, pic.position.y + .347, .55),
        vector(engineX - .40, pic.position.y + .347, .12),
        vector(engineX + .65, pic.position.y + .347, -.06),
      ], .027, new T.MeshBasicMaterial({ color: 0xf7bd77 }));
    }
    guideGeometry.setFromPoints(routes);
    guideGeometry.computeBoundingSphere();
    guides.computeLineDistances();
    guides.visible = spread > .16;
  }

  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  let down = null;
  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', event => {
    down = event.isPrimary && event.button === 0 ? [event.clientX, event.clientY] : null;
  });
  canvas.addEventListener('pointermove', event => {
    if (down && Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 5) down = null;
  });
  canvas.addEventListener('pointercancel', () => { down = null; });
  canvas.addEventListener('pointerup', event => {
    const start = down;
    down = null;
    if (!start || Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 5) return;
    const box = canvas.getBoundingClientRect();
    pointer.set((event.clientX - box.left) / box.width * 2 - 1, 1 - (event.clientY - box.top) / box.height * 2);
    ray.setFromCamera(pointer, camera);
    for (const { object } of ray.intersectObjects([...pieces.values()].map(piece => piece.root), true)) {
      if (!object.isMesh || object.userData.decoration || (object.material.transparent && object.material.opacity < .20)) continue;
      let root = object;
      while (root?.visible && !root.userData.part) root = root.parent;
      if (root?.visible && root.userData.part) {
        setters.select(root.userData.part);
        return;
      }
    }
  });

  function resize() {
    width = host.clientWidth || 1;
    height = host.clientHeight || 1;
    const aspect = width / height;
    const frameHeight = Math.max(4.08, 6.42 / aspect);
    camera.left = -frameHeight * aspect;
    camera.right = frameHeight * aspect;
    camera.top = frameHeight;
    camera.bottom = -frameHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    needsFrame = true;
  }

  function project() {
    const point = vector(0, 0, 0);
    const projected = new Map();
    for (const [id, { root, anchor }] of pieces) {
      point.copy(anchor).add(root.position).project(camera);
      projected.set(id, [(point.x + 1) * width / 2, (1 - point.y) * height / 2]);
    }
    setters.project(projected, width, height);
  }

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    setters.available(false);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    setters.available(true);
    needsFrame = true;
  });

  controls.addEventListener('change', () => { needsFrame = true; });
  new ResizeObserver(resize).observe(host);
  resize();
  matrixCoupler.visible = matrixFau.visible = false;
  updateGeometry();
  renderer.setAnimationLoop(() => {
    controls.update();
    if (Math.abs(goal - spread) > .001) {
      spread = reducedMotion.matches ? goal : spread + (goal - spread) * .22;
      if (Math.abs(goal - spread) <= .001) spread = goal;
      updateGeometry();
      needsFrame = true;
    }
    if (needsFrame) {
      renderer.render(scene, camera);
      project();
      needsFrame = false;
    }
  });

  return {
    select(id, color) {
      highlightColor.set(color);
      for (const [key, piece] of pieces) {
        for (const { finish, base, intensity } of piece.highlights) {
          finish.emissive.copy(base);
          finish.emissiveIntensity = intensity;
          if (id === key) {
            finish.emissive.lerp(highlightColor, .65);
            finish.emissiveIntensity = .3;
          }
        }
      }
      needsFrame = true;
    },
    variant(next) {
      if (variant === next) return;
      variant = next;
      matrixCoupler.visible = matrixFau.visible = variant === 'matrix';
      linearCoupler.visible = linearFau.visible = variant === 'linear';
      updateLightPaths();
      needsFrame = true;
    },
    spread(next) { goal = next / 100; },
    xray(enabled) {
      for (const lid of glassLids) lid.material.opacity = enabled ? .08 : .34;
      for (const mesh of [...receiver.children, ...[linearFau, matrixFau].flatMap(group => group.children.slice(2, 4))]) {
        mesh.material.transparent = enabled;
        mesh.material.opacity = enabled ? .16 : 1;
        mesh.material.depthWrite = !enabled;
        mesh.material.needsUpdate = true;
      }
      needsFrame = true;
    },
    light(enabled) { lightOn = enabled; updateGeometry(); needsFrame = true; },
    view(action) {
      if (action === 'reset') {
        const damping = controls.enableDamping;
        // Clear the pending rotation before restoring the saved view.
        controls.enableDamping = false;
        controls.update();
        controls.reset();
        controls.enableDamping = damping;
      } else {
        camera.zoom = T.MathUtils.clamp(camera.zoom * (action === 'in' ? 1.22 : 1 / 1.22), controls.minZoom, controls.maxZoom);
        camera.updateProjectionMatrix();
        controls.update();
      }
      needsFrame = true;
    },
    rotate(horizontal, vertical) {
      const polar = new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      polar.theta += horizontal * .16;
      polar.phi = T.MathUtils.clamp(polar.phi + vertical * .12, controls.minPolarAngle, controls.maxPolarAngle);
      camera.position.setFromSpherical(polar).add(controls.target);
      controls.update();
      needsFrame = true;
    }
  };
}
