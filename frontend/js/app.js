/**
 * FutureMe – Digital Time Capsule
 * Main Frontend Application Controller
 */

document.addEventListener('DOMContentLoaded', () => {
  const API = window.FutureMeAPI;
  const Effects = window.FutureMeEffects;

  let currentUser = null;
  let currentCapsuleTab = 'all';
  let currentGalleryTab = 'all';
  let currentGoalTab = 'all';
  let currentCapsuleMode = 'personal';
  let pendingCapsuleFiles = [];
  let currentRevealTheme = 'cosmic_ambient';
  let isMusicMuted = false;

  let aiSessionId = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  let mediaRecorder = null;
  let recordedChunks = [];

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad(n) {
    return String(Math.max(0, n)).padStart(2, '0');
  }

  function formatDateTime(iso) {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  function formatDateShort(iso) {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  function toLocalInputValue(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function badgeClass(cat) {
    const map = {
      'Career & Ambition': 'badge-cyan',
      'Career & Education': 'badge-cyan',
      'Love & Relationships': 'badge-pink',
      'Milestone & Birthday': 'badge-amber',
      'Travel & Adventure': 'badge-amber',
      'Gratitude & Joy': 'badge-emerald',
      'Health & Wellness': 'badge-emerald',
      'Secret Note': 'badge-violet',
      'Financial Milestone': 'badge-violet',
    };
    return map[cat] || 'badge-indigo';
  }

  function toast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast';
    if (type === 'success') el.style.borderColor = 'rgba(52, 211, 153, 0.72)';
    if (type === 'error') el.style.borderColor = 'rgba(244, 63, 94, 0.78)';
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3600);
  }

  // Confirmation & Lightbox Modals
  const confirmModal = document.getElementById('confirmModal');
  let confirmCb = null;
  function askConfirm(title, message, label, onYes) {
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    document.getElementById('confirmProceedBtn').textContent = label || 'Delete';
    confirmCb = onYes;
    confirmModal.classList.add('open');
  }
  document.getElementById('confirmCancelBtn').addEventListener('click', () => {
    confirmModal.classList.remove('open');
    confirmCb = null;
  });
  document.getElementById('confirmProceedBtn').addEventListener('click', async () => {
    const btn = document.getElementById('confirmProceedBtn');
    const cb = confirmCb;
    confirmCb = null;
    confirmModal.classList.remove('open');
    if (cb) {
      btn.disabled = true;
      try {
        await cb();
      } catch (err) {
        toast(err.message || 'Action failed.', 'error');
      } finally {
        btn.disabled = false;
      }
    }
  });

  const lightboxModal = document.getElementById('lightboxModal');
  document.getElementById('closeLightboxModal').addEventListener('click', () => lightboxModal.classList.remove('open'));
  lightboxModal.addEventListener('click', (e) => {
    if (e.target === lightboxModal) lightboxModal.classList.remove('open');
  });
  function openLightbox(src, title = '', caption = '') {
    document.getElementById('lightboxImg').src = src;
    document.getElementById('lightboxTitle').textContent = title;
    document.getElementById('lightboxCaption').textContent = caption;
    lightboxModal.classList.add('open');
  }

  // Navigation
  const publicShell = document.getElementById('publicShell');
  const appShell = document.getElementById('appShell');
  const landingMain = document.getElementById('view-landing');
  const loginMain = document.getElementById('view-login');
  const registerMain = document.getElementById('view-register');
  const sharedLinkMain = document.getElementById('view-shared-link');
  const appSidebar = document.getElementById('appSidebar');
  const landingNavMenu = document.getElementById('landingNavMenu');
  const APP_VIEWS = ['dashboard', 'create', 'capsules', 'gallery', 'goals', 'activity', 'notifications', 'profile'];

  function updatePublicNavbar() {
    const box = document.getElementById('publicNavActions');
    if (!box) return;
    box.innerHTML = currentUser
      ? '<button type="button" class="btn btn-primary btn-sm" data-nav-view="dashboard">Go to Dashboard</button>'
      : '<button type="button" class="btn btn-glass btn-sm" data-nav-view="login">Login</button><button type="button" class="btn btn-primary btn-sm" data-nav-view="register">Sign Up</button>';
  }

  function showView(viewName, updateHash = true) {
    if (APP_VIEWS.includes(viewName) && !currentUser) {
      toast('Please sign in to open your vault.', 'info');
      viewName = 'login';
    }
    if (['landing', 'login', 'register', 'shared-link'].includes(viewName)) {
      publicShell.style.display = 'block';
      appShell.style.display = 'none';
      landingMain.style.display = viewName === 'landing' ? 'block' : 'none';
      loginMain.style.display = viewName === 'login' ? 'block' : 'none';
      registerMain.style.display = viewName === 'register' ? 'block' : 'none';
      sharedLinkMain.style.display = viewName === 'shared-link' ? 'block' : 'none';
      if (updateHash && viewName !== 'shared-link') {
        history.replaceState(null, '', viewName === 'landing' ? '#home' : `#${viewName}`);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    publicShell.style.display = 'none';
    appShell.style.display = 'block';
    document.querySelectorAll('.app-subview').forEach((el) => {
      el.style.display = el.id === `view-${viewName}` ? 'block' : 'none';
    });
    document.querySelectorAll('.sidebar-link[data-nav-view]').forEach((b) => {
      b.classList.toggle('active', b.dataset.navView === viewName);
    });
    if (appSidebar) appSidebar.classList.remove('open');
    if (updateHash) history.replaceState(null, '', `#${viewName}`);

    if (viewName === 'dashboard') loadDashboard();
    if (viewName === 'capsules') loadCapsulesView();
    if (viewName === 'gallery') loadGallery();
    if (viewName === 'goals') loadGoals();
    if (viewName === 'activity') loadActivityHistory();
    if (viewName === 'notifications') loadNotifications();
    if (viewName === 'profile') renderProfileForm();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function handleHashRoute() {
    const hash = window.location.hash || '#home';
    if (hash.startsWith('#share=')) {
      showView('shared-link', false);
      loadSharedLinkView(hash.slice('#share='.length));
      return;
    }
    const clean = hash.replace('#', '');
    if (APP_VIEWS.includes(clean) || clean === 'login' || clean === 'register') {
      showView(clean, false);
    } else {
      showView('landing', false);
      if (clean === 'about' || clean === 'features') {
        setTimeout(() => {
          const el = document.getElementById(clean);
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      }
    }
  }
  window.addEventListener('hashchange', handleHashRoute);

  const heroGetStartedBtn = document.getElementById('heroGetStartedBtn');
  if (heroGetStartedBtn) {
    heroGetStartedBtn.addEventListener('click', () => {
      if (currentUser) {
        resetCapsuleForm();
        showView('create');
      } else {
        showView('register');
      }
    });
  }

  document.addEventListener('click', (e) => {
    const navTrigger = e.target.closest('[data-nav-view]');
    if (navTrigger) {
      e.preventDefault();
      const target = navTrigger.dataset.navView;
      if (target === 'create') resetCapsuleForm();
      if (landingNavMenu) landingNavMenu.classList.remove('open');
      showView(target);
      return;
    }
    const scrollBtn = e.target.closest('[data-scroll]');
    if (scrollBtn) {
      e.preventDefault();
      showView('landing', false);
      if (landingNavMenu) landingNavMenu.classList.remove('open');
      const sec = document.getElementById(scrollBtn.dataset.scroll);
      if (sec) sec.scrollIntoView({ behavior: 'smooth' });
    }
  });

  document.getElementById('landingNavToggle').addEventListener('click', () => landingNavMenu.classList.toggle('open'));
  document.getElementById('sidebarToggle').addEventListener('click', () => appSidebar.classList.toggle('open'));
  window.addEventListener('scroll', () => {
    const nav = document.getElementById('siteNav');
    if (nav) nav.classList.toggle('scrolled', window.scrollY > 24);
  }, { passive: true });

  // Starfield & Scroll Reveal
  const starCanvas = document.getElementById('starfieldCanvas');
  if (starCanvas) {
    const ctx = starCanvas.getContext('2d');
    let stars = [];
    const resize = () => {
      starCanvas.width = window.innerWidth;
      starCanvas.height = window.innerHeight;
      stars = Array.from({ length: Math.min(115, Math.floor((starCanvas.width * starCanvas.height) / 13500)) }, () => ({
        x: Math.random() * starCanvas.width,
        y: Math.random() * starCanvas.height,
        r: Math.random() * 1.7 + 0.4,
        a: Math.random(),
        s: (Math.random() * 0.012 + 0.004) * (Math.random() > 0.5 ? 1 : -1),
        tint: Math.random() > 0.45 ? '253,164,175' : '216,180,254',
      }));
    };
    resize();
    window.addEventListener('resize', resize);
    const draw = () => {
      ctx.clearRect(0, 0, starCanvas.width, starCanvas.height);
      for (const st of stars) {
        st.a += st.s;
        if (st.a >= 1 || st.a <= 0.15) st.s *= -1;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${st.tint},${Math.max(0.15, Math.min(1, st.a))})`;
        ctx.fill();
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }
  const revealEls = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('revealed');
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    revealEls.forEach((el) => obs.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('revealed'));
  }

  const heroDemoTarget = Date.now() + 364 * 86400000 + 14 * 3600000 + 28 * 60000 + 52000;

  // Auth
  function syncUserUI() {
    updatePublicNavbar();
    if (!currentUser) return;
    document.getElementById('dashUserGreeting').textContent = currentUser.full_name;
    document.getElementById('sidebarUserName').textContent = currentUser.full_name;
    document.getElementById('sidebarUsername').textContent = `@${currentUser.username}`;
    const avatarHtml = currentUser.avatar_url
      ? `<img src="${esc(currentUser.avatar_url)}" alt="Avatar">`
      : esc((currentUser.full_name || 'U').charAt(0).toUpperCase());
    document.getElementById('sidebarAvatar').innerHTML = avatarHtml;
    document.getElementById('profileAvatarPreview').innerHTML = avatarHtml;
  }

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('loginError');
    const btn = document.getElementById('loginSubmitBtn');
    errEl.style.display = 'none';
    btn.disabled = true;
    btn.textContent = 'Signing in...';
    try {
      const data = await API.request('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: document.getElementById('loginIdent').value.trim(),
          password: document.getElementById('loginPassword').value,
        }),
      });
      API.setToken(data.access_token);
      currentUser = data.user;
      syncUserUI();
      toast(`Welcome back, ${currentUser.full_name}!`, 'success');
      showView('dashboard');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.style.display = 'block';
    } finally {
      btn.disabled = false;
      btn.textContent = 'Sign In';
    }
  });

  document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('registerError');
    const btn = document.getElementById('registerSubmitBtn');
    errEl.style.display = 'none';
    btn.disabled = true;
    btn.textContent = 'Creating Vault...';
    try {
      const data = await API.request('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: document.getElementById('regName').value.trim(),
          username: document.getElementById('regUsername').value.trim(),
          email: document.getElementById('regEmail').value.trim(),
          password: document.getElementById('regPassword').value,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        }),
      });
      API.setToken(data.access_token);
      currentUser = data.user;
      syncUserUI();
      toast('Account created! Welcome to FutureMe.', 'success');
      showView('dashboard');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.style.display = 'block';
    } finally {
      btn.disabled = false;
      btn.textContent = 'Create My Vault';
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try { await API.request('/api/auth/logout', { method: 'POST' }); } catch {}
    API.setToken('');
    currentUser = null;
    aiSessionId = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    resetAiDrawerMessages();
    closeAiDrawer();
    updatePublicNavbar();
    showView('landing');
  });

  // Dashboard
  async function loadDashboard() {
    if (!currentUser) return;
    try {
      const data = await API.request('/api/capsules/dashboard');
      const s = data.stats;
      document.getElementById('statTotal').textContent = s.total_capsules;
      document.getElementById('statLocked').textContent = s.locked_capsules;
      document.getElementById('statUnlocked').textContent = s.unlocked_capsules;
      document.getElementById('statShared').textContent = s.shared_capsules;
      document.getElementById('statReceived').textContent = s.received_capsules;
      document.getElementById('statUpcoming').textContent = s.upcoming_capsules;

      const badge = document.getElementById('notifUnreadBadge');
      if (s.unread_notifications > 0) {
        badge.textContent = s.unread_notifications;
        badge.style.display = 'inline-flex';
      } else {
        badge.style.display = 'none';
      }

      const spot = document.getElementById('dashSpotlight');
      if (data.next_unlock) {
        const n = data.next_unlock;
        spot.innerHTML = `
          <section class="glass-card spotlight-banner">
            <div>
              <span class="badge badge-pink" style="margin-bottom:.45rem;">Next Scheduled Unlock</span>
              <h2 style="font-family:var(--font-display); font-size:1.3rem;">${esc(n.title)}</h2>
              <p class="text-muted" style="font-size:.89rem;">${esc(n.category)} &bull; Unlocks ${esc(formatDateTime(n.unlock_at))}</p>
            </div>
            <div style="min-width:265px;">
              <div class="countdown-grid" data-countdown="${esc(n.unlock_at)}">
                <div class="cd-box"><span class="cd-num" data-days>00</span><span class="cd-unit">Days</span></div>
                <div class="cd-box"><span class="cd-num" data-hours>00</span><span class="cd-unit">Hours</span></div>
                <div class="cd-box"><span class="cd-num" data-minutes>00</span><span class="cd-unit">Mins</span></div>
                <div class="cd-box"><span class="cd-num" data-seconds>00</span><span class="cd-unit">Secs</span></div>
              </div>
            </div>
          </section>`;
      } else {
        spot.innerHTML = '';
      }

      const recWrap = document.getElementById('dashRecentCapsules');
      recWrap.innerHTML = !data.recent_capsules.length
        ? `<div class="empty-state"><p class="text-muted" style="margin-bottom:1rem;">No capsules created yet.</p><button type="button" class="btn btn-primary btn-sm" data-nav-view="create">Create Your First Capsule</button></div>`
        : `<div style="display:flex; flex-direction:column; gap:.8rem;">${data.recent_capsules.map((c) => `
          <div class="glass-subtle" style="padding:.95rem 1.1rem; display:flex; align-items:center; justify-content:space-between; gap:1rem; flex-wrap:wrap;">
            <div>
              <div style="display:flex; gap:.4rem; margin-bottom:.3rem;"><span class="badge ${badgeClass(c.category)}">${esc(c.category)}</span><span class="badge ${c.status === 'unlocked' ? 'badge-emerald' : 'badge-amber'}">${esc(c.status)}</span></div>
              <strong style="display:block;">${esc(c.title)}</strong>
              <small class="text-muted">${esc(formatDateTime(c.unlock_at))}</small>
            </div>
            <div>${c.status === 'unlocked' ? `<button type="button" class="btn btn-primary btn-sm" data-open-capsule="${c.id}">Open</button>` : `<button type="button" class="btn btn-glass btn-sm" data-nav-view="capsules">Countdown</button>`}</div>
          </div>`).join('')}</div>`;

      const actWrap = document.getElementById('dashRecentActivity');
      actWrap.innerHTML = !(data.recent_activity && data.recent_activity.length)
        ? '<p class="text-muted" style="font-size:.9rem;">No activity recorded yet.</p>'
        : `<div class="activity-timeline">${data.recent_activity.map((a) => `
          <div class="activity-row">
            <div style="display:flex; gap:.65rem; align-items:flex-start;">
              <span class="activity-dot"></span>
              <div><strong style="font-size:.88rem; display:block;">${esc(a.summary)}</strong><small class="text-muted">${esc(formatDateTime(a.created_at))}</small></div>
            </div>
            <span class="badge badge-indigo">${esc(a.action.replace(/_/g, ' '))}</span>
          </div>`).join('')}</div>`;

      const upWrap = document.getElementById('dashUpcomingList');
      upWrap.innerHTML = !data.upcoming_dates.length
        ? '<p class="text-muted" style="font-size:.9rem;">No upcoming locked capsules.</p>'
        : `<div style="display:flex; flex-direction:column; gap:.7rem;">${data.upcoming_dates.map((u) => `
          <div class="glass-subtle" style="padding:.75rem .95rem; display:flex; justify-content:space-between; align-items:center; gap:.75rem;">
            <div style="min-width:0;"><strong style="display:block; font-size:.9rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(u.title)}</strong><small class="text-muted">${esc(formatDateTime(u.unlock_at))}</small></div>
            <span class="badge badge-pink" data-compact-cd="${esc(u.unlock_at)}">--</span>
          </div>`).join('')}</div>`;

      const gWrap = document.getElementById('dashGoalsList');
      gWrap.innerHTML = !data.recent_goals.length
        ? '<p class="text-muted" style="font-size:.9rem;">No goals tracked yet.</p>'
        : `<div style="display:flex; flex-direction:column; gap:.8rem;">${data.recent_goals.map((g) => `
          <div><div style="display:flex; justify-content:space-between; font-size:.87rem; margin-bottom:.3rem;"><strong>${esc(g.title)}</strong><span class="text-rose">${g.progress}%</span></div><div class="progress-track"><div class="progress-fill" style="width:${g.progress}%;"></div></div></div>`).join('')}</div>`;

      tickCountdowns();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  // Create / Edit Capsule
  const capDateEl = document.getElementById('capUnlockDate');
  const capTimeEl = document.getElementById('capUnlockTime');
  const capLetterEl = document.getElementById('capLetter');
  const inlineRecipientBox = document.getElementById('inlineRecipientBox');

  function setCapsuleMode(mode) {
    currentCapsuleMode = mode;
    document.getElementById('modePersonalBtn').classList.toggle('active', mode === 'personal');
    document.getElementById('modeSharedBtn').classList.toggle('active', mode === 'shared');
    inlineRecipientBox.style.display = mode === 'shared' ? 'block' : 'none';
    const privEl = document.getElementById('capPrivacy');
    if (mode === 'shared' && privEl.value === 'private') {
      privEl.value = document.getElementById('capSharePerm').value === 'recipient_only' ? 'recipient_only' : 'shared_link';
    } else if (mode === 'personal') {
      privEl.value = 'private';
    }
  }
  document.querySelectorAll('[data-cap-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setCapsuleMode(btn.dataset.capMode));
  });
  document.getElementById('capSharePerm').addEventListener('change', (e) => {
    if (currentCapsuleMode === 'shared') {
      document.getElementById('capPrivacy').value = e.target.value === 'recipient_only' ? 'recipient_only' : 'shared_link';
    }
  });

  function setCapDateTime(dt) {
    capDateEl.value = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
    capTimeEl.value = `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  }
  document.querySelectorAll('[data-preset-min]').forEach((b) => {
    b.addEventListener('click', () => setCapDateTime(new Date(Date.now() + Number(b.dataset.presetMin) * 60000)));
  });
  document.querySelectorAll('[data-preset-days]').forEach((b) => {
    b.addEventListener('click', () => {
      const dt = new Date();
      dt.setDate(dt.getDate() + Number(b.dataset.presetDays));
      setCapDateTime(dt);
    });
  });
  capLetterEl.addEventListener('input', () => {
    const t = capLetterEl.value.trim();
    const w = t ? t.split(/\s+/).length : 0;
    document.getElementById('capLetterStats').textContent = `${w} word${w === 1 ? '' : 's'}`;
  });

  document.getElementById('cupidWritingIdeaBtn').addEventListener('click', () => {
    const title = document.getElementById('capTitle').value.trim() || 'my future time capsule';
    const cat = document.getElementById('capCategory').value;
    const mood = document.getElementById('capMood').value;
    const audience = currentCapsuleMode === 'shared'
      ? `a loved one (${document.getElementById('capRecName').value.trim() || 'a special recipient'})`
      : 'my future self';
    openAiDrawer();
    sendAiMessage(`Give me 3 heartfelt writing ideas and opening lines for a ${mood} "${cat}" time capsule titled "${title}" written for ${audience}.`);
  });

  function renderPendingMedia() {
    const grid = document.getElementById('capMediaPreview');
    grid.innerHTML = '';
    pendingCapsuleFiles.forEach((file, idx) => {
      const box = document.createElement('div');
      box.className = 'preview-thumb';
      if (file.type.startsWith('image/')) {
        const img = document.createElement('img');
        img.src = URL.createObjectURL(file);
        box.appendChild(img);
      } else {
        const b = document.createElement('div');
        b.style.padding = '1rem .4rem';
        b.innerHTML = `<span class="badge badge-pink">${file.type.startsWith('video/') ? 'Video' : 'Audio'}</span><small style="display:block; margin-top:.4rem; word-break:break-all;">${esc(file.name)}</small>`;
        box.appendChild(b);
      }
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'preview-remove';
      rm.innerHTML = '&times;';
      rm.addEventListener('click', () => {
        pendingCapsuleFiles.splice(idx, 1);
        renderPendingMedia();
      });
      box.appendChild(rm);
      grid.appendChild(box);
    });
  }

  const capDropzone = document.getElementById('capDropzone');
  const capMediaInput = document.getElementById('capMediaInput');
  capDropzone.addEventListener('click', () => capMediaInput.click());
  capDropzone.addEventListener('dragover', (e) => { e.preventDefault(); capDropzone.classList.add('dragover'); });
  capDropzone.addEventListener('dragleave', () => capDropzone.classList.remove('dragover'));
  capDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    capDropzone.classList.remove('dragover');
    for (const f of e.dataTransfer.files) pendingCapsuleFiles.push(f);
    renderPendingMedia();
  });
  capMediaInput.addEventListener('change', () => {
    for (const f of capMediaInput.files) pendingCapsuleFiles.push(f);
    capMediaInput.value = '';
    renderPendingMedia();
  });

  const recordVoiceBtn = document.getElementById('recordVoiceBtn');
  const stopVoiceBtn = document.getElementById('stopVoiceBtn');
  const voiceStatusEl = document.getElementById('voiceRecStatus');
  recordVoiceBtn.addEventListener('click', async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return toast('Voice recording unavailable in this browser.', 'error');
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (ev) => { if (ev.data.size > 0) recordedChunks.push(ev.data); };
      mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunks, { type: 'audio/webm' });
        pendingCapsuleFiles.push(new File([blob], `voice-${Date.now()}.webm`, { type: 'audio/webm' }));
        renderPendingMedia();
        stream.getTracks().forEach((t) => t.stop());
        voiceStatusEl.style.display = 'none';
        toast('Voice recording attached!', 'success');
      };
      mediaRecorder.start();
      recordVoiceBtn.style.display = 'none';
      stopVoiceBtn.style.display = 'inline-flex';
      voiceStatusEl.textContent = 'Recording voice note...';
      voiceStatusEl.style.display = 'block';
    } catch {
      toast('Microphone permission denied.', 'error');
    }
  });
  stopVoiceBtn.addEventListener('click', () => {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
    stopVoiceBtn.style.display = 'none';
    recordVoiceBtn.style.display = 'inline-flex';
  });

  function resetCapsuleForm() {
    document.getElementById('editCapsuleId').value = '';
    document.getElementById('capsuleForm').reset();
    pendingCapsuleFiles = [];
    renderPendingMedia();
    document.getElementById('capLetterStats').textContent = '0 words';
    document.getElementById('lockedEditAlert').style.display = 'none';
    document.getElementById('capsuleModeToggleWrap').style.display = 'block';
    document.getElementById('sealedContentFields').style.display = 'block';
    document.getElementById('unlockPickerBox').style.display = 'block';
    document.getElementById('capsuleFormTitle').innerHTML = 'Seal a New <span class="text-gradient">Time Capsule</span>';
    document.getElementById('capSubmitBtn').textContent = 'Seal Time Capsule';
    setCapsuleMode('personal');
    const def = new Date();
    def.setDate(def.getDate() + 30);
    setCapDateTime(def);
  }

  document.getElementById('capsuleForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('editCapsuleId').value;
    const title = document.getElementById('capTitle').value.trim();
    const description = document.getElementById('capDescription').value.trim() || null;
    const category = document.getElementById('capCategory').value;
    const mood = document.getElementById('capMood').value;
    const privacy_level = document.getElementById('capPrivacy').value;
    const music_theme = document.getElementById('capMusic').value;
    const personal_message = document.getElementById('capPersonalMsg').value.trim();
    const letter_content = document.getElementById('capLetter').value.trim();
    const dateVal = capDateEl.value;
    const timeVal = capTimeEl.value;

    const btn = document.getElementById('capSubmitBtn');
    btn.disabled = true;
    btn.textContent = editId ? 'Saving...' : 'Sealing Capsule...';
    try {
      if (editId) {
        const isLockedEdit = document.getElementById('lockedEditAlert').style.display === 'block';
        const body = { title, description, category, mood, privacy_level, music_theme };
        if (isLockedEdit) {
          body.unlock_at = new Date(`${dateVal}T${timeVal}`).toISOString();
        } else {
          if (letter_content.length < 10) throw new Error('Letter must be at least 10 characters.');
          body.letter_content = letter_content;
          body.personal_message = personal_message || null;
        }
        await API.request(`/api/capsules/${editId}`, { method: 'PUT', body: JSON.stringify(body) });
        toast('Capsule updated!', 'success');
      } else {
        if (letter_content.length < 10) throw new Error('Letter must be at least 10 characters.');
        const unlockDt = new Date(`${dateVal}T${timeVal}`);
        if (Number.isNaN(unlockDt.getTime()) || unlockDt.getTime() <= Date.now()) {
          throw new Error('Unlock date/time must be in the future.');
        }

        const recName = document.getElementById('capRecName').value.trim();
        const recEmail = document.getElementById('capRecEmail').value.trim();
        const sharePerm = document.getElementById('capSharePerm').value;
        if (currentCapsuleMode === 'shared' && sharePerm === 'recipient_only' && !recEmail) {
          throw new Error('Recipient email is required for Recipient-Only access.');
        }

        const created = await API.request('/api/capsules', {
          method: 'POST',
          body: JSON.stringify({
            title,
            description,
            category,
            mood,
            privacy_level,
            music_theme,
            personal_message: personal_message || null,
            letter_content,
            unlock_at: unlockDt.toISOString(),
          }),
        });

        for (const f of pendingCapsuleFiles) {
          const fd = new FormData();
          fd.append('file', f);
          await API.request(`/api/capsules/${created.id}/media`, { method: 'POST', body: fd });
        }

        if (currentCapsuleMode === 'shared') {
          await API.request('/api/shares', {
            method: 'POST',
            body: JSON.stringify({
              capsule_id: created.id,
              recipient_name: recName || null,
              recipient_email: recEmail || null,
              permission_mode: sharePerm,
              allow_download: document.getElementById('capShareAllowDl').checked,
              welcome_message: document.getElementById('capShareWelcome').value.trim() || null,
              send_email: document.getElementById('capShareSendEmail').checked,
            }),
          });
          toast(`Shared capsule "${title}" sealed & invitation created!`, 'success');
        } else {
          toast(`Capsule "${title}" sealed & indexed!`, 'success');
        }
      }
      resetCapsuleForm();
      showView('capsules');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = editId ? 'Save Changes' : 'Seal Time Capsule';
    }
  });

  // My Capsules
  function renderOwnedCapsuleCard(c) {
    const unlocked = c.status === 'unlocked';
    const readyUnopened = unlocked && !c.is_opened;
    return `
      <article class="glass-card hover-lift capsule-card ${unlocked ? 'is-unlocked' : ''} ${readyUnopened ? 'is-ready-unopened' : ''}">
        <div>
          <div style="display:flex; justify-content:space-between; gap:.5rem; flex-wrap:wrap;">
            <div style="display:flex; gap:.4rem; flex-wrap:wrap;">
              <span class="badge ${badgeClass(c.category)}">${esc(c.category)}</span>
              <span class="badge badge-violet">${esc(c.mood)}</span>
            </div>
            <span class="badge ${unlocked ? 'badge-emerald' : c.is_upcoming ? 'badge-pink' : 'badge-amber'}">${unlocked ? (readyUnopened ? 'Ready to Open' : 'Unlocked') : c.is_upcoming ? 'Upcoming' : 'Locked'}</span>
          </div>
          <h3 class="capsule-title">${esc(c.title)}</h3>
          ${c.description ? `<p class="capsule-desc">${esc(c.description)}</p>` : ''}
          <p class="text-muted" style="font-size:.82rem;">${c.media_count} media &bull; ${c.share_count} share(s) &bull; ${esc(c.privacy_level.replace('_', ' '))}</p>
        </div>
        ${!unlocked ? `
          <div>
            <div class="sealed-vault-notice" style="margin-bottom:.7rem;"><span>Sealed until <strong>${esc(formatDateTime(c.unlock_at))}</strong></span></div>
            <div class="countdown-grid" data-countdown="${esc(c.unlock_at)}">
              <div class="cd-box"><span class="cd-num" data-days>00</span><span class="cd-unit">Days</span></div>
              <div class="cd-box"><span class="cd-num" data-hours>00</span><span class="cd-unit">Hours</span></div>
              <div class="cd-box"><span class="cd-num" data-minutes>00</span><span class="cd-unit">Mins</span></div>
              <div class="cd-box"><span class="cd-num" data-seconds>00</span><span class="cd-unit">Secs</span></div>
            </div>
          </div>` : `<div class="sealed-vault-notice" style="border-style:solid; border-color:rgba(52,211,153,0.4); background:rgba(52,211,153,0.09);"><span>Unlocked ${esc(formatDateTime(c.unlock_at))}</span></div>`}
        <div class="capsule-card-footer">
          <div style="display:flex; gap:.45rem; flex-wrap:wrap;">
            ${unlocked ? `<button type="button" class="btn btn-primary btn-sm" data-open-capsule="${c.id}">${readyUnopened ? 'Unseal & Open' : 'Read'}</button>` : `<button type="button" class="btn btn-glass btn-sm" disabled>Locked</button>`}
            <button type="button" class="btn btn-glass btn-sm" data-share-capsule="${c.id}" data-share-title="${esc(c.title)}">${c.share_count ? `Recipients (${c.share_count})` : 'Share'}</button>
          </div>
          <div style="display:flex; gap:.4rem;">
            <button type="button" class="btn btn-glass btn-sm" data-edit-capsule="${c.id}">Edit</button>
            <button type="button" class="btn btn-danger btn-sm" data-delete-capsule="${c.id}" data-del-title="${esc(c.title)}">Delete</button>
          </div>
        </div>
      </article>`;
  }

  function renderShareCard(sh, isReceived) {
    return `
      <article class="glass-card hover-lift capsule-card ${sh.is_unlocked ? 'is-unlocked' : ''}">
        <div>
          <div style="display:flex; justify-content:space-between; gap:.5rem; flex-wrap:wrap;">
            <span class="badge ${badgeClass(sh.capsule_category)}">${esc(sh.capsule_category)}</span>
            <span class="badge ${sh.delivery_status === 'opened' ? 'badge-emerald' : sh.is_unlocked ? 'badge-pink' : 'badge-amber'}">${esc(sh.delivery_status.toUpperCase())}</span>
          </div>
          <h3 class="capsule-title">${esc(sh.capsule_title)}</h3>
          <p class="text-muted" style="font-size:.83rem;">${isReceived ? `From: ${esc(sh.sender_name)}` : `To: ${esc(sh.recipient_name || sh.recipient_email || 'Anyone with link')}`} &bull; ${esc(sh.permission_mode.replace('_', ' '))}</p>
        </div>
        ${!sh.is_unlocked
          ? `<div class="countdown-grid" data-countdown="${esc(sh.delivery_at)}"><div class="cd-box"><span class="cd-num" data-days>00</span><span class="cd-unit">Days</span></div><div class="cd-box"><span class="cd-num" data-hours>00</span><span class="cd-unit">Hours</span></div><div class="cd-box"><span class="cd-num" data-minutes>00</span><span class="cd-unit">Mins</span></div><div class="cd-box"><span class="cd-num" data-seconds>00</span><span class="cd-unit">Secs</span></div></div>`
          : `<div class="sealed-vault-notice" style="border-style:solid; border-color:rgba(52,211,153,0.4);"><span>Delivered (${esc(formatDateTime(sh.delivery_at))})</span></div>`}
        <div class="capsule-card-footer">
          ${isReceived
            ? `<button type="button" class="btn btn-primary btn-sm" data-open-shared="${esc(sh.share_token)}" ${!sh.is_unlocked ? 'disabled' : ''}>${sh.is_unlocked ? 'Open Surprise' : 'Locked'}</button>`
            : `<div style="display:flex; gap:.45rem; flex-wrap:wrap;"><button type="button" class="btn btn-glass btn-sm" data-view-qr="${sh.id}">QR &amp; Link</button><button type="button" class="btn btn-glass btn-sm" data-share-capsule="${sh.capsule_id}" data-share-title="${esc(sh.capsule_title)}">Manage</button><button type="button" class="btn btn-danger btn-sm" data-revoke-share="${sh.id}">Revoke</button></div>`}
        </div>
      </article>`;
  }

  async function loadCapsulesView() {
    if (!currentUser) return;
    const search = document.getElementById('capSearchInput').value.trim();
    const category = document.getElementById('capCategoryFilter').value;
    const sort = document.getElementById('capSortSelect').value;
    const container = document.getElementById('capsulesContainer');
    container.innerHTML = '<div class="glass-card empty-state"><p class="text-muted">Loading your time capsules...</p></div>';

    try {
      if (currentCapsuleTab === 'shared') {
        const [sent, rec] = await Promise.all([API.request('/api/shares/sent'), API.request('/api/shares/received')]);
        container.innerHTML = `
          <div>
            <div class="capsule-section-title"><h2>Sent / Shared Capsules <span class="badge badge-violet">${sent.length}</span></h2></div>
            ${sent.length ? `<div class="capsules-grid">${sent.map((s) => renderShareCard(s, false)).join('')}</div>` : '<div class="glass-card empty-state"><p class="text-muted">No shared capsules sent yet.</p></div>'}
          </div>
          <div>
            <div class="capsule-section-title"><h2>Received Capsules <span class="badge badge-pink">${rec.length}</span></h2></div>
            ${rec.length ? `<div class="capsules-grid">${rec.map((s) => renderShareCard(s, true)).join('')}</div>` : '<div class="glass-card empty-state"><p class="text-muted">No shared capsules received yet.</p></div>'}
          </div>`;
      } else {
        const params = new URLSearchParams({ section: currentCapsuleTab, search, category, sort });
        const list = await API.request(`/api/capsules?${params.toString()}`);
        if (currentCapsuleTab === 'all') {
          const blocks = [
            { title: 'Upcoming Capsules (30 Days)', badge: 'badge-pink', items: list.filter((c) => c.status === 'locked' && c.is_upcoming) },
            { title: 'Locked Capsules', badge: 'badge-amber', items: list.filter((c) => c.status === 'locked') },
            { title: 'Unlocked Capsules', badge: 'badge-emerald', items: list.filter((c) => c.status === 'unlocked') },
          ];
          container.innerHTML = blocks.map((b) => `
            <div>
              <div class="capsule-section-title"><h2>${b.title} <span class="badge ${b.badge}">${b.items.length}</span></h2></div>
              ${b.items.length ? `<div class="capsules-grid">${b.items.map(renderOwnedCapsuleCard).join('')}</div>` : '<div class="glass-card empty-state" style="padding:1.4rem;"><p class="text-muted">None in this section.</p></div>'}
            </div>`).join('');
        } else {
          container.innerHTML = list.length
            ? `<div class="capsules-grid">${list.map(renderOwnedCapsuleCard).join('')}</div>`
            : '<div class="glass-card empty-state"><p class="text-muted">No matching capsules found.</p></div>';
        }
      }
      tickCountdowns();
    } catch (err) {
      container.innerHTML = `<div class="glass-card empty-state"><div class="alert alert-error">${esc(err.message)}</div></div>`;
      toast(err.message, 'error');
    }
  }

  document.querySelectorAll('[data-cap-tab]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-cap-tab]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    currentCapsuleTab = b.dataset.capTab;
    loadCapsulesView();
  }));
  document.getElementById('capSearchInput').addEventListener('input', loadCapsulesView);
  document.getElementById('capCategoryFilter').addEventListener('change', loadCapsulesView);
  document.getElementById('capSortSelect').addEventListener('change', loadCapsulesView);

  // Unforgettable Surprise Envelope Opening & Celebration Reveal
  const capOpenModal = document.getElementById('capsuleOpenModal');
  const openStage = document.getElementById('capsuleOpeningStage');
  const envelopeScene = document.getElementById('envelopeScene');
  const revealBody = document.getElementById('capsuleRevealBody');
  const toggleMusicBtn = document.getElementById('toggleMusicBtn');
  document.getElementById('closeCapsuleModal').addEventListener('click', () => {
    capOpenModal.classList.remove('open');
    Effects.stopMusic();
  });
  toggleMusicBtn.addEventListener('click', () => {
    isMusicMuted = !isMusicMuted;
    Effects.setMuted(isMusicMuted, currentRevealTheme);
    toggleMusicBtn.textContent = isMusicMuted ? 'Unmute Music' : 'Mute Music';
  });

  function playSurpriseReveal(cap, welcomeMsg = null) {
    openStage.style.display = 'block';
    revealBody.style.display = 'none';
    envelopeScene.classList.remove('opening');
    capOpenModal.classList.add('open');

    setTimeout(() => {
      envelopeScene.classList.add('opening');
      Effects.launchFloatingHearts(14);
    }, 280);

    setTimeout(() => {
      Effects.launchCelebration();
      currentRevealTheme = cap.music_theme || 'cosmic_ambient';
      isMusicMuted = false;
      Effects.playTheme(currentRevealTheme);
      toggleMusicBtn.style.display = currentRevealTheme === 'none' ? 'none' : 'inline-flex';
      toggleMusicBtn.textContent = 'Mute Music';

      document.getElementById('revealBadges').innerHTML = `
        <span class="badge ${badgeClass(cap.category)}">${esc(cap.category)}</span>
        <span class="badge badge-violet">Mood: ${esc(cap.mood)}</span>
        ${cap.sender_name ? `<span class="badge badge-pink">From: ${esc(cap.sender_name)}</span>` : '<span class="badge badge-emerald">Unsealed</span>'}`;

      const banner = document.getElementById('revealWelcomeBanner');
      if (welcomeMsg || cap.personal_message) {
        banner.textContent = welcomeMsg || cap.personal_message;
        banner.style.display = 'block';
      } else {
        banner.style.display = 'none';
      }

      document.getElementById('revealTitle').textContent = cap.title || cap.capsule_title;
      document.getElementById('revealMeta').textContent = `Sealed ${formatDateTime(cap.created_at)}  •  Unlocked ${formatDateTime(cap.unlock_at)}`;
      const descEl = document.getElementById('revealDescription');
      if (cap.description) {
        descEl.textContent = cap.description;
        descEl.style.display = 'block';
      } else {
        descEl.style.display = 'none';
      }
      document.getElementById('revealLetter').textContent = cap.letter_content;

      const allowDownload = cap.allow_download !== false;
      const mSec = document.getElementById('revealMediaSection');
      const mGrid = document.getElementById('revealMediaGrid');
      mGrid.innerHTML = '';
      if (cap.media && cap.media.length) {
        mSec.style.display = 'block';
        cap.media.forEach((m, idx) => {
          const card = document.createElement('div');
          card.className = 'reveal-media-item';
          card.style.animationDelay = `${idx * 120}ms`;
          const dlLink = allowDownload
            ? `<a href="${esc(m.url)}" download="${esc(m.title)}" class="btn btn-glass btn-sm" style="margin-top:.45rem; width:100%;">Download</a>`
            : '';
          if (m.media_type === 'image') {
            card.innerHTML = `<img src="${esc(m.url)}" alt="${esc(m.title)}"><small class="text-muted" style="display:block; margin-top:.35rem;">${esc(m.title)}</small>${dlLink}`;
            card.querySelector('img').addEventListener('click', () => openLightbox(m.url, m.title, 'Preserved Capsule Photo'));
          } else if (m.media_type === 'video') {
            card.innerHTML = `<video src="${esc(m.url)}" controls ${allowDownload ? '' : 'controlsList="nodownload"'} style="width:100%; border-radius:10px;"></video><small class="text-muted">${esc(m.title)}</small>${dlLink}`;
          } else {
            card.innerHTML = `<span class="badge badge-pink" style="margin-bottom:.4rem;">Voice / Audio</span><audio src="${esc(m.url)}" controls ${allowDownload ? '' : 'controlsList="nodownload"'} style="width:100%;"></audio><small class="text-muted">${esc(m.title)}</small>${dlLink}`;
          }
          mGrid.appendChild(card);
        });
      } else {
        mSec.style.display = 'none';
      }

      openStage.style.display = 'none';
      revealBody.style.display = 'block';
    }, 1550);
  }

  // Share & Recipient Management Modal
  const shareModal = document.getElementById('shareModal');
  let activeCapsuleShares = [];

  function resetShareFormMode() {
    document.getElementById('editShareId').value = '';
    document.getElementById('shareRecName').value = '';
    document.getElementById('shareRecEmail').value = '';
    document.getElementById('shareRecName').disabled = false;
    document.getElementById('shareRecEmail').disabled = false;
    document.getElementById('sharePerm').value = 'link';
    document.getElementById('shareDelivDate').value = '';
    document.getElementById('shareWelcome').value = '';
    document.getElementById('shareAllowDl').checked = true;
    document.getElementById('shareSendEmail').checked = false;
    document.getElementById('shareEmailOptWrap').style.display = 'flex';
    document.getElementById('shareSubmitBtn').textContent = 'Generate Share Link & QR Code';
    document.getElementById('cancelEditShareBtn').style.display = 'none';
  }

  async function loadCapsuleRecipients(capsuleId) {
    const sec = document.getElementById('existingRecipientsSection');
    const listEl = document.getElementById('shareRecipientsList');
    try {
      activeCapsuleShares = await API.request(`/api/shares/capsule/${capsuleId}`);
      if (!activeCapsuleShares.length) {
        sec.style.display = 'none';
        listEl.innerHTML = '';
        return;
      }
      sec.style.display = 'block';
      listEl.innerHTML = activeCapsuleShares.map((sh) => `
        <div class="recipient-list-item">
          <div style="min-width:0;">
            <strong style="display:block; font-size:.88rem;">${esc(sh.recipient_name || sh.recipient_email || 'Unique Share Link')}</strong>
            <small class="text-muted">${esc(sh.permission_mode.replace('_', ' '))} &bull; ${sh.allow_download ? 'Downloads On' : 'No Downloads'} &bull; ${esc(sh.delivery_status)}</small>
          </div>
          <div style="display:flex; gap:.4rem;">
            <button type="button" class="btn btn-glass btn-sm" data-view-qr="${sh.id}">QR</button>
            <button type="button" class="btn btn-glass btn-sm" data-edit-share="${sh.id}">Edit</button>
            <button type="button" class="btn btn-danger btn-sm" data-revoke-share="${sh.id}">Revoke</button>
          </div>
        </div>`).join('');
    } catch {
      sec.style.display = 'none';
    }
  }

  document.getElementById('closeShareModal').addEventListener('click', () => shareModal.classList.remove('open'));
  document.getElementById('cancelEditShareBtn').addEventListener('click', resetShareFormMode);
  document.getElementById('copyShareUrlBtn').addEventListener('click', () => {
    const inp = document.getElementById('shareUrlOutput');
    inp.select();
    navigator.clipboard.writeText(inp.value).then(() => toast('Share link copied!', 'success'));
  });

  document.getElementById('shareForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editShareId = document.getElementById('editShareId').value;
    const capsuleId = Number(document.getElementById('shareCapsuleId').value);
    const delivRaw = document.getElementById('shareDelivDate').value;
    const btn = document.getElementById('shareSubmitBtn');
    btn.disabled = true;
    try {
      if (editShareId) {
        await API.request(`/api/shares/${editShareId}`, {
          method: 'PUT',
          body: JSON.stringify({
            permission_mode: document.getElementById('sharePerm').value,
            allow_download: document.getElementById('shareAllowDl').checked,
            welcome_message: document.getElementById('shareWelcome').value.trim() || null,
            delivery_at: delivRaw ? new Date(delivRaw).toISOString() : null,
          }),
        });
        toast('Recipient permissions updated!', 'success');
        resetShareFormMode();
      } else {
        const res = await API.request('/api/shares', {
          method: 'POST',
          body: JSON.stringify({
            capsule_id: capsuleId,
            recipient_name: document.getElementById('shareRecName').value.trim() || null,
            recipient_email: document.getElementById('shareRecEmail').value.trim() || null,
            permission_mode: document.getElementById('sharePerm').value,
            welcome_message: document.getElementById('shareWelcome').value.trim() || null,
            delivery_at: delivRaw ? new Date(delivRaw).toISOString() : null,
            allow_download: document.getElementById('shareAllowDl').checked,
            send_email: document.getElementById('shareSendEmail').checked,
          }),
        });
        document.getElementById('shareQrImg').src = res.qr_data_url;
        document.getElementById('downloadQrBtn').href = res.qr_data_url;
        document.getElementById('shareUrlOutput').value = res.share_url;
        document.getElementById('shareEmailResult').textContent = res.email_status || '';
        document.getElementById('shareResultBox').style.display = 'block';
        toast('Share link & QR code generated!', 'success');
      }
      await loadCapsuleRecipients(capsuleId);
      if (document.getElementById('view-capsules').style.display !== 'none') loadCapsulesView();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  async function loadSharedLinkView(token) {
    const wrap = document.getElementById('sharedLinkContainer');
    wrap.innerHTML = '<div class="glass-card panel"><p class="text-muted">Loading shared capsule...</p></div>';
    try {
      const data = await API.request(`/api/shares/access/${encodeURIComponent(token)}`);
      if (data.locked) {
        wrap.innerHTML = `
          <div class="glass-card panel" style="text-align:center; padding:2.5rem;">
            <span class="badge badge-amber" style="margin-bottom:.8rem;">Sealed Surprise Capsule</span>
            <h1 style="font-family:var(--font-display); margin-bottom:.5rem;">${esc(data.capsule_title)}</h1>
            <p class="text-muted" style="margin-bottom:1.2rem;">From <strong>${esc(data.sender_name)}</strong> &bull; ${esc(data.welcome_message || 'A surprise awaits you!')}</p>
            <div class="countdown-grid" style="max-width:420px; margin:0 auto 1.4rem;" data-countdown="${esc(data.unlock_at)}"><div class="cd-box"><span class="cd-num" data-days>00</span><span class="cd-unit">Days</span></div><div class="cd-box"><span class="cd-num" data-hours>00</span><span class="cd-unit">Hours</span></div><div class="cd-box"><span class="cd-num" data-minutes>00</span><span class="cd-unit">Mins</span></div><div class="cd-box"><span class="cd-num" data-seconds>00</span><span class="cd-unit">Secs</span></div></div>
            <p class="text-muted" style="font-size:.88rem;">Unlocks ${esc(formatDateTime(data.unlock_at))}</p>
          </div>`;
        tickCountdowns();
      } else {
        wrap.innerHTML = `
          <div class="glass-card panel" style="text-align:center; padding:2.5rem;">
            <span class="badge badge-pink" style="margin-bottom:.8rem;">Unlocked Surprise!</span>
            <h1 style="font-family:var(--font-display); margin-bottom:.5rem;">${esc(data.capsule_title)}</h1>
            <p class="text-muted" style="margin-bottom:1.5rem;">Sent by <strong>${esc(data.sender_name)}</strong></p>
            <button type="button" class="btn btn-primary btn-lg" id="openPublicSurpriseBtn">Unseal &amp; Open Surprise</button>
          </div>`;
        document.getElementById('openPublicSurpriseBtn').addEventListener('click', () => playSurpriseReveal(data, data.welcome_message));
      }
    } catch (err) {
      wrap.innerHTML = `<div class="glass-card panel"><div class="alert alert-error">${esc(err.message)}</div><button type="button" class="btn btn-glass" data-nav-view="login">Sign In to Access</button></div>`;
    }
  }

  // Gallery
  document.getElementById('toggleGalleryUploadBtn').addEventListener('click', () => {
    const p = document.getElementById('galleryUploadPanel');
    p.style.display = p.style.display === 'none' ? 'block' : 'none';
  });
  document.getElementById('closeGalleryUploadBtn').addEventListener('click', () => {
    document.getElementById('galleryUploadPanel').style.display = 'none';
  });
  document.getElementById('galleryUploadForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = document.getElementById('galFile').files[0];
    if (!file) return;
    const btn = document.getElementById('galSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Uploading...';
    const fd = new FormData();
    fd.append('title', document.getElementById('galTitle').value.trim());
    fd.append('album', document.getElementById('galAlbum').value);
    fd.append('caption', document.getElementById('galCaption').value.trim());
    const d = document.getElementById('galDate').value;
    if (d) fd.append('captured_date', d);
    fd.append('file', file);
    try {
      await API.request('/api/gallery', { method: 'POST', body: fd });
      e.target.reset();
      document.getElementById('galleryUploadPanel').style.display = 'none';
      toast('Memory uploaded & indexed in ChromaDB!', 'success');
      loadGallery();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Upload Memory';
    }
  });

  async function loadGallery() {
    if (!currentUser) return;
    const grid = document.getElementById('galleryGrid');
    try {
      const items = await API.request('/api/gallery');
      const q = (document.getElementById('galSearch').value || '').trim().toLowerCase();
      const filtered = items.filter((m) => {
        if (currentGalleryTab === 'favorites' && !m.is_favorite) return false;
        if (currentGalleryTab === 'capsule' && !m.capsule_id) return false;
        if (q && !`${m.title} ${m.caption || ''}`.toLowerCase().includes(q)) return false;
        return true;
      });
      grid.innerHTML = !filtered.length
        ? '<div class="glass-card empty-state" style="grid-column:1/-1;"><p class="text-muted">No memories found.</p></div>'
        : filtered.map((m) => `
          <article class="glass-card hover-lift memory-card">
            <div class="memory-media" ${!m.locked && m.media_type === 'image' ? `data-lb-src="${esc(m.url)}" data-lb-title="${esc(m.title)}" data-lb-cap="${esc(m.caption || '')}"` : ''}>
              ${m.locked
                ? `<div class="memory-locked-overlay"><strong>Sealed Capsule Media</strong><small class="text-muted">Unlocks ${esc(formatDateShort(m.unlock_at))}</small></div>`
                : m.media_type === 'image' ? `<img src="${esc(m.url)}" alt="${esc(m.title)}" loading="lazy">`
                : m.media_type === 'video' ? `<video src="${esc(m.url)}" controls></video>`
                : `<audio src="${esc(m.url)}" controls style="width:90%;"></audio>`}
            </div>
            <div class="memory-body">
              <div style="display:flex; justify-content:space-between; gap:.4rem;"><span class="badge badge-indigo">${esc(m.album)}</span>${m.capsule_id ? `<span class="badge ${m.locked ? 'badge-amber' : 'badge-emerald'}">${m.locked ? 'Sealed' : 'Capsule'}</span>` : ''}</div>
              <strong>${esc(m.title)}</strong>
              ${m.caption ? `<p class="text-muted" style="font-size:.84rem;">${esc(m.caption)}</p>` : ''}
              ${!m.locked ? `<div style="display:flex; justify-content:space-between; margin-top:auto; padding-top:.5rem;"><button type="button" class="btn btn-glass btn-sm" data-fav-gal="${m.id}">${m.is_favorite ? '★ Saved' : '☆ Favorite'}</button><button type="button" class="btn btn-danger btn-sm" data-del-gal="${m.id}">Delete</button></div>` : ''}
            </div>
          </article>`).join('');
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  document.querySelectorAll('[data-gal-tab]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-gal-tab]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    currentGalleryTab = b.dataset.galTab;
    loadGallery();
  }));
  document.getElementById('galSearch').addEventListener('input', loadGallery);

  // Goals
  let cachedGoals = [];
  const goalPanel = document.getElementById('goalFormPanel');
  const goalProg = document.getElementById('goalProgressInput');
  goalProg.addEventListener('input', () => { document.getElementById('goalProgressPct').textContent = `${goalProg.value}%`; });
  document.getElementById('toggleGoalPanelBtn').addEventListener('click', () => {
    document.getElementById('editGoalId').value = '';
    document.getElementById('goalForm').reset();
    document.getElementById('goalProgressPct').textContent = '0%';
    goalPanel.style.display = goalPanel.style.display === 'none' ? 'block' : 'none';
  });
  document.getElementById('closeGoalPanelBtn').addEventListener('click', () => { goalPanel.style.display = 'none'; });
  document.getElementById('goalForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('editGoalId').value;
    const body = {
      title: document.getElementById('goalTitle').value.trim(),
      category: document.getElementById('goalCategory').value,
      target_date: document.getElementById('goalTargetDate').value || null,
      description: document.getElementById('goalDesc').value.trim() || null,
      progress: Number(goalProg.value),
    };
    try {
      if (editId) {
        await API.request(`/api/goals/${editId}`, { method: 'PUT', body: JSON.stringify(body) });
        toast('Goal updated!', 'success');
      } else {
        await API.request('/api/goals', { method: 'POST', body: JSON.stringify(body) });
        toast('Goal created & indexed!', 'success');
      }
      goalPanel.style.display = 'none';
      loadGoals();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  async function loadGoals() {
    if (!currentUser) return;
    try {
      cachedGoals = await API.request('/api/goals');
      const filtered = cachedGoals.filter((g) => currentGoalTab === 'all' || g.status === currentGoalTab);
      const grid = document.getElementById('goalsGrid');
      grid.innerHTML = !filtered.length
        ? '<div class="glass-card empty-state" style="grid-column:1/-1;"><p class="text-muted">No goals yet.</p></div>'
        : filtered.map((g) => `
          <article class="glass-card hover-lift goal-card ${g.status === 'achieved' ? 'achieved' : ''}">
            <div style="display:flex; justify-content:space-between;"><span class="badge ${badgeClass(g.category)}">${esc(g.category)}</span><span class="badge ${g.status === 'achieved' ? 'badge-emerald' : 'badge-pink'}">${esc(g.status)}</span></div>
            <div><h3 style="font-family:var(--font-display);">${esc(g.title)}</h3>${g.description ? `<p class="text-muted" style="font-size:.88rem;">${esc(g.description)}</p>` : ''}</div>
            <div>
              <div style="display:flex; justify-content:space-between; font-size:.84rem; margin-bottom:.35rem;"><span class="text-muted">${g.target_date ? `Target: ${esc(g.target_date)}` : 'Open timeline'}</span><strong>${g.progress}%</strong></div>
              <div class="progress-track" style="margin-bottom:.6rem;"><div class="progress-fill" style="width:${g.progress}%;"></div></div>
              <input type="range" class="range-slider" min="0" max="100" value="${g.progress}" data-goal-slider="${g.id}">
            </div>
            <div style="display:flex; justify-content:space-between; gap:.4rem; flex-wrap:wrap; padding-top:.55rem; border-top:1px solid rgba(216,180,254,0.14);">
              <button type="button" class="btn btn-glass btn-sm" data-toggle-goal="${g.id}" data-goal-status="${g.status}">${g.status === 'achieved' ? 'Reopen' : 'Mark Achieved'}</button>
              <div style="display:flex; gap:.4rem;">
                <button type="button" class="btn btn-glass btn-sm" data-edit-goal="${g.id}">Edit</button>
                <button type="button" class="btn btn-danger btn-sm" data-del-goal="${g.id}">Delete</button>
              </div>
            </div>
          </article>`).join('');
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  document.querySelectorAll('[data-goal-tab]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-goal-tab]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    currentGoalTab = b.dataset.goalTab;
    loadGoals();
  }));

  // Activity History
  async function loadActivityHistory() {
    if (!currentUser) return;
    const action = document.getElementById('activityActionFilter').value;
    const wrap = document.getElementById('activityTimeline');
    wrap.innerHTML = '<p class="text-muted">Loading activity history...</p>';
    try {
      const items = await API.request(`/api/activity?action=${encodeURIComponent(action)}`);
      wrap.innerHTML = !items.length
        ? '<div class="empty-state"><p class="text-muted">No capsule activity recorded for this filter yet.</p></div>'
        : `<div class="activity-timeline">${items.map((a) => `
          <div class="activity-row">
            <div style="display:flex; gap:.75rem; align-items:flex-start;">
              <span class="activity-dot"></span>
              <div>
                <strong style="display:block;">${esc(a.summary)}</strong>
                ${a.details ? `<p class="text-muted" style="font-size:.84rem;">${esc(a.details)}</p>` : ''}
                <small class="text-muted">${esc(formatDateTime(a.created_at))}</small>
              </div>
            </div>
            <span class="badge badge-violet">${esc(a.action.replace(/_/g, ' '))}</span>
          </div>`).join('')}</div>`;
    } catch (err) {
      wrap.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
      toast(err.message, 'error');
    }
  }
  document.getElementById('activityActionFilter').addEventListener('change', loadActivityHistory);

  // Notifications & Profile
  async function loadNotifications() {
    if (!currentUser) return;
    try {
      const items = await API.request('/api/notifications');
      const wrap = document.getElementById('notificationsList');
      wrap.innerHTML = !items.length
        ? '<p class="text-muted">No notifications yet.</p>'
        : `<div style="display:flex; flex-direction:column; gap:.8rem;">${items.map((n) => `
          <div class="glass-subtle" style="padding:.95rem 1.1rem; display:flex; justify-content:space-between; align-items:center; gap:1rem; ${n.is_read ? 'opacity:.68;' : 'border-color:rgba(244,63,142,0.45);'}">
            <div><strong>${esc(n.title)}</strong><p class="text-muted" style="font-size:.88rem;">${esc(n.message)}</p><small class="text-muted">${esc(formatDateTime(n.created_at))}</small></div>
            ${!n.is_read ? `<button type="button" class="btn btn-glass btn-sm" data-read-notif="${n.id}">Mark Read</button>` : '<span class="badge badge-emerald">Read</span>'}
          </div>`).join('')}</div>`;
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  document.getElementById('markAllReadBtn').addEventListener('click', async () => {
    try {
      await API.request('/api/notifications/read-all', { method: 'POST' });
      loadNotifications();
      loadDashboard();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  function renderProfileForm() {
    if (!currentUser) return;
    document.getElementById('profFullName').value = currentUser.full_name;
    document.getElementById('profUsername').value = currentUser.username;
    document.getElementById('profEmail').value = currentUser.email;
    document.getElementById('profBio').value = currentUser.bio || '';
    document.getElementById('profNotifyEmail').checked = !!currentUser.notify_unlock_email;
  }
  document.getElementById('profileAvatarFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      currentUser = await API.request('/api/auth/avatar', { method: 'POST', body: fd });
      syncUserUI();
      toast('Avatar updated!', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  document.getElementById('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      currentUser = await API.request('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          full_name: document.getElementById('profFullName').value.trim(),
          username: document.getElementById('profUsername').value.trim(),
          bio: document.getElementById('profBio').value.trim() || null,
          timezone: currentUser.timezone || 'UTC',
          notify_unlock_email: document.getElementById('profNotifyEmail').checked,
        }),
      });
      syncUserUI();
      toast('Profile updated!', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  document.getElementById('passwordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await API.request('/api/auth/password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: document.getElementById('curPass').value,
          new_password: document.getElementById('newPass').value,
        }),
      });
      e.target.reset();
      toast('Password updated!', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  // Cupid AI Companion Drawer
  const aiDrawer = document.getElementById('aiDrawer');
  const aiMessagesEl = document.getElementById('aiMessages');
  function openAiDrawer() { aiDrawer.classList.add('open'); }
  function closeAiDrawer() { aiDrawer.classList.remove('open'); }
  function resetAiDrawerMessages() {
    aiMessagesEl.innerHTML = '<div class="ai-msg assistant">Hi, I\'m Cupid! I search your authorized ChromaDB memory vault to answer questions about your future messages, saved memories, capsule organization, heartfelt writing ideas, and future goals.</div>';
  }
  document.getElementById('openAiDrawerBtn').addEventListener('click', openAiDrawer);
  document.getElementById('dashOpenAiBtn').addEventListener('click', openAiDrawer);
  document.getElementById('mobileAiBtn').addEventListener('click', openAiDrawer);
  document.getElementById('closeAiDrawerBtn').addEventListener('click', closeAiDrawer);
  document.getElementById('aiNewChatBtn').addEventListener('click', async () => {
    try { await API.request('/api/ai/reset', { method: 'POST', body: JSON.stringify({ session_id: aiSessionId }) }); } catch {}
    aiSessionId = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    resetAiDrawerMessages();
    toast('Started a fresh conversation with Cupid.', 'info');
  });

  async function sendAiMessage(text) {
    const sendBtn = document.getElementById('aiSendBtn');
    const uDiv = document.createElement('div');
    uDiv.className = 'ai-msg user';
    uDiv.textContent = text;
    aiMessagesEl.appendChild(uDiv);

    const lDiv = document.createElement('div');
    lDiv.className = 'ai-msg assistant';
    lDiv.textContent = 'Cupid is searching your ChromaDB vault...';
    aiMessagesEl.appendChild(lDiv);
    aiMessagesEl.scrollTop = aiMessagesEl.scrollHeight;
    sendBtn.disabled = true;

    try {
      const data = await API.request('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: text, session_id: aiSessionId }),
      });
      lDiv.textContent = data.reply;
    } catch (err) {
      lDiv.textContent = `Cupid notice: ${err.message}`;
    } finally {
      sendBtn.disabled = false;
      aiMessagesEl.scrollTop = aiMessagesEl.scrollHeight;
    }
  }
  document.getElementById('aiChatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = document.getElementById('aiInput');
    const txt = inp.value.trim();
    if (!txt) return;
    inp.value = '';
    sendAiMessage(txt);
  });
  document.querySelectorAll('[data-ai-prompt]').forEach((chip) => {
    chip.addEventListener('click', () => sendAiMessage(chip.dataset.aiPrompt));
  });

  // Delegated Actions
  document.addEventListener('click', async (e) => {
    const openCap = e.target.closest('[data-open-capsule]');
    if (openCap) {
      try {
        const cap = await API.request(`/api/capsules/${openCap.dataset.openCapsule}?open_now=true`);
        playSurpriseReveal(cap);
        loadCapsulesView();
      } catch (err) { toast(err.message, 'error'); }
      return;
    }

    const openShared = e.target.closest('[data-open-shared]');
    if (openShared) {
      try {
        const cap = await API.request(`/api/shares/access/${encodeURIComponent(openShared.dataset.openShared)}`);
        if (cap.locked) toast('Still locked until scheduled delivery.', 'error');
        else playSurpriseReveal(cap, cap.welcome_message);
      } catch (err) { toast(err.message, 'error'); }
      return;
    }

    const editCap = e.target.closest('[data-edit-capsule]');
    if (editCap) {
      const id = editCap.dataset.editCapsule;
      try {
        const all = await API.request('/api/capsules?section=all');
        const cap = all.find((x) => String(x.id) === String(id));
        if (!cap) return;
        resetCapsuleForm();
        document.getElementById('editCapsuleId').value = cap.id;
        document.getElementById('capTitle').value = cap.title;
        document.getElementById('capDescription').value = cap.description || '';
        document.getElementById('capCategory').value = cap.category;
        document.getElementById('capMood').value = cap.mood;
        document.getElementById('capPrivacy').value = cap.privacy_level;
        document.getElementById('capMusic').value = cap.music_theme;
        document.getElementById('capsuleModeToggleWrap').style.display = 'none';
        inlineRecipientBox.style.display = 'none';
        setCapDateTime(new Date(cap.unlock_at));
        document.getElementById('capsuleFormTitle').innerHTML = 'Edit <span class="text-gradient">Time Capsule</span>';
        document.getElementById('capSubmitBtn').textContent = 'Save Changes';
        if (cap.status === 'locked') {
          document.getElementById('lockedEditAlert').style.display = 'block';
          document.getElementById('sealedContentFields').style.display = 'none';
        } else {
          const detail = await API.request(`/api/capsules/${id}`);
          document.getElementById('capPersonalMsg').value = detail.personal_message || '';
          document.getElementById('capLetter').value = detail.letter_content;
          document.getElementById('unlockPickerBox').style.display = 'none';
        }
        showView('create');
      } catch (err) { toast(err.message, 'error'); }
      return;
    }

    const delCap = e.target.closest('[data-delete-capsule]');
    if (delCap) {
      askConfirm('Delete Capsule?', `Permanently delete "${delCap.dataset.delTitle}"?`, 'Delete', async () => {
        await API.request(`/api/capsules/${delCap.dataset.deleteCapsule}`, { method: 'DELETE' });
        toast('Capsule deleted.', 'success');
        loadCapsulesView();
        loadDashboard();
      });
      return;
    }

    const shareBtn = e.target.closest('[data-share-capsule]');
    if (shareBtn) {
      const capId = shareBtn.dataset.shareCapsule;
      document.getElementById('shareCapsuleId').value = capId;
      document.getElementById('shareCapsuleSubtitle').textContent = `Manage recipients & invitations for: "${shareBtn.dataset.shareTitle}"`;
      document.getElementById('shareResultBox').style.display = 'none';
      resetShareFormMode();
      await loadCapsuleRecipients(capId);
      shareModal.classList.add('open');
      return;
    }

    const editShareBtn = e.target.closest('[data-edit-share]');
    if (editShareBtn) {
      const sh = activeCapsuleShares.find((x) => String(x.id) === String(editShareBtn.dataset.editShare));
      if (!sh) return;
      document.getElementById('editShareId').value = sh.id;
      document.getElementById('shareRecName').value = sh.recipient_name || '';
      document.getElementById('shareRecEmail').value = sh.recipient_email || '';
      document.getElementById('shareRecName').disabled = true;
      document.getElementById('shareRecEmail').disabled = true;
      document.getElementById('sharePerm').value = sh.permission_mode;
      document.getElementById('shareWelcome').value = sh.welcome_message || '';
      document.getElementById('shareAllowDl').checked = !!sh.allow_download;
      document.getElementById('shareDelivDate').value = toLocalInputValue(sh.delivery_at);
      document.getElementById('shareEmailOptWrap').style.display = 'none';
      document.getElementById('shareSubmitBtn').textContent = 'Update Recipient Settings';
      document.getElementById('cancelEditShareBtn').style.display = 'inline-flex';
      return;
    }

    const qrBtn = e.target.closest('[data-view-qr]');
    if (qrBtn) {
      try {
        const data = await API.request(`/api/shares/${qrBtn.dataset.viewQr}/qr`);
        document.getElementById('shareQrImg').src = data.qr_data_url;
        document.getElementById('downloadQrBtn').href = data.qr_data_url;
        document.getElementById('shareUrlOutput').value = data.share_url;
        document.getElementById('shareEmailResult').textContent = '';
        document.getElementById('shareResultBox').style.display = 'block';
        if (!shareModal.classList.contains('open')) {
          document.getElementById('existingRecipientsSection').style.display = 'none';
          shareModal.classList.add('open');
        }
      } catch (err) { toast(err.message, 'error'); }
      return;
    }

    const revBtn = e.target.closest('[data-revoke-share]');
    if (revBtn) {
      askConfirm('Revoke Share?', 'Recipients will no longer be able to access this link.', 'Revoke', async () => {
        await API.request(`/api/shares/${revBtn.dataset.revokeShare}`, { method: 'DELETE' });
        toast('Share revoked.', 'success');
        const capId = document.getElementById('shareCapsuleId').value;
        if (shareModal.classList.contains('open') && capId) await loadCapsuleRecipients(capId);
        loadCapsulesView();
      });
      return;
    }

    const lb = e.target.closest('[data-lb-src]');
    if (lb) { openLightbox(lb.dataset.lbSrc, lb.dataset.lbTitle, lb.dataset.lbCap); return; }

    const favGal = e.target.closest('[data-fav-gal]');
    if (favGal) {
      try { await API.request(`/api/gallery/${favGal.dataset.favGal}/favorite`, { method: 'PATCH' }); loadGallery(); }
      catch (err) { toast(err.message, 'error'); }
      return;
    }

    const delGal = e.target.closest('[data-del-gal]');
    if (delGal) {
      askConfirm('Delete Memory?', 'Remove this item from your Memory Gallery?', 'Delete', async () => {
        await API.request(`/api/gallery/${delGal.dataset.delGal}`, { method: 'DELETE' });
        toast('Memory deleted.', 'success');
        loadGallery();
      });
      return;
    }

    const editGoal = e.target.closest('[data-edit-goal]');
    if (editGoal) {
      const g = cachedGoals.find((x) => String(x.id) === String(editGoal.dataset.editGoal));
      if (!g) return;
      document.getElementById('editGoalId').value = g.id;
      document.getElementById('goalTitle').value = g.title;
      document.getElementById('goalCategory').value = g.category;
      document.getElementById('goalTargetDate').value = g.target_date || '';
      document.getElementById('goalDesc').value = g.description || '';
      goalProg.value = g.progress;
      document.getElementById('goalProgressPct').textContent = `${g.progress}%`;
      goalPanel.style.display = 'block';
      goalPanel.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    const togGoal = e.target.closest('[data-toggle-goal]');
    if (togGoal) {
      const next = togGoal.dataset.goalStatus === 'achieved' ? 'active' : 'achieved';
      try {
        await API.request(`/api/goals/${togGoal.dataset.toggleGoal}`, { method: 'PUT', body: JSON.stringify({ status: next }) });
        loadGoals();
      } catch (err) { toast(err.message, 'error'); }
      return;
    }

    const delGoal = e.target.closest('[data-del-goal]');
    if (delGoal) {
      askConfirm('Delete Goal?', 'Remove this goal from your tracker?', 'Delete', async () => {
        await API.request(`/api/goals/${delGoal.dataset.delGoal}`, { method: 'DELETE' });
        toast('Goal deleted.', 'success');
        loadGoals();
      });
      return;
    }

    const readNotif = e.target.closest('[data-read-notif]');
    if (readNotif) {
      try {
        await API.request(`/api/notifications/${readNotif.dataset.readNotif}/read`, { method: 'POST' });
        loadNotifications();
        loadDashboard();
      } catch (err) { toast(err.message, 'error'); }
    }
  });

  document.addEventListener('change', async (e) => {
    const slider = e.target.closest('[data-goal-slider]');
    if (!slider) return;
    try {
      await API.request(`/api/goals/${slider.dataset.goalSlider}`, {
        method: 'PUT',
        body: JSON.stringify({ progress: Number(slider.value) }),
      });
      loadGoals();
    } catch (err) { toast(err.message, 'error'); }
  });

  // Live Countdowns & Auto-Unlock
  let syncQueued = false;
  function tickCountdowns() {
    const now = Date.now();
    const heroCd = document.getElementById('heroDemoCountdown');
    if (heroCd) {
      const diff = Math.max(0, heroDemoTarget - now);
      heroCd.textContent = `${String(Math.floor(diff / 86400000)).padStart(4, '0')}d : ${pad(Math.floor((diff % 86400000) / 3600000))}h : ${pad(Math.floor((diff % 3600000) / 60000))}m : ${pad(Math.floor((diff % 60000) / 1000))}s`;
    }

    let reachedZero = false;
    document.querySelectorAll('[data-countdown]').forEach((el) => {
      const diff = new Date(el.dataset.countdown).getTime() - now;
      if (diff <= 0) reachedZero = true;
      const c = Math.max(0, diff);
      el.querySelector('[data-days]').textContent = pad(Math.floor(c / 86400000));
      el.querySelector('[data-hours]').textContent = pad(Math.floor((c % 86400000) / 3600000));
      el.querySelector('[data-minutes]').textContent = pad(Math.floor((c % 3600000) / 60000));
      el.querySelector('[data-seconds]').textContent = pad(Math.floor((c % 60000) / 1000));
    });

    document.querySelectorAll('[data-compact-cd]').forEach((el) => {
      const diff = new Date(el.dataset.compactCd).getTime() - now;
      if (diff <= 0) { el.textContent = 'Unlocked!'; reachedZero = true; return; }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      el.textContent = d > 0 ? `${d}d ${pad(h)}h` : `${pad(h)}:${pad(m)}:${pad(s)}`;
    });

    if (reachedZero && currentUser && !syncQueued) {
      syncQueued = true;
      setTimeout(async () => {
        toast('A scheduled time capsule just unlocked!', 'success');
        await loadDashboard();
        if (document.getElementById('view-capsules').style.display !== 'none') await loadCapsulesView();
        syncQueued = false;
      }, 900);
    }
  }

  async function bootstrap() {
    if (API.getToken()) {
      try {
        currentUser = await API.request('/api/auth/me');
        syncUserUI();
      } catch {
        API.setToken('');
        currentUser = null;
      }
    }
    updatePublicNavbar();
    handleHashRoute();
    tickCountdowns();
    setInterval(tickCountdowns, 1000);
  }
  bootstrap();
});
