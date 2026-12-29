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
      this.analyser = null;
      this.freqData = null;
      this.mediaConnected = false;
      this.trackUrl = (CFG.audio && CFG.audio.trackUrl) ? CFG.audio.trackUrl.trim() : "";
      this.targetVol = Math.max(0.05, Math.min(1, CFG.audio?.volume ?? 0.55));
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
          this.attachAnalyser();
          beginPlay();
        } else {
          this.audioEl.addEventListener("loadedmetadata", () => {
            this.attachAnalyser();
            beginPlay();
          }, { once: true });
          this.audioEl.load();
        }
        return;
      }
      this.startSynthPad();
    }

    attachAnalyser() {
      if (this.mediaConnected || !this.audioEl) return;
      try {
        this.init();
        if (!this.ctx) return;
        const src = this.ctx.createMediaElementSource(this.audioEl);
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 64;
        this.analyser.smoothingTimeConstant = 0.82;
        src.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
        this.mediaConnected = true;
      } catch (_) {
        this.analyser = null;
      }
    }

    getBeatEnergy() {
      if (!this.playing) return 0;
      if (this.analyser && this.freqData) {
        this.analyser.getByteFrequencyData(this.freqData);
        // Promedio de graves (primeras 6 bandas) para pulso musical suave
        let sum = 0;
        for (let i = 0; i < 6; i++) sum += this.freqData[i];
        return (sum / (6 * 255));
      }
      return 0;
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
      if (this.audioEl) return;
      try {
        this.init();
        if (!this.ctx) return;
        if (this.ctx.state === "suspended") this.ctx.resume();
        const now = this.ctx.currentTime;
        [293.66, 369.99, 440.0, 587.33].forEach((freq, i) => {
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
        [293.66, 440.0, 587.33, 739.99, 880.0].forEach((freq, i) => {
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
     3. MOTOR 3D ESTELAR (Z-DEPTH STARFIELD + WARP + CHISPAS + CELEBRACIÓN)
     ===================================================================== */
  const fxCanvas = document.getElementById("fx-canvas");
  const fxCtx = fxCanvas ? fxCanvas.getContext("2d") : null;
  let W = window.innerWidth;
  let H = window.innerHeight;
  let stars3D = [];
  let embers = [];
  let bursts = [];
  let shockwaves = [];
  let shootingStars = [];
  let pointerTrails = [];
  let nextMeteorAt = 2400;
  let warpBoost = 0; // Impulso 3D warp al abrir la invitación o aceptar el desafío
  let camX = 0;
  let camY = 0;

  function resizeFx() {
    if (!fxCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    fxCanvas.width = Math.floor(W * dpr);
    fxCanvas.height = Math.floor(H * dpr);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function makeStar3D() {
    return {
      x: (Math.random() - 0.5) * 1800,
      y: (Math.random() - 0.5) * 1800,
      z: Math.random() * 1100 + 80,
      hue: Math.random() > 0.35 ? 44 : 212,
      phase: Math.random() * Math.PI * 2
    };
  }

  function initParticles() {
    const starCount = W < 640 ? 70 : 125;
    const emberCount = W < 640 ? 22 : 42;
    stars3D = Array.from({ length: starCount }, makeStar3D);
    embers = Array.from({ length: emberCount }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 2.3 + 0.8,
      vy: -(Math.random() * 0.48 + 0.2),
      vx: (Math.random() - 0.5) * 0.28,
      a: Math.random() * 0.58 + 0.2,
      hue: Math.random() > 0.22 ? 43 : 212
    }));
  }

  function triggerWarp(strength = 36) {
    warpBoost = Math.max(warpBoost, strength);
  }

  function triggerCelebrationBurst(originX, originY) {
    const cx = originX ?? W * 0.5;
    const cy = originY ?? H * 0.5;

    shockwaves.push({ x: cx, y: cy, r: 10, maxR: Math.max(W, H) * 0.68, alpha: 0.92 });
    setTimeout(() => {
      shockwaves.push({ x: cx, y: cy, r: 10, maxR: Math.max(W, H) * 0.52, alpha: 0.65 });
    }, 140);

    const colors = ["#FFF2BE", "#F5C451", "#E09A1F", "#5CA4FF", "#FFFFFF", "#3FE39C"];
    const total = W < 640 ? 100 : 165;
    for (let i = 0; i < total; i++) {
      const angle = (Math.PI * 2 * i) / total + (Math.random() - 0.5) * 0.35;
      const speed = Math.random() * 10 + 3;
      bursts.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - Math.random() * 2.8,
        size: Math.random() * 4.8 + 2.2,
        color: colors[i % colors.length],
        alpha: 1,
        decay: Math.random() * 0.011 + 0.007,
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

    // Proyección 3D del campo estelar (avanza hacia la cámara + responde a mouse/scroll)
    const speedZ = 0.65 + warpBoost;
    warpBoost *= 0.93;
    if (warpBoost < 0.05) warpBoost = 0;

    const fov = 420;
    const halfW = W * 0.5;
    const halfH = H * 0.5;
    const scrollShiftY = ((window.scrollY || 0) * 0.18) % 900;

    for (const s of stars3D) {
      const prevZ = s.z;
      s.z -= speedZ;
      if (s.z <= 25) {
        s.x = (Math.random() - 0.5) * 1800;
        s.y = (Math.random() - 0.5) * 1800;
        s.z = 1150;
        continue;
      }

      const scale = fov / s.z;
      const sx = halfW + (s.x - camX * 140) * scale;
      const sy = halfH + (s.y - camY * 110 - scrollShiftY * 0.4) * scale;

      if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;

      const depthAlpha = Math.min(0.9, (1 - s.z / 1180) * 1.15);
      const twinkle = 0.65 + 0.35 * Math.sin(ts * 0.002 + s.phase);
      const radius = Math.max(0.45, Math.min(2.8, scale * 1.9));

      // Estela 3D durante warp
      if (warpBoost > 1.5) {
        const prevScale = fov / (prevZ + warpBoost * 1.8);
        const px = halfW + (s.x - camX * 140) * prevScale;
        const py = halfH + (s.y - camY * 110 - scrollShiftY * 0.4) * prevScale;
        fxCtx.strokeStyle = `hsla(${s.hue}, 95%, 82%, ${(depthAlpha * 0.7).toFixed(3)})`;
        fxCtx.lineWidth = radius * 0.9;
        fxCtx.beginPath();
        fxCtx.moveTo(px, py);
        fxCtx.lineTo(sx, sy);
        fxCtx.stroke();
      } else {
        fxCtx.fillStyle = `hsla(${s.hue}, 90%, 84%, ${(depthAlpha * twinkle).toFixed(3)})`;
        fxCtx.beginPath();
        fxCtx.arc(sx, sy, radius, 0, Math.PI * 2);
        fxCtx.fill();
      }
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

    // Estrellas fugaces doradas cruzando el cielo
    if (ts > nextMeteorAt) {
      nextMeteorAt = ts + 3800 + Math.random() * 4200;
      const startX = Math.random() * W * 0.85 + W * 0.1;
      const startY = Math.random() * H * 0.35;
      const speed = 13 + Math.random() * 7;
      shootingStars.push({
        x: startX,
        y: startY,
        vx: -speed * 0.85,
        vy: speed * 0.45,
        len: 90 + Math.random() * 65,
        life: 1
      });
    }

    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const m = shootingStars[i];
      m.x += m.vx;
      m.y += m.vy;
      m.life -= 0.022;
      if (m.life <= 0) {
        shootingStars.splice(i, 1);
        continue;
      }
      const tailX = m.x - m.vx * (m.len / 14);
      const tailY = m.y - m.vy * (m.len / 14);
      const grad = fxCtx.createLinearGradient(m.x, m.y, tailX, tailY);
      grad.addColorStop(0, `rgba(255, 248, 220, ${(m.life * 0.95).toFixed(3)})`);
      grad.addColorStop(0.35, `rgba(245, 196, 81, ${(m.life * 0.65).toFixed(3)})`);
      grad.addColorStop(1, "rgba(245, 196, 81, 0)");
      fxCtx.strokeStyle = grad;
      fxCtx.lineWidth = 2.2;
      fxCtx.beginPath();
      fxCtx.moveTo(m.x, m.y);
      fxCtx.lineTo(tailX, tailY);
      fxCtx.stroke();
    }

    // Estela interactiva de micro-chispas doradas al mover cursor/dedo
    for (let i = pointerTrails.length - 1; i >= 0; i--) {
      const p = pointerTrails[i];
      p.x += p.vx;
      p.y += p.vy;
      p.alpha -= 0.032;
      if (p.alpha <= 0) {
        pointerTrails.splice(i, 1);
        continue;
      }
      fxCtx.fillStyle = `rgba(255, 232, 160, ${p.alpha.toFixed(3)})`;
      fxCtx.beginPath();
      fxCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      fxCtx.fill();
    }

    // Ondas expansivas de luz
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.r += (sw.maxR - sw.r) * 0.09 + 6;
      sw.alpha *= 0.93;
      if (sw.alpha < 0.02) {
        shockwaves.splice(i, 1);
        continue;
      }
      fxCtx.strokeStyle = `rgba(245, 196, 81, ${sw.alpha.toFixed(3)})`;
      fxCtx.lineWidth = 2.6;
      fxCtx.beginPath();
      fxCtx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      fxCtx.stroke();
    }

    // Explosión de chispas / estrellas
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.x += b.vx;
      b.y += b.vy;
      b.vy += 0.11;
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
     4. MOTOR DE GIROSCOPIO MÓVIL (iOS 13+ & ANDROID CON AUTO-CALIBRACIÓN)
     ===================================================================== */
  const motionState = {
    gyroActive: false,
    gyroPermissionAsked: false,
    baseBeta: null,
    baseGamma: null,
    targetX: 0,
    targetY: 0,
    smoothX: 0,
    smoothY: 0,
    lastInputTs: 0
  };

  function handleDeviceOrientation(e) {
    if (e.gamma == null || e.beta == null) return;
    motionState.gyroActive = true;
    motionState.lastInputTs = performance.now();

    // Auto-calibrar la postura natural en la que el joven sostiene su celular
    if (motionState.baseBeta === null || motionState.baseGamma === null) {
      motionState.baseBeta = e.beta;
      motionState.baseGamma = e.gamma;
    } else {
      // Re-centrado ultra lento para adaptarse si cambia de postura
      motionState.baseBeta += (e.beta - motionState.baseBeta) * 0.008;
      motionState.baseGamma += (e.gamma - motionState.baseGamma) * 0.008;
    }

    const dGamma = e.gamma - motionState.baseGamma;
    const dBeta = e.beta - motionState.baseBeta;

    // Sensibilidad viva y cómoda (+/- 22 grados cubren el recorrido 3D completo)
    motionState.targetX = Math.max(-1, Math.min(1, dGamma / 22));
    motionState.targetY = Math.max(-1, Math.min(1, dBeta / 22));
  }

  function enableGyroscopeIfAllowed() {
    if (motionState.gyroActive) return;
    if (typeof window.DeviceOrientationEvent === "undefined") return;

    // iOS 13+ requiere requestPermission() dentro de un gesto táctil (como "ABRIR INVITACIÓN")
    if (typeof window.DeviceOrientationEvent.requestPermission === "function") {
      if (motionState.gyroPermissionAsked) return;
      motionState.gyroPermissionAsked = true;
      window.DeviceOrientationEvent.requestPermission()
        .then((res) => {
          if (res === "granted") {
            window.addEventListener("deviceorientation", handleDeviceOrientation, { passive: true });
          }
        })
        .catch(() => {});
    } else {
      // Android / navegadores estándar: se suscribe directamente
      window.addEventListener("deviceorientation", handleDeviceOrientation, { passive: true });
    }
  }

  /* =====================================================================
     5. TELÓN DE APERTURA 3D (ABRIR INVITACIÓN + WARP + PERMISO GIROSCOPIO)
     ===================================================================== */
  function setupIntroGate() {
    const gate = document.getElementById("intro-gate");
    const openBtn = document.getElementById("open-invitation-btn");
    const introCard = document.getElementById("intro-card-3d");

    if (!gate || !openBtn) {
      document.body.classList.remove("locked");
      document.body.classList.add("revealed");
      return;
    }

    // En Android activamos el giroscopio desde el primer instante en el telón
    if (typeof window.DeviceOrientationEvent !== "undefined" && typeof window.DeviceOrientationEvent.requestPermission !== "function") {
      window.addEventListener("deviceorientation", handleDeviceOrientation, { passive: true });
    }

    // Inclinación 3D de la tarjeta de apertura (mouse o giroscopio)
    if (introCard) {
      gate.addEventListener("pointermove", (e) => {
        if (e.pointerType === "touch") return;
        const r = introCard.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        introCard.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
        introCard.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
        const rotY = Math.max(-12, Math.min(12, (x - 0.5) * 14));
        const rotX = Math.max(-10, Math.min(10, (0.5 - y) * 12));
        introCard.style.transform = `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
      });
    }

    openBtn.addEventListener("click", () => {
      // Solicitar permiso de giroscopio en iOS dentro del gesto del botón
      enableGyroscopeIfAllowed();

      const rect = openBtn.getBoundingClientRect();
      triggerWarp(44);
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
     6. PARALLAX MULTICAPA + 3D TILT HOLOGRÁFICO (MOUSE + GIROSCOPIO + TOUCH)
     ===================================================================== */
  function attach3DTilt(card, intensity = 12) {
    card.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      card.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      card.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
      const rotY = (x - 0.5) * intensity;
      const rotX = (0.5 - y) * intensity;
      card.style.transform = `perspective(950px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-4px)`;
    });
    card.addEventListener("pointerleave", () => {
      card.style.transform = "";
    });
  }

  function setupParallaxAndReveal() {
    const topbar = document.getElementById("topbar");
    const progressBar = document.getElementById("scroll-progress-bar");
    const audioPulseRing = document.getElementById("audio-pulse-ring");
    const litQuote = document.getElementById("scroll-lit-quote");
    const litWords = litQuote ? Array.from(litQuote.querySelectorAll("span, strong")) : [];
    const parallaxLayers = Array.from(document.querySelectorAll("[data-parallax-speed]"));
    const emblemCard = document.getElementById("emblem-3d-card");
    const tiltCards = Array.from(document.querySelectorAll(".tilt-card"));
    const introCard = document.getElementById("intro-card-3d");

    let lastTrailTs = 0;

    window.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "touch") {
        motionState.targetX = (e.clientX / window.innerWidth - 0.5) * 2;
        motionState.targetY = (e.clientY / window.innerHeight - 0.5) * 2;
        motionState.lastInputTs = performance.now();
      }

      const now = performance.now();
      if (now - lastTrailTs > 42 && pointerTrails.length < 34) {
        lastTrailTs = now;
        pointerTrails.push({
          x: e.clientX,
          y: e.clientY,
          vx: (Math.random() - 0.5) * 0.8,
          vy: -0.4 - Math.random() * 0.7,
          r: Math.random() * 1.9 + 0.8,
          alpha: 0.72
        });
      }
    }, { passive: true });

    // En celular sin giroscopio, el deslizamiento táctil también crea chispas e inclinación sutil
    window.addEventListener("touchmove", (e) => {
      if (!e.touches || !e.touches[0]) return;
      const t = e.touches[0];
      if (!motionState.gyroActive) {
        motionState.targetX = (t.clientX / window.innerWidth - 0.5) * 1.6;
        motionState.targetY = (t.clientY / window.innerHeight - 0.5) * 1.6;
        motionState.lastInputTs = performance.now();
      }
      const now = performance.now();
      if (now - lastTrailTs > 48 && pointerTrails.length < 28) {
        lastTrailTs = now;
        pointerTrails.push({
          x: t.clientX,
          y: t.clientY,
          vx: (Math.random() - 0.5) * 0.9,
          vy: -0.5 - Math.random() * 0.7,
          r: Math.random() * 2 + 0.9,
          alpha: 0.75
        });
      }
    }, { passive: true });

    const layerItems = parallaxLayers.map((el) => ({
      el,
      speed: parseFloat(el.getAttribute("data-parallax-speed")) || 0,
      tilt: parseFloat(el.getAttribute("data-tilt-depth")) || 0,
      section: el.closest("section") || el.parentElement
    }));

    function updateParallax(ts) {
      const scrollY = window.scrollY || 0;
      if (topbar) topbar.classList.toggle("scrolled", scrollY > 40);

      if (progressBar) {
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const pct = Math.min(100, Math.max(0, (scrollY / maxScroll) * 100));
        progressBar.style.width = `${pct.toFixed(2)}%`;
      }

      if (litQuote && litWords.length > 0) {
        const rect = litQuote.getBoundingClientRect();
        const prog = (window.innerHeight * 0.88 - rect.top) / (window.innerHeight * 0.55);
        const clamped = Math.max(0, Math.min(1, prog));
        const litCount = Math.ceil(clamped * litWords.length);
        for (let i = 0; i < litWords.length; i++) {
          litWords[i].classList.toggle("lit", i < litCount);
        }
      }

      // Respiración 3D orgánica si el usuario no mueve mouse ni tiene giroscopio aún
      const idleMs = (ts || 0) - motionState.lastInputTs;
      let goalX = motionState.targetX;
      let goalY = motionState.targetY;
      if (!motionState.gyroActive && idleMs > 2500) {
        goalX = Math.sin((ts || 0) * 0.00075) * 0.35;
        goalY = Math.cos((ts || 0) * 0.00055) * 0.25;
      }

      motionState.smoothX += (goalX - motionState.smoothX) * 0.09;
      motionState.smoothY += (goalY - motionState.smoothY) * 0.09;
      camX = motionState.smoothX;
      camY = motionState.smoothY;

      for (const item of layerItems) {
        const top = item.section ? item.section.offsetTop - scrollY : 0;
        const py = -top * item.speed;
        const tx = motionState.smoothX * item.tilt;
        const ty = motionState.smoothY * (item.tilt * 0.6);
        item.el.style.transform = `translate3d(${tx.toFixed(1)}px, ${(py + ty).toFixed(1)}px, 0)`;
      }

      // Medallón 3D de Guías Mayores (mouse + giroscopio móvil)
      if (emblemCard) {
        const floatY = Math.sin((ts || 0) * 0.0014) * 7;
        const rx = (-motionState.smoothY * 18).toFixed(2);
        const ry = (motionState.smoothX * 22).toFixed(2);
        emblemCard.style.transform = `translate3d(0, ${floatY.toFixed(2)}px, 0) rotateX(${rx}deg) rotateY(${ry}deg)`;
      }

      // Tarjeta de apertura también responde al giroscopio en móvil
      if (introCard && motionState.gyroActive && document.body.classList.contains("locked")) {
        const rx = (-motionState.smoothY * 12).toFixed(2);
        const ry = (motionState.smoothX * 14).toFixed(2);
        introCard.style.setProperty("--mx", `${(50 + motionState.smoothX * 38).toFixed(1)}%`);
        introCard.style.setProperty("--my", `${(50 + motionState.smoothY * 38).toFixed(1)}%`);
        introCard.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
      }

      // Cuando el giroscopio móvil está activo, inclinar también las tarjetas visibles y el Pase Holográfico 3D
      if (motionState.gyroActive) {
        const gx = `${(50 + motionState.smoothX * 42).toFixed(1)}%`;
        const gy = `${(50 + motionState.smoothY * 42).toFixed(1)}%`;
        for (const card of tiltCards) {
          const isPass = card.classList.contains("pass-holo");
          const mult = isPass ? 16 : 8;
          const rx = (-motionState.smoothY * mult).toFixed(2);
          const ry = (motionState.smoothX * mult).toFixed(2);
          card.style.setProperty("--mx", gx);
          card.style.setProperty("--my", gy);
          card.style.transform = `perspective(950px) rotateX(${rx}deg) rotateY(${ry}deg)`;
        }
      }

      if (audioPulseRing) {
        const beat = audio.getBeatEnergy();
        if (beat > 0.01) {
          const s = 0.96 + beat * 0.34;
          audioPulseRing.style.animation = "none";
          audioPulseRing.style.transform = `scale(${s.toFixed(3)})`;
          audioPulseRing.style.opacity = String(Math.min(1, 0.62 + beat * 0.55).toFixed(2));
        }
      }

      requestAnimationFrame(updateParallax);
    }
    requestAnimationFrame(updateParallax);

    // Tilt 3D interactivo para escritorio (mouse)
    tiltCards.forEach((card) => {
      const power = card.classList.contains("pass-holo") ? 18 : 12;
      attach3DTilt(card, power);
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
     7. GENERADOR DE PASE OFICIAL DE ASPIRANTE (1080×1920 — SOLO FECHA)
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

    const baseGrad = ctx.createLinearGradient(0, 0, 0, CH);
    baseGrad.addColorStop(0, "#040914");
    baseGrad.addColorStop(0.5, "#0B1B3F");
    baseGrad.addColorStop(1, "#040812");
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, CW, CH);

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

    for (let i = 0; i < 6; i++) {
      const x = 290 + i * 100;
      drawMiniStar(ctx, x, 148, i === 2 || i === 3 ? 11 : 8, "rgba(245, 196, 81, 0.85)");
    }

    ctx.textAlign = "center";
    ctx.fillStyle = "#F5C451";
    ctx.font = "800 26px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText((CFG.churchName || "IGLESIA ADVENTISTA LÓPEZ MATEOS").toUpperCase(), CW / 2, 224);

    ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
    ctx.font = "600 22px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(`PASE OFICIAL DE ASPIRANTE • TEMPORADA ${CFG.seasonYear || "2027"}`, CW / 2, 268);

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

    drawRoundedRect(ctx, CW / 2 - 225, 715, 450, 62, 31);
    ctx.fillStyle = "rgba(46, 204, 135, 0.18)";
    ctx.fill();
    ctx.strokeStyle = "rgba(85, 235, 168, 0.75)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = "#9BF8CE";
    ctx.font = "800 26px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("✓   DESAFÍO ACEPTADO", CW / 2, 756);

    ctx.fillStyle = "#E6EFFC";
    ctx.font = "700 32px 'Cinzel', Georgia, serif";
    ctx.fillText("ASPIRANTE A GUÍA MAYOR", CW / 2, 855);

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

    // Tarjeta de cita / folio (solo fecha, sin hora fija)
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

    const datePart = CFG.eventTimeText
      ? `${CFG.eventDateText || ""}  •  ${CFG.eventTimeText}`
      : (CFG.eventDateText || "Domingo 17 de Enero, 2027");
    const dateLine = CFG.eventLocationText ? `${datePart}  •  ${CFG.eventLocationText}` : datePart;
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 28px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(dateLine, CW / 2, boxY + 104);

    ctx.fillStyle = "rgba(220, 232, 250, 0.78)";
    ctx.font = "600 24px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(`FOLIO OFICIAL: ${folio}`, CW / 2, boxY + 156);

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
     8. FLUJO INTERACTIVO DE "ACEPTO EL DESAFÍO" + REGISTRO PARA DIRECTIVOS
     ===================================================================== */
  const STORAGE_KEY = "ebenezer_aspirantes_v1";

  function normalizePhoneDigits(raw) {
    return String(raw || "").replace(/\D/g, "");
  }

  function saveLocalAspirant(record) {
    try {
      const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      const existingIdx = list.findIndex((item) => item.folio === record.folio || (item.telefonoDigits && item.telefonoDigits === record.telefonoDigits));
      if (existingIdx >= 0) {
        list[existingIdx] = { ...list[existingIdx], ...record };
      } else {
        list.unshift(record);
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (_) {}
  }

  async function saveCloudAspirant(record) {
    const url = (CFG.backendUrl || "").trim();
    if (!url) return false;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "create", record })
      });
      return res.ok;
    } catch (_) {
      return false;
    }
  }

  function setupChallengeFlow() {
    const form = document.getElementById("accept-form");
    const nameInput = document.getElementById("aspirante-nombre");
    const phoneInput = document.getElementById("aspirante-telefono");
    const phraseSelect = document.getElementById("aspirante-frase");
    const errorEl = document.getElementById("name-error");
    const phoneErrorEl = document.getElementById("phone-error");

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

    function generateFolio(name, phoneDigits) {
      const seed = `${name}|${phoneDigits}`;
      let hash = 0;
      for (let i = 0; i < seed.length; i++) {
        hash = (hash * 31 + seed.charCodeAt(i)) % 900;
      }
      const num = String(100 + hash).padStart(3, "0");
      return `GM-EE-${CFG.seasonYear || "2027"}-${num}`;
    }

    function buildWhatsAppUrl(name, phone, phrase, folio) {
      const directorPhone = (CFG.whatsappNumber || "").replace(/\D/g, "");
      const msg =
        `¡Hola! Soy *${name}* y acabo de *ACEPTAR EL DESAFÍO* de entrar como Aspirante a Guía Mayor en el *${CFG.clubName || "Club Eben-Ezer"}* (${CFG.churchName || "Iglesia López Mateos"}) este *${CFG.eventDateText || "Domingo 17 de Enero, 2027"}* en *${CFG.eventLocationText || "Rancho Castillo"}*. 🔥⭐\n\n` +
        `📱 Mi WhatsApp: *${phone}*\n` +
        `💬 _"${phrase}"_\n` +
        `🪪 Folio: *${folio}*\n\n` +
        `¡Agréguenme al grupo del club, cuenten conmigo!`;
      const encoded = encodeURIComponent(msg);
      return directorPhone ? `https://wa.me/${directorPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const rawName = (nameInput.value || "").trim();
      const rawPhone = (phoneInput ? phoneInput.value : "").trim();
      const phoneDigits = normalizePhoneDigits(rawPhone);

      let hasError = false;
      if (rawName.length < 3) {
        errorEl.textContent = "Por favor escribe tu nombre completo.";
        if (!hasError) nameInput.focus();
        hasError = true;
      } else {
        errorEl.textContent = "";
      }

      if (phoneInput && phoneDigits.length < 10) {
        if (phoneErrorEl) phoneErrorEl.textContent = "Escribe un número de WhatsApp válido (mínimo 10 dígitos).";
        if (!hasError) phoneInput.focus();
        hasError = true;
      } else if (phoneErrorEl) {
        phoneErrorEl.textContent = "";
      }

      if (hasError) return;

      const phrase = phraseSelect.value;
      const folio = generateFolio(rawName, phoneDigits);
      currentAspirant = rawName;
      currentFolio = folio;

      const record = {
        folio,
        nombre: rawName,
        telefono: rawPhone,
        telefonoDigits: phoneDigits,
        frase: phrase,
        agregadoGrupo: false,
        fechaRegistro: new Date().toISOString()
      };

      saveLocalAspirant(record);
      saveCloudAspirant(record);

      const btn = document.getElementById("accept-challenge-btn");
      const rect = btn.getBoundingClientRect();
      triggerWarp(48);
      triggerCelebrationBurst(rect.left + rect.width / 2, rect.top + rect.height / 2);
      setTimeout(() => triggerCelebrationBurst(W * 0.28, H * 0.35), 240);
      setTimeout(() => triggerCelebrationBurst(W * 0.72, H * 0.35), 420);
      audio.playVictoryFanfare();

      // Secuencia cinematográfica rápida de sellado antes de revelar el Pase
      const sealOverlay = document.getElementById("seal-ceremony");
      const sealName = document.getElementById("seal-name-preview");
      if (sealName) sealName.textContent = `${rawName.toUpperCase()} • ${(CFG.clubName || "CLUB EBEN-EZER").toUpperCase()}`;

      nameDisplay.textContent = rawName;
      whatsappBtn.href = buildWhatsAppUrl(rawName, rawPhone, phrase, folio);

      const passPromise = renderAspirantPass(passCanvas, rawName, phrase, folio);

      if (sealOverlay) {
        sealOverlay.classList.remove("hidden");
        requestAnimationFrame(() => sealOverlay.classList.add("active"));
        await Promise.all([
          passPromise,
          new Promise((r) => setTimeout(r, 1250))
        ]);
        formView.classList.add("hidden");
        acceptedView.classList.remove("hidden");
        sealOverlay.classList.remove("active");
        setTimeout(() => sealOverlay.classList.add("hidden"), 400);
      } else {
        formView.classList.add("hidden");
        acceptedView.classList.remove("hidden");
        await passPromise;
      }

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
        alert("Para descargar el PNG directamente, abre la página desde tu enlace de GitHub Pages.");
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
