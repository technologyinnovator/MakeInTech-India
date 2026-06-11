/**
 * main.js — navigation, scroll reveals, contact form, misc interactions.
 */
(function () {
  'use strict';

  /* ── Helpers ──────────────────────────────────────────────────── */
  const $  = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  /* ── Current year in footer ───────────────────────────────────── */
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ── Nav — add .scrolled class after page scrolls ────────────── */
  const nav = document.getElementById('nav');

  function updateNav() {
    nav.classList.toggle('scrolled', window.scrollY > 40);
  }

  window.addEventListener('scroll', updateNav, { passive: true });
  updateNav();

  /* ── Mobile drawer ────────────────────────────────────────────── */
  const toggle   = document.getElementById('navToggle');
  const drawer   = document.getElementById('navDrawer');
  const overlay  = document.getElementById('drawerOverlay');
  const closeBtn = document.getElementById('drawerClose');

  function openDrawer() {
    drawer.setAttribute('aria-hidden', 'false');
    overlay.classList.add('active');
    toggle.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    drawer.setAttribute('aria-hidden', 'true');
    overlay.classList.remove('active');
    toggle.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }

  toggle?.addEventListener('click', openDrawer);
  closeBtn?.addEventListener('click', closeDrawer);
  overlay?.addEventListener('click', closeDrawer);

  /* Close drawer and scroll when a drawer link is clicked */
  $$('.drawer-link').forEach((link) => {
    link.addEventListener('click', closeDrawer);
  });

  /* Close on Escape */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeDrawer();
  });

  /* ── Scroll-reveal via IntersectionObserver ───────────────────── */
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          revealObserver.unobserve(entry.target); // animate once
        }
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
  );

  $$('.reveal').forEach((el) => revealObserver.observe(el));

  /* ── Active nav link highlighting on scroll ───────────────────── */
  const sections    = $$('section[id]');
  const navAnchors  = $$('.nav-links a');

  const sectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = entry.target.id;
        navAnchors.forEach((a) => {
          a.classList.toggle('active', a.getAttribute('href') === `#${id}`);
        });
      });
    },
    { rootMargin: '-40% 0px -55% 0px' }
  );

  sections.forEach((s) => sectionObserver.observe(s));

  /* ── Contact form — Formspree AJAX submission ─────────────────── */
  const form       = document.getElementById('contactForm');
  const submitBtn  = document.getElementById('submitBtn');
  const statusEl   = document.getElementById('formStatus');

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      /* Basic client-side validation */
      const name    = form.name.value.trim();
      const email   = form.email.value.trim();
      const message = form.message.value.trim();

      if (!name || !email || !message) {
        showStatus('Please fill in all required fields.', 'error');
        return;
      }

      const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRe.test(email)) {
        showStatus('Please enter a valid email address.', 'error');
        return;
      }

      submitBtn.dataset.loading = 'true';
      submitBtn.disabled = true;
      clearStatus();

      try {
        const res = await fetch(form.action, {
          method:  'POST',
          headers: { Accept: 'application/json' },
          body:    new FormData(form),
        });

        if (res.ok) {
          showStatus('Message sent! We\'ll be in touch within 24 hours.', 'success');
          form.reset();
        } else {
          const data = await res.json().catch(() => ({}));
          const msg  = data?.errors?.map((err) => err.message).join(', ')
                       || 'Something went wrong. Please try again or email me directly.';
          showStatus(msg, 'error');
        }
      } catch {
        showStatus('Network error. Please try again or email me directly.', 'error');
      } finally {
        delete submitBtn.dataset.loading;
        submitBtn.disabled = false;
      }
    });
  }

  function showStatus(msg, type) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.className   = `form-status ${type}`;
  }

  function clearStatus() {
    if (!statusEl) return;
    statusEl.textContent = '';
    statusEl.className   = 'form-status';
  }

  /* ── Service card micro-interaction: tilt on hover ────────────── */
  const cards = $$('.service-card');

  cards.forEach((card) => {
    card.addEventListener('mousemove', (e) => {
      const rect  = card.getBoundingClientRect();
      const x     = (e.clientX - rect.left) / rect.width  - 0.5; // -0.5 .. 0.5
      const y     = (e.clientY - rect.top)  / rect.height - 0.5;
      const tiltX = y * -8;  // degrees
      const tiltY = x *  8;
      card.style.transform = `translateY(-6px) perspective(600px) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`;
    });

    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });

  /* ── Smooth scroll for all hash links ─────────────────────────── */
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;

    const target = document.querySelector(link.getAttribute('href'));
    if (!target) return;

    e.preventDefault();
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

})();
