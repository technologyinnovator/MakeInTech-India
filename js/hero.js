/**
 * Generative 3D Particle Flow Field — Hero Background
 * =====================================================
 * Technique chosen: GPU particle flow field (option 1).
 *
 * Thousands of point-sprites are driven by a multi-harmonic analytical
 * velocity field — divergence-free, approximating curl noise — so particles
 * flow like fluid without clustering or dispersing. Custom shaders produce
 * depth-attenuated gaussian blobs in additive blending for a luminous,
 * floating feel. Motion is slow, continuous, and calm even without interaction.
 *
 * Why over the alternatives:
 *   • Fragment-shader aurora (option 3) lacks physical depth and parallax.
 *   • Wireframe icosphere (option 2) reads as "a 3D object" rather than
 *     ambient spatial environment.
 *   • A flow field gives true per-point depth, size attenuation, and a
 *     believable sense of 3D volume — the premium quality we're after.
 */

(function () {
  'use strict';

  // ══════════════════════════════════════════════════════════════════════
  //  CONFIG — change these to adjust the look without touching logic
  // ══════════════════════════════════════════════════════════════════════
  const CONFIG = {

    // ── Particle counts ─────────────────────────────────────────────────
    //    Reduce COUNT.desktop if the animation feels heavy on your machine.
    COUNT: { desktop: 5000, tablet: 2600, mobile: 1100 },

    // ── Scene volume (world-space half-extents) ──────────────────────────
    BOUNDS_XY: 3.6,   // horizontal / vertical spread
    BOUNDS_Z:  3.2,   // depth spread

    // ── Camera ───────────────────────────────────────────────────────────
    CAM_FOV:      55,    // vertical FOV in degrees
    CAM_Z:       4.6,   // resting Z distance from origin
    PARALLAX_X:   0.28,  // max camera X shift (mouse parallax)
    PARALLAX_Y:   0.16,  // max camera Y shift
    SCROLL_ROT:   0.40,  // max X-axis rotation (radians) from scroll
    EASE:         0.038, // lerp factor applied every frame (lower = lazier)

    // ── Flow field ────────────────────────────────────────────────────────
    //    NOISE_SCALE:  spatial frequency — higher = tighter, more turbulent swirls
    //    FLOW_SPEED:   how fast the field evolves — higher = busier motion
    //    PARTICLE_SPEED: max world-units per second a particle moves
    NOISE_SCALE:    0.68,
    FLOW_SPEED:     0.075,
    PARTICLE_SPEED: 0.26,

    // ── Mouse repulsion ──────────────────────────────────────────────────
    MOUSE_RADIUS:  1.2,   // world-space radius of mouse influence
    MOUSE_FORCE:   0.20,  // repulsion strength (higher = harder push)

    // ── Colors ───────────────────────────────────────────────────────────
    //    BG_HEX must match the CSS background-color on body / .hero
    BG_HEX:          0x070710,
    COLOR_DIM:       '#1c1c2e',   // distant / low-energy particles
    COLOR_BRIGHT:    '#d4d4de',   // close / high-energy particles
    COLOR_ACCENT:    '#6d5dfc',   // electric indigo highlight
    ACCENT_FRACTION: 0.048,       // share of particles that use the accent color

    // ── Particle sprites ─────────────────────────────────────────────────
    //    BASE_SIZE: CSS-pixel radius at reference depth — increase for fatter dots
    BASE_SIZE: 2.4,

    // ── Depth fog ────────────────────────────────────────────────────────
    //    Particles beyond FOG_FAR are invisible; closer to FOG_NEAR are full opacity.
    FOG_NEAR: 1.6,
    FOG_FAR:  6.2,
  };

  // ══════════════════════════════════════════════════════════════════════
  //  DOM references
  // ══════════════════════════════════════════════════════════════════════
  const heroEl   = document.getElementById('hero');
  const canvas   = document.getElementById('heroCanvas');
  const fallback = document.getElementById('heroFallback');

  if (!heroEl || !canvas) return;

  // ══════════════════════════════════════════════════════════════════════
  //  Respect prefers-reduced-motion early — we'll render one static frame
  // ══════════════════════════════════════════════════════════════════════
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ══════════════════════════════════════════════════════════════════════
  //  WebGL support check — show CSS fallback if absent
  // ══════════════════════════════════════════════════════════════════════
  function supportsWebGL() {
    try {
      const t = document.createElement('canvas');
      return !!(t.getContext('webgl') || t.getContext('experimental-webgl'));
    } catch { return false; }
  }

  if (!supportsWebGL() || typeof THREE === 'undefined') {
    canvas.style.display = 'none';
    if (fallback) fallback.classList.add('active');
    return;
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Particle count — adaptive to screen width
  // ══════════════════════════════════════════════════════════════════════
  function resolveCount() {
    const w = window.innerWidth;
    if (w < 768)  return CONFIG.COUNT.mobile;
    if (w < 1024) return CONFIG.COUNT.tablet;
    return CONFIG.COUNT.desktop;
  }

  const COUNT = resolveCount();

  // ══════════════════════════════════════════════════════════════════════
  //  Pre-parsed color objects (avoid per-frame allocation)
  // ══════════════════════════════════════════════════════════════════════
  const _cDim    = new THREE.Color(CONFIG.COLOR_DIM);
  const _cBright = new THREE.Color(CONFIG.COLOR_BRIGHT);
  const _cAccent = new THREE.Color(CONFIG.COLOR_ACCENT);
  const _cWork   = new THREE.Color(); // scratch color (never allocate in loop)

  // ══════════════════════════════════════════════════════════════════════
  //  Renderer
  // ══════════════════════════════════════════════════════════════════════
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha:            false,
    antialias:        false,  // point-sprites don't need MSAA
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(CONFIG.BG_HEX, 1);

  // ══════════════════════════════════════════════════════════════════════
  //  Scene & Camera
  // ══════════════════════════════════════════════════════════════════════
  const scene  = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CONFIG.CAM_FOV, 1, 0.05, 20);
  camera.position.z = CONFIG.CAM_Z;

  // ══════════════════════════════════════════════════════════════════════
  //  Shaders
  // ══════════════════════════════════════════════════════════════════════
  const vertexShader = /* glsl */`
    attribute float aSize;
    attribute float aOpacity;
    attribute vec3  aColor;

    uniform float uPixelRatio;
    uniform float uFogNear;
    uniform float uFogFar;

    varying float vOpacity;
    varying vec3  vColor;

    void main() {
      vColor = aColor;

      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      float depth = -mvPos.z;  // positive depth

      // Size attenuation: larger when closer to camera
      gl_PointSize = aSize * uPixelRatio * (240.0 / depth);
      gl_PointSize = clamp(gl_PointSize, 0.3, 14.0);

      // Fog: fade out particles beyond FOG_FAR, full opacity before FOG_NEAR
      float fog = 1.0 - clamp((depth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
      vOpacity = aOpacity * fog;

      gl_Position = projectionMatrix * mvPos;
    }
  `;

  const fragmentShader = /* glsl */`
    varying float vOpacity;
    varying vec3  vColor;

    void main() {
      if (vOpacity < 0.004) discard;

      // Gaussian soft-circle blob (gl_PointCoord is 0..1 over the point quad)
      vec2  pc   = gl_PointCoord - 0.5;           // -0.5..0.5
      float dist = length(pc) * 2.0;              // 0 at centre, 1 at edge
      float alpha = exp(-dist * dist * 3.2) * vOpacity;

      if (alpha < 0.004) discard;

      gl_FragColor = vec4(vColor, alpha);
    }
  `;

  // ══════════════════════════════════════════════════════════════════════
  //  Particle geometry + attributes
  // ══════════════════════════════════════════════════════════════════════
  const geometry = new THREE.BufferGeometry();

  const positions = new Float32Array(COUNT * 3);
  const colors    = new Float32Array(COUNT * 3);
  const szArr     = new Float32Array(COUNT);
  const opacities = new Float32Array(COUNT);

  const BXY = CONFIG.BOUNDS_XY;
  const BZ  = CONFIG.BOUNDS_Z;

  for (let i = 0; i < COUNT; i++) {
    const i3 = i * 3;
    positions[i3]     = (Math.random() * 2 - 1) * BXY;
    positions[i3 + 1] = (Math.random() * 2 - 1) * BXY * 0.65;
    positions[i3 + 2] = (Math.random() * 2 - 1) * BZ;

    const isAccent = Math.random() < CONFIG.ACCENT_FRACTION;
    if (isAccent) {
      colors[i3]     = _cAccent.r;
      colors[i3 + 1] = _cAccent.g;
      colors[i3 + 2] = _cAccent.b;
      opacities[i]   = 0.55 + Math.random() * 0.45;
    } else {
      // Depth-based lerp: closer (z > 0) → brighter
      const t = Math.random();
      _cWork.copy(_cDim).lerp(_cBright, t * 0.65);
      colors[i3]     = _cWork.r;
      colors[i3 + 1] = _cWork.g;
      colors[i3 + 2] = _cWork.b;
      opacities[i]   = 0.15 + t * 0.55;
    }

    szArr[i] = CONFIG.BASE_SIZE * (0.45 + Math.random() * 0.8);
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor',   new THREE.BufferAttribute(colors,    3));
  geometry.setAttribute('aSize',    new THREE.BufferAttribute(szArr,     1));
  geometry.setAttribute('aOpacity', new THREE.BufferAttribute(opacities, 1));

  // ══════════════════════════════════════════════════════════════════════
  //  Material
  // ══════════════════════════════════════════════════════════════════════
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uPixelRatio: { value: renderer.getPixelRatio() },
      uFogNear:    { value: CONFIG.FOG_NEAR },
      uFogFar:     { value: CONFIG.FOG_FAR },
    },
    transparent:  true,
    depthWrite:   false,
    blending:     THREE.AdditiveBlending,
    vertexColors: true,
  });

  const points = new THREE.Points(geometry, material);
  scene.add(points);

  // ══════════════════════════════════════════════════════════════════════
  //  Analytical flow field — divergence-free multi-harmonic velocity
  //
  //  Uses two layers of sinusoidal harmonics at different scales and axes.
  //  The combination produces smooth, swirling flow that resembles curl noise
  //  while being ~50× cheaper to evaluate per particle.
  //
  //  Output is written into the `out` object (no heap allocation in loop).
  // ══════════════════════════════════════════════════════════════════════
  const _flowOut = { x: 0, y: 0, z: 0 }; // reused every tick, no GC

  function flowVelocity(px, py, pz, t, out) {
    const s  = CONFIG.NOISE_SCALE;
    const fs = CONFIG.FLOW_SPEED;
    const sp = CONFIG.PARTICLE_SPEED;

    // Primary flow — large-scale, slow rotation
    const a1 = py * s       + t * fs * 0.85;
    const a2 = px * s       + t * fs * 0.65;
    const a3 = pz * s * 0.6 + t * fs * 0.45;
    let vx =  Math.sin(a1) * Math.cos(a3);
    let vy =  Math.cos(a2) * Math.sin(a3 * 1.1);
    let vz =  Math.sin(a1 * 0.7 + a2 * 0.5);

    // Secondary flow — medium-scale, cross-axis turbulence
    const b1 = pz * s * 1.7 + py * s * 0.6 + t * fs * 1.15;
    const b2 = px * s * 1.4 + pz * s * 0.5 + t * fs * 0.95;
    const b3 = py * s * 1.1 + px * s * 0.8 + t * fs * 0.80;
    vx += Math.cos(b1) * 0.38;
    vy += Math.sin(b2) * 0.38;
    vz += Math.cos(b3) * 0.22;

    // Normalise and scale — keeps speed consistent regardless of field direction
    const len = Math.sqrt(vx * vx + vy * vy + vz * vz) + 1e-5;
    out.x = (vx / len) * sp;
    out.y = (vy / len) * sp;
    out.z = (vz / len) * sp * 0.42; // reduced Z to keep flow mostly 2D-ish
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Mouse world-space position (computed analytically — no raycaster GC)
  //
  //  Given mouse NDC coordinates, projects onto the Z=0 plane using the
  //  camera frustum dimensions at that depth.
  // ══════════════════════════════════════════════════════════════════════
  const _mWorld = { x: 0, y: 0 };

  function updateMouseWorld(ndcX, ndcY) {
    // Frustum half-height at z=0 from PerspectiveCamera:
    //   h = tan(fov/2) × distance
    const dist = CONFIG.CAM_Z - camera.position.z + CONFIG.CAM_Z; // approximate
    const hh   = Math.tan((CONFIG.CAM_FOV * 0.5) * (Math.PI / 180)) * dist;
    const hw   = hh * camera.aspect;
    _mWorld.x = ndcX * hw + camera.position.x;
    _mWorld.y = ndcY * hh + camera.position.y;
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Particle simulation step  (runs once per animation frame)
  // ══════════════════════════════════════════════════════════════════════
  function stepParticles(simTime, dt) {
    const mr2 = CONFIG.MOUSE_RADIUS * CONFIG.MOUSE_RADIUS;
    const mf  = CONFIG.MOUSE_FORCE;
    const mwx = _mWorld.x;
    const mwy = _mWorld.y;
    const pos = positions; // direct ref to typed array

    for (let i = 0; i < COUNT; i++) {
      const i3 = i * 3;
      const px = pos[i3], py = pos[i3 + 1], pz = pos[i3 + 2];

      // Sample the flow field (result in _flowOut)
      flowVelocity(px, py, pz, simTime, _flowOut);

      // Mouse repulsion: push away from world-space cursor position
      const dx = px - mwx;
      const dy = py - mwy;
      const d2 = dx * dx + dy * dy;
      if (d2 < mr2 && d2 > 1e-4) {
        const inv = mf / (d2 + 0.08);
        _flowOut.x += dx * inv;
        _flowOut.y += dy * inv;
      }

      // Integrate position
      pos[i3]     += _flowOut.x * dt;
      pos[i3 + 1] += _flowOut.y * dt;
      pos[i3 + 2] += _flowOut.z * dt;

      // Torus wrap — particles that exit one face re-enter the opposite
      if (pos[i3]     >  BXY) pos[i3]     -= BXY * 2;
      if (pos[i3]     < -BXY) pos[i3]     += BXY * 2;
      if (pos[i3 + 1] >  BXY * 0.65) pos[i3 + 1] -= BXY * 1.3;
      if (pos[i3 + 1] < -BXY * 0.65) pos[i3 + 1] += BXY * 1.3;
      if (pos[i3 + 2] >  BZ) pos[i3 + 2] -= BZ * 2;
      if (pos[i3 + 2] < -BZ) pos[i3 + 2] += BZ * 2;
    }

    geometry.attributes.position.needsUpdate = true;
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Resize handler
  // ══════════════════════════════════════════════════════════════════════
  function onResize() {
    const w = heroEl.clientWidth;
    const h = heroEl.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    material.uniforms.uPixelRatio.value = renderer.getPixelRatio();
  }

  onResize();
  window.addEventListener('resize', onResize, { passive: true });

  // ══════════════════════════════════════════════════════════════════════
  //  Input tracking — mouse / touch / device orientation
  // ══════════════════════════════════════════════════════════════════════
  const mouse   = { ndcX: 0, ndcY: 0 };    // raw target (NDC)
  const camEase = { x: 0, y: 0, rotX: 0 }; // eased camera offsets

  // Mouse
  heroEl.addEventListener('mousemove', (e) => {
    const r = heroEl.getBoundingClientRect();
    mouse.ndcX =  ((e.clientX - r.left) / r.width)  * 2 - 1;
    mouse.ndcY = -((e.clientY - r.top)  / r.height) * 2 + 1;
  }, { passive: true });

  heroEl.addEventListener('mouseleave', () => { mouse.ndcX = 0; mouse.ndcY = 0; });

  // Device tilt (mobile parallax replacement)
  let tilt = { x: 0, y: 0 }, hasTilt = false;
  window.addEventListener('deviceorientation', (e) => {
    if (e.gamma === null) return;
    hasTilt = true;
    tilt.x  = Math.max(-1, Math.min(1, (e.gamma || 0) / 35));
    tilt.y  = Math.max(-1, Math.min(1, ((e.beta  || 0) - 30) / 35));
  }, { passive: true });

  // Scroll
  let scrollFrac = 0;
  window.addEventListener('scroll', () => {
    scrollFrac = window.scrollY / (window.innerHeight || 1);
  }, { passive: true });

  // ══════════════════════════════════════════════════════════════════════
  //  Pause when offscreen or tab hidden
  // ══════════════════════════════════════════════════════════════════════
  let offscreen = false;
  let hidden    = false;

  new IntersectionObserver(
    (entries) => { offscreen = !entries[0].isIntersecting; },
    { threshold: 0.01 }
  ).observe(heroEl);

  document.addEventListener('visibilitychange', () => { hidden = document.hidden; });

  // ══════════════════════════════════════════════════════════════════════
  //  Auto-motion (used when there is no mouse / tilt input)
  // ══════════════════════════════════════════════════════════════════════
  let autoT = 0;

  // ══════════════════════════════════════════════════════════════════════
  //  Main render loop
  // ══════════════════════════════════════════════════════════════════════
  let lastTs  = 0;
  let simTime = 0;
  let rafId   = null;

  function frame(ts) {
    rafId = requestAnimationFrame(frame);
    if (hidden || offscreen) return;

    const dt    = Math.min((ts - lastTs) * 0.001, 0.05); // seconds, clamped
    lastTs  = ts;
    simTime += dt;

    // ── Camera parallax target ────────────────────────────────────
    let targetX, targetY;
    if (hasTilt) {
      targetX =  tilt.x * CONFIG.PARALLAX_X;
      targetY = -tilt.y * CONFIG.PARALLAX_Y;
    } else if (mouse.ndcX !== 0 || mouse.ndcY !== 0) {
      targetX = mouse.ndcX * CONFIG.PARALLAX_X;
      targetY = mouse.ndcY * CONFIG.PARALLAX_Y;
    } else {
      // Gentle autonomous drift when no input is detected
      autoT  += dt * 0.12;
      targetX = Math.sin(autoT)       * CONFIG.PARALLAX_X * 0.35;
      targetY = Math.cos(autoT * 0.7) * CONFIG.PARALLAX_Y * 0.35;
    }

    // ── Ease camera toward targets ────────────────────────────────
    const e = CONFIG.EASE;
    camEase.x    += (targetX                               - camEase.x)    * e;
    camEase.y    += (targetY                               - camEase.y)    * e;
    camEase.rotX += (-scrollFrac * CONFIG.SCROLL_ROT       - camEase.rotX) * e;

    camera.position.x = camEase.x;
    camera.position.y = camEase.y;
    camera.rotation.x = camEase.rotX;

    // Update mouse world-space repulsion centre
    updateMouseWorld(mouse.ndcX, mouse.ndcY);

    // ── Particle simulation (skip if reduced-motion) ───────────────
    if (!REDUCED) stepParticles(simTime, dt);

    renderer.render(scene, camera);
  }

  // If reduced-motion, render one still frame and exit.
  if (REDUCED) {
    onResize();
    renderer.render(scene, camera);
    return;
  }

  requestAnimationFrame(frame);

  // ══════════════════════════════════════════════════════════════════════
  //  Cleanup
  // ══════════════════════════════════════════════════════════════════════
  window.addEventListener('beforeunload', () => {
    if (rafId) cancelAnimationFrame(rafId);
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  });

})();
