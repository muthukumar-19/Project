/**
 * FutureMe – Digital Time Capsule
 * Browser LocalStorage Vault Engine, Image Optimizer & Backup Manager
 */

window.FutureMeStorage = (() => {
  const STORAGE_KEY = 'futureme_vault_v1';

  // Lightweight inline SVG artwork as data URIs for starter sample memories
  function svgDataUrl(svgString) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString.trim());
  }

  const SAMPLE_AURORA = svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520">
      <defs>
        <linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#050816"/><stop offset="50%" stop-color="#131942"/><stop offset="100%" stop-color="#2a1458"/></linearGradient>
        <linearGradient id="a" x1="0" y1="0" x2="1" y2="0.4"><stop offset="0%" stop-color="#06b6d4" stop-opacity="0"/><stop offset="40%" stop-color="#22d3ee" stop-opacity="0.72"/><stop offset="70%" stop-color="#a855f7" stop-opacity="0.65"/><stop offset="100%" stop-color="#4f46e5" stop-opacity="0"/></linearGradient>
      </defs>
      <rect width="800" height="520" fill="url(#s)"/>
      <circle cx="150" cy="95" r="2.2" fill="#fff"/><circle cx="340" cy="70" r="1.6" fill="#a5f3fc"/><circle cx="620" cy="105" r="2" fill="#e9d5ff"/>
      <path d="M0,250 Q180,120 380,210 T800,150 L800,320 Q560,260 360,310 T0,340 Z" fill="url(#a)"/>
      <path d="M0,420 L160,335 L310,390 L470,305 L640,385 L800,340 L800,520 L0,520 Z" fill="#070b1e"/>
    </svg>
  `);

  const SAMPLE_ORBIT = svgDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520">
      <defs>
        <radialGradient id="c" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.9"/><stop offset="45%" stop-color="#6366f1" stop-opacity="0.45"/><stop offset="100%" stop-color="#050816" stop-opacity="0"/></radialGradient>
        <linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#060919"/><stop offset="100%" stop-color="#171038"/></linearGradient>
      </defs>
      <rect width="800" height="520" fill="url(#b)"/>
      <circle cx="400" cy="260" r="230" fill="url(#c)"/>
      <ellipse cx="400" cy="260" rx="250" ry="86" fill="none" stroke="#67e8f9" stroke-width="2.5" opacity="0.6" transform="rotate(-18 400 260)"/>
      <ellipse cx="400" cy="260" rx="210" ry="70" fill="none" stroke="#a855f7" stroke-width="2.5" opacity="0.6" transform="rotate(24 400 260)"/>
      <circle cx="400" cy="260" r="52" fill="#0f172a" stroke="#38bdf8" stroke-width="3"/>
      <path d="M400 228 L409 251 L432 260 L409 269 L400 292 L391 269 L368 260 L391 251 Z" fill="#38bdf8"/>
    </svg>
  `);

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function createStarterData() {
    const now = Date.now();
    return {
      profile: {
        name: 'Time Traveler',
        bio: 'Preserving letters, snapshots, and dreams for my future self.',
        avatar: '',
      },
      capsules: [
        {
          id: uid('cap'),
          title: 'Welcome Note: The Day I Opened My Vault',
          category: 'Personal Reflection',
          mood: 'Hopeful',
          letter:
            'Dear Future Me,\n\nI started this digital time capsule today to capture the small details that feel ordinary right now—my current hopes, favorite songs, and the quiet confidence that everything I am building will matter.\n\nTake a moment to appreciate how far you have come.',
          unlockAt: new Date(now - 3600 * 1000).toISOString(),
          createdAt: new Date(now - 7 * 86400000).toISOString(),
          isOpened: false,
          photos: [
            { id: uid('ph'), title: 'Midnight Aurora Horizon', dataUrl: SAMPLE_AURORA },
          ],
        },
        {
          id: uid('cap'),
          title: 'Live Countdown Demo: Unlocks in 45 Seconds',
          category: 'Gratitude & Joy',
          mood: 'Joyful',
          letter:
            'You just watched the countdown reach zero and unlock automatically!\n\nEvery capsule you create stays sealed until the exact future date and time you choose, then opens with this reveal experience.',
          unlockAt: new Date(now + 45 * 1000).toISOString(),
          createdAt: new Date(now).toISOString(),
          isOpened: false,
          photos: [
            { id: uid('ph'), title: 'Temporal Orbit Emblem', dataUrl: SAMPLE_ORBIT },
          ],
        },
        {
          id: uid('cap'),
          title: 'One Year From Today: Promises & Growth',
          category: 'Milestone & Birthday',
          mood: 'Ambitious',
          letter:
            'Dear One-Year-Older Me,\n\nI hope this year brought bold adventures, deep friendships, and steady progress on the goals we set. Remember why we started.',
          unlockAt: new Date(now + 365 * 86400000).toISOString(),
          createdAt: new Date(now - 2 * 86400000).toISOString(),
          isOpened: false,
          photos: [],
        },
      ],
      memories: [
        {
          id: uid('mem'),
          title: 'Starlight Over the Ridge',
          caption: 'A quiet evening under clear violet skies.',
          album: 'Travel & Places',
          date: new Date(now - 5 * 86400000).toISOString().slice(0, 10),
          dataUrl: SAMPLE_AURORA,
          isFavorite: true,
          createdAt: new Date(now - 5 * 86400000).toISOString(),
        },
      ],
      goals: [
        {
          id: uid('goal'),
          title: 'Complete a Meaningful Creative Project',
          description: 'Ship something I am genuinely proud of and share it with others.',
          category: 'Creative & Hobbies',
          targetDate: new Date(now + 90 * 86400000).toISOString().slice(0, 10),
          progress: 60,
          status: 'active',
          createdAt: new Date(now - 10 * 86400000).toISOString(),
        },
        {
          id: uid('goal'),
          title: 'Build a Consistent Weekly Reflection Habit',
          description: 'Write down one gratitude note and one lesson learned every Sunday.',
          category: 'Personal Growth',
          targetDate: new Date(now - 2 * 86400000).toISOString().slice(0, 10),
          progress: 100,
          status: 'achieved',
          createdAt: new Date(now - 30 * 86400000).toISOString(),
        },
      ],
    };
  }

  function loadVault() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) {
        const starter = createStarterData();
        saveVault(starter);
        return starter;
      }
      const parsed = JSON.parse(raw);
      return {
        profile: parsed.profile || { name: 'Time Traveler', bio: '', avatar: '' },
        capsules: Array.isArray(parsed.capsules) ? parsed.capsules : [],
        memories: Array.isArray(parsed.memories) ? parsed.memories : [],
        goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      };
    } catch (err) {
      console.error('Failed to read LocalStorage vault:', err);
      return createStarterData();
    }
  }

  function saveVault(vault) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(vault));
      return { ok: true };
    } catch (err) {
      if (err && (err.name === 'QuotaExceededError' || err.code === 22)) {
        return {
          ok: false,
          error: 'Browser LocalStorage quota reached. Try using fewer or smaller images, or export & remove older memories.',
        };
      }
      return { ok: false, error: 'Could not save to LocalStorage.' };
    }
  }

  function resetToEmpty() {
    const empty = {
      profile: { name: 'Time Traveler', bio: '', avatar: '' },
      capsules: [],
      memories: [],
      goals: [],
    };
    saveVault(empty);
    return empty;
  }

  function restoreSamples() {
    const starter = createStarterData();
    saveVault(starter);
    return starter;
  }

  function getStorageUsageKB() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || '';
      return Math.round((raw.length * 2) / 1024);
    } catch {
      return 0;
    }
  }

  /**
   * Compress & resize uploaded images cleanly via HTML5 Canvas so multiple photos fit inside LocalStorage.
   */
  function optimizeImageFile(file, maxDim = 960, quality = 0.78) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith('image/')) {
        reject(new Error('Please select a valid image file (JPG, PNG, WEBP, GIF).'));
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        reject(new Error('Image file must be smaller than 10 MB.'));
        return;
      }

      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.onload = (ev) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image data.'));
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const outType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          const dataUrl = canvas.toDataURL(outType, quality);
          resolve(dataUrl);
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  return {
    uid,
    loadVault,
    saveVault,
    resetToEmpty,
    restoreSamples,
    getStorageUsageKB,
    optimizeImageFile,
  };
})();
