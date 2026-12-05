/* IAI Playground – shared helpers (UI, sound, shapes, confetti) */
(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* Kahoot-style answer colours & shapes: triangle, diamond, circle, square */
  const COLORS = ['#e21b3c', '#1368ce', '#ffa602', '#26890c'];
  const svg = (inner) =>
    `<svg class="shape" viewBox="0 0 32 32" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round">${inner}</svg>`;
  const SHAPES = [
    svg('<path d="M16 4 L29 28 H3 Z"/>'),
    svg('<path d="M16 2 L30 16 L16 30 L2 16 Z"/>'),
    svg('<circle cx="16" cy="16" r="13"/>'),
    svg('<rect x="4" y="4" width="24" height="24" rx="3"/>'),
  ];

  const peerId = (pin) => 'iai-playground-' + pin;

  /* STUN đủ cho cùng mạng LAN và đa số mạng. Khi NAT/tường lửa chặn P2P (khác mạng, 4G, mạng trường/công ty)
     cần thêm máy chủ TURN – khai báo trong js/config.js (window.IAI_CONFIG.iceServers). */
  const CFG = window.IAI_CONFIG || {};
  const STUN = { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:global.stun.twilio.com:3478'] };
  const buildOptions = (extra) => ({
    debug: 1,
    config: { iceCandidatePoolSize: 4, iceServers: [STUN, ...(CFG.iceServers || []), ...extra] },
  });
  const peerOptions = buildOptions([]); // chỉ STUN – dùng khi chưa/không lấy được TURN

  /* Lấy thông tin TURN của Cloudflare (gọi thẳng API hoặc qua Worker – xem js/config.js).
     MỌI lỗi (thiếu token, token sai, mất mạng, quá 5 giây, dữ liệu lạ) đều trả về [] -> chỉ dùng STUN, game vẫn chạy bình thường. */
  const ICE_CACHE = 'iai-ice-v1';
  async function fetchTurn() {
    const cf = CFG.cloudflareTurn; // gọi thẳng API Cloudflare (token nằm trong js/config.js)
    const url = cf && cf.keyId && cf.apiToken
      ? `https://rtc.live.cloudflare.com/v1/turn/keys/${cf.keyId}/credentials/generate-ice-servers`
      : CFG.turnEndpoint;
    if (!url) return [];
    try {
      const c = JSON.parse(sessionStorage.getItem(ICE_CACHE) || 'null');
      if (c && c.url === url && c.exp > Date.now() && Array.isArray(c.servers)) return c.servers;
    } catch { /* ignore */ }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000); // quá 5 giây coi như TURN lỗi -> dùng STUN
    try {
      const init = cf && cf.keyId && cf.apiToken
        ? {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + cf.apiToken, 'Content-Type': 'application/json' },
            body: JSON.stringify({ ttl: cf.ttl || 21600 }),
          }
        : { cache: 'no-store' };
      const r = await fetch(url, { ...init, signal: ctrl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const servers = (Array.isArray(j) ? j : j.iceServers || []).filter((s) => s && s.urls);
      try { sessionStorage.setItem(ICE_CACHE, JSON.stringify({ url, exp: Date.now() + 30 * 60 * 1000, servers })); } catch { /* ignore */ }
      return servers;
    } catch (e) {
      console.warn('[IAI] Không lấy được TURN, dùng STUN thôi:', e.message || e);
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
  let optsPromise = null;
  const turnConfigured = () => !!(CFG.turnEndpoint || (CFG.cloudflareTurn && CFG.cloudflareTurn.keyId && CFG.cloudflareTurn.apiToken));
  const getPeerOptions = () => {
    if (!optsPromise) {
      optsPromise = fetchTurn().then((extra) => {
        if (!extra.length && turnConfigured()) optsPromise = null; // lấy TURN thất bại -> lần sau (tạo phòng/vào phòng) thử lại; lần này dùng STUN
        return buildOptions(extra);
      });
    }
    return optsPromise;
  };
  const fmtPin = (pin) => String(pin).replace(/(\d{3})(\d{3})/, '$1 $2');

  /* ---------- Sound effects (WebAudio, no assets needed) ---------- */
  const Sfx = {
    ctx: null,
    muted: localStorage.getItem('iai-muted') === '1',
    _c() {
      if (!this.ctx) {
        const A = window.AudioContext || window.webkitAudioContext;
        if (!A) return null;
        this.ctx = new A();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    tone(f, d = 0.15, type = 'square', v = 0.07, when = 0) {
      if (this.muted) return;
      const c = this._c();
      if (!c) return;
      const t = c.currentTime + when;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + d + 0.03);
    },
    seq(notes, step = 0.12, type = 'triangle', v = 0.1) {
      notes.forEach((n, i) => n && this.tone(n, step * 1.7, type, v, i * step));
    },
    pop() { this.seq([523, 784], 0.07); },
    join() { this.seq([659, 880], 0.08); },
    tick() { this.tone(880, 0.06, 'square', 0.035); },
    start() { this.seq([392, 523, 659, 784, 1046], 0.1); },
    correct() { this.seq([523, 659, 784, 1046], 0.1, 'triangle', 0.13); },
    wrong() { this.seq([311, 233], 0.18, 'sawtooth', 0.06); },
    timeup() { this.seq([440, 349, 262], 0.15, 'square', 0.05); },
    fanfare() { this.seq([523, 523, 523, 659, 784, 0, 659, 784, 1046], 0.13, 'triangle', 0.13); },
    toggle() {
      this.muted = !this.muted;
      localStorage.setItem('iai-muted', this.muted ? '1' : '0');
      return this.muted;
    },
  };

  function bindMute(btn) {
    if (!btn) return;
    const paint = () => (btn.textContent = Sfx.muted ? '🔇' : '🔊');
    paint();
    btn.addEventListener('click', () => { Sfx.toggle(); paint(); if (!Sfx.muted) Sfx.pop(); });
  }

  /* ---------- UI helpers ---------- */
  function toast(msg, ms = 2800) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  function mountBackground() {
    const el = document.createElement('div');
    el.className = 'bg-scene';
    for (let i = 0; i < 18; i++) {
      const s = document.createElement('span');
      s.className = 'bg-shape';
      s.innerHTML = SHAPES[i % 4];
      const size = 40 + Math.random() * 90;
      s.style.cssText =
        `left:${Math.random() * 100}%;width:${size}px;height:${size}px;` +
        `animation-duration:${20 + Math.random() * 30}s;animation-delay:-${Math.random() * 40}s`;
      el.appendChild(s);
    }
    document.body.prepend(el);
  }

  function confetti(n = 140) {
    const box = document.createElement('div');
    box.className = 'confetti-box';
    const cols = ['#e21b3c', '#1368ce', '#ffa602', '#3ddc5a', '#ff4fa3', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      const w = 6 + Math.random() * 8;
      p.style.cssText =
        `left:${Math.random() * 100}%;width:${w}px;height:${w * 1.6}px;background:${cols[i % cols.length]};` +
        `animation-duration:${2.5 + Math.random() * 3}s;animation-delay:${Math.random() * 1.5}s`;
      box.appendChild(p);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 8000);
  }

  function countUp(el, from, to, ms = 900) {
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* Cute cartoon mascot */
  const mascot = () => `
  <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" class="w-full h-full">
    <g stroke="#1b0b3a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
      <line x1="100" y1="30" x2="100" y2="54"/>
      <circle cx="100" cy="24" r="11" fill="#ff4fa3"/>
      <rect x="12" y="92" width="22" height="42" rx="11" fill="#1368ce"/>
      <rect x="166" y="92" width="22" height="42" rx="11" fill="#1368ce"/>
      <rect x="30" y="50" width="140" height="124" rx="52" fill="#ffc21a"/>
      <ellipse cx="72" cy="102" rx="18" ry="22" fill="#fff"/>
      <ellipse cx="128" cy="102" rx="18" ry="22" fill="#fff"/>
      <circle cx="77" cy="107" r="9" fill="#1b0b3a"/>
      <circle cx="123" cy="107" r="9" fill="#1b0b3a"/>
      <path d="M78 136 Q100 164 122 136 Z" fill="#e21b3c"/>
    </g>
    <circle cx="48" cy="132" r="9" fill="#ff4fa3" opacity=".7"/>
    <circle cx="152" cy="132" r="9" fill="#ff4fa3" opacity=".7"/>
    <circle cx="80" cy="99" r="3.5" fill="#fff"/><circle cx="126" cy="99" r="3.5" fill="#fff"/>
  </svg>`;

  window.IAI = { $, $$, esc, COLORS, SHAPES, peerId, peerOptions, getPeerOptions, fmtPin, Sfx, bindMute, toast, mountBackground, confetti, countUp, mascot };

  document.addEventListener('DOMContentLoaded', mountBackground);
})();
