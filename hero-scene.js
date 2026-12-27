/* ============================================================
   Melora — hero scene
   A WebGL turntable: a spinning vinyl record with the Melora
   label, a tonearm, and a brand-gradient equalizer strip.
   Falls back to the `.no-webgl` CSS vinyl if WebGL or the
   Three.js module is unavailable.
   ============================================================ */

const BRAND_RAMP = /* glsl */ `
vec3 brand(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c0 = vec3(1.00, 0.34, 0.66);
  vec3 c1 = vec3(0.69, 0.42, 1.00);
  vec3 c2 = vec3(0.28, 0.55, 1.00);
  vec3 c3 = vec3(0.13, 0.83, 0.93);
  vec3 c = mix(c0, c1, smoothstep(0.00, 0.36, t));
  c = mix(c, c2, smoothstep(0.34, 0.68, t));
  c = mix(c, c3, smoothstep(0.66, 1.00, t));
  return c;
}
`;

const DISC_VERTEX = /* glsl */ `
varying vec2 vPos;

void main() {
  vPos = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const DISC_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uSpin;
uniform float uRadius;
varying vec2 vPos;

${BRAND_RAMP}

void main() {
  vec2 p = vPos / uRadius;
  float r = length(p);
  float ang = atan(p.y, p.x);
  float shown = ang + uSpin;

  vec3 col = vec3(0.022, 0.017, 0.036);

  // Concentric grooves with a soft anti-aliased falloff.
  float grooveZone = smoothstep(0.392, 0.428, r) * (1.0 - smoothstep(0.958, 0.974, r));
  float phase = r * 760.0;
  float aa = fwidth(phase);
  float grooves = 0.5 + 0.5 * sin(phase);
  grooves = mix(grooves, 0.5, clamp(aa * 1.25, 0.0, 0.85));
  col += vec3(0.10, 0.085, 0.15) * (grooves - 0.5) * grooveZone;

  // Subtle track bands.
  float trackBands = 0.5 + 0.5 * sin(r * 54.0 + 0.8);
  col += vec3(0.04, 0.032, 0.065) * trackBands * grooveZone;

  // Iridescent sheen beams that stay fixed to the deck, with a slow drift.
  float dir = shown + sin(uTime * 0.32) * 0.09;
  float wide1 = pow(max(0.0, cos(dir - 2.38)), 5.0);
  float wide2 = pow(max(0.0, cos(dir + 0.76)), 7.0);
  float hot = pow(max(0.0, cos(dir - 2.38)), 24.0);
  float sheen = (wide1 * 0.40 + wide2 * 0.24 + hot * 0.55) * grooveZone;

  float t = smoothstep(0.36, 1.0, r);
  vec3 irid = brand(t * 0.92 + 0.07 * sin(shown * 2.0));
  float shimmer = 0.68 + 0.32 * grooves;

  col += irid * sheen * shimmer * 0.85;
  col += vec3(0.85, 0.82, 1.0) * hot * grooveZone * 0.12;

  // Ambient body lift so the disc reads against the page.
  col += vec3(0.045, 0.033, 0.075) * (0.25 + 0.75 * r) * grooveZone;

  // Outer brand-gradient rim.
  float rim = smoothstep(0.974, 0.986, r);
  vec3 rimCol = brand(0.5 + 0.5 * cos(shown + 0.7));
  col = mix(col, rimCol, rim);

  gl_FragColor = vec4(col, 1.0);
}
`;

const BARS_VERTEX = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const BARS_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec2 uSize;
varying vec2 vUv;

${BRAND_RAMP}

float barHeight(float i, float t, float n) {
  float w1 = 0.5 + 0.5 * sin(t * 2.35 + i * 0.56);
  float w2 = 0.5 + 0.5 * sin(t * 3.55 - i * 0.39 + 1.6);
  float w3 = 0.5 + 0.5 * sin(t * 1.25 + i * 0.23 + 0.5);
  float rnd = fract(sin(i * 12.9898 + 4.1414) * 43758.5453);
  float h = 0.16 + 0.62 * (w1 * 0.46 + w2 * 0.34 + w3 * 0.20 + 0.10);
  h *= 0.68 + 0.5 * rnd;
  float envelope = 0.72 + 0.38 * sin((i + 0.5) / n * 3.14159);
  float beat = 0.86 + 0.22 * (0.5 + 0.5 * sin(t * 2.35));
  return clamp(h * envelope * beat, 0.10, 1.0);
}

