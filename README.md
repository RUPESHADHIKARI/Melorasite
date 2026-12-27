# Melora — Website

Marketing site for **Melora — Where Music Comes Alive.**, a free, open-source
YouTube Music client for Android.

Static HTML, CSS and JavaScript with **no build step and no CDN dependencies**.
Three.js is vendored locally (`vendor/three.module.min.js`) so the site works
anywhere, including GitHub Pages.

## Structure

```
website/
├── index.html              # markup + inline SVG icon sprite
├── styles.css              # design tokens, layout, motion
├── script.js               # WebGL hero orb, 3D phone stage, reveals, release sync
├── assets/
│   ├── emblem.png          # transparent Melora mark (hero + UI)
│   ├── wordmark.png        # splash wordmark
│   ├── arc.png             # splash arc
│   ├── icon.png            # app icon / favicon
│   └── melora-logo.png     # social share image
├── vendor/
│   └── three.module.min.js # Three.js 0.164.1 (MIT)
├── .nojekyll               # tells GitHub Pages to serve files as-is
└── README.md
```

## Preview locally

ES modules need HTTP, so serve the folder rather than opening `index.html`
directly from the filesystem:

```bash
cd website
python -m http.server 8080
# then open http://localhost:8080
```

## Download links

Each download button points directly at the latest signed APK and carries
`data-download`. The current fallback is hardcoded to **v1.0.6**:

- APK: `https://github.com/RUPESHADHIKARI/Melora/releases/download/v1.0.6/Melora-v1.0.6.apk`
- SHA-256: `4000ae5dd4eb6f4009eb04d86236d58834ba2bb64e63034e4e29fcb6baa2dc3b`

On load, `script.js` asks the GitHub API for the latest Melora release and
reads its `latest.json` manifest. If a newer release exists, it updates the
download URLs, version labels, APK size and SHA-256 (plus the copy button)
automatically. If GitHub is unreachable or rate-limited, the hardcoded v1.0.6
values stay in place — nothing breaks.

To update the hardcoded fallback manually, replace the v1.0.6 URLs, `data-version`,
`data-size`, `data-sha` and `data-copy` values in `index.html`.

## Hosting on GitHub Pages

1. Push this folder's contents to the `main` branch of the website repository
   (the files must sit at the repository root, not in a subfolder).
2. On GitHub, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch** →
   **`main`** → **`/ (root)`** → **Save**.
4. GitHub publishes the site at `https://<user>.github.io/<repo>/` within a
   minute or two. No workflow or build step is required.

Optional custom domain: add a `CNAME` file containing your domain and point a
`CNAME` DNS record at `<user>.github.io`.

## Behaviour notes

- The hero orb is a custom Three.js shader (simplex-noise displaced sphere with
  a fresnel brand rim, additive orbit rings and a particle shell). It pauses
  when scrolled out of view or when the tab is hidden.
- If WebGL or the module is unavailable, a CSS gradient orb is shown instead.
- `prefers-reduced-motion` is respected: the orb renders one static frame,
  reveals are immediate, and the phone mock stays at a fixed angle.
- The phone in the Preview section is a CSS 3D mockup driven by scroll and
  pointer with a fictional demo track — no stale screenshots from the old
  Metrolist branding.
- The SHA-256 row has a copy button with a clipboard fallback for non-secure
  contexts.

## Credits

- Designed & developed by [Rupesh](https://github.com/RUPESHADHIKARI)
- Lead developer: [Nayan Nepal](https://github.com/nayan-nepal)
- Built on the open-source [Metrolist](https://github.com/MetrolistGroup/Metrolist) project (GPL-3.0)
