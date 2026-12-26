(() => {
  "use strict";

  const CFG = window.INVITATION_CONFIG || {};

  /* =====================================================================
     1. APLICAR CONFIGURACIÓN EDITABLE AL DOM
     ===================================================================== */
  function hydrateConfig() {
    document.querySelectorAll("[data-bind]").forEach((el) => {
      const key = el.getAttribute("data-bind");
      if (CFG[key]) el.textContent = CFG[key];
    });

    if (CFG.clubCustomLogo) {
      const slot = document.getElementById("custom-club-logo-slot");
      const img = document.getElementById("custom-club-logo-img");
      if (slot && img) {
        img.src = CFG.clubCustomLogo;
        slot.classList.remove("hidden");
      }
    }
  }

  /* =====================================================================
     2. MOTOR DE SONIDO (CANTO TEMA MP3 CON FADE-IN O PAD CINEMATOGRÁFICO)
     ===================================================================== */
  class EpicAudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.padNodes = [];
      this.playing = false;
      this.fadeTimer = null;
      this.audioEl = null;
      this.trackUrl = (CFG.audio && CFG.audio.trackUrl) ? CFG.audio.trackUrl.trim() : "";
      this.targetVol = Math.max(0.05, Math.min(1, CFG.audio?.volume ?? 0.45));
      this.startAt = Math.max(0, Number(CFG.audio?.startAtSeconds || 0));
      this.didSeekStart = false;

      if (this.trackUrl) {
        this.audioEl = new Audio(this.trackUrl);
        this.audioEl.loop = CFG.audio?.loop !== false;
        this.audioEl.preload = "auto";
        this.audioEl.volume = 0;
      }

      this.btn = document.getElementById("audio-toggle");
      if (this.btn) {
        this.btn.addEventListener("click", () => this.toggle());
      }
    }

    init() {
      if (this.ctx) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0001;
      this.master.connect(this.ctx.destination);
    }

    fadeTrackTo(goalVol, durationMs, onDone) {
      if (!this.audioEl) return;
      if (this.fadeTimer) clearInterval(this.fadeTimer);
      const startVol = this.audioEl.volume;
      const steps = 20;
      const stepMs = Math.max(15, durationMs / steps);
      let step = 0;
      this.fadeTimer = setInterval(() => {
        step += 1;
        const p = Math.min(1, step / steps);
        this.audioEl.volume = Math.max(0, Math.min(1, startVol + (goalVol - startVol) * p));
        if (p >= 1) {
          clearInterval(this.fadeTimer);
          this.fadeTimer = null;
          if (onDone) onDone();
        }
      }, stepMs);
    }

    startAmbient() {
      // Si hay un canto tema MP3 configurado, reproducirlo con fade-in suave
      if (this.audioEl) {
        if (this.playing) return;
        const beginPlay = () => {
          if (!this.didSeekStart && this.startAt > 0 && Number.isFinite(this.audioEl.duration)) {
            this.audioEl.currentTime = Math.min(this.startAt, Math.max(0, this.audioEl.duration - 2));
            this.didSeekStart = true;
          }
          this.audioEl.volume = 0.01;
          const playPromise = this.audioEl.play();
          if (playPromise && typeof playPromise.then === "function") {
            playPromise
              .then(() => {
                this.playing = true;
                this.updateUI();
                this.fadeTrackTo(this.targetVol, 1600);
              })
              .catch(() => {
                // Si falló la carga del archivo MP3, usar respaldo cinematográfico
                this.audioEl = null;
                this.startSynthPad();
              });
          } else {
            this.playing = true;
            this.updateUI();
            this.fadeTrackTo(this.targetVol, 1600);
          }
        };

        if (this.audioEl.readyState >= 1 || this.startAt === 0) {
          beginPlay();
        } else {
          this.audioEl.addEventListener("loadedmetadata", beginPlay, { once: true });
          this.audioEl.load();
        }
        return;
      }

      this.startSynthPad();
    }

    startSynthPad() {
      try {
        this.init();
        if (!this.ctx) return;
        if (this.ctx.state === "suspended") this.ctx.resume();
        if (this.playing) return;

        const now = this.ctx.currentTime;
        const freqs = [73.42, 110.0, 146.83, 185.0, 220.0];
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(520, now);
        filter.Q.value = 1.1;
        filter.connect(this.master);

        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        lfo.frequency.value = 0.14;
        lfoGain.gain.value = 170;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start(now);

        this.padNodes = [lfo];
        freqs.forEach((f, idx) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = idx % 2 === 0 ? "triangle" : "sine";
          osc.frequency.value = f;
          osc.detune.value = (idx - 2) * 3.5;
          gain.gain.value = idx === 0 ? 0.22 : 0.11;
          osc.connect(gain);
          gain.connect(filter);
          osc.start(now);
          this.padNodes.push(osc);
        });

        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(0.0001, now);
        this.master.gain.exponentialRampToValueAtTime(0.18, now + 2.2);

        this.playing = true;
        this.updateUI();
      } catch (_) {}
    }

    stopAmbient() {
      if (!this.playing) return;

      if (this.audioEl) {
        this.playing = false;
        this.updateUI();
        this.fadeTrackTo(0, 450, () => {
          try { this.audioEl.pause(); } catch (_) {}
        });
        return;
      }

      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(Math.max(this.master.gain.value, 0.001), now);
      this.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      const nodes = this.padNodes.slice();
      this.padNodes = [];
      setTimeout(() => {
        nodes.forEach((n) => { try { n.stop(); } catch (_) {} });
      }, 650);
      this.playing = false;
      this.updateUI();
    }

    toggle() {
      if (this.playing) this.stopAmbient();
      else this.startAmbient();
    }

    playRevealChime() {
      if (this.audioEl) return; // Si hay canto tema MP3, dejamos que entre limpio sin encimarlo
      try {
        this.init();
        if (!this.ctx) return;
        if (this.ctx.state === "suspended") this.ctx.resume();
        const now = this.ctx.currentTime;
        const notes = [293.66, 369.99, 440.0, 587.33];
        notes.forEach((freq, i) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(freq, now + i * 0.09);
          gain.gain.setValueAtTime(0.0001, now + i * 0.09);
          gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.09 + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 1.6);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now + i * 0.09);
          osc.stop(now + i * 0.09 + 1.7);
        });
      } catch (_) {}
    }

    playVictoryFanfare() {
      if (!this.playing || this.audioEl) return;
      try {
        const now = this.ctx.currentTime;
        const chord = [293.66, 440.0, 587.33, 739.99, 880.0];
        chord.forEach((freq, i) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = i < 2 ? "sawtooth" : "triangle";
          const filter = this.ctx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.value = 1800;

          osc.frequency.setValueAtTime(freq, now + i * 0.07);
          gain.gain.setValueAtTime(0.0001, now + i * 0.07);
          gain.gain.exponentialRampToValueAtTime(0.085, now + i * 0.07 + 0.06);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.07 + 2.4);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now + i * 0.07);
          osc.stop(now + i * 0.07 + 2.5);
        });
      } catch (_) {}
    }

    updateUI() {
      if (!this.btn) return;
      this.btn.classList.toggle("playing", this.playing);
      const label = this.btn.querySelector(".audio-label");
      if (label) label.textContent = this.playing ? (this.audioEl ? "Música ON" : "Sonido ON") : "Música";
    }
  }

  const audio = new EpicAudioEngine();

  /* =====================================================================
     3. MOTOR DE PARTÍCULAS ESTELARES, CHISPAS Y EXPLOSIÓN DE CELEBRACIÓN
     ===================================================================== */
  const fxCanvas = document.getElementById("fx-canvas");
  const fxCtx = fxCanvas ? fxCanvas.getContext("2d") : null;
  let W = window.innerWidth;
  let H = window.innerHeight;
  let stars = [];
  let embers = [];
  let bursts = [];
  let shockwaves = [];

  function resizeFx() {
    if (!fxCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    fxCanvas.width = Math.floor(W * dpr);
    fxCanvas.height = Math.floor(H * dpr);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initParticles() {
    const starCount = W < 640 ? 45 : 85;
    const emberCount = W < 640 ? 22 : 42;
    stars = Array.from({ length: starCount }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 1.5 + 0.4,
      a: Math.random() * 0.65 + 0.15,
      tw: Math.random() * 0.02 + 0.006,
      phase: Math.random() * Math.PI * 2
    }));
    embers = Array.from({ length: emberCount }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 2.2 + 0.9,
      vy: -(Math.random() * 0.45 + 0.18),
      vx: (Math.random() - 0.5) * 0.25,
      a: Math.random() * 0.55 + 0.18,
      hue: Math.random() > 0.25 ? 43 : 212
    }));
  }

  function triggerCelebrationBurst(originX, originY) {
    const cx = originX ?? W * 0.5;
    const cy = originY ?? H * 0.5;

    shockwaves.push({ x: cx, y: cy, r: 10, maxR: Math.max(W, H) * 0.65, alpha: 0.9 });
    setTimeout(() => {
      shockwaves.push({ x: cx, y: cy, r: 10, maxR: Math.max(W, H) * 0.5, alpha: 0.65 });
    }, 140);

    const colors = ["#FFF2BE", "#F5C451", "#E09A1F", "#5CA4FF", "#FFFFFF", "#3FE39C"];
    const total = W < 640 ? 95 : 155;
    for (let i = 0; i < total; i++) {
      const angle = (Math.PI * 2 * i) / total + (Math.random() - 0.5) * 0.35;
      const speed = Math.random() * 9.5 + 2.8;
      bursts.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - Math.random() * 2.6,
        size: Math.random() * 4.5 + 2.2,
        color: colors[i % colors.length],
        alpha: 1,
        decay: Math.random() * 0.012 + 0.008,
        star: i % 3 === 0,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.18
      });
    }
  }

  function drawStarShape(ctx, x, y, r, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function renderFxLoop(ts) {
    if (!fxCtx) return;
    fxCtx.clearRect(0, 0, W, H);

    const scrollOffset = (window.scrollY || 0) * 0.12;

    // Estrellas suaves
    for (const s of stars) {
      const twinkle = 0.5 + 0.5 * Math.sin(ts * s.tw * 0.05 + s.phase);
      const sy = ((s.y - scrollOffset) % H + H) % H;
      fxCtx.fillStyle = `rgba(255, 244, 210, ${(s.a * twinkle).toFixed(3)})`;
      fxCtx.beginPath();
      fxCtx.arc(s.x, sy, s.r, 0, Math.PI * 2);
      fxCtx.fill();
    }

    // Chispas ascendentes doradas / zafiro
    for (const e of embers) {
      e.y += e.vy;
      e.x += e.vx + Math.sin(ts * 0.001 + e.y * 0.02) * 0.14;
      if (e.y < -12) {
        e.y = H + 12;
        e.x = Math.random() * W;
      }
      fxCtx.fillStyle = `hsla(${e.hue}, 95%, 72%, ${e.a})`;
      fxCtx.beginPath();
      fxCtx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      fxCtx.fill();
    }

    // Ondas expansivas de aceptación
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.r += (sw.maxR - sw.r) * 0.09 + 6;
      sw.alpha *= 0.93;
      if (sw.alpha < 0.02) {
        shockwaves.splice(i, 1);
        continue;
      }
      fxCtx.strokeStyle = `rgba(245, 196, 81, ${sw.alpha.toFixed(3)})`;
      fxCtx.lineWidth = 2.5;
      fxCtx.beginPath();
      fxCtx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      fxCtx.stroke();
    }

    // Explosión de chispas / estrellas
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.x += b.vx;
      b.y += b.vy;
      b.vy += 0.11; // gravedad sutil
      b.vx *= 0.985;
      b.alpha -= b.decay;
      b.rot += b.vrot;
      if (b.alpha <= 0) {
        bursts.splice(i, 1);
        continue;
      }
      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, b.alpha);
      fxCtx.fillStyle = b.color;
      if (b.star) {
        drawStarShape(fxCtx, b.x, b.y, b.size * 1.4, b.rot);
      } else {
        fxCtx.beginPath();
        fxCtx.arc(b.x, b.y, b.size * 0.65, 0, Math.PI * 2);
        fxCtx.fill();
      }
      fxCtx.restore();
    }

    requestAnimationFrame(renderFxLoop);
  }

  /* =====================================================================
     4. TELÓN DE APERTURA (ABRIR INVITACIÓN)
     ===================================================================== */
  function setupIntroGate() {
    const gate = document.getElementById("intro-gate");
    const openBtn = document.getElementById("open-invitation-btn");
    if (!gate || !openBtn) {
      document.body.classList.remove("locked");
      document.body.classList.add("revealed");
      return;
    }

    openBtn.addEventListener("click", (ev) => {
      const rect = openBtn.getBoundingClientRect();
      triggerCelebrationBurst(rect.left + rect.width / 2, rect.top + rect.height / 2);
      audio.playRevealChime();
      audio.startAmbient();

      gate.classList.add("is-leaving");
      document.body.classList.remove("locked");
      document.body.classList.add("revealed");

      setTimeout(() => {
        gate.remove();
      }, 1000);
    });
  }

  /* =====================================================================
     5. PARALLAX MULTICAPA (SCROLL + MOUSE + 3D TILT)
     ===================================================================== */
  function setupParallaxAndReveal() {
    const topbar = document.getElementById("topbar");
    const parallaxLayers = Array.from(document.querySelectorAll("[data-parallax-speed]"));
    const emblemCard = document.getElementById("emblem-3d-card");

    let targetMX = 0;
    let targetMY = 0;
    let smoothMX = 0;
    let smoothMY = 0;

    window.addEventListener("pointermove", (e) => {
      targetMX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetMY = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });

    // Soporte sutil de giroscopio en celular
    window.addEventListener("deviceorientation", (e) => {
      if (e.gamma == null || e.beta == null) return;
      targetMX = Math.max(-1, Math.min(1, e.gamma / 30));
      targetMY = Math.max(-1, Math.min(1, (e.beta - 45) / 35));
    }, { passive: true });

    function updateParallax() {
      const scrollY = window.scrollY || 0;
      if (topbar) topbar.classList.toggle("scrolled", scrollY > 40);

      smoothMX += (targetMX - smoothMX) * 0.08;
      smoothMY += (targetMY - smoothMY) * 0.08;

      parallaxLayers.forEach((layer) => {
        const speed = parseFloat(layer.getAttribute("data-parallax-speed")) || 0;
        const tilt = parseFloat(layer.getAttribute("data-tilt-depth")) || 0;
        const parent = layer.parentElement;
        const rect = parent ? parent.getBoundingClientRect() : { top: 0 };
        const py = -rect.top * speed;
        const tx = smoothMX * tilt;
        const ty = smoothMY * (tilt * 0.6);
        layer.style.transform = `translate3d(${tx.toFixed(1)}px, ${(py + ty).toFixed(1)}px, 0)`;
      });

      if (emblemCard) {
        const rx = (-smoothMY * 12).toFixed(2);
        const ry = (smoothMX * 14).toFixed(2);
        emblemCard.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
      }

      requestAnimationFrame(updateParallax);
    }
    requestAnimationFrame(updateParallax);

    // Tilt 3D interactivo para tarjetas de las 6 estrellas
    document.querySelectorAll(".tilt-card").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        card.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
        card.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
        const rotY = (x - 0.5) * 10;
        const rotX = (0.5 - y) * 10;
        card.style.transform = `perspective(800px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-4px)`;
      });
      card.addEventListener("pointerleave", () => {
        card.style.transform = "";
      });
    });

    // Scroll Reveal con IntersectionObserver
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const delay = parseInt(entry.target.getAttribute("data-delay") || "0", 10);
            setTimeout(() => entry.target.classList.add("in-view"), delay);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14 }
    );
    document.querySelectorAll(".reveal-up").forEach((el) => observer.observe(el));
  }

  /* =====================================================================
     6. CUENTA REGRESIVA EN VIVO
     ===================================================================== */
  function setupCountdown() {
    const targetMs = Date.parse(CFG.countdownTargetISO || "");
    const wrap = document.getElementById("countdown-wrap");
    if (!wrap || Number.isNaN(targetMs)) return;

    const elD = document.getElementById("cd-days");
    const elH = document.getElementById("cd-hours");
    const elM = document.getElementById("cd-mins");
    const elS = document.getElementById("cd-secs");

    const pad = (n) => String(Math.max(0, n)).padStart(2, "0");

    function tick() {
      const diff = targetMs - Date.now();
      if (diff <= 0) {
        elD.textContent = "00";
        elH.textContent = "00";
        elM.textContent = "00";
        elS.textContent = "00";
        return;
      }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      elD.textContent = pad(d);
      elH.textContent = pad(h);
      elM.textContent = pad(m);
      elS.textContent = pad(s);
    }

    tick();
    setInterval(tick, 1000);
  }

  /* =====================================================================
     7. GENERADOR DE PASE OFICIAL DE ASPIRANTE (1080×1920 HISTORIA HD)
     ===================================================================== */
  function loadImageSafe(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const words = text.trim().split(/\s+/);
    const lines = [];
    let current = "";
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawMiniStar(ctx, cx, cy, outerR, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    const innerR = outerR * 0.44;
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  async function renderAspirantPass(canvas, aspirantName, phrase, folio) {
    const ctx = canvas.getContext("2d");
    const CW = 1080;
    const CH = 1920;
    canvas.width = CW;
    canvas.height = CH;

    // Asegurar fuentes cargadas
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (_) {}
    }

    const [bgImg, gmLogo, jaLogo, iasdLogo, clubLogo] = await Promise.all([
      loadImageSafe("assets/images/hero_summit_bg.jpg"),
      loadImageSafe(CFG.logos?.guiasMayores || "assets/logos/badge_guias_mayores.png"),
      loadImageSafe(CFG.logos?.ja || "assets/logos/logo_ja_outlined.png"),
      loadImageSafe(CFG.logos?.iasd || "assets/logos/logo_iasd_white.png"),
      loadImageSafe(CFG.clubCustomLogo)
    ]);

    // 1. Fondo base azul noche profundo
    const baseGrad = ctx.createLinearGradient(0, 0, 0, CH);
    baseGrad.addColorStop(0, "#050B18");
    baseGrad.addColorStop(0.5, "#0B1B3F");
    baseGrad.addColorStop(1, "#040812");
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, CW, CH);

    // 2. Foto cinematográfica de montaña (cover)
    if (bgImg) {
      const imgRatio = bgImg.width / bgImg.height;
      const canRatio = CW / CH;
      let dw, dh, dx, dy;
      if (imgRatio > canRatio) {
        dh = CH;
        dw = dh * imgRatio;
        dx = (CW - dw) / 2;
        dy = 0;
      } else {
        dw = CW;
        dh = dw / imgRatio;
        dx = 0;
        dy = (CH - dh) / 2;
      }
      ctx.save();
      ctx.globalAlpha = 0.62;
      ctx.drawImage(bgImg, dx, dy, dw, dh);
      ctx.restore();
    }

    // 3. Velo de contraste y halo dorado superior
    const veil = ctx.createLinearGradient(0, 0, 0, CH);
    veil.addColorStop(0, "rgba(4, 9, 22, 0.78)");
    veil.addColorStop(0.32, "rgba(8, 20, 48, 0.48)");
    veil.addColorStop(0.7, "rgba(6, 15, 36, 0.78)");
    veil.addColorStop(1, "rgba(3, 7, 16, 0.96)");
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, CW, CH);

    const halo = ctx.createRadialGradient(CW / 2, 470, 30, CW / 2, 470, 420);
    halo.addColorStop(0, "rgba(245, 196, 81, 0.36)");
    halo.addColorStop(0.5, "rgba(42, 108, 218, 0.16)");
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, CW, CH);

    // 4. Marco doble dorado de gala
    const goldStroke = ctx.createLinearGradient(0, 0, CW, CH);
    goldStroke.addColorStop(0, "#FFF0BE");
    goldStroke.addColorStop(0.45, "#F5C451");
    goldStroke.addColorStop(0.75, "#B67A16");
    goldStroke.addColorStop(1, "#FFE498");

    ctx.strokeStyle = goldStroke;
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, 52, 52, CW - 104, CH - 104, 44);
    ctx.stroke();

    ctx.strokeStyle = "rgba(245, 196, 81, 0.3)";
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 74, 74, CW - 148, CH - 148, 34);
    ctx.stroke();

    // 5. Estrellas sutiles decorativas
    for (let i = 0; i < 6; i++) {
      const x = 290 + i * 100;
      drawMiniStar(ctx, x, 148, i === 2 || i === 3 ? 11 : 8, "rgba(245, 196, 81, 0.85)");
    }

    // 6. Encabezado institucional
    ctx.textAlign = "center";
    ctx.fillStyle = "#F5C451";
    ctx.font = "800 26px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText((CFG.churchName || "IGLESIA ADVENTISTA LÓPEZ MATEOS").toUpperCase(), CW / 2, 224);

    ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
    ctx.font = "600 22px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(`PASE OFICIAL DE ASPIRANTE • TEMPORADA ${CFG.seasonYear || "2027"}`, CW / 2, 268);

    // 7. Anillo astral + Insignia Oficial de Guías Mayores
    ctx.save();
    ctx.strokeStyle = "rgba(245, 196, 81, 0.45)";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 10]);
    ctx.beginPath();
    ctx.arc(CW / 2, 485, 182, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    if (gmLogo) {
      const badgeSize = 278;
      ctx.save();
      ctx.shadowColor = "rgba(245, 196, 81, 0.45)";
      ctx.shadowBlur = 40;
      ctx.drawImage(gmLogo, CW / 2 - badgeSize / 2, 485 - badgeSize / 2, badgeSize, badgeSize);
      ctx.restore();
    }

    if (clubLogo) {
      const cw = 110;
      const ch = (clubLogo.height / clubLogo.width) * cw;
      ctx.drawImage(clubLogo, CW - 220, 320, cw, ch);
    }

    // 8. Sello "DESAFÍO ACEPTADO"
    drawRoundedRect(ctx, CW / 2 - 225, 715, 450, 62, 31);
    ctx.fillStyle = "rgba(46, 204, 135, 0.18)";
    ctx.fill();
    ctx.strokeStyle = "rgba(85, 235, 168, 0.75)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = "#9BF8CE";
    ctx.font = "800 26px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("✓   DESAFÍO ACEPTADO", CW / 2, 756);

    // 9. Títulos principales
    ctx.fillStyle = "#E6EFFC";
    ctx.font = "700 32px 'Cinzel', Georgia, serif";
    ctx.fillText("ASPIRANTE A GUÍA MAYOR", CW / 2, 855);

    // 10. Nombre del Aspirante (tamaño dinámico para que siempre luzca épico)
    const cleanName = aspirantName.trim().toUpperCase();
    let nameFontSize = 74;
    ctx.font = `900 ${nameFontSize}px 'Cinzel', Georgia, serif`;
    while (ctx.measureText(cleanName).width > 880 && nameFontSize > 42) {
      nameFontSize -= 4;
      ctx.font = `900 ${nameFontSize}px 'Cinzel', Georgia, serif`;
    }
    const nameLines = wrapCanvasText(ctx, cleanName, 880);
    const nameGrad = ctx.createLinearGradient(0, 900, 0, 1080);
    nameGrad.addColorStop(0, "#FFFFFF");
    nameGrad.addColorStop(0.55, "#FFF0BE");
    nameGrad.addColorStop(1, "#E4A426");
    ctx.fillStyle = nameGrad;
    ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
    ctx.shadowBlur = 22;

    let nameY = nameLines.length > 1 ? 950 : 985;
    nameLines.forEach((line) => {
      ctx.fillText(line, CW / 2, nameY);
      nameY += nameFontSize * 1.18;
    });
    ctx.shadowBlur = 0;

    // Separador dorado
    const sepY = Math.max(1055, nameY + 18);
    const lineGrad = ctx.createLinearGradient(220, sepY, 860, sepY);
    lineGrad.addColorStop(0, "rgba(245,196,81,0)");
    lineGrad.addColorStop(0.5, "rgba(245,196,81,0.95)");
    lineGrad.addColorStop(1, "rgba(245,196,81,0)");
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(220, sepY);
    ctx.lineTo(860, sepY);
    ctx.stroke();

    // 11. Nombre del club + frase personal
    ctx.fillStyle = "#F5C451";
    ctx.font = "800 44px 'Cinzel', Georgia, serif";
    ctx.fillText((CFG.clubName || "CLUB EBEN-EZER").toUpperCase(), CW / 2, sepY + 72);

    ctx.fillStyle = "rgba(246, 248, 253, 0.9)";
    ctx.font = "italic 600 30px 'Plus Jakarta Sans', sans-serif";
    const phraseLines = wrapCanvasText(ctx, `“${phrase}”`, 820);
    let py = sepY + 136;
    phraseLines.forEach((l) => {
      ctx.fillText(l, CW / 2, py);
      py += 42;
    });

    // 12. Tarjeta de cita / folio
    const boxY = 1365;
    drawRoundedRect(ctx, 120, boxY, CW - 240, 195, 28);
    ctx.fillStyle = "rgba(7, 17, 40, 0.82)";
    ctx.fill();
    ctx.strokeStyle = "rgba(245, 196, 81, 0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#F5C451";
    ctx.font = "800 22px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("INICIO DE ACTIVIDADES", CW / 2, boxY + 52);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 30px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(`${CFG.eventDateText || ""}  •  ${CFG.eventTimeText || ""}`, CW / 2, boxY + 102);

    ctx.fillStyle = "rgba(220, 232, 250, 0.78)";
    ctx.font = "600 24px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(`FOLIO OFICIAL: ${folio}`, CW / 2, boxY + 154);

    // 13. Pie con logos institucionales (IASD + JA)
    const footerY = 1655;
    if (iasdLogo) {
      const h = 88;
      const w = (iasdLogo.width / iasdLogo.height) * h;
      ctx.drawImage(iasdLogo, CW / 2 - w - 36, footerY, w, h);
    }
    if (jaLogo) {
      const h = 86;
      const w = (jaLogo.width / jaLogo.height) * h;
      ctx.drawImage(jaLogo, CW / 2 + 36, footerY + 2, w, h);
    }

    ctx.fillStyle = "rgba(245, 196, 81, 0.82)";
    ctx.font = "600 22px 'Cinzel', Georgia, serif";
    ctx.fillText(CFG.clubMeaning || "«Hasta aquí nos ayudó Jehová» — 1 Samuel 7:12", CW / 2, 1812);
  }

  /* =====================================================================
     8. FLUJO INTERACTIVO DE "ACEPTO EL DESAFÍO"
     ===================================================================== */
  function setupChallengeFlow() {
    const form = document.getElementById("accept-form");
    const nameInput = document.getElementById("aspirante-nombre");
    const phraseSelect = document.getElementById("aspirante-frase");
    const errorEl = document.getElementById("name-error");

    const formView = document.getElementById("challenge-form-view");
    const acceptedView = document.getElementById("challenge-accepted-view");
    const nameDisplay = document.getElementById("accepted-name-display");
    const passCanvas = document.getElementById("pass-preview-canvas");
    const downloadBtn = document.getElementById("download-pass-btn");
    const whatsappBtn = document.getElementById("whatsapp-confirm-btn");
    const shareBtn = document.getElementById("share-pass-btn");
    const editBtn = document.getElementById("edit-name-btn");

    if (!form) return;

    let currentAspirant = "";
    let currentFolio = "";

    function generateFolio(name) {
      let hash = 0;
      for (let i = 0; i < name.length; i++) {
        hash = (hash * 31 + name.charCodeAt(i)) % 900;
      }
      const num = String(100 + hash).padStart(3, "0");
      return `GM-EE-${CFG.seasonYear || "2027"}-${num}`;
    }

    function buildWhatsAppUrl(name, phrase, folio) {
      const phone = (CFG.whatsappNumber || "").replace(/\D/g, "");
      const msg =
        `¡Hola! Soy *${name}* y acabo de *ACEPTAR EL DESAFÍO* de entrar como Aspirante a Guía Mayor en el *${CFG.clubName || "Club Eben-Ezer"}* (${CFG.churchName || "Iglesia López Mateos"}). 🔥⭐\n\n` +
        `💬 _"${phrase}"_\n` +
        `🪪 Folio: *${folio}*\n\n` +
        `¡Cuenten conmigo para esta nueva temporada!`;
      const encoded = encodeURIComponent(msg);
      return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const rawName = (nameInput.value || "").trim();
      if (rawName.length < 3) {
        errorEl.textContent = "Por favor escribe tu nombre para emitir tu Pase Oficial.";
        nameInput.focus();
        return;
      }
      errorEl.textContent = "";

      const phrase = phraseSelect.value;
      const folio = generateFolio(rawName);
      currentAspirant = rawName;
      currentFolio = folio;

      // Celebración épica inmediata
      const btn = document.getElementById("accept-challenge-btn");
      const rect = btn.getBoundingClientRect();
      triggerCelebrationBurst(rect.left + rect.width / 2, rect.top + rect.height / 2);
      setTimeout(() => triggerCelebrationBurst(W * 0.28, H * 0.35), 260);
      setTimeout(() => triggerCelebrationBurst(W * 0.72, H * 0.35), 440);
      audio.playVictoryFanfare();

      // Mostrar vista aceptada
      nameDisplay.textContent = rawName;
      whatsappBtn.href = buildWhatsAppUrl(rawName, phrase, folio);

      formView.classList.add("hidden");
      acceptedView.classList.remove("hidden");

      // Dibujar pase en alta definición
      await renderAspirantPass(passCanvas, rawName, phrase, folio);

      // Mostrar botón Compartir nativo si el navegador móvil lo soporta
      if (navigator.canShare) {
        shareBtn.classList.remove("hidden");
      }

      document.getElementById("challenge-card").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    downloadBtn.addEventListener("click", () => {
      try {
        const safeFile = currentAspirant
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-zA-Z0-9]+/g, "_")
          .replace(/^_|_$/g, "");
        const link = document.createElement("a");
        link.download = `Pase_GuiaMayor_EbenEzer_${safeFile || "Aspirante"}.png`;
        link.href = passCanvas.toDataURL("image/png");
        link.click();
      } catch (err) {
        alert("Para descargar el PNG directamente, abre la página desde tu enlace web (GitHub Pages / Netlify) o un servidor local.");
      }
    });

    shareBtn.addEventListener("click", async () => {
      try {
        passCanvas.toBlob(async (blob) => {
          if (!blob) return;
          const file = new File([blob], `Pase_EbenEzer_${currentFolio}.png`, { type: "image/png" });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: "Acepté el Desafío — Guías Mayores Club Eben-Ezer",
              text: `¡Acepté el desafío de ser Aspirante a Guía Mayor en el ${CFG.clubName}!`,
              files: [file]
            });
          }
        }, "image/png");
      } catch (_) {}
    });

    editBtn.addEventListener("click", () => {
      acceptedView.classList.add("hidden");
      formView.classList.remove("hidden");
      nameInput.focus();
    });
  }

  /* =====================================================================
     INICIALIZACIÓN
     ===================================================================== */
  window.addEventListener("DOMContentLoaded", () => {
    hydrateConfig();
    resizeFx();
    initParticles();
    requestAnimationFrame(renderFxLoop);
    setupIntroGate();
    setupParallaxAndReveal();
    setupCountdown();
    setupChallengeFlow();
  });

  window.addEventListener("resize", () => {
    resizeFx();
    initParticles();
  });
})();
