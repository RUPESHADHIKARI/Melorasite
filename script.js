import { initHeroScene } from './hero-scene.js';

/* ============================================================
   Melora — website behaviour
   - WebGL hero turntable (hero-scene.js)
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
