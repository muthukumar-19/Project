/**
 * FutureMe – Digital Time Capsule
 * Application Controller: Routing, Countdowns, Auto-Unlock, Capsule Reveal, Gallery, Goals & Profile
 */

document.addEventListener('DOMContentLoaded', () => {
  const Store = window.FutureMeStorage;
  let vault = Store.loadVault();

  // State
  let currentView = 'landing';
  let capsuleSectionFilter = 'all';
  let galleryFilter = 'all';
  let goalFilter = 'all';
  let pendingCapsulePhotos = []; // { id, title, dataUrl }
  const knownUnlockedIds = new Set(
    vault.capsules.filter((c) => isUnlocked(c)).map((c) => c.id)
  );

  // ==================== UTILITIES ====================
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isUnlocked(capsule) {
    return new Date(capsule.unlockAt).getTime() <= Date.now();
  }

  function isUpcoming(capsule) {
    const t = new Date(capsule.unlockAt).getTime();
    const now = Date.now();
    return t > now && t <= now + 30 * 86400000;
  }

  function formatDateTime(iso) {
    try {
      return new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  function formatDateShort(iso) {
    try {
      return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  function getCategoryBadgeClass(cat) {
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

  function pad(n) {
    return String(Math.max(0, n)).padStart(2, '0');
  }

  function toast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast';
    if (type === 'success') el.style.borderColor = 'rgba(16, 185, 129, 0.65)';
    if (type === 'error') el.style.borderColor = 'rgba(244, 63, 94, 0.65)';
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(10px)';
      el.style.transition = 'all 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3600);
  }

  function persist(showError = true) {
    const res = Store.saveVault(vault);
    if (!res.ok && showError) {
      toast(res.error, 'error');
    }
    return res.ok;
  }

  // ==================== CONFIRMATION MODAL ====================
  const confirmModal = document.getElementById('confirmModal');
  const confirmTitleEl = document.getElementById('confirmTitle');
  const confirmMsgEl = document.getElementById('confirmMessage');
  const confirmCancelBtn = document.getElementById('confirmCancelBtn');
  const confirmProceedBtn = document.getElementById('confirmProceedBtn');
  let confirmCallback = null;

  function askConfirm({ title = 'Confirm Deletion', message = 'Are you sure?', confirmLabel = 'Delete' }, onConfirm) {
    confirmTitleEl.textContent = title;
    confirmMsgEl.textContent = message;
    confirmProceedBtn.textContent = confirmLabel;
    confirmCallback = onConfirm;
    confirmModal.classList.add('open');
  }

  confirmCancelBtn.addEventListener('click', () => {
    confirmModal.classList.remove('open');
    confirmCallback = null;
  });
  confirmProceedBtn.addEventListener('click', () => {
    confirmModal.classList.remove('open');
    if (typeof confirmCallback === 'function') confirmCallback();
    confirmCallback = null;
  });
  confirmModal.addEventListener('click', (e) => {
    if (e.target === confirmModal) {
      confirmModal.classList.remove('open');
      confirmCallback = null;
    }
  });

  // ==================== LIGHTBOX & CAPSULE REVEAL MODALS ====================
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

  const capsuleOpenModal = document.getElementById('capsuleOpenModal');
  const openingStage = document.getElementById('capsuleOpeningStage');
  const revealBody = document.getElementById('capsuleRevealBody');
  document.getElementById('closeCapsuleModal').addEventListener('click', () => capsuleOpenModal.classList.remove('open'));
  capsuleOpenModal.addEventListener('click', (e) => {
    if (e.target === capsuleOpenModal) capsuleOpenModal.classList.remove('open');
  });

  function openCapsuleWithAnimation(capsuleId) {
    const cap = vault.capsules.find((c) => c.id === capsuleId);
    if (!cap) return;
    if (!isUnlocked(cap)) {
      toast('This capsule is still sealed until its scheduled unlock date.', 'error');
      return;
    }

    openingStage.style.display = 'block';
    revealBody.style.display = 'none';
    capsuleOpenModal.classList.add('open');

    setTimeout(() => {
      if (!cap.isOpened) {
        cap.isOpened = true;
        persist(false);
        renderAll();
      }

      const badges = document.getElementById('modalBadges');
      badges.innerHTML = `
        <span class="badge ${getCategoryBadgeClass(cap.category)}">${esc(cap.category)}</span>
        <span class="badge badge-violet">Mood: ${esc(cap.mood)}</span>
        <span class="badge badge-emerald">Unsealed</span>
      `;
      document.getElementById('modalCapsuleTitle').textContent = cap.title;
      document.getElementById('modalCapsuleMeta').textContent =
        `Sealed ${formatDateTime(cap.createdAt)}  •  Unlocked ${formatDateTime(cap.unlockAt)}`;
      document.getElementById('modalCapsuleLetter').textContent = cap.letter;

      const photosSec = document.getElementById('modalPhotosSection');
      const photosGrid = document.getElementById('modalPhotosGrid');
      photosGrid.innerHTML = '';

      if (cap.photos && cap.photos.length > 0) {
        photosSec.style.display = 'block';
        cap.photos.forEach((ph) => {
          const item = document.createElement('div');
          item.className = 'reveal-photo-item';
          const img = document.createElement('img');
          img.src = ph.dataUrl;
          img.alt = ph.title || cap.title;
          item.appendChild(img);
          item.addEventListener('click', () => openLightbox(ph.dataUrl, ph.title || cap.title, 'From Time Capsule'));
          photosGrid.appendChild(item);
        });
      } else {
        photosSec.style.display = 'none';
      }

      openingStage.style.display = 'none';
      revealBody.style.display = 'block';
    }, 1350);
  }

  // ==================== NAVIGATION & HASH ROUTING ====================
  const landingView = document.getElementById('landingView');
  const appView = document.getElementById('appView');
  const appSidebar = document.getElementById('appSidebar');
  const landingNavMenu = document.getElementById('landingNavMenu');
  const landingNavToggle = document.getElementById('landingNavToggle');
  const sidebarToggle = document.getElementById('sidebarToggle');

  const VALID_APP_VIEWS = ['dashboard', 'create', 'capsules', 'gallery', 'goals', 'profile'];

  function switchView(viewName, updateHash = true) {
    if (viewName === 'landing' || !VALID_APP_VIEWS.includes(viewName)) {
      currentView = 'landing';
      landingView.style.display = 'block';
      appView.style.display = 'none';
      if (updateHash && window.location.hash !== '#home') {
        history.replaceState(null, '', '#home');
      }
      renderLandingMeta();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    currentView = viewName;
    landingView.style.display = 'none';
    appView.style.display = 'block';

    document.querySelectorAll('.app-subview').forEach((sec) => {
      sec.style.display = sec.id === `view-${viewName}` ? 'block' : 'none';
    });

    document.querySelectorAll('.sidebar-link[data-nav-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.navView === viewName);
    });

    if (appSidebar) appSidebar.classList.remove('open');
    if (landingNavMenu) landingNavMenu.classList.remove('open');

    if (updateHash) {
      history.replaceState(null, '', `#${viewName}`);
    }

    renderAll();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // Global navigation clicks
  document.addEventListener('click', (e) => {
    const navTrigger = e.target.closest('[data-nav-view]');
    if (navTrigger) {
      e.preventDefault();
      const target = navTrigger.dataset.navView;
      if (target === 'create') {
        resetCapsuleForm();
      }
      switchView(target);
      return;
    }

    const scrollTrigger = e.target.closest('[data-scroll]');
    if (scrollTrigger) {
      e.preventDefault();
      const secId = scrollTrigger.dataset.scroll;
      if (currentView !== 'landing') {
        switchView('landing', false);
      }
      if (landingNavMenu) landingNavMenu.classList.remove('open');
      const el = document.getElementById(secId);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  });

  // Mobile nav toggles
  if (landingNavToggle && landingNavMenu) {
    landingNavToggle.addEventListener('click', () => {
      const open = landingNavMenu.classList.toggle('open');
      landingNavToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
  if (sidebarToggle && appSidebar) {
    sidebarToggle.addEventListener('click', () => appSidebar.classList.toggle('open'));
    document.addEventListener('click', (e) => {
      if (appSidebar.classList.contains('open') && !appSidebar.contains(e.target) && !sidebarToggle.contains(e.target)) {
        appSidebar.classList.remove('open');
      }
    });
  }

  // Landing navbar scroll effect
  const siteNav = document.getElementById('siteNav');
  window.addEventListener(
    'scroll',
    () => {
      if (siteNav) siteNav.classList.toggle('scrolled', window.scrollY > 24);
    },
    { passive: true }
  );

  // Sync hash on load & back/forward
  function handleHash() {
    const h = (window.location.hash || '').replace('#', '');
    if (VALID_APP_VIEWS.includes(h)) {
      switchView(h, false);
    } else {
      switchView('landing', false);
      if (h === 'about' || h === 'features') {
        setTimeout(() => {
          const el = document.getElementById(h);
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      }
    }
  }
  window.addEventListener('hashchange', handleHash);

  // ==================== LANDING VISUALS ====================
  // Starfield Canvas
  const starCanvas = document.getElementById('starfieldCanvas');
  if (starCanvas) {
    const ctx = starCanvas.getContext('2d');
    let stars = [];
    const resize = () => {
      starCanvas.width = window.innerWidth;
      starCanvas.height = window.innerHeight;
      const count = Math.min(110, Math.floor((starCanvas.width * starCanvas.height) / 14000));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * starCanvas.width,
        y: Math.random() * starCanvas.height,
        r: Math.random() * 1.6 + 0.4,
        a: Math.random(),
        s: (Math.random() * 0.012 + 0.004) * (Math.random() > 0.5 ? 1 : -1),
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
        ctx.fillStyle = `rgba(199, 210, 254, ${Math.max(0.15, Math.min(1, st.a))})`;
        ctx.fill();
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  // Scroll Reveal
  const revealEls = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('revealed');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    revealEls.forEach((el) => obs.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('revealed'));
  }

  // Hero Demo Countdown
  const heroDemoCd = document.getElementById('heroDemoCountdown');
  const heroDemoTarget = Date.now() + 364 * 86400000 + 14 * 3600000 + 28 * 60000 + 52000;

  function renderLandingMeta() {
    const countEl = document.getElementById('landingTotalCount');
    if (countEl) countEl.textContent = String(vault.capsules.length);
  }

  // ==================== DASHBOARD RENDERING ====================
  function renderDashboard() {
    const total = vault.capsules.length;
    const locked = vault.capsules.filter((c) => !isUnlocked(c));
    const unlocked = vault.capsules.filter((c) => isUnlocked(c));
    const upcoming = locked
      .filter((c) => isUpcoming(c))
      .sort((a, b) => new Date(a.unlockAt) - new Date(b.unlockAt));

    document.getElementById('statTotalCapsules').textContent = total;
    document.getElementById('statLockedCapsules').textContent = locked.length;
    document.getElementById('statUnlockedCapsules').textContent = unlocked.length;
    document.getElementById('statUpcomingCapsules').textContent = upcoming.length;

    // Spotlight next unlocking capsule
    const sortedLocked = [...locked].sort((a, b) => new Date(a.unlockAt) - new Date(b.unlockAt));
    const nextCap = sortedLocked[0];
    const spotlightWrap = document.getElementById('dashSpotlightWrap');

    if (nextCap) {
      spotlightWrap.innerHTML = `
        <section class="glass-card spotlight-banner">
          <div>
            <span class="badge badge-cyan" style="margin-bottom:.5rem;">Next Scheduled Unlock</span>
            <h2 style="font-family:var(--font-display); font-size:1.32rem; margin-bottom:.25rem;">${esc(nextCap.title)}</h2>
            <p class="text-muted" style="font-size:.9rem;">${esc(nextCap.category)} &bull; Unlocks ${esc(formatDateTime(nextCap.unlockAt))}</p>
          </div>
          <div style="min-width:270px;">
            <div class="countdown-grid" data-countdown="${esc(nextCap.unlockAt)}">
              <div class="cd-box"><span class="cd-num" data-days>00</span><span class="cd-unit">Days</span></div>
              <div class="cd-box"><span class="cd-num" data-hours>00</span><span class="cd-unit">Hours</span></div>
              <div class="cd-box"><span class="cd-num" data-minutes>00</span><span class="cd-unit">Mins</span></div>
              <div class="cd-box"><span class="cd-num" data-seconds>00</span><span class="cd-unit">Secs</span></div>
            </div>
          </div>
        </section>
      `;
    } else {
      spotlightWrap.innerHTML = '';
    }

    // Recent Capsules
    const recentWrap = document.getElementById('dashRecentCapsules');
    const recent = [...vault.capsules].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 4);
    if (recent.length === 0) {
      recentWrap.innerHTML = `
        <div class="empty-state">
          <p class="text-muted" style="margin-bottom:1rem;">No capsules yet. Seal your first letter to the future!</p>
          <button type="button" class="btn btn-primary btn-sm" data-nav-view="create">Create Your First Capsule</button>
        </div>
      `;
    } else {
      recentWrap.innerHTML = `<div style="display:flex; flex-direction:column; gap:.85rem;">
        ${recent
          .map((c) => {
            const open = isUnlocked(c);
            return `
            <div class="glass-subtle" style="padding:1rem 1.1rem; display:flex; align-items:center; justify-content:space-between; gap:1rem; flex-wrap:wrap;">
              <div style="min-width:0; flex:1;">
                <div style="display:flex; gap:.45rem; flex-wrap:wrap; margin-bottom:.3rem;">
                  <span class="badge ${getCategoryBadgeClass(c.category)}">${esc(c.category)}</span>
                  <span class="badge ${open ? 'badge-emerald' : 'badge-amber'}">${open ? 'Unlocked' : 'Locked'}</span>
                </div>
                <strong style="display:block; font-family:var(--font-display);">${esc(c.title)}</strong>
                <small class="text-muted">${open ? 'Unlocked' : 'Unlocks'} ${esc(formatDateTime(c.unlockAt))}</small>
              </div>
              <div>
                ${
                  open
                    ? `<button type="button" class="btn btn-primary btn-sm" data-open-capsule="${esc(c.id)}">Open Capsule</button>`
                    : `<button type="button" class="btn btn-glass btn-sm" data-nav-view="capsules">Countdown</button>`
                }
              </div>
            </div>`;
          })
          .join('')}
      </div>`;
    }

    // Upcoming Unlock Dates list
    const upWrap = document.getElementById('dashUpcomingDates');
    if (sortedLocked.length === 0) {
      upWrap.innerHTML = '<p class="text-muted" style="font-size:.9rem;">No locked capsules waiting to unlock.</p>';
    } else {
      upWrap.innerHTML = `<div style="display:flex; flex-direction:column; gap:.75rem;">
        ${sortedLocked
          .slice(0, 4)
          .map(
            (u) => `
          <div class="glass-subtle" style="padding:.8rem 1rem; display:flex; justify-content:space-between; align-items:center; gap:.75rem;">
            <div style="min-width:0;">
              <strong style="display:block; font-size:.92rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(u.title)}</strong>
              <small class="text-muted">${esc(formatDateTime(u.unlockAt))}</small>
            </div>
            <span class="badge badge-cyan" style="flex-shrink:0;" data-compact-countdown="${esc(u.unlockAt)}">--</span>
          </div>`
          )
          .join('')}
      </div>`;
    }

    // Goals Snapshot
    const goalsWrap = document.getElementById('dashGoalsSnapshot');
    if (vault.goals.length === 0) {
      goalsWrap.innerHTML = '<p class="text-muted" style="font-size:.9rem;">No goals recorded yet. Add one in Future Goals.</p>';
    } else {
      goalsWrap.innerHTML = `<div style="display:flex; flex-direction:column; gap:.85rem;">
        ${vault.goals
          .slice(0, 4)
          .map(
            (g) => `
          <div>
            <div style="display:flex; justify-content:space-between; font-size:.88rem; margin-bottom:.35rem;">
              <strong>${esc(g.title)}</strong>
              <span class="${g.status === 'achieved' ? 'text-emerald' : 'text-cyan'}">${Number(g.progress)}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${Number(g.progress)}%; ${g.status === 'achieved' ? 'background:linear-gradient(90deg,#10b981,#22d3ee);' : ''}"></div>
            </div>
          </div>`
          )
          .join('')}
      </div>`;
    }
  }

  // ==================== CREATE / EDIT CAPSULE ====================
  const capsuleForm = document.getElementById('capsuleForm');
  const editCapsuleIdEl = document.getElementById('editCapsuleId');
  const capTitleEl = document.getElementById('capsuleTitle');
  const capCatEl = document.getElementById('capsuleCategory');
  const capMoodEl = document.getElementById('capsuleMood');
  const capDateEl = document.getElementById('unlockDate');
  const capTimeEl = document.getElementById('unlockTime');
  const capLetterEl = document.getElementById('letterContent');
  const capStatsEl = document.getElementById('letterStats');
  const capDropzone = document.getElementById('capsuleDropzone');
  const capPhotoInput = document.getElementById('capsulePhotoInput');
  const capPhotoPreview = document.getElementById('capsulePhotoPreview');
  const lockedEditNotice = document.getElementById('lockedEditNotice');
  const letterFieldGroup = document.getElementById('letterFieldGroup');
  const photoFieldGroup = document.getElementById('photoFieldGroup');

  function setDateTimeInputs(dt) {
    capDateEl.value = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
    capTimeEl.value = `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  }

  function updateLetterStats() {
    const text = capLetterEl.value.trim();
    const words = text ? text.split(/\s+/).length : 0;
    capStatsEl.textContent = `${words} word${words === 1 ? '' : 's'} • ${capLetterEl.value.length} chars`;
  }
  capLetterEl.addEventListener('input', updateLetterStats);

  function renderPendingPhotos() {
    capPhotoPreview.innerHTML = '';
    pendingCapsulePhotos.forEach((ph, idx) => {
      const box = document.createElement('div');
      box.className = 'preview-thumb';
      const img = document.createElement('img');
      img.src = ph.dataUrl;
      img.alt = ph.title || 'Photo';
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'preview-remove';
      rm.innerHTML = '&times;';
      rm.addEventListener('click', () => {
        pendingCapsulePhotos.splice(idx, 1);
        renderPendingPhotos();
      });
      box.appendChild(img);
      box.appendChild(rm);
      capPhotoPreview.appendChild(box);
    });
  }

  async function handleCapsulePhotoFiles(fileList) {
    for (const file of fileList) {
      if (pendingCapsulePhotos.length >= 6) {
        toast('Maximum 6 photos per capsule.', 'error');
        break;
      }
      try {
        const dataUrl = await Store.optimizeImageFile(file);
        pendingCapsulePhotos.push({ id: Store.uid('ph'), title: file.name.replace(/\.[^.]+$/, ''), dataUrl });
      } catch (err) {
        toast(err.message || 'Could not process image.', 'error');
      }
    }
    renderPendingPhotos();
  }

  capDropzone.addEventListener('click', () => capPhotoInput.click());
  capDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    capDropzone.classList.add('dragover');
  });
  capDropzone.addEventListener('dragleave', () => capDropzone.classList.remove('dragover'));
  capDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    capDropzone.classList.remove('dragover');
    if (e.dataTransfer.files.length) handleCapsulePhotoFiles(e.dataTransfer.files);
  });
  capPhotoInput.addEventListener('change', () => {
    if (capPhotoInput.files.length) handleCapsulePhotoFiles(capPhotoInput.files);
    capPhotoInput.value = '';
  });

  document.querySelectorAll('[data-preset-minutes]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setDateTimeInputs(new Date(Date.now() + Number(btn.dataset.presetMinutes) * 60000));
    });
  });
  document.querySelectorAll('[data-preset-days]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dt = new Date();
      dt.setDate(dt.getDate() + Number(btn.dataset.presetDays));
      setDateTimeInputs(dt);
    });
  });

  function clearCapsuleErrors() {
    document.getElementById('errCapsuleTitle').textContent = '';
    document.getElementById('errCapsuleDate').textContent = '';
    document.getElementById('errCapsuleLetter').textContent = '';
  }

  function resetCapsuleForm() {
    editCapsuleIdEl.value = '';
    capTitleEl.value = '';
    capCatEl.value = 'Personal Reflection';
    capMoodEl.value = 'Hopeful';
    capLetterEl.value = '';
    pendingCapsulePhotos = [];
    renderPendingPhotos();
    updateLetterStats();
    clearCapsuleErrors();

    const def = new Date();
    def.setDate(def.getDate() + 30);
    setDateTimeInputs(def);

    lockedEditNotice.style.display = 'none';
    letterFieldGroup.style.display = 'flex';
    photoFieldGroup.style.display = 'flex';
    document.getElementById('unlockDateGroup').style.display = 'block';
    document.getElementById('capsuleFormHeading').innerHTML = 'Seal a New <span class="text-gradient">Time Capsule</span>';
    document.getElementById('capsuleFormSubheading').textContent = 'Write a message to your future self, attach photographs, and lock it until a future date.';
    document.querySelector('#submitCapsuleBtn span').textContent = 'Seal Time Capsule';
  }

  function startEditCapsule(capsuleId) {
    const cap = vault.capsules.find((c) => c.id === capsuleId);
    if (!cap) return;
    resetCapsuleForm();
    const unlocked = isUnlocked(cap);

    editCapsuleIdEl.value = cap.id;
    capTitleEl.value = cap.title;
    capCatEl.value = cap.category;
    capMoodEl.value = cap.mood;
    setDateTimeInputs(new Date(cap.unlockAt));

    document.getElementById('capsuleFormHeading').innerHTML = 'Edit <span class="text-gradient">Time Capsule</span>';
    document.querySelector('#submitCapsuleBtn span').textContent = 'Save Changes';

    if (!unlocked) {
      // Keep sealed content inaccessible until unlock date!
      lockedEditNotice.style.display = 'block';
      letterFieldGroup.style.display = 'none';
      photoFieldGroup.style.display = 'none';
      document.getElementById('capsuleFormSubheading').textContent = 'Update capsule details or reschedule its unlock date.';
    } else {
      capLetterEl.value = cap.letter;
      pendingCapsulePhotos = [...(cap.photos || [])];
      renderPendingPhotos();
      updateLetterStats();
      document.getElementById('unlockDateGroup').style.display = 'none';
      document.getElementById('capsuleFormSubheading').textContent = 'Update your unlocked capsule title, letter, or photographs.';
    }

    switchView('create');
  }

  document.getElementById('cancelCapsuleFormBtn').addEventListener('click', () => {
    resetCapsuleForm();
    switchView('capsules');
  });

  capsuleForm.addEventListener('submit', (e) => {
    e.preventDefault();
    clearCapsuleErrors();

    const editId = editCapsuleIdEl.value;
    const title = capTitleEl.value.trim();
    const category = capCatEl.value;
    const mood = capMoodEl.value;
    const dateVal = capDateEl.value;
    const timeVal = capTimeEl.value;
    const letter = capLetterEl.value.trim();

    let valid = true;
    if (!title) {
      document.getElementById('errCapsuleTitle').textContent = 'Please enter a capsule title.';
      valid = false;
    }

    const existing = editId ? vault.capsules.find((c) => c.id === editId) : null;
    const editingUnlocked = existing && isUnlocked(existing);
    const editingLocked = existing && !isUnlocked(existing);

    let unlockDateObj = null;
    if (!editingUnlocked) {
      if (!dateVal || !timeVal) {
        document.getElementById('errCapsuleDate').textContent = 'Please choose an unlock date and time.';
        valid = false;
      } else {
        unlockDateObj = new Date(`${dateVal}T${timeVal}`);
        if (Number.isNaN(unlockDateObj.getTime()) || unlockDateObj.getTime() <= Date.now()) {
          document.getElementById('errCapsuleDate').textContent = 'Unlock date & time must be in the future.';
          valid = false;
        }
      }
    }

    if (!editingLocked && letter.length < 10) {
      document.getElementById('errCapsuleLetter').textContent = 'Please write at least 10 characters in your personal message.';
      valid = false;
    }

    if (!valid) {
      toast('Please fix the highlighted fields.', 'error');
      return;
    }

    if (existing) {
      existing.title = title;
      existing.category = category;
      existing.mood = mood;
      if (editingLocked && unlockDateObj) {
        existing.unlockAt = unlockDateObj.toISOString();
      }
      if (editingUnlocked) {
        existing.letter = letter;
        existing.photos = [...pendingCapsulePhotos];
      }
      if (!persist()) return;
      toast('Time capsule updated!', 'success');
    } else {
      const newCap = {
        id: Store.uid('cap'),
        title,
        category,
        mood,
        letter,
        unlockAt: unlockDateObj.toISOString(),
        createdAt: new Date().toISOString(),
        isOpened: false,
        photos: [...pendingCapsulePhotos],
      };
      vault.capsules.unshift(newCap);
      if (!persist()) return;
      toast(`Capsule "${title}" sealed until ${formatDateTime(newCap.unlockAt)}!`, 'success');
    }

    resetCapsuleForm();
    switchView('capsules');
  });

  // ==================== MY CAPSULES (SEPARATE SECTIONS + COUNTDOWNS) ====================
  function renderCapsuleCardHTML(cap) {
    const unlocked = isUnlocked(cap);
    const upcoming = isUpcoming(cap);
    const readyUnopened = unlocked && !cap.isOpened;

    return `
      <article class="glass-card hover-lift capsule-card ${unlocked ? 'is-unlocked' : 'is-locked'} ${readyUnopened ? 'is-ready-unopened' : ''}" data-capsule-id="${esc(cap.id)}">
        <div>
          <div class="capsule-card-head">
            <div style="display:flex; gap:.45rem; flex-wrap:wrap;">
              <span class="badge ${getCategoryBadgeClass(cap.category)}">${esc(cap.category)}</span>
              <span class="badge badge-violet">${esc(cap.mood)}</span>
            </div>
            <span class="badge ${unlocked ? 'badge-emerald' : upcoming ? 'badge-cyan' : 'badge-amber'}">
              ${unlocked ? (readyUnopened ? 'Ready to Open' : 'Unlocked') : upcoming ? 'Upcoming' : 'Locked'}
            </span>
          </div>
          <h3 class="capsule-title">${esc(cap.title)}</h3>
          <p class="text-muted" style="font-size:.83rem;">
            Created ${esc(formatDateShort(cap.createdAt))} &bull; ${(cap.photos || []).length} photo(s)
          </p>
        </div>

        ${
          !unlocked
            ? `<div>
                <div class="sealed-vault-notice" style="margin-bottom:.75rem;">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" stroke-width="2" style="flex-shrink:0;"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                  <span>Sealed until <strong>${esc(formatDateTime(cap.unlockAt))}</strong></span>
                </div>
                <div class="countdown-grid" data-countdown="${esc(cap.unlockAt)}">
                  <div class="cd-box"><span class="cd-num" data-days>00</span><span class="cd-unit">Days</span></div>
                  <div class="cd-box"><span class="cd-num" data-hours>00</span><span class="cd-unit">Hours</span></div>
                  <div class="cd-box"><span class="cd-num" data-minutes>00</span><span class="cd-unit">Mins</span></div>
                  <div class="cd-box"><span class="cd-num" data-seconds>00</span><span class="cd-unit">Secs</span></div>
                </div>
              </div>`
            : `<div class="sealed-vault-notice" style="border-style:solid; border-color:rgba(16,185,129,0.38); background:rgba(16,185,129,0.09);">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" style="flex-shrink:0;"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>
                <span>Unlocked on <strong>${esc(formatDateTime(cap.unlockAt))}</strong></span>
              </div>`
        }

        <div class="capsule-card-footer">
          ${
            unlocked
              ? `<button type="button" class="btn btn-primary btn-sm" data-open-capsule="${esc(cap.id)}">
                  ${readyUnopened ? 'Unseal & Open Capsule' : 'Read Capsule'}
                </button>`
              : `<button type="button" class="btn btn-glass btn-sm" disabled>Sealed Until Unlock</button>`
          }
          <div style="display:flex; gap:.4rem;">
            <button type="button" class="btn btn-glass btn-sm" data-edit-capsule="${esc(cap.id)}">Edit</button>
            <button type="button" class="btn btn-danger btn-sm" data-delete-capsule="${esc(cap.id)}">Delete</button>
          </div>
        </div>
      </article>
    `;
  }

  function renderCapsulesView() {
    const query = (document.getElementById('capsuleSearchInput').value || '').trim().toLowerCase();
    const cat = document.getElementById('capsuleCatFilter').value;

    const filtered = vault.capsules.filter((c) => {
      const catOk = cat === 'all' || c.category === cat;
      const searchOk = !query || c.title.toLowerCase().includes(query);
      return catOk && searchOk;
    });

    const upcomingCaps = filtered
      .filter((c) => isUpcoming(c))
      .sort((a, b) => new Date(a.unlockAt) - new Date(b.unlockAt));

    const lockedCaps = filtered
      .filter((c) => !isUnlocked(c))
      .sort((a, b) => new Date(a.unlockAt) - new Date(b.unlockAt));

    const unlockedCaps = filtered
      .filter((c) => isUnlocked(c))
      .sort((a, b) => new Date(b.unlockAt) - new Date(a.unlockAt));

    const sections = [];
    if (capsuleSectionFilter === 'all' || capsuleSectionFilter === 'upcoming') {
      sections.push({
        key: 'upcoming',
        title: 'Upcoming Capsules (Next 30 Days)',
        badgeCls: 'badge-cyan',
        items: upcomingCaps,
        empty: 'No capsules scheduled to unlock in the next 30 days.',
      });
    }
    if (capsuleSectionFilter === 'all' || capsuleSectionFilter === 'locked') {
      sections.push({
        key: 'locked',
        title: 'Locked Capsules',
        badgeCls: 'badge-amber',
        items: lockedCaps,
        empty: 'No locked capsules right now.',
      });
    }
    if (capsuleSectionFilter === 'all' || capsuleSectionFilter === 'unlocked') {
      sections.push({
        key: 'unlocked',
        title: 'Unlocked Capsules',
        badgeCls: 'badge-emerald',
        items: unlockedCaps,
        empty: 'No unlocked capsules yet.',
      });
    }

    const container = document.getElementById('capsulesSectionsContainer');
    if (vault.capsules.length === 0) {
      container.innerHTML = `
        <div class="glass-card empty-state">
          <h2 style="font-family:var(--font-display); margin-bottom:.5rem;">Your Time Capsule Vault Is Empty</h2>
          <p class="text-muted" style="margin-bottom:1.25rem;">Create your first capsule to start a live countdown.</p>
          <button type="button" class="btn btn-primary" data-nav-view="create">Create Your First Time Capsule</button>
        </div>
      `;
      return;
    }

    container.innerHTML = sections
      .map(
        (sec) => `
      <div class="capsule-section-block">
        <div class="capsule-section-title">
          <h2>${esc(sec.title)} <span class="badge ${sec.badgeCls}">${sec.items.length}</span></h2>
        </div>
        ${
          sec.items.length === 0
            ? `<div class="glass-card empty-state" style="padding:1.6rem;"><p class="text-muted">${esc(sec.empty)}</p></div>`
            : `<div class="capsules-grid">${sec.items.map(renderCapsuleCardHTML).join('')}</div>`
        }
      </div>`
      )
      .join('');
  }

  document.querySelectorAll('[data-cap-section]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-cap-section]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      capsuleSectionFilter = btn.dataset.capSection;
      renderCapsulesView();
      tickCountdowns();
    });
  });
  document.getElementById('capsuleSearchInput').addEventListener('input', () => {
    renderCapsulesView();
    tickCountdowns();
  });
  document.getElementById('capsuleCatFilter').addEventListener('change', () => {
    renderCapsulesView();
    tickCountdowns();
  });

  // ==================== MEMORY GALLERY ====================
  const memoryFormPanel = document.getElementById('memoryFormPanel');
  const memoryForm = document.getElementById('memoryForm');
  document.getElementById('toggleMemoryFormBtn').addEventListener('click', () => {
    memoryFormPanel.style.display = memoryFormPanel.style.display === 'none' ? 'block' : 'none';
  });
  document.getElementById('closeMemoryFormBtn').addEventListener('click', () => {
    memoryFormPanel.style.display = 'none';
  });

  memoryForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('memTitle').value.trim();
    const album = document.getElementById('memAlbum').value;
    const date = document.getElementById('memDate').value;
    const caption = document.getElementById('memCaption').value.trim();
    const file = document.getElementById('memFile').files[0];

    if (!title) {
      toast('Please enter a memory title.', 'error');
      return;
    }
    if (!file) {
      toast('Please choose a photograph to upload.', 'error');
      return;
    }

    try {
      const dataUrl = await Store.optimizeImageFile(file);
      vault.memories.unshift({
        id: Store.uid('mem'),
        title,
        caption,
        album,
        date: date || new Date().toISOString().slice(0, 10),
        dataUrl,
        isFavorite: false,
        createdAt: new Date().toISOString(),
      });
      if (!persist()) return;
      memoryForm.reset();
      memoryFormPanel.style.display = 'none';
      toast('Memory saved to your gallery!', 'success');
      renderGallery();
    } catch (err) {
      toast(err.message || 'Could not process image.', 'error');
    }
  });

  function renderGallery() {
    const query = (document.getElementById('gallerySearchInput').value || '').trim().toLowerCase();
    const albumFilter = document.getElementById('galleryAlbumSelect').value;

    // Combine standalone memories + capsule photos
    const items = [];
    vault.memories.forEach((m) => {
      items.push({
        id: m.id,
        source: 'standalone',
        title: m.title,
        caption: m.caption || '',
        album: m.album || 'General Memories',
        date: m.date || m.createdAt,
        dataUrl: m.dataUrl,
        isFavorite: !!m.isFavorite,
        locked: false,
      });
    });

    vault.capsules.forEach((cap) => {
      const open = isUnlocked(cap);
      (cap.photos || []).forEach((ph) => {
        items.push({
          id: ph.id,
          capsuleId: cap.id,
          source: 'capsule',
          title: ph.title || cap.title,
          caption: `From capsule: ${cap.title}`,
          album: 'Milestones',
          date: cap.unlockAt,
          dataUrl: open ? ph.dataUrl : '',
          isFavorite: false,
          locked: !open,
        });
      });
    });

    const filtered = items.filter((item) => {
      if (galleryFilter === 'favorites' && !item.isFavorite) return false;
      if (galleryFilter === 'capsule' && item.source !== 'capsule') return false;
      if (albumFilter !== 'all' && item.album !== albumFilter) return false;
      if (query && !`${item.title} ${item.caption}`.toLowerCase().includes(query)) return false;
      return true;
    });

    const grid = document.getElementById('galleryGrid');
    if (filtered.length === 0) {
      grid.innerHTML = `<div class="glass-card empty-state" style="grid-column:1/-1;"><p class="text-muted">No matching photographs in your Memory Gallery yet.</p></div>`;
      return;
    }

    grid.innerHTML = filtered
      .map(
        (item) => `
      <article class="glass-card hover-lift memory-card">
        <div class="memory-media" ${!item.locked ? `data-lightbox-src="${esc(item.dataUrl)}" data-lightbox-title="${esc(item.title)}" data-lightbox-caption="${esc(item.caption)}"` : ''}>
          ${
            item.locked
              ? `<div class="memory-locked-overlay">
                  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                  <strong style="font-family:var(--font-display);">Sealed Capsule Photo</strong>
                  <small class="text-muted">Unlocks ${esc(formatDateShort(item.date))}</small>
                </div>`
              : `<img src="${esc(item.dataUrl)}" alt="${esc(item.title)}" loading="lazy">`
          }
        </div>
        <div class="memory-body">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:.5rem;">
            <span class="badge badge-indigo">${esc(item.album)}</span>
            ${item.source === 'capsule' ? `<span class="badge ${item.locked ? 'badge-amber' : 'badge-emerald'}">${item.locked ? 'Capsule Sealed' : 'Capsule Photo'}</span>` : ''}
          </div>
          <strong style="font-family:var(--font-display); font-size:1.02rem;">${esc(item.title)}</strong>
          ${item.caption ? `<p class="text-muted" style="font-size:.84rem;">${esc(item.caption)}</p>` : ''}
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto; padding-top:.5rem;">
            <small class="text-muted">${esc(formatDateShort(item.date))}</small>
            ${
              item.source === 'standalone'
                ? `<div style="display:flex; gap:.4rem;">
                    <button type="button" class="btn btn-glass btn-sm" data-fav-memory="${esc(item.id)}">${item.isFavorite ? '★ Saved' : '☆ Favorite'}</button>
                    <button type="button" class="btn btn-danger btn-sm" data-delete-memory="${esc(item.id)}">Delete</button>
                  </div>`
                : ''
            }
          </div>
        </div>
      </article>`
      )
      .join('');
  }

  document.querySelectorAll('[data-gal-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-gal-filter]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      galleryFilter = btn.dataset.galFilter;
      renderGallery();
    });
  });
  document.getElementById('gallerySearchInput').addEventListener('input', renderGallery);
  document.getElementById('galleryAlbumSelect').addEventListener('change', renderGallery);

  // ==================== FUTURE GOALS TRACKER ====================
  const goalFormPanel = document.getElementById('goalFormPanel');
  const goalForm = document.getElementById('goalForm');
  const editGoalIdEl = document.getElementById('editGoalId');
  const goalProgressInput = document.getElementById('goalProgressInput');
  const goalProgressVal = document.getElementById('goalProgressVal');

  goalProgressInput.addEventListener('input', () => {
    goalProgressVal.textContent = `${goalProgressInput.value}%`;
  });

  document.getElementById('toggleGoalFormBtn').addEventListener('click', () => {
    if (goalFormPanel.style.display === 'none') {
      editGoalIdEl.value = '';
      goalForm.reset();
      goalProgressVal.textContent = '0%';
      document.getElementById('goalFormHeading').textContent = 'Define a Future Goal';
      goalFormPanel.style.display = 'block';
    } else {
      goalFormPanel.style.display = 'none';
    }
  });
  document.getElementById('closeGoalFormBtn').addEventListener('click', () => {
    goalFormPanel.style.display = 'none';
  });

  goalForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = document.getElementById('goalTitle').value.trim();
    const category = document.getElementById('goalCategory').value;
    const targetDate = document.getElementById('goalTargetDate').value;
    const description = document.getElementById('goalDesc').value.trim();
    const progress = Number(goalProgressInput.value);

    if (!title) {
      toast('Please enter a goal title.', 'error');
      return;
    }

    const status = progress >= 100 ? 'achieved' : 'active';
    const editId = editGoalIdEl.value;

    if (editId) {
      const g = vault.goals.find((item) => item.id === editId);
      if (g) {
        g.title = title;
        g.category = category;
        g.targetDate = targetDate;
        g.description = description;
        g.progress = progress;
        g.status = status;
      }
      toast('Goal updated!', 'success');
    } else {
      vault.goals.unshift({
        id: Store.uid('goal'),
        title,
        category,
        targetDate,
        description,
        progress,
        status,
        createdAt: new Date().toISOString(),
      });
      toast('Future goal added!', 'success');
    }

    if (!persist()) return;
    goalForm.reset();
    goalFormPanel.style.display = 'none';
    renderAll();
  });

  function renderGoals() {
    const filtered = vault.goals.filter((g) => goalFilter === 'all' || g.status === goalFilter);
    const grid = document.getElementById('goalsGrid');
    if (filtered.length === 0) {
      grid.innerHTML = `<div class="glass-card empty-state" style="grid-column:1/-1;"><p class="text-muted">No goals in this view yet. Click "Add Future Goal" to get started.</p></div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((g) => {
        const done = g.status === 'achieved';
        return `
        <article class="glass-card hover-lift goal-card ${done ? 'achieved' : ''}" data-goal-id="${esc(g.id)}">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:.5rem; flex-wrap:wrap;">
            <span class="badge ${getCategoryBadgeClass(g.category)}">${esc(g.category)}</span>
            <span class="badge ${done ? 'badge-emerald' : 'badge-cyan'}">${done ? 'Achieved' : 'In Progress'}</span>
          </div>
          <div>
            <h3 style="font-family:var(--font-display); font-size:1.15rem; margin-bottom:.35rem;">${esc(g.title)}</h3>
            ${g.description ? `<p class="text-muted" style="font-size:.89rem;">${esc(g.description)}</p>` : ''}
          </div>
          <div>
            <div style="display:flex; justify-content:space-between; font-size:.84rem; margin-bottom:.4rem;">
              <span class="text-muted">${g.targetDate ? `Target: ${esc(formatDateShort(g.targetDate))}` : 'Open Timeline'}</span>
              <strong data-goal-pct>${Number(g.progress)}%</strong>
            </div>
            <div class="progress-track" style="margin-bottom:.65rem;">
              <div class="progress-fill" data-goal-fill style="width:${Number(g.progress)}%;"></div>
            </div>
            <input type="range" class="range-slider" min="0" max="100" value="${Number(g.progress)}" data-goal-slider="${esc(g.id)}">
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:.5rem; flex-wrap:wrap; padding-top:.6rem; border-top:1px solid rgba(148,163,184,0.12);">
            <button type="button" class="btn btn-glass btn-sm" data-toggle-goal="${esc(g.id)}">${done ? 'Reopen' : 'Mark Achieved'}</button>
            <div style="display:flex; gap:.4rem;">
              <button type="button" class="btn btn-glass btn-sm" data-edit-goal="${esc(g.id)}">Edit</button>
              <button type="button" class="btn btn-danger btn-sm" data-delete-goal="${esc(g.id)}">Delete</button>
            </div>
          </div>
        </article>`;
      })
      .join('');
  }

  document.querySelectorAll('[data-goal-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-goal-filter]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      goalFilter = btn.dataset.goalFilter;
      renderGoals();
    });
  });

  // ==================== PROFILE & BACKUP SETTINGS ====================
  const profileForm = document.getElementById('profileForm');
  const profileNameEl = document.getElementById('profileName');
  const profileBioEl = document.getElementById('profileBio');
  const profileAvatarInput = document.getElementById('profileAvatarInput');

  function renderProfile() {
    const p = vault.profile || { name: 'Time Traveler', bio: '', avatar: '' };
    profileNameEl.value = p.name || 'Time Traveler';
    profileBioEl.value = p.bio || '';

    const initial = esc((p.name || 'F').charAt(0).toUpperCase());
    const avatarMarkup = p.avatar ? `<img src="${esc(p.avatar)}" alt="Avatar">` : initial;
    document.getElementById('sidebarAvatar').innerHTML = avatarMarkup;
    document.getElementById('profileAvatarPreview').innerHTML = avatarMarkup;
    document.getElementById('sidebarUserName').textContent = p.name || 'Time Traveler';
    document.getElementById('dashGreetingName').textContent = p.name || 'Time Traveler';

    const kb = Store.getStorageUsageKB();
    document.getElementById('storageUsageText').textContent =
      `Current LocalStorage usage: ~${kb} KB (${vault.capsules.length} capsules, ${vault.memories.length} gallery photos, ${vault.goals.length} goals).`;
  }

  profileAvatarInput.addEventListener('change', async () => {
    const file = profileAvatarInput.files[0];
    if (!file) return;
    try {
      const dataUrl = await Store.optimizeImageFile(file, 320, 0.82);
      vault.profile.avatar = dataUrl;
      if (persist()) {
        toast('Profile avatar updated!', 'success');
        renderProfile();
      }
    } catch (err) {
      toast(err.message || 'Invalid avatar image.', 'error');
    }
    profileAvatarInput.value = '';
  });

  profileForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = profileNameEl.value.trim();
    if (!name) {
      toast('Display name is required.', 'error');
      return;
    }
    vault.profile.name = name;
    vault.profile.bio = profileBioEl.value.trim();
    if (persist()) {
      toast('Profile saved locally!', 'success');
      renderProfile();
    }
  });

  document.getElementById('exportVaultBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(vault, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `futureme-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Vault backup exported!', 'success');
  });

  document.getElementById('importVaultInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (!parsed || !Array.isArray(parsed.capsules)) {
          throw new Error('Invalid FutureMe backup file.');
        }
        vault = {
          profile: parsed.profile || { name: 'Time Traveler', bio: '', avatar: '' },
          capsules: parsed.capsules,
          memories: Array.isArray(parsed.memories) ? parsed.memories : [],
          goals: Array.isArray(parsed.goals) ? parsed.goals : [],
        };
        if (persist()) {
          toast('Vault backup imported successfully!', 'success');
          renderAll();
        }
      } catch (err) {
        toast(err.message || 'Could not import JSON file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  document.getElementById('loadSampleDataBtn').addEventListener('click', () => {
    askConfirm(
      {
        title: 'Restore Sample Capsules?',
        message: 'This will replace current vault items with the starter sample capsules, memories, and goals.',
        confirmLabel: 'Restore Samples',
      },
      () => {
        vault = Store.restoreSamples();
        knownUnlockedIds.clear();
        vault.capsules.filter((c) => isUnlocked(c)).forEach((c) => knownUnlockedIds.add(c.id));
        toast('Starter sample capsules restored!', 'success');
        renderAll();
      }
    );
  });

  document.getElementById('clearAllDataBtn').addEventListener('click', () => {
    askConfirm(
      {
        title: 'Clear All Saved Data?',
        message: 'Every time capsule, photograph, memory, and goal saved in this browser will be permanently deleted.',
        confirmLabel: 'Clear Everything',
      },
      () => {
        vault = Store.resetToEmpty();
        knownUnlockedIds.clear();
        toast('All local vault data cleared.', 'success');
        renderAll();
      }
    );
  });

  // ==================== DELEGATED CARD ACTIONS ====================
  document.addEventListener('click', (e) => {
    const openBtn = e.target.closest('[data-open-capsule]');
    if (openBtn) {
      openCapsuleWithAnimation(openBtn.dataset.openCapsule);
      return;
    }

    const editCapBtn = e.target.closest('[data-edit-capsule]');
    if (editCapBtn) {
      startEditCapsule(editCapBtn.dataset.editCapsule);
      return;
    }

    const delCapBtn = e.target.closest('[data-delete-capsule]');
    if (delCapBtn) {
      const id = delCapBtn.dataset.deleteCapsule;
      const cap = vault.capsules.find((c) => c.id === id);
      askConfirm(
        {
          title: 'Delete Time Capsule?',
          message: `Permanently delete "${cap ? cap.title : 'this capsule'}" and its attached photos? This cannot be undone.`,
          confirmLabel: 'Delete Capsule',
        },
        () => {
          vault.capsules = vault.capsules.filter((c) => c.id !== id);
          if (persist()) {
            toast('Time capsule deleted.', 'success');
            renderAll();
          }
        }
      );
      return;
    }

    const lbMedia = e.target.closest('[data-lightbox-src]');
    if (lbMedia) {
      openLightbox(lbMedia.dataset.lightboxSrc, lbMedia.dataset.lightboxTitle, lbMedia.dataset.lightboxCaption);
      return;
    }

    const favMemBtn = e.target.closest('[data-fav-memory]');
    if (favMemBtn) {
      const mem = vault.memories.find((m) => m.id === favMemBtn.dataset.favMemory);
      if (mem) {
        mem.isFavorite = !mem.isFavorite;
        persist(false);
        renderGallery();
      }
      return;
    }

    const delMemBtn = e.target.closest('[data-delete-memory]');
    if (delMemBtn) {
      const id = delMemBtn.dataset.deleteMemory;
      askConfirm(
        {
          title: 'Delete Memory Photo?',
          message: 'Remove this photograph from your Memory Gallery?',
          confirmLabel: 'Delete Photo',
        },
        () => {
          vault.memories = vault.memories.filter((m) => m.id !== id);
          if (persist()) {
            toast('Memory removed.', 'success');
            renderAll();
          }
        }
      );
      return;
    }

    const toggleGoalBtn = e.target.closest('[data-toggle-goal]');
    if (toggleGoalBtn) {
      const g = vault.goals.find((item) => item.id === toggleGoalBtn.dataset.toggleGoal);
      if (g) {
        if (g.status === 'achieved') {
          g.status = 'active';
          g.progress = Math.min(90, Number(g.progress) || 50);
        } else {
          g.status = 'achieved';
          g.progress = 100;
          toast('Goal achieved! Milestone unlocked!', 'success');
        }
        persist();
        renderAll();
      }
      return;
    }

    const editGoalBtn = e.target.closest('[data-edit-goal]');
    if (editGoalBtn) {
      const g = vault.goals.find((item) => item.id === editGoalBtn.dataset.editGoal);
      if (g) {
        editGoalIdEl.value = g.id;
        document.getElementById('goalTitle').value = g.title;
        document.getElementById('goalCategory').value = g.category;
        document.getElementById('goalTargetDate').value = g.targetDate || '';
        document.getElementById('goalDesc').value = g.description || '';
        goalProgressInput.value = g.progress;
        goalProgressVal.textContent = `${g.progress}%`;
        document.getElementById('goalFormHeading').textContent = 'Edit Future Goal';
        goalFormPanel.style.display = 'block';
        goalFormPanel.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }

    const delGoalBtn = e.target.closest('[data-delete-goal]');
    if (delGoalBtn) {
      const id = delGoalBtn.dataset.deleteGoal;
      askConfirm(
        {
          title: 'Delete Future Goal?',
          message: 'Remove this goal from your Future Goals tracker?',
          confirmLabel: 'Delete Goal',
        },
        () => {
          vault.goals = vault.goals.filter((g) => g.id !== id);
          if (persist()) {
            toast('Goal deleted.', 'success');
            renderAll();
          }
        }
      );
    }
  });

  // Goal slider live & save
  document.addEventListener('input', (e) => {
    const slider = e.target.closest('[data-goal-slider]');
    if (!slider) return;
    const card = slider.closest('[data-goal-id]');
    if (!card) return;
    card.querySelector('[data-goal-pct]').textContent = `${slider.value}%`;
    card.querySelector('[data-goal-fill]').style.width = `${slider.value}%`;
  });

  document.addEventListener('change', (e) => {
    const slider = e.target.closest('[data-goal-slider]');
    if (!slider) return;
    const g = vault.goals.find((item) => item.id === slider.dataset.goalSlider);
    if (!g) return;
    g.progress = Number(slider.value);
    g.status = g.progress >= 100 ? 'achieved' : 'active';
    persist();
    if (g.status === 'achieved') toast('Congratulations! Goal marked as Achieved!', 'success');
    renderAll();
  });

  // ==================== LIVE COUNTDOWN & AUTO-UNLOCK LOOP ====================
  function tickCountdowns() {
    const now = Date.now();

    // Hero demo countdown
    if (heroDemoCd) {
      const diff = Math.max(0, heroDemoTarget - now);
      const d = String(Math.floor(diff / 86400000)).padStart(4, '0');
      const h = pad(Math.floor((diff % 86400000) / 3600000));
      const m = pad(Math.floor((diff % 3600000) / 60000));
      const s = pad(Math.floor((diff % 60000) / 1000));
      heroDemoCd.textContent = `${d}d : ${h}h : ${m}m : ${s}s`;
    }

    // Detect any capsules that just reached unlock time
    let newlyUnlockedTitle = null;
    vault.capsules.forEach((cap) => {
      if (isUnlocked(cap) && !knownUnlockedIds.has(cap.id)) {
        knownUnlockedIds.add(cap.id);
        newlyUnlockedTitle = cap.title;
      }
    });

    if (newlyUnlockedTitle) {
      toast(`Time capsule "${newlyUnlockedTitle}" just unlocked automatically!`, 'success');
      renderAll();
      return;
    }

    // Update visible full countdown boxes
    document.querySelectorAll('[data-countdown]').forEach((el) => {
      const diff = Math.max(0, new Date(el.dataset.countdown).getTime() - now);
      const days = Math.floor(diff / 86400000);
      const hours = Math.floor((diff % 86400000) / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      el.querySelector('[data-days]').textContent = pad(days);
      el.querySelector('[data-hours]').textContent = pad(hours);
      el.querySelector('[data-minutes]').textContent = pad(mins);
      el.querySelector('[data-seconds]').textContent = pad(secs);
    });

    // Update compact countdown badges
    document.querySelectorAll('[data-compact-countdown]').forEach((el) => {
      const diff = Math.max(0, new Date(el.dataset.compactCountdown).getTime() - now);
      if (diff <= 0) {
        el.textContent = 'Unlocked!';
        return;
      }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      el.textContent = d > 0 ? `${d}d ${pad(h)}h ${pad(m)}m` : `${pad(h)}:${pad(m)}:${pad(s)}`;
    });
  }

  function renderAll() {
    renderLandingMeta();
    renderProfile();
    renderDashboard();
    renderCapsulesView();
    renderGallery();
    renderGoals();
    tickCountdowns();
  }

  // Boot
  handleHash();
  renderAll();
  setInterval(tickCountdowns, 1000);
});
