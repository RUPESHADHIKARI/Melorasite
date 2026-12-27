/* ============================================================
   Melora — website behaviour
   - WebGL hero orb (Three.js, vendored locally)
   - 3D phone stage driven by scroll + pointer
   - Scroll reveals, bento tilt/spotlight, copy + toast
   - Live release refresh from GitHub (silent fallback)
   ============================================================ */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;

const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let reduceMotion = reduceMotionQuery.matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/* ------------------------------------------------------------
   Header — glass state once the page scrolls
   ------------------------------------------------------------ */

const header = $('#site-header');
if (header) {
  let ticking = false;
  const sync = () => {
    header.classList.toggle('is-scrolled', window.scrollY > 12);
    ticking = false;
  };
  window.addEventListener('scroll', () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(sync);
    }
  }, { passive: true });
  sync();
}

/* ------------------------------------------------------------
   Reveal on scroll
   ------------------------------------------------------------ */

const revealEls = $$('.reveal');
function revealAll() {
  revealEls.forEach((el) => el.classList.add('in'));
}

if (reduceMotion) {
  revealAll();
} else if ('IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('in');
        revealObserver.unobserve(entry.target);
      }
    }
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  revealEls.forEach((el) => revealObserver.observe(el));
} else {
  revealAll();
}

/* ------------------------------------------------------------
   Bento cards — pointer spotlight + subtle tilt
   ------------------------------------------------------------ */

if (finePointer && !reduceMotion) {
  $$('[data-tilt]').forEach((card) => {
    let rect = null;
    let resetTimer = 0;

    const onEnter = () => {
      rect = card.getBoundingClientRect();
      card.style.willChange = 'transform';
      card.style.setProperty('--lift', '-3px');
    };

    const onMove = (event) => {
      if (!rect) rect = card.getBoundingClientRect();
      const x = clamp((event.clientX - rect.left) / rect.width, 0, 1);
      const y = clamp((event.clientY - rect.top) / rect.height, 0, 1);
      card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      const rx = (0.5 - y) * 5;
      const ry = (x - 0.5) * 5;
      card.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
      card.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    };

    const onLeave = () => {
      rect = null;
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
      card.style.setProperty('--lift', '0px');
      clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        card.style.willChange = '';
      }, 550);
    };

    card.addEventListener('pointerenter', onEnter);
    card.addEventListener('pointermove', onMove);
    card.addEventListener('pointerleave', onLeave);
    card.addEventListener('pointercancel', onLeave);
  });
}

/* ------------------------------------------------------------
   Copy SHA-256 + toast
   ------------------------------------------------------------ */

const toast = $('#toast');
let toastTimer = 0;

function showToast(message) {
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2200);
}

async function copyText(value) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      /* fall through to legacy path */
    }
  }
  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

$$('[data-copy]').forEach((button) => {
  const label = button.querySelector('span');
  let resetTimer = 0;

  button.addEventListener('click', async () => {
    const value = (button.dataset.copy || '').trim();
    if (!value) return;
    const ok = await copyText(value);
    if (!ok) {
      showToast('Could not copy automatically — select the hash to copy it.');
      return;
    }
    button.classList.add('copied');
    if (label) label.textContent = 'Copied';
    showToast('SHA-256 copied to clipboard');
    clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => {
      button.classList.remove('copied');
      if (label) label.textContent = 'Copy';
    }, 1800);
  });
});

/* ------------------------------------------------------------
   Live release refresh
   Hardcoded v1.0.6 values in the HTML are the source of truth
   offline; when GitHub is reachable, newer release metadata is
   applied quietly. Any failure leaves the page untouched.
   ------------------------------------------------------------ */