void main() {
  vec2 p = (vUv - 0.5) * uSize;
  float n = 32.0;
  float cell = uSize.x / n;
  float idx = clamp(floor((p.x + uSize.x * 0.5) / cell), 0.0, n - 1.0);
  float localX = (p.x + uSize.x * 0.5) - (idx + 0.5) * cell;
  float h = barHeight(idx, uTime, n);
  float radius = cell * 0.27;
  float base = -uSize.y * 0.5 + 0.30;
  float maxH = uSize.y - 0.42;
  float top = base + h * maxH;
  float yA = base + radius;
  float yB = max(yA, top - radius);

  // Rounded bar body.
  float d = length(vec2(localX, p.y - clamp(p.y, yA, yB))) - radius;
  float aa = max(fwidth(d), 0.002);
  float mask = 1.0 - smoothstep(-aa, aa, d);
  float glow = exp(-max(d, 0.0) * 38.0) * 0.50;

  // Soft reflection under the baseline.
  float py = (p.y < base) ? (2.0 * base - p.y) : p.y;
  float dr = length(vec2(localX, py - clamp(py, yA, yB))) - radius;
  float fade = 1.0 - smoothstep(0.0, 0.28, base - p.y);
  float refl = (p.y < base) ? (1.0 - smoothstep(-aa, aa, dr)) * fade * 0.22 : 0.0;

  vec3 col = brand(vUv.x);
  float lift = smoothstep(base, top, p.y);
  col = mix(col * 0.74, min(col * 1.18 + 0.10, vec3(1.0)), lift);

  float alpha = clamp(mask + glow + refl, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
}
`;

/* ---------- Vinyl label artwork (canvas texture) ---------- */

function drawArcText(ctx, text, c, radius, top, fontSize, weight, color) {
  const chars = [...text];
  ctx.save();
  ctx.font = `${weight} ${fontSize}px "Segoe UI", -apple-system, Roboto, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;

  const tracking = fontSize * 0.34;
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + tracking * (chars.length - 1);
  const sweep = total / radius;
  let cursor = 0;

  chars.forEach((ch, i) => {
    const along = cursor + widths[i] / 2;
    cursor += widths[i] + tracking;
    const angle = top
      ? -Math.PI / 2 - sweep / 2 + along / radius
      : Math.PI / 2 + sweep / 2 - along / radius;
    const rotation = top ? angle + Math.PI / 2 : angle - Math.PI / 2;
    ctx.save();
    ctx.translate(c + Math.cos(angle) * radius, c + Math.sin(angle) * radius);
    ctx.rotate(rotation);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  });

  ctx.restore();
}

