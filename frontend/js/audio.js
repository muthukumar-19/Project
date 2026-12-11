/**
 * FutureMe – Digital Time Capsule
 * Ambient Opening Music, Floating Hearts & Celebration Confetti Effects
 */

window.FutureMeEffects = (() => {
  let audioCtx = null;
  let activeNodes = [];
  let chimeTimer = null;
  let muted = false;

  function stopMusic() {
    if (chimeTimer) {
      clearInterval(chimeTimer);
      chimeTimer = null;
    }
    activeNodes.forEach((n) => {
      try {
        if (n.stop) n.stop();
        if (n.disconnect) n.disconnect();
      } catch {}
    });
    activeNodes = [];
  }

  function playTheme(theme = 'cosmic_ambient') {
    stopMusic();
    if (!theme || theme === 'none' || muted) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});

    const master = audioCtx.createGain();
    master.gain.setValueAtTime(0.08, audioCtx.currentTime);
    master.connect(audioCtx.destination);
    activeNodes.push(master);

    const playNote = (freq, dur = 2.6, type = 'sine', vol = 0.22) => {
      if (!audioCtx || muted) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.001, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(vol, audioCtx.currentTime + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    };

    const scales = {
      cosmic_ambient: [220, 277.18, 329.63, 440, 554.37],
      starlight_chime: [523.25, 659.25, 783.99, 987.77, 1046.5],
      gentle_piano: [261.63, 329.63, 392.0, 493.88, 523.25],
    };
    const notes = scales[theme] || scales.cosmic_ambient;
    let i = 0;
    playNote(notes[0], 3.0, theme === 'cosmic_ambient' ? 'triangle' : 'sine');
    chimeTimer = setInterval(() => {
      i = (i + 1) % notes.length;
      playNote(notes[i], 2.5, theme === 'gentle_piano' ? 'triangle' : 'sine', 0.18);
    }, 1150);
  }

  function setMuted(isMuted, theme = 'cosmic_ambient') {
    muted = isMuted;
    if (muted) stopMusic();
    else playTheme(theme);
    return muted;
  }

  function launchFloatingHearts(count = 22) {
    const layer = document.getElementById('floatingHeartsLayer');
    if (!layer) return;
    const palette = ['#f43f8e', '#fb7185', '#fda4af', '#c084fc', '#e9d5ff'];
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        const heart = document.createElement('div');
        heart.className = 'floating-heart';
        const size = 16 + Math.random() * 20;
        const left = 6 + Math.random() * 88;
        const dur = 3.2 + Math.random() * 2.4;
        const drift = `${(Math.random() - 0.5) * 90}px`;
        const color = palette[Math.floor(Math.random() * palette.length)];
        heart.style.left = `${left}vw`;
        heart.style.width = `${size}px`;
        heart.style.height = `${size}px`;
        heart.style.animationDuration = `${dur}s`;
        heart.style.setProperty('--drift', drift);
        heart.innerHTML = `<svg viewBox="0 0 24 24" fill="${color}" width="${size}" height="${size}"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
        layer.appendChild(heart);
        setTimeout(() => heart.remove(), dur * 1000 + 200);
      }, i * 115);
    }
  }

  function launchCelebration() {
    launchFloatingHearts(24);
    const canvas = document.getElementById('celebrationCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const colors = ['#f43f8e', '#fb7185', '#c084fc', '#a855f7', '#e9d5ff', '#fde68a'];
    const particles = Array.from({ length: 120 }, () => ({
      x: canvas.width / 2 + (Math.random() - 0.5) * 200,
      y: canvas.height / 2 + (Math.random() - 0.5) * 90,
      vx: (Math.random() - 0.5) * 12,
      vy: (Math.random() - 0.78) * 13,
      size: Math.random() * 5 + 3,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
    }));

    let frame = 0;
    const step = () => {
      frame++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.22;
        p.alpha -= 0.011;
        if (p.alpha > 0) {
          alive = true;
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (alive && frame < 150) requestAnimationFrame(step);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
    requestAnimationFrame(step);
  }

  return { playTheme, stopMusic, setMuted, launchCelebration, launchFloatingHearts };
})();