function formatSize(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function refreshReleaseInfo() {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const releaseRes = await fetch(
      'https://api.github.com/repos/RUPESHADHIKARI/Melora/releases/latest',
      {
        headers: { Accept: 'application/vnd.github+json' },
        signal: controller.signal,
        cache: 'no-store',
      }
    );
    if (!releaseRes.ok) return;
    const release = await releaseRes.json();
    if (!release || release.draft || release.prerelease) return;

    const assets = Array.isArray(release.assets) ? release.assets : [];
    const manifestAsset = assets.find((asset) => asset.name === 'latest.json');
    const apkAsset = assets.find((asset) => /\.apk$/i.test(asset.name));
    if (!manifestAsset) return;

    const manifestRes = await fetch(manifestAsset.browser_download_url, {
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!manifestRes.ok) return;
    const manifest = await manifestRes.json();

    // Never let a stale cached manifest downgrade the site's embedded baseline.
    const versionCode = Number(manifest.versionCode);
    if (!Number.isFinite(versionCode) || versionCode < 159) return;

    const apkUrl =
      typeof manifest.apkUrl === 'string' &&
      /^https:\/\/github\.com\/RUPESHADHIKARI\/Melora\/releases\/download\//.test(manifest.apkUrl)
        ? manifest.apkUrl
        : apkAsset
          ? apkAsset.browser_download_url
          : '';

    const sha256 =
      typeof manifest.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(manifest.sha256)
        ? manifest.sha256.toLowerCase()
        : '';

    const tagSource = manifest.tagName || release.tag_name || '';
    const tag = /^v?\d/.test(String(tagSource)) ? String(tagSource) : '';

    if (apkUrl) {
      $$('[data-download]').forEach((link) => {
        link.href = apkUrl;
      });
    }

    if (tag) {
      $$('[data-version]').forEach((el) => {
        el.textContent = tag;
      });
    }

    if (apkAsset && Number(apkAsset.size) > 0) {
      const sizeLabel = formatSize(Number(apkAsset.size));
      $$('[data-size]').forEach((el) => {
        el.textContent = sizeLabel;
      });
    }

    if (sha256) {
      $$('[data-sha]').forEach((el) => {
        el.textContent = sha256;
        el.title = sha256;
      });
      $$('[data-copy]').forEach((button) => {
        button.dataset.copy = sha256;
      });
    }
  } catch {
    /* Offline or rate-limited — keep the embedded release values. */
  } finally {
    clearTimeout(timer);
  }
}

refreshReleaseInfo();

/* ------------------------------------------------------------
   Hero — WebGL orb
   Custom shader asks the page for nothing it can't replace:
   if WebGL or the module fails, `.no-webgl` renders a CSS orb.
   ------------------------------------------------------------ */

const ORB_VERTEX = /* glsl */ `
uniform float uTime;

varying vec3 vNormal;
varying vec3 vViewDir;
varying vec3 vDir;
varying float vDisp;

vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289(i);
  vec4 p = permute(permute(permute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float displacement(vec3 dir) {
  float t = uTime * 0.26;
  float n1 = snoise(dir * 1.18 + vec3(0.0, t * 1.05, -t * 0.65));
  float n2 = snoise(dir * 2.45 + vec3(t * 0.75, -t * 0.45, t * 0.55));
  float n3 = snoise(dir * 4.80 - vec3(t * 0.55, t * 0.85, 0.0));
  return n1 * 0.135 + n2 * 0.052 + n3 * 0.018;
}

vec3 displaced(vec3 d) {
  d = normalize(d);
  return d * (1.6 + displacement(d));
}

void main() {
  vec3 dir = normalize(position);
  vec3 up = abs(dir.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 t1 = normalize(cross(up, dir));
  vec3 t2 = cross(dir, t1);
  float eps = 0.05;

  vec3 P0 = displaced(dir);
  vec3 P1 = displaced(dir + t1 * eps);
  vec3 P2 = displaced(dir + t2 * eps);

  vec3 objectNormal = normalize(cross(P1 - P0, P2 - P0));

  vDisp = displacement(dir);
  vDir = dir;
  vNormal = normalize(normalMatrix * objectNormal);

  vec4 mvPosition = modelViewMatrix * vec4(P0, 1.0);
  vViewDir = normalize(-mvPosition.xyz);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const ORB_FRAGMENT = /* glsl */ `
uniform float uTime;

varying vec3 vNormal;
varying vec3 vViewDir;
varying vec3 vDir;
varying float vDisp;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.6);

  // Brand gradient mapped across the orb: pink -> violet -> blue -> cyan
  float g = clamp(vDir.x * 0.42 + vDir.y * 0.34 + vDir.z * 0.30 + 0.5, 0.0, 1.0);
  vec3 cA = vec3(1.00, 0.34, 0.66);
  vec3 cB = vec3(0.66, 0.40, 1.00);
  vec3 cC = vec3(0.28, 0.52, 1.00);
  vec3 cD = vec3(0.12, 0.82, 0.93);
  vec3 grad = mix(cA, cB, smoothstep(0.00, 0.40, g));
  grad = mix(grad, cC, smoothstep(0.34, 0.70, g));
  grad = mix(grad, cD, smoothstep(0.64, 1.00, g));

  // Liquid plasma bands drifting across the surface
  float swirl = 0.5 + 0.5 * sin(g * 11.0 + vDisp * 8.0 - uTime * 0.7 + vDir.y * 3.0);

  // Deep body + iridescent sheen
  vec3 col = vec3(0.035, 0.022, 0.070);
  col = mix(col, grad * 0.50, 0.32 + 0.34 * swirl);
  col += grad * (0.12 + 0.14 * swirl) * smoothstep(-0.10, 0.30, vDisp);

  // Key light
  vec3 L = normalize(vec3(0.42, 0.66, 0.62));
  float diff = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  col += grad * pow(diff, 4.0) * 0.24;

  // Iridescent fresnel rim
  col += grad * fres * 1.15;
  col += vec3(1.00, 0.75, 0.90) * pow(fres, 3.0) * 0.50;

  // Specular highlight
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 42.0);
  col += vec3(1.00, 0.92, 1.00) * spec * 0.42;

  gl_FragColor = vec4(col, 1.0);
}
`;

async function initHeroScene() {
  const canvas = $('#hero-canvas');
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
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 0, 8);
  camera.lookAt(0, 0, 0);

  const world = new THREE.Group();
  scene.add(world);

  // --- Organic shader orb ---
  const orbUniforms = { uTime: { value: 0 } };
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(1.6, 168, 108),
    new THREE.ShaderMaterial({
      uniforms: orbUniforms,
      vertexShader: ORB_VERTEX,
      fragmentShader: ORB_FRAGMENT,
    })
  );
  world.add(orb);

  // --- Thin additive orbit rings ---
  const rings = new THREE.Group();
  const ringDefs = [
    { r: 2.30, tube: 0.011, color: 0xff8cc8, opacity: 0.55, rot: [1.12, 0.22, 0.40], spin: 0.0, arc: Math.PI * 2 },
    { r: 2.68, tube: 0.008, color: 0x86b7ff, opacity: 0.42, rot: [-0.52, 0.50, -0.60], spin: 0.0, arc: Math.PI * 2 },
    { r: 2.06, tube: 0.007, color: 0x68e7f7, opacity: 0.65, rot: [0.86, -0.42, 0.15], spin: 0.42, arc: Math.PI * 1.35 },
  ];
  const ringObjs = ringDefs.map((def) => {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(def.r, def.tube, 10, 240, def.arc),
      new THREE.MeshBasicMaterial({
        color: def.color,
        transparent: true,
        opacity: def.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    mesh.rotation.set(def.rot[0], def.rot[1], def.rot[2]);
    rings.add(mesh);
    return { mesh, def };
  });
  world.add(rings);

  // --- Particle dust shell ---
  const makePoints = (count, size, opacity, innerR, outerR) => {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(0xff8cc8),
      new THREE.Color(0xc79bff),
      new THREE.Color(0x7fb0ff),
      new THREE.Color(0x4fe0f2),
      new THREE.Color(0xffffff),
    ];
    for (let i = 0; i < count; i++) {
      const y = Math.random() * 2 - 1;
      const theta = Math.random() * Math.PI * 2;
      const rad = innerR + Math.pow(Math.random(), 0.7) * (outerR - innerR);
      const s = Math.sqrt(1 - y * y);
      positions[i * 3] = Math.cos(theta) * s * rad;
      positions[i * 3 + 1] = y * rad;
      positions[i * 3 + 2] = Math.sin(theta) * s * rad;
      const c = palette[(Math.random() * palette.length) | 0];
      const v = 0.5 + Math.random() * 0.5;
      colors[i * 3] = c.r * v;
      colors[i * 3 + 1] = c.g * v;
      colors[i * 3 + 2] = c.b * v;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const material = new THREE.PointsMaterial({
      size,
      vertexColors: true,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    return new THREE.Points(geometry, material);
  };

  const dustGroup = new THREE.Group();
  dustGroup.add(makePoints(620, 0.024, 0.62, 2.05, 3.6));
  dustGroup.add(makePoints(90, 0.06, 0.5, 2.1, 3.4));
  world.add(dustGroup);

  // --- Sizing ---
  let width = 0;
  let height = 0;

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
    if (reduceMotion) renderStatic();
  };

  if ('ResizeObserver' in window) {
    new ResizeObserver(resize).observe(visual);
  } else {
    window.addEventListener('resize', resize);
  }

  // --- State + render ---
  let elapsed = 0;
  let last = 0;
  let rafId = 0;
  let inView = true;
  let pageVisible = !document.hidden;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const emblem = $('#hero-emblem');
  let lastEx = NaN;
  let lastEy = NaN;

  const updateEmblem = (px, py) => {
    if (!emblem) return;
    const ex = py * 7;
    const ey = -px * 10;
    if (Math.abs(ex - lastEx) < 0.02 && Math.abs(ey - lastEy) < 0.02) return;
    lastEx = ex;
    lastEy = ey;
    emblem.style.setProperty('--erx', `${ex.toFixed(2)}deg`);
    emblem.style.setProperty('--ery', `${ey.toFixed(2)}deg`);
  };

  const updateScene = (t, px, py) => {
    orbUniforms.uTime.value = t;

    orb.rotation.y = t * 0.14;
    orb.rotation.x = Math.sin(t * 0.17) * 0.05;
    orb.rotation.z = Math.sin(t * 0.21) * 0.07;

    rings.rotation.y = t * 0.1;
    rings.rotation.x = Math.sin(t * 0.18) * 0.06;
    ringObjs.forEach(({ mesh, def }, i) => {
      mesh.rotation.x = def.rot[0] + Math.sin(t * 0.33 + i * 1.7) * 0.07;
      mesh.rotation.y = def.rot[1] + Math.cos(t * 0.27 + i * 2.1) * 0.09;
      if (def.spin) mesh.rotation.z = def.rot[2] + t * def.spin;
    });

    dustGroup.rotation.y = -t * 0.045;
    dustGroup.rotation.x = t * 0.02;

    world.rotation.y = px * 0.16;
    world.rotation.x = py * 0.1;

    camera.position.x = px * 0.55;
    camera.position.y = -py * 0.42;
    camera.lookAt(0, 0, 0);
  };

  const renderStatic = () => {
    updateScene(14, 0, 0);
    updateEmblem(0, 0);
    renderer.render(scene, camera);
  };

  const frame = (now) => {
    rafId = 0;
    if (!inView || !pageVisible || reduceMotion) return;
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    elapsed += dt;

    const k = 1 - Math.exp(-dt * 3.2);
    pointer.x += (pointer.tx - pointer.x) * k;
    pointer.y += (pointer.ty - pointer.y) * k;

    updateEmblem(pointer.x, pointer.y);
    updateScene(elapsed, pointer.x, pointer.y);
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(frame);
  };

  const start = () => {
    if (rafId || reduceMotion || !inView || !pageVisible) return;
    last = 0;
    rafId = requestAnimationFrame(frame);
  };

  const stop = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  };

  if (finePointer) {
    window.addEventListener('pointermove', (event) => {
      pointer.tx = clamp((event.clientX / window.innerWidth) * 2 - 1, -1, 1);
      pointer.ty = clamp((event.clientY / window.innerHeight) * 2 - 1, -1, 1);
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => {
      pointer.tx = 0;
      pointer.ty = 0;
    });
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

  reduceMotionQuery.addEventListener('change', () => {
    reduceMotion = reduceMotionQuery.matches;
    if (reduceMotion) {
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
  if (reduceMotion) {
    renderStatic();
  } else {
    updateEmblem(0, 0);
    updateScene(0, 0, 0);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(() => visual.classList.add('is-ready'));
  start();
}

/* ------------------------------------------------------------
   Preview — CSS 3D phone driven by scroll + pointer
   ------------------------------------------------------------ */

function initPhoneStage() {
  const phone = $('#phone');
  const stage = $('.phone-stage');
  const preview = $('.preview');
  if (!phone || !stage || !preview) return;

  let sectionInView = false;
  let rafId = 0;
  let last = 0;
  let initialized = false;
  let s = 0.5;
  let sTarget = 0.5;
  let px = 0;
  let py = 0;
  let pxT = 0;
  let pyT = 0;

  const computeTarget = () => {
    const rect = preview.getBoundingClientRect();
    const vh = window.innerHeight || 1;
    sTarget = clamp((vh - rect.top) / (vh + rect.height), 0, 1);
  };

  const render = () => {
    let ry;
    let rx;
    let rz;
    let ty;

    if (s < 0.5) {
      const k = s / 0.5;
      ry = lerp(-24, -9, k);
      rx = lerp(8, 4, k);
      rz = lerp(2.2, 0.8, k);
      ty = lerp(16, 0, k);
    } else {
      const k = (s - 0.5) / 0.5;
      ry = lerp(-9, 15, k);
      rx = lerp(4, 2, k);
      rz = lerp(0.8, -2.2, k);
      ty = lerp(0, -16, k);
    }

    const finalRy = ry + px * 5;
    const finalRx = rx + py * 3;
    phone.style.transform =
      `translate3d(0, ${ty.toFixed(2)}px, 0) ` +
      `rotateY(${finalRy.toFixed(2)}deg) rotateX(${finalRx.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
  };

  const frame = (now) => {
    rafId = 0;
    if (!sectionInView || document.hidden || reduceMotion) return;
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    const k = 1 - Math.exp(-dt * 7);
    s += (sTarget - s) * k;
    px += (pxT - px) * k;
    py += (pyT - py) * k;

    render();
    rafId = requestAnimationFrame(frame);
  };

  const start = () => {
    if (rafId || reduceMotion || !sectionInView || document.hidden) return;
    computeTarget();
    if (!initialized) {
      s = sTarget;
      initialized = true;
    }
    last = 0;
    rafId = requestAnimationFrame(frame);
  };

  const stop = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  };

  window.addEventListener('scroll', computeTarget, { passive: true });
  window.addEventListener('resize', computeTarget, { passive: true });

  if (finePointer) {
    preview.addEventListener('pointermove', (event) => {
      const rect = stage.getBoundingClientRect();
      pxT = clamp((event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2), -1, 1);
      pyT = clamp((event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2), -1, 1);
    }, { passive: true });

    preview.addEventListener('pointerleave', () => {
      pxT = 0;
      pyT = 0;
    });
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      sectionInView = entries[0].isIntersecting;
      if (sectionInView) start();
      else stop();
    }, { rootMargin: '18% 0px 18% 0px', threshold: 0 }).observe(stage);
  } else {
    sectionInView = true;
    start();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });

  reduceMotionQuery.addEventListener('change', () => {
    reduceMotion = reduceMotionQuery.matches;
    if (reduceMotion) {
      stop();
      phone.style.transform = '';
    } else {
      start();
    }
  });
}

/* ------------------------------------------------------------
   Boot
   ------------------------------------------------------------ */

initHeroScene().catch(() => {
  const visual = $('.hero-visual');
  if (visual) visual.classList.add('no-webgl');
});

initPhoneStage();
