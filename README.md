# MakeInTech India — Software & Digital Agency Website

A static company services site with a Three.js wave-displacement hero animation.
Designed for GitHub Pages (no build step required).

---

## Deploy to GitHub Pages

1. **Push the repo to GitHub** (if not already):
   ```bash
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
   git push -u origin main
   ```

2. **Enable GitHub Pages**:
   - Go to your repo → **Settings** → **Pages** (left sidebar).
   - Under *Source*, choose **Deploy from a branch**.
   - Branch: **main** | Folder: **/ (root)**.
   - Click **Save**.

3. **Wait ~1 minute**, then visit:
   `https://YOUR_USERNAME.github.io/YOUR_REPO/`

That's it. No build step, no Node.js required.

---

## Local preview (required for the 3D animation)

Opening `index.html` directly as a `file://` URL blocks the WebGL texture
from loading (browser CORS restriction). Use a local server instead:

```bash
# Python 3
python -m http.server 8080

# Node.js
npx serve .
```

Then open `http://localhost:8080` in your browser.

---

## Customization checklist

Open `index.html` and update every item marked **CUSTOMIZE**:

| What | Where | Replace with |
|------|-------|-------------|
| Company email | `contact-email` `href` + footer `<a>` (marked `<!-- CUSTOMIZE -->`) | Your real business email |
| GitHub URL | Footer `<a>` | `https://github.com/YOUR_USERNAME` |
| LinkedIn URL | Footer `<a>` | `https://linkedin.com/in/YOUR_USERNAME` |
| Formspree ID | `<form action="…">` | See Formspree setup below |
| Hero image | `assets/image.jpg` | Your company photo/graphic (keep filename, or update path in `hero.js` too) |
| About text | `#about` two `<p>` tags | Your company description |

---

## Formspree contact form setup

1. Go to [formspree.io](https://formspree.io) and sign up (free tier: 50 submissions/month).
2. Click **+ New Form**, give it a name, and submit.
3. Copy the form ID — it looks like `xpwzabcd`.
4. In `index.html`, find:
   ```html
   action="https://formspree.io/f/YOUR_FORM_ID"
   ```
   Replace `YOUR_FORM_ID` with your actual ID.
5. On first submission Formspree will send a confirmation email — click it to activate.

**Fallback (no sign-up needed):** If you'd rather skip Formspree, replace the
`<form>` with a simple mailto link:
```html
<a href="mailto:you@example.com?subject=Project%20inquiry" class="btn btn-primary">
  Send me an email
</a>
```

---

## Project structure

```
/
├── index.html          — Single-page site (all sections)
├── css/
│   └── style.css       — All styles, tokens, responsive breakpoints
├── js/
│   ├── hero.js         — Three.js wave displacement animation
│   └── main.js         — Nav, scroll reveals, form, micro-interactions
└── assets/
    └── image.jpg       — Hero image (replace with your own)
```

---

## 3D animation notes

- **Technique:** Wave displacement shader. The image is mapped onto a
  subdivided `PlaneGeometry`; the vertex shader displaces each vertex with
  layered sine waves + a mouse-proximity ripple. Fragment shader adds vignette
  and a subtle cool-tint grade.
- **Fallback:** If WebGL is unavailable, the `<canvas>` is hidden and the
  `<img id="heroFallback">` is shown instead.
- **Performance:** Pauses via `IntersectionObserver` when the hero scrolls
  off-screen. Pixel ratio capped at 2. Mobile uses fewer geometry segments (48
  vs 220 on desktop).
- **Image path:** If you rename `assets/image.jpg`, update the `load()` call
  in `js/hero.js` at the line:
  ```js
  const texture = loader.load('assets/image.jpg', …)
  ```