function drawLabelArt(canvas, emblem) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);

  const ring = ctx.createLinearGradient(0, 0, size, size);
  ring.addColorStop(0, '#ff5fb2');
  ring.addColorStop(0.36, '#b16bff');
  ring.addColorStop(0.68, '#4f8bff');
  ring.addColorStop(1, '#22d3ee');
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(c, c, size * 0.5, 0, Math.PI * 2);
  ctx.fill();

  const innerR = size * 0.5 - size * 0.03;
  const body = ctx.createRadialGradient(c, c * 0.78, innerR * 0.08, c, c, innerR);
  body.addColorStop(0, '#2c1945');
  body.addColorStop(0.52, '#1b0f30');
  body.addColorStop(1, '#0c0717');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(c, c, innerR, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = size * 0.004;
  ctx.beginPath();
  ctx.arc(c, c, innerR - size * 0.024, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
  ctx.lineWidth = size * 0.0025;
  ctx.beginPath();
  ctx.arc(c, c, innerR * 0.93, 0, Math.PI * 2);
  ctx.stroke();

  drawArcText(ctx, 'MELORA', c, size * 0.4, true, size * 0.052, '700', 'rgba(255, 240, 250, 0.92)');
  drawArcText(ctx, 'SIDE A  ·  33⅓ RPM', c, size * 0.408, false, size * 0.03, '600', 'rgba(255, 255, 255, 0.6)');

  if (emblem && emblem.naturalWidth > 0) {
    const ratio = Math.min((size * 0.52) / emblem.naturalWidth, (size * 0.4) / emblem.naturalHeight);
    const w = emblem.naturalWidth * ratio;
    const h = emblem.naturalHeight * ratio;
    ctx.save();
    ctx.shadowColor = 'rgba(255, 95, 178, 0.5)';
    ctx.shadowBlur = size * 0.03;
    ctx.drawImage(emblem, c - w / 2, c - h / 2, w, h);
    ctx.restore();
  }
}

export async function initHeroScene() {
  const canvas = document.querySelector('#hero-canvas');
  const visual = canvas ? canvas.closest('.hero-visual') : null;
  if (!canvas || !visual) return;

  let THREE;
  try {
    THREE = await import('./vendor/three.module.min.js');
  } catch {
    visual.classList.add('no-webgl');
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    visual.classList.add('no-webgl');
    return;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 0.05, 8.4);
  camera.lookAt(0, -0.08, 0);

  const rig = new THREE.Group();
  scene.add(rig);

  /* ---------- Lights (for the tonearm hardware) ---------- */

  scene.add(new THREE.AmbientLight(0xffffff, 1.4));
  const keyLight = new THREE.DirectionalLight(0xfff0fa, 3.0);
  keyLight.position.set(-2.5, 4.5, 6);
  scene.add(keyLight);
  const coolLight = new THREE.DirectionalLight(0x7fdcff, 2.2);
  coolLight.position.set(4, -1.5, 4);
  scene.add(coolLight);
  const pinkFill = new THREE.PointLight(0xff5fb2, 28, 16, 2);
  pinkFill.position.set(-4.5, 1.5, 5);
  scene.add(pinkFill);

  /* ---------- Vinyl record ---------- */

  const R = 2.0;
  const LABEL_RATIO = 0.39;
  const BASE_TILT_X = -0.9;
  const BASE_TILT_Z = -0.18;

  const deck = new THREE.Group();
  deck.position.set(-0.1, 0.26, 0);
  deck.rotation.set(BASE_TILT_X, 0, BASE_TILT_Z);
  rig.add(deck);

  const record = new THREE.Group();
  deck.add(record);

  const discUniforms = { uTime: { value: 0 }, uSpin: { value: 0 }, uRadius: { value: R } };
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(R, 192),
    new THREE.ShaderMaterial({
      uniforms: discUniforms,
      vertexShader: DISC_VERTEX,
      fragmentShader: DISC_FRAGMENT,
    })
  );
  record.add(disc);

  const backing = new THREE.Mesh(
    new THREE.CircleGeometry(R * 1.006, 128),
    new THREE.MeshBasicMaterial({ color: 0x07050e })
  );
  backing.position.z = -0.05;
  record.add(backing);

  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 1024;
  labelCanvas.height = 1024;
  drawLabelArt(labelCanvas, null);

  const labelTex = new THREE.CanvasTexture(labelCanvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  labelTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const label = new THREE.Mesh(
    new THREE.CircleGeometry(R * LABEL_RATIO, 96),
    new THREE.MeshBasicMaterial({ map: labelTex, transparent: true })
  );
  label.position.z = 0.008;
  record.add(label);

  /* ---------- Equalizer strip ---------- */

  const BARS_SIZE = new THREE.Vector2(4.9, 1.45);
  const barsUniforms = { uTime: { value: 0 }, uSize: { value: BARS_SIZE } };
  const bars = new THREE.Mesh(
    new THREE.PlaneGeometry(BARS_SIZE.x, BARS_SIZE.y, 1, 1),
    new THREE.ShaderMaterial({
      uniforms: barsUniforms,
      vertexShader: BARS_VERTEX,
      fragmentShader: BARS_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  bars.position.set(0.05, -1.95, 0.55);
  rig.add(bars);

  /* ---------- Tonearm ---------- */

  const armMetal = new THREE.MeshStandardMaterial({
    color: 0xf3ebff,
    metalness: 0.45,
    roughness: 0.26,
  });
  const armDark = new THREE.MeshStandardMaterial({
    color: 0x2a1f42,
    metalness: 0.55,
    roughness: 0.36,
  });
  const armPink = new THREE.MeshBasicMaterial({ color: 0xff8cc8 });
  const armCyan = new THREE.MeshBasicMaterial({ color: 0x7fe9ff });

  const gradientCanvas = document.createElement('canvas');
  gradientCanvas.width = 256;
  gradientCanvas.height = 64;
  const gctx = gradientCanvas.getContext('2d');
  const grad = gctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#ff5fb2');
  grad.addColorStop(0.38, '#b16bff');
  grad.addColorStop(0.7, '#4f8bff');
  grad.addColorStop(1, '#22d3ee');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 256, 64);
  const gradientTex = new THREE.CanvasTexture(gradientCanvas);
  gradientTex.colorSpace = THREE.SRGBColorSpace;

  const tube = (a, b, radius, material, radialSegments = 16) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, len, radialSegments, 1, false),
      material
    );
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    return mesh;
  };

  const pivot = new THREE.Vector3(2.1, 1.42, 0);
  const armLift = 0.3;
  const pivotTop = new THREE.Vector3(pivot.x, pivot.y, armLift);
  const headPos = new THREE.Vector3(0.86, -0.42, 0.24);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.1, 48), armDark);
  base.rotation.x = Math.PI / 2;
  base.position.set(pivot.x, pivot.y, 0.05);
  deck.add(base);

  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.018, 12, 72), armPink);
  baseRing.position.set(pivot.x, pivot.y, 0.1);
  deck.add(baseRing);

  const baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.15, 0.12, 36), armMetal);
  baseCollar.rotation.x = Math.PI / 2;
  baseCollar.position.set(pivot.x, pivot.y, 0.16);
  deck.add(baseCollar);

  const baseCap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 24, 16), armMetal);
  baseCap.position.set(pivot.x, pivot.y, armLift);
  deck.add(baseCap);

  const armDir = new THREE.Vector3().subVectors(headPos, pivotTop);
  const armDirN = armDir.clone().normalize();
  const lateral = new THREE.Vector3(armDirN.x, armDirN.y, 0).normalize();

  deck.add(tube(pivotTop, headPos, 0.04, armMetal, 18));

  const armJoint = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), armMetal);
  armJoint.position.copy(pivotTop);
  deck.add(armJoint);

  const cwStart = pivotTop.clone().addScaledVector(armDirN, -0.16);
  const cwEnd = pivotTop.clone().addScaledVector(armDirN, -0.56);
  deck.add(tube(cwStart, cwEnd, 0.085, armDark, 24));

  const cwRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.014, 10, 36), armCyan);
  cwRing.position.copy(pivotTop.clone().addScaledVector(armDirN, -0.42));
  cwRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), armDirN);
  deck.add(cwRing);

  const headAngle = Math.atan2(armDirN.y, armDirN.x);
  const headCenter = headPos.clone().addScaledVector(lateral, 0.08);

  const headUnder = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.055), armDark);
  headUnder.position.copy(headCenter);
  headUnder.rotation.z = headAngle;
  deck.add(headUnder);

  const headShell = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.14, 0.075),
    new THREE.MeshBasicMaterial({ map: gradientTex })
  );
  headShell.position.copy(headCenter);
  headShell.position.z += 0.03;
  headShell.rotation.z = headAngle;
  deck.add(headShell);

  const stylusTop = headPos.clone().addScaledVector(lateral, 0.22);
  stylusTop.z = headPos.z;
  const stylusTip = new THREE.Vector3(stylusTop.x, stylusTop.y, 0.06);
  deck.add(tube(stylusTop, stylusTip, 0.016, armMetal, 12));

  const needle = new THREE.Mesh(
    new THREE.SphereGeometry(0.03, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xff9ed5 })
  );
  needle.position.copy(stylusTip);
  deck.add(needle);

  /* ---------- State, sizing, render loop ---------- */

  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  let reduced = reduceQuery.matches;

  let elapsed = 0;
  let last = 0;
  let rafId = 0;
  let inView = true;
  let pageVisible = !document.hidden;
  let width = 0;
  let height = 0;

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const lookAt = new THREE.Vector3(0, -0.08, 0);

  const updateScene = (t, px, py) => {
    discUniforms.uTime.value = t;
    discUniforms.uSpin.value = t * 0.55;
    barsUniforms.uTime.value = t;
    record.rotation.z = t * 0.55;

    deck.rotation.x = BASE_TILT_X + py * 0.035;
    deck.rotation.z = BASE_TILT_Z + px * 0.04;
    deck.position.y = 0.26 + Math.sin(t * 0.6) * 0.025;

    camera.position.x = px * 0.5;
    camera.position.y = 0.05 - py * 0.36;
    camera.lookAt(lookAt);
  };

  const draw = () => renderer.render(scene, camera);

  const renderStatic = () => {
    updateScene(2.4, 0, 0);
    draw();
  };

  const resize = () => {
    // Layout size, not getBoundingClientRect(): the entrance animation scales
    // the container, and a transformed rect would undersize the canvas buffer.
    const w = Math.max(1, Math.round(visual.clientWidth));
    const h = Math.max(1, Math.round(visual.clientHeight));
    if (w === width && h === height) return;
    width = w;
    height = h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (reduced) renderStatic();
  };

  const frame = (now) => {
    rafId = 0;
    if (!inView || !pageVisible || reduced) return;
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    elapsed += dt;

    const k = 1 - Math.exp(-dt * 3.2);
    pointer.x += (pointer.tx - pointer.x) * k;
    pointer.y += (pointer.ty - pointer.y) * k;

    updateScene(elapsed, pointer.x, pointer.y);
    draw();
    rafId = requestAnimationFrame(frame);
  };

  const start = () => {
    if (rafId || reduced || !inView || !pageVisible) return;
    last = 0;
    rafId = requestAnimationFrame(frame);
  };

  const stop = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  };

  // Redraw the label with the Melora emblem once it decodes.
  const emblemImg = new Image();
  emblemImg.decoding = 'async';
  emblemImg.onload = () => {
    drawLabelArt(labelCanvas, emblemImg);
    labelTex.needsUpdate = true;
    if (reduced) {
      renderStatic();
    } else if (!rafId) {
      updateScene(elapsed, pointer.x, pointer.y);
      draw();
    }
  };
  emblemImg.src = 'assets/emblem.png';

  if (fine) {
    window.addEventListener('pointermove', (event) => {
      pointer.tx = Math.min(1, Math.max(-1, (event.clientX / window.innerWidth) * 2 - 1));
      pointer.ty = Math.min(1, Math.max(-1, (event.clientY / window.innerHeight) * 2 - 1));
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => {
      pointer.tx = 0;
      pointer.ty = 0;
    });
  }

  if ('ResizeObserver' in window) {
    new ResizeObserver(resize).observe(visual);
  } else {
    window.addEventListener('resize', resize);
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      inView = entries[0].isIntersecting;
      if (inView) start();
      else stop();
    }, { threshold: 0.02 }).observe(visual);
  }

  document.addEventListener('visibilitychange', () => {
    pageVisible = !document.hidden;
    if (pageVisible) start();
    else stop();
  });

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    stop();
    visual.classList.add('no-webgl');
  }, false);

  reduceQuery.addEventListener('change', () => {
    reduced = reduceQuery.matches;
    if (reduced) {
      stop();
      pointer.x = 0;
      pointer.y = 0;
      pointer.tx = 0;
      pointer.ty = 0;
      renderStatic();
    } else {
      start();
    }
  });

  resize();
  if (reduced) {
    renderStatic();
  } else {
    updateScene(0, 0, 0);
    draw();
  }
  requestAnimationFrame(() => visual.classList.add('is-ready'));
  start();
}

