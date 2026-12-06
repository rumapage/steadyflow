(function () {
  'use strict';

  const CFG = window.STEADYFLOW_CONFIG || {
    enableCloudSync: false,
    householdId: 'home_household',
    memberNames: { me: 'Mine', partner: 'Partner', together: 'Together' },
    authorizedEmails: [],
    firebase: {},
    googleClientId: '',
    dayStartHour: 6,
    dayEndHour: 22
  };

  const DAY_START_MIN = (CFG.dayStartHour ?? 6) * 60;
  const DAY_END_MIN = (CFG.dayEndHour ?? 22) * 60;
  const ZOOM_PX_PER_HOUR = { 60: 72, 30: 132, 10: 300 };

  const DEFAULT_ADHOC_PILLS = [
    { label: 'Rest / Recharge', duration: 30, color: 'lavender', owner: 'me' },
    { label: 'Garden / Outside', duration: 40, color: 'ochre', owner: 'me' },
    { label: 'Admin / Computer', duration: 30, color: 'sky', owner: 'me' },
    { label: 'Meal / Cuppa', duration: 30, color: 'sage', owner: 'me' },
    { label: 'Buffer / Reset', duration: 20, color: 'lavender', owner: 'me' },
    { label: 'Errand Run', duration: 60, color: 'sky', owner: 'me' },
    { label: 'Together Time', duration: 60, color: 'sage', owner: 'together' }
  ];

  // =========================================================================
  // UTILITIES
  // =========================================================================
  const $ = (id) => document.getElementById(id);

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function formatDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function todayKey() {
    return formatDateKey(new Date());
  }

  function shiftDateKey(key, deltaDays) {
    const d = parseDateKey(key);
    d.setDate(d.getDate() + deltaDays);
    return formatDateKey(d);
  }

  function friendlyDateLabel(key) {
    const t = todayKey();
    if (key === t) return 'Today';
    if (key === shiftDateKey(t, 1)) return 'Tomorrow';
    if (key === shiftDateKey(t, -1)) return 'Yesterday';
    const d = parseDateKey(key);
    return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function minsToTimeStr(mins) {
    const clamped = Math.max(0, Math.min(23 * 60 + 50, Math.round(mins)));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function minsToFriendly(mins) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const suffix = h >= 12 ? 'pm' : 'am';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return m === 0 ? `${h12}${suffix}` : `${h12}:${String(m).padStart(2, '0')}${suffix}`;
  }

  function timeStrToMins(str) {
    if (!str || !str.includes(':')) return 9 * 60;
    const [h, m] = str.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  }

  function snap10(mins) {
    return Math.round(mins / 10) * 10;
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
  }

  // =========================================================================
  // STARTER SEED DATA (Calm, practical defaults)
  // =========================================================================
  function createStarterData() {
    const today = todayKey();
    const yesterday = shiftDateKey(today, -1);

    const contextCards = {
      card_gp: {
        id: 'card_gp',
        title: 'Next GP Visit',
        icon: '🩺',
        items: [
          { id: 'c1', text: 'Discuss sleep & afternoon energy dip', done: false },
          { id: 'c2', text: 'Check repeat scripts before leaving', done: false },
          { id: 'c3', text: 'Bring blood pressure log', done: false }
        ]
      },
      card_chemist: {
        id: 'card_chemist',
        title: 'Chemist',
        icon: '💊',
        items: [
          { id: 'ch1', text: 'Fill repeat prescription', done: false },
          { id: 'ch2', text: 'Magnesium & electrolytes', done: false }
        ]
      },
      card_bunnings: {
        id: 'card_bunnings',
        title: 'Bunnings',
        icon: '🔧',
        items: [
          { id: 'b1', text: 'Stainless M6 bolts & washers', done: false },
          { id: 'b2', text: 'Bag of crusher dust / paver sand', done: false },
          { id: 'b3', text: 'Replacement utility knife blades', done: false }
        ]
      },
      card_amazon: {
        id: 'card_amazon',
        title: 'Amazon Order',
        icon: '📦',
        items: [
          { id: 'a1', text: 'Refill pens', done: false },
          { id: 'a2', text: 'Microfibre cloths for bench', done: false }
        ]
      }
    };

    const library = {
      lib_morning: {
        id: 'lib_morning',
        title: 'Morning Launch',
        defaultStart: 7 * 60 + 30,
        duration: 40,
        owner: 'me',
        color: 'sage',
        isFutureDefault: true,
        linkedCardIds: [],
        checklist: [
          { id: 'ml1', text: 'Water & morning meds', done: false },
          { id: 'ml2', text: 'Flat white & check today’s calendar rail', done: false },
          { id: 'ml3', text: 'Pick just 1 priority for the morning', done: false }
        ]
      },
      lib_doctor: {
        id: 'lib_doctor',
        title: 'Go to Doctor',
        defaultStart: 10 * 60,
        duration: 90,
        owner: 'together',
        color: 'clay',
        isFutureDefault: false,
        linkedCardIds: ['card_gp', 'card_chemist'],
        checklist: [
          { id: 'doc1', text: 'Drive to practice (30m)', done: false },
          { id: 'doc2', text: 'See doctor', done: false },
          { id: 'doc3', text: 'Pop into chemist on the way back', done: false }
        ]
      },
      lib_recharge: {
        id: 'lib_recharge',
        title: 'Quiet Recharge',
        defaultStart: 13 * 60 + 30,
        duration: 40,
        owner: 'me',
        color: 'lavender',
        isFutureDefault: false,
        linkedCardIds: [],
        checklist: [
          { id: 'rc1', text: 'Step away from tasks — no guilt', done: false },
          { id: 'rc2', text: 'Sit outside or do a crossword', done: false }
        ]
      },
      lib_bushcare: {
        id: 'lib_bushcare',
        title: 'Bushcare Session',
        defaultStart: 7 * 60 + 30,
        duration: 180,
        owner: 'me',
        color: 'ochre',
        isFutureDefault: false,
        linkedCardIds: [],
        checklist: [
          { id: 'bc1', text: 'Hat, gloves, secateurs, water bottle', done: false },
          { id: 'bc2', text: 'Drive to site & sign in', done: false },
          { id: 'bc3', text: 'Morning tea & clean tools after', done: false }
        ]
      },
      lib_winddown: {
        id: 'lib_winddown',
        title: 'Evening Wind-Down',
        defaultStart: 20 * 60,
        duration: 40,
        owner: 'together',
        color: 'lavender',
        isFutureDefault: true,
        linkedCardIds: [],
        checklist: [
          { id: 'wd1', text: 'Quick glance at tomorrow’s calendar', done: false },
          { id: 'wd2', text: 'Charge phone & watch', done: false },
          { id: 'wd3', text: 'Dim screens & relax', done: false }
        ]
      }
    };

    const templates = {
      tpl_home: {
        id: 'tpl_home',
        name: 'Ordinary Day at Home',
        description: 'Gentle morning launch, one focused home/garden block, midday recharge, and calm evening.',
        blocks: [
          {
            title: 'Morning Launch', startMin: 7 * 60 + 30, duration: 40, owner: 'me', color: 'sage',
            linkedCardIds: [],
            checklist: [
              { id: 'th1', text: 'Water & morning meds', done: false },
              { id: 'th2', text: 'Coffee & glance at calendar rail', done: false },
              { id: 'th3', text: 'Pick 1 gentle morning focus', done: false }
            ]
          },
          {
            title: 'Morning Project / Garden Block', startMin: 9 * 60 + 30, duration: 90, owner: 'me', color: 'ochre',
            linkedCardIds: ['card_bunnings'],
            checklist: [
              { id: 'th4', text: 'Gather tools first (10m)', done: false },
              { id: 'th5', text: 'Work at steady pace — stop before exhausted', done: false },
              { id: 'th6', text: 'Pack tools away', done: false }
            ]
          },
          {
            title: 'Lunch & Quiet Recharge', startMin: 12 * 60 + 30, duration: 60, owner: 'together', color: 'lavender',
            linkedCardIds: [],
            checklist: [
              { id: 'th7', text: 'Lunch together', done: false },
              { id: 'th8', text: 'Unstructured rest / puzzle', done: false }
            ]
          },
          {
            title: 'Light Admin / Errands', startMin: 15 * 60, duration: 40, owner: 'me', color: 'sky',
            linkedCardIds: ['card_amazon'],
            checklist: [
              { id: 'th9', text: 'Check emails & bills (20m)', done: false },
              { id: 'th10', text: 'Update tomorrow’s rough plan', done: false }
            ]
          },
          {
            title: 'Evening Wind-Down', startMin: 20 * 60, duration: 40, owner: 'together', color: 'lavender',
            linkedCardIds: [],
            checklist: [
              { id: 'th11', text: 'Charge devices', done: false },
              { id: 'th12', text: 'Quiet evening', done: false }
            ]
          }
        ]
      },
      tpl_bushcare: {
        id: 'tpl_bushcare',
        name: 'Bushcare Day',
        description: 'Early gear prep, bushcare session, mandatory recovery rest afterwards, and light afternoon.',
        blocks: [
          {
            title: 'Early Launch & Gear Check', startMin: 6 * 60 + 30, duration: 40, owner: 'me', color: 'sage',
            linkedCardIds: [],
            checklist: [
              { id: 'tb1', text: 'Meds, breakfast & water', done: false },
              { id: 'tb2', text: 'Boots, hat, gloves, sunscreen', done: false }
            ]
          },
          {
            title: 'Bushcare Session', startMin: 7 * 60 + 30, duration: 180, owner: 'me', color: 'ochre',
            linkedCardIds: [],
            checklist: [
              { id: 'tb3', text: 'Drive to site', done: false },
              { id: 'tb4', text: 'Regeneration & weed work', done: false },
              { id: 'tb5', text: 'Wash gear & hydrate', done: false }
            ]
          },
          {
            title: 'Shower, Lunch & Recovery', startMin: 11 * 60 + 30, duration: 90, owner: 'together', color: 'lavender',
            linkedCardIds: [],
            checklist: [
              { id: 'tb6', text: 'Hot shower & clean clothes', done: false },
              { id: 'tb7', text: 'Proper lunch & feet up', done: false }
            ]
          },
          {
            title: 'Evening Wind-Down', startMin: 19 * 60 + 30, duration: 40, owner: 'together', color: 'lavender',
            linkedCardIds: [],
            checklist: [
              { id: 'tb8', text: 'Gentle stretch & early night', done: false }
            ]
          }
        ]
      }
    };

    const tasks = {
      t1: {
        id: 't1',
        title: 'Sort garden labels & laminating sheets',
        urgency: 'medium',
        importance: 'high',
        deadline: '',
        energy: 'low',
        context: 'Home',
        notes: 'Good calm indoor task for an afternoon.',
        done: false
      },
      t2: {
        id: 't2',
        title: 'Check car tyre pressures before next trip',
        urgency: 'high',
        importance: 'medium',
        deadline: shiftDateKey(today, 3),
        energy: 'low',
        context: 'Shed',
        notes: '',
        done: false
      },
      t3: {
        id: 't3',
        title: 'Review shared weekly meal ideas together',
        urgency: 'medium',
        importance: 'medium',
        deadline: '',
        energy: 'low',
        context: 'Together',
        notes: '',
        done: false
      }
    };

    const days = {
      [today]: {
        date: today,
        blocks: [
          {
            id: 'blk_today_1',
            title: 'Morning Launch',
            startMin: 7 * 60 + 30,
            duration: 40,
            owner: 'me',
            color: 'sage',
            status: 'done',
            note: 'Steady start, coffee on the deck.',
            linkedCardIds: [],
            checklist: [
              { id: 's1', text: 'Water & morning meds', done: true },
              { id: 's2', text: 'Flat white & check calendar rail', done: true },
              { id: 's3', text: 'Pick 1 calm focus for the morning', done: false }
            ]
          },
          {
            id: 'blk_today_2',
            title: 'Go to Doctor',
            startMin: 10 * 60,
            duration: 90,
            owner: 'together',
            color: 'clay',
            status: 'planned',
            note: '',
            linkedCardIds: ['card_gp', 'card_chemist'],
            checklist: [
              { id: 's4', text: 'Drive to practice (30m)', done: false },
              { id: 's5', text: 'See doctor', done: false },
              { id: 's6', text: 'Chemist stop on way home', done: false }
            ]
          },
          {
            id: 'blk_today_3',
            title: 'Quiet Recharge',
            startMin: 13 * 60 + 30,
            duration: 40,
            owner: 'me',
            color: 'lavender',
            status: 'planned',
            note: '',
            linkedCardIds: [],
            checklist: [
              { id: 's7', text: 'Step away from screens', done: false },
              { id: 's8', text: 'Crossword or sit outside', done: false }
            ]
          },
          {
            id: 'blk_today_4',
            title: 'Evening Wind-Down',
            startMin: 20 * 60,
            duration: 40,
            owner: 'together',
            color: 'lavender',
            status: 'planned',
            note: '',
            linkedCardIds: [],
            checklist: [
              { id: 's9', text: 'Check tomorrow’s rail', done: false },
              { id: 's10', text: 'Charge phone & watch', done: false }
            ]
          }
        ]
      },
      [yesterday]: {
        date: yesterday,
        blocks: [
          {
            id: 'blk_yest_1',
            title: 'Morning Walk & Garden Check',
            startMin: 8 * 60,
            duration: 60,
            owner: 'together',
            color: 'ochre',
            status: 'done',
            note: 'Good sleep beforehand; watered seedlings near the path.',
            linkedCardIds: [],
            checklist: [
              { id: 'y1', text: 'Morning walk', done: true },
              { id: 'y2', text: 'Check dry rainforest plantings', done: true }
            ]
          },
          {
            id: 'blk_yest_2',
            title: 'Bunnings & Hardware Errand',
            startMin: 11 * 60,
            duration: 60,
            owner: 'me',
            color: 'sky',
            status: 'adjusted',
            note: 'Traffic slowed things down by 20m — used Push +30m and stayed relaxed.',
            linkedCardIds: ['card_bunnings'],
            checklist: [
              { id: 'y3', text: 'Pick up hardware items', done: true }
            ]
          }
        ]
      }
    };

    return {
      days,
      contextCards,
      tasks,
      library,
      templates,
      settings: {
        selectedCalendarIds: ['primary'],
        reminderCalendarId: 'primary',
        theme: 'light'
      }
    };
  }

  // =========================================================================
  // APPLICATION STATE
  // =========================================================================
  const state = {
    currentDate: todayKey(),
    activeTab: 'schedule',
    zoom: 30,
    ownerFilter: 'all',
    controlsOpen: false,
    taskLens: 'urgent',

    // Data collections
    days: {},
    contextCards: {},
    tasks: {},
    library: {},
    templates: {},
    settings: { selectedCalendarIds: ['primary'], reminderCalendarId: 'primary', theme: 'light' },

    // Ephemeral UI state
    expandedCalIds: new Set(),
    calLayers: {}, // eventId -> 'back' | 'front'
    expandedInlineCards: new Set(), // "blockId::cardId"
    editingPills: false,

    // Cloud & Google Calendar state
    cloudMode: false,
    firebaseUser: null,
    db: null,
    unsubscribers: [],
    hasSeededCloud: false,
    flushingOps: false,
    retryTimer: null,
    lastHiddenAt: 0,

    gcalToken: null,
    gcalTokenExpiry: 0,
    gcalCalendars: [],
    gcalEventsByDate: {}, // dateKey -> { allDay: [], timed: [] }
    tokenClient: null,

    // Modal working drafts
    editingBlockId: null,
    editingBlockSourceLibId: null,
    editingLibraryId: null, // when editing directly from Library tab
    draftChecklist: [],
    draftLinkedCards: new Set(),
    editingContextId: null,
    draftContextItems: [],
    editingTaskId: null
  };

  // =========================================================================
  // STORAGE LAYER (Local Mode + Atomic Block-Level Firestore Sync v3)
  // =========================================================================
  const LOCAL_STORAGE_KEY = 'steadyflow_v1_store';
  const PENDING_OPS_KEY = 'steadyflow_v2_pending_ops';

  function getAdhocPills() {
    if (Array.isArray(state.settings.adhocPills)) {
      return state.settings.adhocPills;
    }
    return clone(DEFAULT_ADHOC_PILLS);
  }

  function loadPendingOps() {
    try {
      const raw = localStorage.getItem(PENDING_OPS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function savePendingOps(ops) {
    try {
      localStorage.setItem(PENDING_OPS_KEY, JSON.stringify(ops));
    } catch (e) {
      console.warn('Could not save pending sync queue:', e);
    }
  }

  function loadLocalStore() {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state.days = parsed.days || {};
        state.contextCards = parsed.contextCards || {};
        state.tasks = parsed.tasks || {};
        state.library = parsed.library || {};
        state.templates = parsed.templates || {};
        state.settings = Object.assign(state.settings, parsed.settings || {});
        return;
      }
    } catch (e) {
      console.warn('Local store load failed, seeding fresh data.', e);
    }
    const seed = createStarterData();
    Object.assign(state, seed);
    persistLocalStore();
  }

  function persistLocalStore() {
    try {
      localStorage.setItem(
        LOCAL_STORAGE_KEY,
        JSON.stringify({
          days: state.days,
          contextCards: state.contextCards,
          tasks: state.tasks,
          library: state.library,
          templates: state.templates,
          settings: state.settings
        })
      );
    } catch (e) {
      console.warn('Could not save to localStorage:', e);
    }
  }

  function householdRef() {
    return state.db.collection('households').doc(CFG.householdId || 'home_household');
  }

  function buildDefaultDay(dateKey) {
    if (dateKey >= todayKey()) {
      const defaults = Object.values(state.library)
        .filter((item) => item.isFutureDefault)
        .sort((a, b) => (a.defaultStart || 0) - (b.defaultStart || 0))
        .map((item) => ({
          id: `def_${dateKey}_${item.id}`,
          sourceLibraryId: item.id,
          title: item.title,
          startMin: item.defaultStart ?? 8 * 60,
          duration: item.duration ?? 30,
          owner: item.owner || 'me',
          color: item.color || 'sage',
          status: 'planned',
          note: '',
          linkedCardIds: [...(item.linkedCardIds || [])],
          checklist: (item.checklist || []).map((c, idx) => ({
            id: `defck_${item.id}_${c.id || idx}`,
            text: c.text,
            done: false
          }))
        }));
      return { date: dateKey, blocks: defaults };
    }
    return { date: dateKey, blocks: [] };
  }

  function findBlockIndex(blocks, blockId, sourceLibraryId) {
    let idx = blocks.findIndex((b) => b.id === blockId);
    if (idx === -1 && sourceLibraryId) {
      idx = blocks.findIndex((b) => b.sourceLibraryId === sourceLibraryId);
    }
    return idx;
  }

  function applyDayOp(dayObj, op) {
    const next = clone(dayObj || { date: op.dateKey || state.currentDate, blocks: [] });
    next.blocks = Array.isArray(next.blocks) ? next.blocks : [];

    if (op.type === 'upsertBlock') {
      const idx = findBlockIndex(next.blocks, op.block.id, op.matchSourceLibraryId);
      if (idx !== -1) {
        next.blocks[idx] = { ...next.blocks[idx], ...clone(op.block) };
      } else {
        next.blocks.push(clone(op.block));
      }
    } else if (op.type === 'deleteBlock') {
      next.blocks = next.blocks.filter(
        (b) => b.id !== op.blockId && (!op.sourceLibraryId || b.sourceLibraryId !== op.sourceLibraryId)
      );
    } else if (op.type === 'toggleCheck') {
      const idx = findBlockIndex(next.blocks, op.blockId, op.sourceLibraryId);
      if (idx !== -1) {
        const blk = next.blocks[idx];
        blk.checklist = Array.isArray(blk.checklist) ? blk.checklist : [];
        let item = blk.checklist.find((i) => i.id === op.checkId);
        if (!item && op.checkText) {
          item = blk.checklist.find((i) => i.text === op.checkText);
        }
        if (item) item.done = !!op.checked;
        if (blk.checklist.length && blk.checklist.every((i) => i.done)) {
          blk.status = 'done';
        } else if (blk.status === 'done' && !op.checked) {
          blk.status = 'planned';
        }
      }
    } else if (op.type === 'ripple') {
      next.blocks.forEach((b) => {
        if (b.status === 'done') return;
        const bEnd = b.startMin + (b.duration || 30);
        if (bEnd > op.cutoff) {
          b.startMin = Math.min(DAY_END_MIN - 10, b.startMin + op.deltaMins);
          if (b.status === 'planned') b.status = 'adjusted';
        }
      });
      if (op.resetBlock && !next.blocks.some((b) => b.id === op.resetBlock.id)) {
        next.blocks.push(clone(op.resetBlock));
      }
    } else if (op.type === 'replaceDay') {
      next.blocks = clone(op.blocks || []);
      if (op.templateApplied) {
        next.templateApplied = op.templateApplied;
      } else {
        delete next.templateApplied;
      }
    }

    next.updatedAt = Date.now();
    return next;
  }

  function applyPendingOpsOverlay(daysMap) {
    const ops = loadPendingOps();
    ops.forEach((entry) => {
      const base =
        daysMap[entry.dateKey] ||
        (entry.op.type === 'replaceDay' ? { date: entry.dateKey, blocks: [] } : buildDefaultDay(entry.dateKey));
      const updated = applyDayOp(base, entry.op);
      updated.date = entry.dateKey;
      daysMap[entry.dateKey] = updated;
    });
  }

  function mutateDay(dateKey, op) {
    const base =
      state.days[dateKey] ||
      (op.type === 'replaceDay' ? { date: dateKey, blocks: [] } : buildDefaultDay(dateKey));
    const updated = applyDayOp(base, op);
    updated.date = dateKey;
    state.days[dateKey] = updated;
    persistLocalStore();

    if (state.cloudMode && state.firebaseUser && state.db) {
      const ops = loadPendingOps();
      ops.push({ opId: uid('op'), dateKey, op, createdAt: Date.now() });
      savePendingOps(ops);
      flushPendingOps();
    }
  }

  async function runDayOpTransaction(dateKey, op) {
    const docRef = householdRef().collection('days').doc(dateKey);
    await state.db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      let baseDay;
      if (snap.exists) {
        baseDay = snap.data();
        baseDay.blocks = Array.isArray(baseDay.blocks) ? baseDay.blocks : [];
      } else if (op.type === 'replaceDay') {
        baseDay = { date: dateKey, blocks: [] };
      } else {
        baseDay = buildDefaultDay(dateKey);
      }
      const nextDay = applyDayOp(baseDay, op);
      nextDay.date = dateKey;
      nextDay.updatedAt = Date.now();
      tx.set(docRef, nextDay);
    });
  }

  async function flushPendingOps() {
    if (state.flushingOps || !state.cloudMode || !state.firebaseUser || !state.db) return;
    state.flushingOps = true;
    clearTimeout(state.retryTimer);
    state.retryTimer = null;

    try {
      while (true) {
        const ops = loadPendingOps();
        if (!ops.length) break;
        const head = ops[0];
        await runDayOpTransaction(head.dateKey, head.op);
        const remaining = loadPendingOps().filter((o) => o.opId !== head.opId);
        savePendingOps(remaining);
      }
      updateSyncIndicator('online', `Live household sync active (v3 · ${state.firebaseUser.email})`);
    } catch (e) {
      console.error('Firestore merge sync error:', e);
      if (e && e.code === 'permission-denied') {
        updateSyncIndicator('error', 'Sync permission issue — check firestore.rules.');
        showToast('Sync permission denied — check firestore.rules.');
      } else {
        updateSyncIndicator('syncing', 'Saved locally — retrying cloud merge…');
        state.retryTimer = setTimeout(() => flushPendingOps(), 8000);
      }
    } finally {
      state.flushingOps = false;
    }
  }

  async function saveDoc(col, id, obj) {
    obj.id = id;
    obj.updatedAt = Date.now();
    state[col][id] = obj;
    persistLocalStore();
    if (state.cloudMode && state.firebaseUser && state.db) {
      try {
        await householdRef().collection(col).doc(id).set(obj);
      } catch (e) {
        console.error(`Firestore save ${col} error:`, e);
      }
    }
  }

  async function mutateContextCardCloud(cardId, mutator) {
    if (!state.cloudMode || !state.firebaseUser || !state.db) return;
    const docRef = householdRef().collection('contextCards').doc(cardId);
    try {
      await state.db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        const base = snap.exists ? snap.data() : clone(state.contextCards[cardId]);
        if (!base) return;
        base.items = Array.isArray(base.items) ? base.items : [];
        mutator(base);
        base.updatedAt = Date.now();
        tx.set(docRef, base);
      });
    } catch (e) {
      console.error('Context card merge error:', e);
      const fallback = state.contextCards[cardId];
      if (fallback) saveDoc('contextCards', cardId, fallback);
    }
  }

  async function deleteDoc(col, id) {
    delete state[col][id];
    persistLocalStore();
    if (state.cloudMode && state.firebaseUser && state.db) {
      try {
        await householdRef().collection(col).doc(id).delete();
      } catch (e) {
        console.error(`Firestore delete ${col} error:`, e);
      }
    }
  }

  async function saveSettings() {
    persistLocalStore();
    if (state.cloudMode && state.firebaseUser && state.db) {
      try {
        await householdRef().collection('meta').doc('settings').set(state.settings, { merge: true });
      } catch (e) {
        console.error('Firestore saveSettings error:', e);
      }
    }
  }

  function updateSyncIndicator(status, titleText) {
    const dot = $('sync-dot');
    dot.className = `sync-dot ${status}`;
    dot.title = `${titleText} (Tap to sync now)`;
    const detail = $('sync-status-detail');
    if (detail) detail.textContent = titleText;
  }

  function initFirebaseIfConfigured() {
    const hasConfig =
      CFG.enableCloudSync &&
      CFG.firebase &&
      CFG.firebase.apiKey &&
      CFG.firebase.projectId &&
      typeof window.firebase !== 'undefined';

    if (!hasConfig) {
      state.cloudMode = false;
      updateSyncIndicator('local', 'Local Mode (saved on this device). Edit config.js to turn on two-person cloud sync.');
      return;
    }

    state.cloudMode = true;
    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(CFG.firebase);
      }
      state.db = firebase.firestore();
      try {
        state.db.settings({ experimentalForceLongPolling: true });
      } catch (settingsErr) {
        console.warn('Firestore settings note:', settingsErr);
      }

      const auth = firebase.auth();
      auth.getRedirectResult().catch((err) => {
        if (err && err.message) showToast(`Sign-in note: ${err.message}`);
      });

      auth.onAuthStateChanged(async (user) => {
        state.unsubscribers.forEach((u) => u());
        state.unsubscribers = [];

        if (!user) {
          state.firebaseUser = null;
          $('btn-firebase-signin').classList.remove('hidden');
          $('btn-firebase-signout').classList.add('hidden');
          updateSyncIndicator('error', 'Cloud Sync ready — sign in with Google to sync between devices.');
          return;
        }

        const allowed = (CFG.authorizedEmails || []).map((e) => e.trim().toLowerCase()).filter(Boolean);
        if (allowed.length && !allowed.includes((user.email || '').toLowerCase())) {
          await auth.signOut();
          showToast('That Google account is not listed in authorizedEmails in config.js.');
          return;
        }

        state.firebaseUser = user;
        $('btn-firebase-signin').classList.add('hidden');
        $('btn-firebase-signout').classList.remove('hidden');
        updateSyncIndicator('syncing', `Connecting live sync as ${user.email}…`);

        await attachFirestoreListeners();
        await flushPendingOps();
      });
    } catch (e) {
      console.error('Firebase init failed:', e);
      state.cloudMode = false;
      updateSyncIndicator('error', 'Firebase config error — running in Local Mode.');
    }
  }

  async function attachFirestoreListeners() {
    if (!state.db || !state.firebaseUser) return;
    state.unsubscribers.forEach((u) => u());
    state.unsubscribers = [];

    const root = householdRef();
    const collections = ['days', 'contextCards', 'tasks', 'library', 'templates'];

    if (!state.hasSeededCloud) {
      state.hasSeededCloud = true;
      try {
        const checkSnap = await root.collection('templates').limit(1).get();
        if (checkSnap.empty) {
          const seed = createStarterData();
          const batch = state.db.batch();
          Object.entries(seed.contextCards).forEach(([id, v]) => batch.set(root.collection('contextCards').doc(id), v));
          Object.entries(seed.library).forEach(([id, v]) => batch.set(root.collection('library').doc(id), v));
          Object.entries(seed.templates).forEach(([id, v]) => batch.set(root.collection('templates').doc(id), v));
          Object.entries(seed.tasks).forEach(([id, v]) => batch.set(root.collection('tasks').doc(id), v));
          await batch.commit();
        }
      } catch (e) {
        console.warn('Initial cloud check warning:', e);
      }
    }

    collections.forEach((col) => {
      const unsub = root.collection(col).onSnapshot(
        (snap) => {
          const map = {};
          snap.forEach((doc) => {
            map[doc.id] = doc.data();
          });
          if (col === 'days') {
            applyPendingOpsOverlay(map);
          }
          state[col] = map;
          persistLocalStore();
          updateSyncIndicator('online', `Live household sync active (v3 · ${state.firebaseUser.email})`);
          renderAll();
        },
        (err) => {
          console.error(`Snapshot error on ${col}:`, err);
          updateSyncIndicator('error', 'Sync permission or network issue — tap dot to retry.');
        }
      );
      state.unsubscribers.push(unsub);
    });

    const unsubSettings = root.collection('meta').doc('settings').onSnapshot((doc) => {
      if (doc.exists) {
        state.settings = Object.assign(state.settings, doc.data());
        applyTheme();
        persistLocalStore();
        const modal = $('modal-block');
        if (modal && !modal.classList.contains('hidden') && !state.editingBlockId && !state.editingLibraryId) {
          renderAdhocPillsUI();
        }
      }
    });
    state.unsubscribers.push(unsubSettings);
  }

  async function forceCloudRefresh(showFeedback = false) {
    if (!state.cloudMode || !state.firebaseUser || !state.db) return;
    updateSyncIndicator('syncing', `Refreshing cloud sync (${state.firebaseUser.email})…`);
    await flushPendingOps();
    try {
      const root = householdRef();
      const cols = ['days', 'contextCards', 'tasks', 'library', 'templates'];
      await Promise.all(
        cols.map(async (col) => {
          const snap = await root.collection(col).get({ source: 'server' });
          const map = {};
          snap.forEach((doc) => {
            map[doc.id] = doc.data();
          });
          if (col === 'days') applyPendingOpsOverlay(map);
          state[col] = map;
        })
      );
      const settingsSnap = await root.collection('meta').doc('settings').get({ source: 'server' });
      if (settingsSnap.exists) {
        state.settings = Object.assign(state.settings, settingsSnap.data());
        applyTheme();
      }
      persistLocalStore();
      updateSyncIndicator('online', `Live household sync active (v3 · ${state.firebaseUser.email})`);
      renderAll();
      if (showFeedback) showToast('Synced with cloud.');
    } catch (e) {
      console.warn('Cloud refresh warning:', e);
      updateSyncIndicator('error', 'Sync paused — tap dot to retry.');
      if (showFeedback) showToast('Could not reach cloud — check connection.');
    }
  }

  async function signInFirebase() {
    if (!state.cloudMode) {
      showToast('Paste your Firebase config in config.js first (see SETUP_GUIDE.md).');
      return;
    }
    const provider = new firebase.auth.GoogleAuthProvider();
    try {
      await firebase.auth().signInWithPopup(provider);
      showToast('Signed in — live sync active.');
    } catch (err) {
      if (err && (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment')) {
        firebase.auth().signInWithRedirect(provider);
      } else {
        showToast(err.message || 'Sign-in cancelled.');
      }
    }
  }

  // =========================================================================
  // GOOGLE CALENDAR API (Live Rail + Watch Reminder Pings)
  // =========================================================================
  const GCAL_SESSION_KEY = 'steadyflow_gcal_token_v1';

  function restoreCachedGcalToken() {
    try {
      const raw = sessionStorage.getItem(GCAL_SESSION_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.token && parsed.expiry > Date.now() + 30000) {
        state.gcalToken = parsed.token;
        state.gcalTokenExpiry = parsed.expiry;
        onGcalConnected();
      }
    } catch (_) {}
  }

  function connectGoogleCalendar() {
    if (!CFG.googleClientId) {
      showToast('Add your googleClientId in config.js first (see SETUP_GUIDE.md).');
      openModal('modal-sync');
      return;
    }
    if (typeof window.google === 'undefined' || !google.accounts || !google.accounts.oauth2) {
      showToast('Google sign-in library is still loading — try again in a second.');
      return;
    }
    if (!state.tokenClient) {
      state.tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: CFG.googleClientId,
        scope: 'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events',
        callback: (resp) => {
          if (resp.error) {
            showToast(`Google Calendar note: ${resp.error}`);
            return;
          }
          state.gcalToken = resp.access_token;
          state.gcalTokenExpiry = Date.now() + ((resp.expires_in || 3500) * 1000);
          sessionStorage.setItem(
            GCAL_SESSION_KEY,
            JSON.stringify({ token: state.gcalToken, expiry: state.gcalTokenExpiry })
          );
          showToast('Google Calendar connected.');
          onGcalConnected();
          if (state.cloudMode && state.firebaseUser) {
            attachFirestoreListeners();
          }
        }
      });
    }
    state.tokenClient.requestAccessToken({ prompt: state.gcalToken ? '' : 'consent' });
  }

  function disconnectGoogleCalendar() {
    state.gcalToken = null;
    state.gcalTokenExpiry = 0;
    state.gcalCalendars = [];
    state.gcalEventsByDate = {};
    sessionStorage.removeItem(GCAL_SESSION_KEY);
    $('btn-gcal-connect').textContent = 'Connect Google Calendar';
    $('btn-gcal-refresh').classList.add('hidden');
    $('btn-modal-gcal-disconnect').classList.add('hidden');
    $('gcal-calendars-section').classList.add('hidden');
    $('gcal-status-detail').textContent = 'Disconnected from Google Calendar.';
    renderSchedule();
  }

  async function onGcalConnected() {
    $('btn-gcal-connect').textContent = 'Calendar Settings';
    $('btn-gcal-refresh').classList.remove('hidden');
    $('btn-modal-gcal-disconnect').classList.remove('hidden');
    $('gcal-status-detail').textContent = 'Connected to Google Calendar (personal & shared calendars available).';
    await fetchCalendarList();
    await fetchGcalEventsForDate(state.currentDate, true);
  }

  async function gcalFetch(url, options = {}) {
    if (!state.gcalToken || Date.now() > state.gcalTokenExpiry - 15000) {
      throw new Error('TOKEN_EXPIRED');
    }
    const res = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${state.gcalToken}`,
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    if (res.status === 401) {
      state.gcalToken = null;
      sessionStorage.removeItem(GCAL_SESSION_KEY);
      throw new Error('TOKEN_EXPIRED');
    }
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Calendar API ${res.status}: ${txt}`);
    }
    return res.status === 204 ? null : res.json();
  }

  async function fetchCalendarList() {
    try {
      const data = await gcalFetch('https://www.googleapis.com/calendar/v3/users/me/calendarList');
      state.gcalCalendars = (data.items || []).filter((c) => !c.deleted);
      renderCalendarSelectorUI();
    } catch (e) {
      if (e.message === 'TOKEN_EXPIRED') {
        showToast('Calendar session expired — tap Connect Google Calendar to refresh.');
      } else {
        console.error(e);
      }
    }
  }

  function renderCalendarSelectorUI() {
    const box = $('gcal-calendar-checkboxes');
    const targetSel = $('gcal-reminder-target');
    if (!state.gcalCalendars.length) {
      $('gcal-calendars-section').classList.add('hidden');
      return;
    }
    $('gcal-calendars-section').classList.remove('hidden');
    const selected = new Set(state.settings.selectedCalendarIds || ['primary']);

    box.innerHTML = state.gcalCalendars
      .map((cal) => {
        const checked = selected.has(cal.id) || (cal.primary && selected.has('primary'));
        const color = cal.backgroundColor || '#4D7EA8';
        return `
          <label class="checkbox-row">
            <input type="checkbox" data-cal-id="${escapeHtml(cal.id)}" ${checked ? 'checked' : ''} />
            <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${escapeHtml(color)}"></span>
            <span>${escapeHtml(cal.summary)}${cal.primary ? ' (Primary)' : ''}</span>
          </label>`;
      })
      .join('');

    box.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const ids = Array.from(box.querySelectorAll('input:checked')).map((i) => i.dataset.calId);
        state.settings.selectedCalendarIds = ids;
        saveSettings();
        fetchGcalEventsForDate(state.currentDate, true);
      });
    });

    const writable = state.gcalCalendars.filter((c) => c.accessRole === 'owner' || c.accessRole === 'writer');
    targetSel.innerHTML = writable
      .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.summary)}</option>`)
      .join('');
    targetSel.value = state.settings.reminderCalendarId || (writable[0] ? writable[0].id : 'primary');
    targetSel.onchange = () => {
      state.settings.reminderCalendarId = targetSel.value;
      saveSettings();
    };
  }

  async function fetchGcalEventsForDate(dateKey, force = false) {
    if (!state.gcalToken) return;
    if (!force && state.gcalEventsByDate[dateKey]) return;

    const d = parseDateKey(dateKey);
    const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0);
    const endOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
    const calIds = (state.settings.selectedCalendarIds && state.settings.selectedCalendarIds.length)
      ? state.settings.selectedCalendarIds
      : ['primary'];

    const allDay = [];
    const timed = [];

    try {
      await Promise.all(
        calIds.map(async (calId) => {
          const calMeta = state.gcalCalendars.find((c) => c.id === calId || (calId === 'primary' && c.primary));
          const calName = calMeta ? calMeta.summary : 'Calendar';
          const calColor = (calMeta && calMeta.backgroundColor) || '#4D7EA8';

          const url =
            `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events` +
            `?timeMin=${encodeURIComponent(startOfDay.toISOString())}` +
            `&timeMax=${encodeURIComponent(endOfDay.toISOString())}` +
            `&singleEvents=true&orderBy=startTime`;

          const data = await gcalFetch(url);
          (data.items || []).forEach((ev) => {
            if (ev.status === 'cancelled') return;
            if (ev.start && ev.start.date && !ev.start.dateTime) {
              allDay.push({ id: ev.id, title: ev.summary || '(Busy)', calendarName: calName, color: calColor });
            } else if (ev.start && ev.start.dateTime) {
              const s = new Date(ev.start.dateTime);
              const e = new Date(ev.end.dateTime);
              const startMin = s.getHours() * 60 + s.getMinutes();
              let endMin = e.getHours() * 60 + e.getMinutes();
              if (endMin <= startMin) endMin = Math.min(24 * 60, startMin + 30);
              timed.push({
                id: `${calId}__${ev.id}`,
                title: ev.summary || '(Busy)',
                startMin,
                endMin,
                location: ev.location || '',
                calendarName: calName,
                color: calColor
              });
            }
          });
        })
      );
      state.gcalEventsByDate[dateKey] = { allDay, timed };
      renderSchedule();
    } catch (e) {
      if (e.message === 'TOKEN_EXPIRED') {
        showToast('Calendar token expired — tap Connect Google Calendar to reconnect.');
      } else {
        console.error('Error loading Google Calendar events:', e);
      }
    }
  }

  async function pushWatchReminderForBlock(block) {
    if (!state.gcalToken) {
      showToast('Connect Google Calendar first to send smartwatch reminder pings.');
      openModal('modal-sync');
      return;
    }
    const targetCal = state.settings.reminderCalendarId || 'primary';
    const d = parseDateKey(state.currentDate);
    const startDt = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(block.startMin / 60), block.startMin % 60);
    const endDt = new Date(startDt.getTime() + (block.duration || 30) * 60000);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const checklistLines = (block.checklist || []).map((i) => `${i.done ? '[x]' : '[ ]'} ${i.text}`).join('\n');

    const payload = {
      summary: `SteadyFlow: ${block.title}`,
      description: checklistLines || 'Created from SteadyFlow',
      start: { dateTime: startDt.toISOString(), timeZone: tz },
      end: { dateTime: endDt.toISOString(), timeZone: tz },
      reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 5 }] }
    };

    try {
      const created = await gcalFetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(targetCal)}/events`,
        { method: 'POST', body: JSON.stringify(payload) }
      );
      block.gcalReminderId = created.id;
      showToast('Watch reminder sent to Google Calendar (5m before start).');
      fetchGcalEventsForDate(state.currentDate, true);
    } catch (e) {
      showToast('Could not create reminder — reconnect Google Calendar and try again.');
    }
  }

  function getCalendarEventsForDate(dateKey) {
    if (state.gcalToken && state.gcalEventsByDate[dateKey]) {
      return state.gcalEventsByDate[dateKey];
    }
    if (!CFG.googleClientId && dateKey === todayKey()) {
      return {
        allDay: [],
        timed: [
          {
            id: 'demo_cal_1',
            title: 'Morning Walk',
            startMin: 8 * 60 + 30,
            endMin: 9 * 60 + 15,
            location: 'Local trail',
            calendarName: 'Family Calendar (Sample)',
            color: '#4D7EA8'
          },
          {
            id: 'demo_cal_2',
            title: 'GP Appointment',
            startMin: 10 * 60 + 30,
            endMin: 11 * 60 + 15,
            location: 'Medical Practice',
            calendarName: 'Family Calendar (Sample)',
            color: '#B85D43'
          }
        ]
      };
    }
    return { allDay: [], timed: [] };
  }

  // =========================================================================
  // SCHEDULE DATA & FUTURE-DAY DEFAULTS
  // =========================================================================
  function getDayRecord(dateKey) {
    if (state.days[dateKey]) {
      return { record: state.days[dateKey], isVirtualDefault: false };
    }
    const defDay = buildDefaultDay(dateKey);
    return { record: defDay, isVirtualDefault: defDay.blocks.length > 0 };
  }

  // =========================================================================
  // RENDERING: SCHEDULE TAB
  // =========================================================================
  function renderSchedule() {
    $('btn-date-label').textContent = friendlyDateLabel(state.currentDate);

    const { record, isVirtualDefault } = getDayRecord(state.currentDate);
    $('default-day-banner').classList.toggle('hidden', !isVirtualDefault);

    const calData = getCalendarEventsForDate(state.currentDate);

    // All-day strip
    const allDayStrip = $('all-day-strip');
    if (calData.allDay.length) {
      allDayStrip.classList.remove('hidden');
      allDayStrip.innerHTML = calData.allDay
        .map((ev) => `<span class="all-day-chip" style="border-left:3px solid ${escapeHtml(ev.color)}">${escapeHtml(ev.title)}</span>`)
        .join('');
    } else {
      allDayStrip.classList.add('hidden');
      allDayStrip.innerHTML = '';
    }

    const pxPerHour = ZOOM_PX_PER_HOUR[state.zoom] || 132;
    const pxPerMin = pxPerHour / 60;
    const totalMins = DAY_END_MIN - DAY_START_MIN;
    const totalHeight = totalMins * pxPerMin;

    const canvas = $('timeline-canvas');
    canvas.style.height = `${totalHeight}px`;

    // 1. Time Axis & Grid Lines
    const axisEl = $('time-axis');
    const gridEl = $('grid-lines');
    const axisFrag = document.createDocumentFragment();
    const gridFrag = document.createDocumentFragment();

    const step = state.zoom;
    for (let m = DAY_START_MIN; m < DAY_END_MIN; m += step) {
      const top = (m - DAY_START_MIN) * pxPerMin;
      const isHour = m % 60 === 0;
      const isHalf = m % 60 === 30;

      if (isHour || (state.zoom === 10 && m % 10 === 0) || (state.zoom === 30 && isHalf)) {
        const lbl = document.createElement('div');
        lbl.className = isHour ? 'time-label' : 'time-label sub';
        lbl.style.top = `${top}px`;
        if (isHour) {
          lbl.textContent = minsToFriendly(m);
        } else {
          lbl.textContent = `:${String(m % 60).padStart(2, '0')}`;
        }
        axisFrag.appendChild(lbl);
      }

      const slot = document.createElement('div');
      slot.className = `grid-slot ${isHour ? 'hour' : state.zoom === 10 ? 'ten' : ''}`;
      slot.style.top = `${top}px`;
      slot.style.height = `${step * pxPerMin}px`;
      slot.dataset.startMin = m;
      slot.title = `Tap to add block at ${minsToFriendly(m)}`;
      slot.addEventListener('click', () => openNewBlockModal(m));
      gridFrag.appendChild(slot);
    }
    axisEl.innerHTML = '';
    axisEl.appendChild(axisFrag);
    gridEl.innerHTML = '';
    gridEl.appendChild(gridFrag);

    // 2. Now Indicator
    const nowEl = $('now-indicator');
    if (state.currentDate === todayKey()) {
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      if (nowMin >= DAY_START_MIN && nowMin <= DAY_END_MIN) {
        nowEl.classList.remove('hidden');
        nowEl.style.top = `${(nowMin - DAY_START_MIN) * pxPerMin}px`;
      } else {
        nowEl.classList.add('hidden');
      }
    } else {
      nowEl.classList.add('hidden');
    }

    // 3. Slim 28px Left Calendar Rail + Individually Expanded Calendar Cards
    const railEl = $('calendar-rail');
    const expLayer = $('calendar-expanded-layer');
    railEl.innerHTML = '';
    expLayer.innerHTML = '';

    calData.timed.forEach((ev) => {
      const clampedStart = Math.max(DAY_START_MIN, ev.startMin);
      const clampedEnd = Math.min(DAY_END_MIN, ev.endMin);
      if (clampedEnd <= clampedStart) return;

      const top = (clampedStart - DAY_START_MIN) * pxPerMin;
      const height = Math.max(24, (clampedEnd - clampedStart) * pxPerMin);
      const isExpanded = state.expandedCalIds.has(ev.id);

      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `cal-rail-pill ${isExpanded ? 'is-expanded' : ''}`;
      pill.style.top = `${top}px`;
      pill.style.height = `${height}px`;
      pill.style.background = ev.color || '#4D7EA8';
      pill.title = `${ev.title} (${minsToFriendly(ev.startMin)}–${minsToFriendly(ev.endMin)}) — tap to expand/collapse`;
      pill.innerHTML = `<span>${escapeHtml(ev.title)}</span>`;
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.expandedCalIds.has(ev.id)) {
          state.expandedCalIds.delete(ev.id);
        } else {
          state.expandedCalIds.add(ev.id);
        }
        renderSchedule();
      });
      railEl.appendChild(pill);

      if (isExpanded) {
        const layer = state.calLayers[ev.id] || 'back';
        const card = document.createElement('div');
        card.className = `cal-expanded-card layer-${layer}`;
        card.style.top = `${top}px`;
        card.style.minHeight = `${height}px`;
        card.style.borderLeftColor = ev.color || '#4D7EA8';
        card.innerHTML = `
          <div class="cal-exp-top">
            <div>
              <div class="cal-exp-title">${escapeHtml(ev.title)}</div>
              <div class="cal-exp-meta">${minsToFriendly(ev.startMin)}–${minsToFriendly(ev.endMin)}${ev.location ? ' · ' + escapeHtml(ev.location) : ''} · ${escapeHtml(ev.calendarName)}</div>
            </div>
            <div class="cal-exp-actions">
              <button type="button" class="cal-layer-btn" data-action="layer">${layer === 'front' ? 'In Front' : 'Behind'}</button>
              <button type="button" class="cal-layer-btn" data-action="close" aria-label="Collapse">✕</button>
            </div>
          </div>
        `;
        card.querySelector('[data-action="layer"]').addEventListener('click', (e) => {
          e.stopPropagation();
          state.calLayers[ev.id] = layer === 'front' ? 'back' : 'front';
          renderSchedule();
        });
        card.querySelector('[data-action="close"]').addEventListener('click', (e) => {
          e.stopPropagation();
          state.expandedCalIds.delete(ev.id);
          renderSchedule();
        });
        expLayer.appendChild(card);
      }
    });

    // 4. Checklist-Only Schedule Blocks (with overlap lane placement)
    const blocksLayer = $('blocks-layer');
    blocksLayer.innerHTML = '';

    const visibleBlocks = (record.blocks || [])
      .filter((b) => state.ownerFilter === 'all' || b.owner === state.ownerFilter)
      .slice()
      .sort((a, b) => a.startMin - b.startMin || (b.duration || 30) - (a.duration || 30));

    const layoutInfo = computeOverlapLanes(visibleBlocks);

    visibleBlocks.forEach((blk, idx) => {
      const start = Math.max(DAY_START_MIN, blk.startMin);
      const dur = Math.max(10, blk.duration || 30);
      const top = (start - DAY_START_MIN) * pxPerMin;
      const minH = Math.max(38, dur * pxPerMin - 3);
      const { col, cols } = layoutInfo[idx];
      const widthPct = 100 / cols;
      const leftPct = col * widthPct;

      const overlappingCal = calData.timed.find((ev) => blk.startMin < ev.endMin && (blk.startMin + dur) > ev.startMin);

      const el = document.createElement('article');
      el.className = `schedule-block color-${blk.color || 'sage'} status-${blk.status || 'planned'}`;
      el.style.top = `${top}px`;
      el.style.minHeight = `${minH}px`;
      el.style.left = `calc(${leftPct}% + 5px)`;
      el.style.width = `calc(${widthPct}% - 11px)`;

      const ownerBadge =
        blk.owner && blk.owner !== 'me'
          ? `<span class="owner-badge">${escapeHtml(CFG.memberNames[blk.owner] || blk.owner)}</span>`
          : '';
      const duringBadge = overlappingCal
        ? `<span class="during-badge">During: ${escapeHtml(overlappingCal.title)}</span>`
        : '';

      const checklistHtml = (blk.checklist || []).length
        ? `<ul class="block-checklist">
            ${blk.checklist
              .map(
                (item) => `
              <li class="block-check-item ${item.done ? 'checked' : ''}">
                <input type="checkbox" data-check-id="${escapeHtml(item.id)}" ${item.done ? 'checked' : ''} />
                <span>${escapeHtml(item.text)}</span>
              </li>`
              )
              .join('')}
          </ul>`
        : '';

      const validLinkedCards = (blk.linkedCardIds || [])
        .map((cid) => state.contextCards[cid])
        .filter(Boolean);

      let linkedHtml = '';
      if (validLinkedCards.length) {
        const pills = validLinkedCards
          .map((card) => {
            const key = `${blk.id}::${card.id}`;
            const isOpen = state.expandedInlineCards.has(key);
            const remaining = (card.items || []).filter((i) => !i.done).length;
            return `<button type="button" class="context-link-pill ${isOpen ? 'expanded' : ''}" data-card-id="${escapeHtml(card.id)}">
              ${escapeHtml(card.icon || '🔗')} ${escapeHtml(card.title)} (${remaining})
            </button>`;
          })
          .join('');

        const panels = validLinkedCards
          .filter((card) => state.expandedInlineCards.has(`${blk.id}::${card.id}`))
          .map(
            (card) => `
            <div class="inline-context-panel" data-panel-card="${escapeHtml(card.id)}">
              <div class="inline-context-head">
                <span>${escapeHtml(card.icon || '🔗')} ${escapeHtml(card.title)}</span>
                <button type="button" class="cal-layer-btn" data-collapse-card="${escapeHtml(card.id)}">Hide</button>
              </div>
              <ul class="block-checklist">
                ${(card.items || [])
                  .map(
                    (ci) => `
                  <li class="block-check-item ${ci.done ? 'checked' : ''}">
                    <input type="checkbox" data-ctx-card="${escapeHtml(card.id)}" data-ctx-item="${escapeHtml(ci.id)}" ${ci.done ? 'checked' : ''} />
                    <span>${escapeHtml(ci.text)}</span>
                  </li>`
                  )
                  .join('')}
              </ul>
              <div class="inline-context-add">
                <input type="text" placeholder="Quick add to ${escapeHtml(card.title)}…" data-ctx-add-input="${escapeHtml(card.id)}" />
                <button type="button" class="cal-layer-btn" data-ctx-add-btn="${escapeHtml(card.id)}">+</button>
              </div>
            </div>`
          )
          .join('');

        linkedHtml = `<div class="linked-cards-row">${pills}</div>${panels}`;
      }

      el.innerHTML = `
        <div class="block-head">
          <div class="block-title-wrap">
            <span class="block-title">${escapeHtml(blk.title)}</span>
            ${ownerBadge}
            ${duringBadge}
          </div>
          <button type="button" class="block-menu-btn" aria-label="Time & block controls" title="Time, duration & block controls">&#8942;</button>
        </div>
        ${checklistHtml}
        ${linkedHtml}
      `;

      el.querySelector('.block-menu-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        openEditBlockModal(blk.id);
      });

      el.querySelectorAll('input[data-check-id]').forEach((cb) => {
        cb.addEventListener('change', (e) => {
          e.stopPropagation();
          toggleBlockChecklistItem(blk.id, cb.dataset.checkId, cb.checked);
        });
      });

      el.querySelectorAll('.context-link-pill').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const key = `${blk.id}::${btn.dataset.cardId}`;
          if (state.expandedInlineCards.has(key)) {
            state.expandedInlineCards.delete(key);
          } else {
            state.expandedInlineCards.add(key);
          }
          renderSchedule();
        });
      });

      el.querySelectorAll('[data-collapse-card]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          state.expandedInlineCards.delete(`${blk.id}::${btn.dataset.collapseCard}`);
          renderSchedule();
        });
      });

      el.querySelectorAll('input[data-ctx-card]').forEach((cb) => {
        cb.addEventListener('change', (e) => {
          e.stopPropagation();
          toggleContextCardItem(cb.dataset.ctxCard, cb.dataset.ctxItem, cb.checked);
        });
      });

      el.querySelectorAll('[data-ctx-add-btn]').forEach((btn) => {
        const cid = btn.dataset.ctxAddBtn;
        const inp = el.querySelector(`[data-ctx-add-input="${cid}"]`);
        const doAdd = () => {
          const val = inp.value.trim();
          if (!val) return;
          addItemToContextCard(cid, val);
          inp.value = '';
        };
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          doAdd();
        });
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            doAdd();
          }
        });
      });

      blocksLayer.appendChild(el);
    });
  }

  function computeOverlapLanes(blocks) {
    const result = blocks.map(() => ({ col: 0, cols: 1 }));
    let cluster = [];
    let clusterEnd = -1;

    function finalizeCluster(indices) {
      if (!indices.length) return;
      const colEnds = [];
      indices.forEach((i) => {
        const b = blocks[i];
        const end = b.startMin + Math.max(10, b.duration || 30);
        let placed = -1;
        for (let c = 0; c < colEnds.length; c++) {
          if (colEnds[c] <= b.startMin) {
            placed = c;
            colEnds[c] = end;
            break;
          }
        }
        if (placed === -1) {
          placed = colEnds.length;
          colEnds.push(end);
        }
        result[i].col = placed;
      });
      const totalCols = Math.max(1, colEnds.length);
      indices.forEach((i) => {
        result[i].cols = totalCols;
      });
    }

    blocks.forEach((b, idx) => {
      const end = b.startMin + Math.max(10, b.duration || 30);
      if (cluster.length && b.startMin >= clusterEnd) {
        finalizeCluster(cluster);
        cluster = [];
        clusterEnd = -1;
      }
      cluster.push(idx);
      clusterEnd = Math.max(clusterEnd, end);
    });
    finalizeCluster(cluster);
    return result;
  }

  function toggleBlockChecklistItem(blockId, checkId, checked) {
    const { record } = getDayRecord(state.currentDate);
    const blk = (record.blocks || []).find((b) => b.id === blockId);
    if (!blk) return;
    const item = (blk.checklist || []).find((i) => i.id === checkId);

    mutateDay(state.currentDate, {
      type: 'toggleCheck',
      blockId: blk.id,
      sourceLibraryId: blk.sourceLibraryId || null,
      checkId,
      checkText: item ? item.text : null,
      checked: !!checked
    });

    renderSchedule();
    renderLog();
  }

  // =========================================================================
  // "LIFE HAPPENED" RIPPLE ENGINE
  // =========================================================================
  function applyRipple(deltaMins, insertResetBlock = false) {
    const { record } = getDayRecord(state.currentDate);
    const now = new Date();
    const isToday = state.currentDate === todayKey();
    const cutoff = isToday
      ? Math.max(DAY_START_MIN, snap10(now.getHours() * 60 + now.getMinutes()))
      : DAY_START_MIN;

    const movedCount = (record.blocks || []).filter(
      (b) => b.status !== 'done' && (b.startMin + (b.duration || 30)) > cutoff
    ).length;

    const resetBlock = insertResetBlock
      ? {
          id: uid('blk'),
          title: 'Reset & Breathe',
          startMin: Math.min(DAY_END_MIN - 20, cutoff),
          duration: 20,
          owner: 'me',
          color: 'lavender',
          status: 'planned',
          note: 'Took a gentle breather to reset the day.',
          linkedCardIds: [],
          checklist: [
            { id: uid('ck'), text: 'Step away & drop the shoulders', done: false },
            { id: uid('ck'), text: 'Glass of water or cuppa', done: false },
            { id: uid('ck'), text: 'Choose just one next small step', done: false }
          ]
        }
      : null;

    mutateDay(state.currentDate, {
      type: 'ripple',
      cutoff,
      deltaMins,
      resetBlock
    });

    renderSchedule();
    showToast(
      insertResetBlock
        ? `Added 20m Reset & Breathe and gently shifted ${movedCount} block(s).`
        : `Shifted ${movedCount} flexible block(s) by +${deltaMins}m. Calendar stayed fixed.`
    );
  }

  // =========================================================================
  // BLOCK CONTROLS MODAL (NEW / EDIT / REUSABLE / FUTURE DEFAULT)
  // =========================================================================
  function openModal(id) {
    $(id).classList.remove('hidden');
  }
  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  function renderAdhocPillsUI() {
    const pillsWrap = $('adhoc-pills-container');
    if (!pillsWrap) return;

    const pills = getAdhocPills();
    const meName = (CFG.memberNames && CFG.memberNames.me) || 'Mine';
    const partnerName = (CFG.memberNames && CFG.memberNames.partner) || 'Partner';
    const togetherName = (CFG.memberNames && CFG.memberNames.together) || 'Together';

    if (!state.editingPills) {
      pillsWrap.innerHTML =
        pills
          .map(
            (p, idx) =>
              `<button type="button" class="mini-pill" data-adhoc-idx="${idx}" title="${p.duration || 30}m">${escapeHtml(p.label)}</button>`
          )
          .join('') +
        `<button type="button" class="mini-pill" id="btn-toggle-edit-pills" style="border-style:dashed;opacity:0.85" title="Add or remove quick pills">&#9998; Edit pills</button>`;

      pillsWrap.querySelectorAll('[data-adhoc-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const p = pills[Number(btn.dataset.adhocIdx)];
          if (!p) return;
          $('block-title-input').value = p.label;
          $('block-duration-input').value = p.duration || 30;
          $('block-color-select').value = p.color || 'sage';
          $('block-owner-select').value = p.owner || 'me';
        });
      });

      const editBtn = $('btn-toggle-edit-pills');
      if (editBtn) {
        editBtn.addEventListener('click', () => {
          state.editingPills = true;
          renderAdhocPillsUI();
        });
      }
      return;
    }

    // Edit Mode: remove buttons on existing pills + compact inline form to add new pills
    const editChipsHtml = pills.length
      ? pills
          .map(
            (p, idx) => `
            <span class="mini-pill" style="display:inline-flex;align-items:center;gap:6px;padding-right:6px">
              <span>${escapeHtml(p.label)} (${p.duration || 30}m)</span>
              <button type="button" data-del-pill="${idx}" aria-label="Remove ${escapeHtml(p.label)}" style="border:none;background:none;color:inherit;font-weight:700;font-size:14px;line-height:1;cursor:pointer;padding:0 2px">&times;</button>
            </span>`
          )
          .join('')
      : `<span class="muted-small">No quick pills yet — add one below.</span>`;

    pillsWrap.innerHTML = `
      <div style="width:100%;display:flex;flex-wrap:wrap;gap:6px;align-items:center">
        ${editChipsHtml}
        <button type="button" class="chip-btn" id="btn-done-edit-pills">Done</button>
      </div>
      <div style="width:100%;margin-top:8px;padding:8px;border:1px solid var(--border);border-radius:10px;background:var(--bg);display:flex;flex-direction:column;gap:6px">
        <div class="muted-small" style="font-weight:600">Add a quick pill:</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          <input type="text" id="new-pill-label" class="text-input" placeholder="Pill label (e.g. Morning Walk)" style="flex:1 1 150px;min-width:130px" />
          <select id="new-pill-duration" class="text-input" style="flex:0 0 auto;width:auto" aria-label="Duration">
            <option value="15">15m</option>
            <option value="20">20m</option>
            <option value="30" selected>30m</option>
            <option value="40">40m</option>
            <option value="45">45m</option>
            <option value="60">60m</option>
            <option value="90">90m</option>
            <option value="120">2h</option>
          </select>
          <select id="new-pill-color" class="text-input" style="flex:0 0 auto;width:auto" aria-label="Colour">
            <option value="sage">Sage</option>
            <option value="ochre">Ochre</option>
            <option value="sky">Sky</option>
            <option value="lavender">Lavender</option>
            <option value="clay">Clay</option>
          </select>
          <select id="new-pill-owner" class="text-input" style="flex:0 0 auto;width:auto" aria-label="Who">
            <option value="me">${escapeHtml(meName)}</option>
            <option value="partner">${escapeHtml(partnerName)}</option>
            <option value="together">${escapeHtml(togetherName)}</option>
          </select>
          <button type="button" class="primary-btn" id="btn-add-new-pill">+ Add Pill</button>
        </div>
        <div style="display:flex;justify-content:flex-end">
          <button type="button" class="cal-layer-btn" id="btn-reset-default-pills">Reset defaults</button>
        </div>
      </div>
    `;

    pillsWrap.querySelectorAll('[data-del-pill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.delPill);
        const updated = getAdhocPills();
        const removed = updated.splice(idx, 1)[0];
        state.settings.adhocPills = updated;
        saveSettings();
        renderAdhocPillsUI();
        if (removed) showToast(`Removed "${removed.label}".`);
      });
    });

    $('btn-done-edit-pills').addEventListener('click', () => {
      state.editingPills = false;
      renderAdhocPillsUI();
    });

    const addPillAction = () => {
      const labelInp = $('new-pill-label');
      const label = labelInp.value.trim();
      if (!label) {
        showToast('Enter a short label for the pill.');
        return;
      }
      const updated = getAdhocPills();
      updated.push({
        label,
        duration: Number($('new-pill-duration').value) || 30,
        color: $('new-pill-color').value || 'sage',
        owner: $('new-pill-owner').value || 'me'
      });
      state.settings.adhocPills = updated;
      saveSettings();
      renderAdhocPillsUI();
      showToast(`Added "${label}" pill.`);
    };

    $('btn-add-new-pill').addEventListener('click', addPillAction);
    $('new-pill-label').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addPillAction();
      }
    });

    $('btn-reset-default-pills').addEventListener('click', () => {
      if (confirm('Restore the 7 starter quick pills?')) {
        state.settings.adhocPills = clone(DEFAULT_ADHOC_PILLS);
        saveSettings();
        renderAdhocPillsUI();
        showToast('Restored default quick pills.');
      }
    });
  }

  function populateBlockModalHelpers() {
    renderAdhocPillsUI();

    // Reusable Library Dropdown
    const libSel = $('block-from-library');
    const items = Object.values(state.library).sort((a, b) => a.title.localeCompare(b.title));
    libSel.innerHTML =
      `<option value="">Choose a saved schedule item…</option>` +
      items.map((i) => `<option value="${escapeHtml(i.id)}">${escapeHtml(i.title)} (${i.duration || 30}m)</option>`).join('');

    libSel.onchange = () => {
      const item = state.library[libSel.value];
      if (!item) return;
      $('block-title-input').value = item.title;
      $('block-duration-input').value = item.duration || 30;
      $('block-owner-select').value = item.owner || 'me';
      $('block-color-select').value = item.color || 'sage';
      state.draftChecklist = (item.checklist || []).map((c) => ({ id: uid('ck'), text: c.text, done: false }));
      state.draftLinkedCards = new Set(item.linkedCardIds || []);
      renderDraftChecklist();
      renderDraftContextPicker();
    };
  }

  function renderDraftChecklist() {
    const wrap = $('block-checklist-editor');
    if (!state.draftChecklist.length) {
      wrap.innerHTML = `<div class="muted-small">No checklist steps yet — add one below.</div>`;
      return;
    }
    wrap.innerHTML = state.draftChecklist
      .map(
        (item, idx) => `
      <div class="checklist-edit-row">
        <input type="text" value="${escapeHtml(item.text)}" data-edit-ck="${idx}" />
        <button type="button" class="icon-btn" data-del-ck="${idx}" aria-label="Remove step">&times;</button>
      </div>`
      )
      .join('');
    wrap.querySelectorAll('[data-edit-ck]').forEach((inp) => {
      inp.addEventListener('input', () => {
        state.draftChecklist[Number(inp.dataset.editCk)].text = inp.value;
      });
    });
    wrap.querySelectorAll('[data-del-ck]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.draftChecklist.splice(Number(btn.dataset.delCk), 1);
        renderDraftChecklist();
      });
    });
  }

  function renderDraftContextPicker() {
    const wrap = $('block-context-picker');
    const cards = Object.values(state.contextCards);
    if (!cards.length) {
      wrap.innerHTML = `<span class="muted-small">Create Context Cards in the Lists tab to link them here.</span>`;
      return;
    }
    wrap.innerHTML = cards
      .map((c) => {
        const selected = state.draftLinkedCards.has(c.id);
        return `<button type="button" class="mini-pill ${selected ? 'selected' : ''}" data-pick-card="${escapeHtml(c.id)}">
          ${escapeHtml(c.icon || '🔗')} ${escapeHtml(c.title)}
        </button>`;
      })
      .join('');
    wrap.querySelectorAll('[data-pick-card]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.pickCard;
        if (state.draftLinkedCards.has(cid)) state.draftLinkedCards.delete(cid);
        else state.draftLinkedCards.add(cid);
        renderDraftContextPicker();
      });
    });
  }

  function openNewBlockModal(startMin = null, prefill = null) {
    state.editingBlockId = null;
    state.editingBlockSourceLibId = null;
    state.editingLibraryId = null;
    state.editingPills = false;
    $('modal-block-title').textContent = 'New Schedule Item';
    $('quick-create-helpers').classList.remove('hidden');
    $('btn-delete-block').classList.add('hidden');
    $('btn-move-tomorrow').classList.add('hidden');

    populateBlockModalHelpers();

    const now = new Date();
    const defaultStart =
      startMin !== null ? startMin : Math.max(DAY_START_MIN, Math.min(DAY_END_MIN - 30, snap10(now.getHours() * 60 + now.getMinutes())));

    $('block-title-input').value = prefill ? prefill.title : '';
    $('block-start-input').value = minsToTimeStr(prefill && prefill.startMin != null ? prefill.startMin : defaultStart);
    $('block-duration-input').value = prefill ? prefill.duration || 30 : 30;
    $('block-owner-select').value = prefill ? prefill.owner || 'me' : 'me';
    $('block-color-select').value = prefill ? prefill.color || 'sage' : 'sage';
    $('block-status-select').value = 'planned';
    $('block-note-input').value = prefill ? prefill.note || '' : '';
    $('block-save-library-cb').checked = false;
    $('block-future-default-cb').checked = false;

    state.draftChecklist = prefill && prefill.checklist ? prefill.checklist.map((c) => ({ ...c })) : [];
    state.draftLinkedCards = new Set(prefill && prefill.linkedCardIds ? prefill.linkedCardIds : []);
    renderDraftChecklist();
    renderDraftContextPicker();
    openModal('modal-block');
  }

  function openEditBlockModal(blockId) {
    const { record } = getDayRecord(state.currentDate);
    const blk = (record.blocks || []).find((b) => b.id === blockId);
    if (!blk) return;

    state.editingBlockId = blk.id;
    state.editingBlockSourceLibId = blk.sourceLibraryId || null;
    state.editingLibraryId = null;
    $('modal-block-title').textContent = 'Block Controls & Details';
    $('quick-create-helpers').classList.add('hidden');
    $('btn-delete-block').classList.remove('hidden');
    $('btn-move-tomorrow').classList.remove('hidden');

    $('block-title-input').value = blk.title || '';
    $('block-start-input').value = minsToTimeStr(blk.startMin);
    $('block-duration-input').value = blk.duration || 30;
    $('block-owner-select').value = blk.owner || 'me';
    $('block-color-select').value = blk.color || 'sage';
    $('block-status-select').value = blk.status || 'planned';
    $('block-note-input').value = blk.note || '';
    $('block-save-library-cb').checked = false;
    $('block-future-default-cb').checked = false;

    state.draftChecklist = (blk.checklist || []).map((c) => ({ ...c }));
    state.draftLinkedCards = new Set(blk.linkedCardIds || []);
    renderDraftChecklist();
    renderDraftContextPicker();
    openModal('modal-block');
  }

  function openEditLibraryModal(libId = null) {
    const existing = libId ? state.library[libId] : null;
    state.editingBlockId = null;
    state.editingBlockSourceLibId = null;
    state.editingLibraryId = libId || '__new__';
    $('modal-block-title').textContent = existing ? 'Edit Saved Routine / Item' : 'New Saved Routine / Item';
    $('quick-create-helpers').classList.add('hidden');
    $('btn-delete-block').classList.toggle('hidden', !existing);
    $('btn-move-tomorrow').classList.add('hidden');

    $('block-title-input').value = existing ? existing.title : '';
    $('block-start-input').value = minsToTimeStr(existing ? existing.defaultStart ?? 8 * 60 : 8 * 60);
    $('block-duration-input').value = existing ? existing.duration || 30 : 30;
    $('block-owner-select').value = existing ? existing.owner || 'me' : 'me';
    $('block-color-select').value = existing ? existing.color || 'sage' : 'sage';
    $('block-status-select').value = 'planned';
    $('block-note-input').value = '';
    $('block-save-library-cb').checked = true;
    $('block-future-default-cb').checked = existing ? !!existing.isFutureDefault : false;

    state.draftChecklist = existing ? (existing.checklist || []).map((c) => ({ ...c })) : [];
    state.draftLinkedCards = new Set(existing ? existing.linkedCardIds || [] : []);
    renderDraftChecklist();
    renderDraftContextPicker();
    openModal('modal-block');
  }

  function saveBlockFromModal() {
    const title = $('block-title-input').value.trim();
    if (!title) {
      showToast('Please give this item a short label.');
      return;
    }

    const pendingStep = $('new-checklist-item-input').value.trim();
    if (pendingStep) {
      state.draftChecklist.push({ id: uid('ck'), text: pendingStep, done: false });
      $('new-checklist-item-input').value = '';
    }

    const startMin = snap10(timeStrToMins($('block-start-input').value));
    const duration = Math.max(10, snap10(Number($('block-duration-input').value) || 30));
    const owner = $('block-owner-select').value;
    const color = $('block-color-select').value;
    const status = $('block-status-select').value;
    const note = $('block-note-input').value.trim();
    const saveToLib = $('block-save-library-cb').checked;
    const makeFutureDefault = $('block-future-default-cb').checked;
    const cleanChecklist = state.draftChecklist.filter((c) => c.text && c.text.trim()).map((c) => ({
      id: c.id || uid('ck'),
      text: c.text.trim(),
      done: !!c.done
    }));
    const linkedCardIds = Array.from(state.draftLinkedCards);

    if (state.editingLibraryId) {
      const libId = state.editingLibraryId === '__new__' ? uid('lib') : state.editingLibraryId;
      saveDoc('library', libId, {
        id: libId,
        title,
        defaultStart: startMin,
        duration,
        owner,
        color,
        isFutureDefault: makeFutureDefault,
        linkedCardIds,
        checklist: cleanChecklist.map((c) => ({ id: c.id, text: c.text, done: false }))
      });
      closeModal('modal-block');
      renderAll();
      showToast('Saved to Reusable Library.');
      return;
    }

    const blockPayload = {
      id: state.editingBlockId || uid('blk'),
      title,
      startMin,
      duration,
      owner,
      color,
      status,
      note,
      checklist: cleanChecklist,
      linkedCardIds
    };
    if (state.editingBlockSourceLibId) {
      blockPayload.sourceLibraryId = state.editingBlockSourceLibId;
    }

    mutateDay(state.currentDate, {
      type: 'upsertBlock',
      block: blockPayload,
      matchSourceLibraryId: state.editingBlockSourceLibId || null
    });

    if (saveToLib || makeFutureDefault) {
      const existingLib = Object.values(state.library).find(
        (i) => i.title.toLowerCase() === title.toLowerCase()
      );
      const libId = existingLib ? existingLib.id : uid('lib');
      saveDoc('library', libId, {
        id: libId,
        title,
        defaultStart: startMin,
        duration,
        owner,
        color,
        isFutureDefault: makeFutureDefault || (existingLib ? !!existingLib.isFutureDefault : false),
        linkedCardIds,
        checklist: cleanChecklist.map((c) => ({ id: uid('ck'), text: c.text, done: false }))
      });
    }

    closeModal('modal-block');
    renderAll();
    showToast(makeFutureDefault ? 'Saved & set as future-day default.' : 'Schedule updated.');
  }

  // =========================================================================
  // CONTEXT CARDS (Living Checklists)
  // =========================================================================
  function renderContextCards() {
    const wrap = $('context-cards-list');
    const cards = Object.values(state.contextCards).sort((a, b) => a.title.localeCompare(b.title));
    if (!cards.length) {
      wrap.innerHTML = `<div class="card-box"><p class="muted-text">No Context Cards yet. Create one for Bunnings, Chemist, Amazon, or Next GP Visit.</p></div>`;
      return;
    }

    wrap.innerHTML = cards
      .map((card) => {
        const itemsHtml = (card.items || [])
          .map(
            (item) => `
          <li class="block-check-item ${item.done ? 'checked' : ''}">
            <input type="checkbox" data-card="${escapeHtml(card.id)}" data-item="${escapeHtml(item.id)}" ${item.done ? 'checked' : ''} />
            <span>${escapeHtml(item.text)}</span>
          </li>`
          )
          .join('');

        return `
        <div class="card-box">
          <div class="card-box-head">
            <div class="card-box-title">${escapeHtml(card.icon || '🔗')} ${escapeHtml(card.title)}</div>
            <div class="btn-group">
              <button type="button" class="chip-btn" data-schedule-card="${escapeHtml(card.id)}" title="Create a schedule block linked to this card">+ Schedule</button>
              <button type="button" class="icon-btn" data-edit-card="${escapeHtml(card.id)}" title="Edit card">&#9998;</button>
            </div>
          </div>
          <ul class="block-checklist">${itemsHtml || '<li class="muted-small">Empty list</li>'}</ul>
          <div class="inline-add-row">
            <input type="text" class="text-input" placeholder="Quick add item…" data-quick-card-input="${escapeHtml(card.id)}" />
            <button type="button" class="chip-btn" data-quick-card-btn="${escapeHtml(card.id)}">Add</button>
          </div>
        </div>`;
      })
      .join('');

    wrap.querySelectorAll('input[data-card]').forEach((cb) => {
      cb.addEventListener('change', () => toggleContextCardItem(cb.dataset.card, cb.dataset.item, cb.checked));
    });
    wrap.querySelectorAll('[data-edit-card]').forEach((btn) => {
      btn.addEventListener('click', () => openContextCardModal(btn.dataset.editCard));
    });
    wrap.querySelectorAll('[data-schedule-card]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const card = state.contextCards[btn.dataset.scheduleCard];
        if (!card) return;
        switchTab('schedule');
        openNewBlockModal(null, {
          title: `${card.title} Run`,
          duration: 60,
          color: 'sky',
          linkedCardIds: [card.id],
          checklist: [{ id: uid('ck'), text: `Check ${card.title} list`, done: false }]
        });
      });
    });
    wrap.querySelectorAll('[data-quick-card-btn]').forEach((btn) => {
      const cid = btn.dataset.quickCardBtn;
      const inp = wrap.querySelector(`[data-quick-card-input="${cid}"]`);
      const doAdd = () => {
        if (!inp.value.trim()) return;
        addItemToContextCard(cid, inp.value.trim());
        inp.value = '';
      };
      btn.addEventListener('click', doAdd);
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          doAdd();
        }
      });
    });
  }

  function toggleContextCardItem(cardId, itemId, checked) {
    const card = state.contextCards[cardId];
    if (!card) return;
    const item = (card.items || []).find((i) => i.id === itemId);
    if (item) item.done = checked;
    persistLocalStore();
    renderContextCards();
    renderSchedule();
    mutateContextCardCloud(cardId, (cloudCard) => {
      const target = cloudCard.items.find((i) => i.id === itemId);
      if (target) target.done = checked;
    });
  }

  function addItemToContextCard(cardId, text) {
    const card = state.contextCards[cardId];
    if (!card) return;
    const newItem = { id: uid('ci'), text, done: false };
    card.items = card.items || [];
    card.items.push(newItem);
    persistLocalStore();
    renderContextCards();
    renderSchedule();
    mutateContextCardCloud(cardId, (cloudCard) => {
      if (!cloudCard.items.some((i) => i.id === newItem.id)) {
        cloudCard.items.push(newItem);
      }
    });
  }

  function openContextCardModal(cardId = null) {
    state.editingContextId = cardId;
    const existing = cardId ? state.contextCards[cardId] : null;
    $('modal-context-title').textContent = existing ? 'Edit Context Card' : 'New Context Card';
    $('context-title-input').value = existing ? existing.title : '';
    $('context-icon-input').value = existing ? existing.icon || '' : '📋';
    $('btn-delete-context').classList.toggle('hidden', !existing);
    state.draftContextItems = existing ? (existing.items || []).map((i) => ({ ...i })) : [];
    renderDraftContextItems();
    openModal('modal-context');
  }

  function renderDraftContextItems() {
    const wrap = $('context-items-editor');
    if (!state.draftContextItems.length) {
      wrap.innerHTML = `<div class="muted-small">Add items you want to remember next time you're in this context.</div>`;
      return;
    }
    wrap.innerHTML = state.draftContextItems
      .map(
        (item, idx) => `
      <div class="checklist-edit-row">
        <input type="text" value="${escapeHtml(item.text)}" data-ctx-edit="${idx}" />
        <button type="button" class="icon-btn" data-ctx-del="${idx}">&times;</button>
      </div>`
      )
      .join('');
    wrap.querySelectorAll('[data-ctx-edit]').forEach((inp) => {
      inp.addEventListener('input', () => {
        state.draftContextItems[Number(inp.dataset.ctxEdit)].text = inp.value;
      });
    });
    wrap.querySelectorAll('[data-ctx-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.draftContextItems.splice(Number(btn.dataset.ctxDel), 1);
        renderDraftContextItems();
      });
    });
  }

  function saveContextCardFromModal() {
    const title = $('context-title-input').value.trim();
    if (!title) {
      showToast('Give this Context Card a name.');
      return;
    }
    const pending = $('new-context-item-input').value.trim();
    if (pending) {
      state.draftContextItems.push({ id: uid('ci'), text: pending, done: false });
      $('new-context-item-input').value = '';
    }
    const id = state.editingContextId || uid('card');
    saveDoc('contextCards', id, {
      id,
      title,
      icon: $('context-icon-input').value.trim() || '🔗',
      items: state.draftContextItems.filter((i) => i.text && i.text.trim())
    });
    closeModal('modal-context');
    renderAll();
    showToast('Context Card saved.');
  }

  // =========================================================================
  // MASTER TO-DO LIST WITH FOCUS LENS
  // =========================================================================
  const WEIGHT = { high: 3, medium: 2, low: 1 };

  function renderTasks() {
    const wrap = $('tasks-list');
    let list = Object.values(state.tasks);

    if (state.taskLens === 'done') {
      list = list.filter((t) => t.done);
    } else {
      list = list.filter((t) => !t.done);
      if (state.taskLens === 'urgent') {
        list.sort(
          (a, b) =>
            (WEIGHT[b.urgency] + WEIGHT[b.importance]) - (WEIGHT[a.urgency] + WEIGHT[a.importance]) ||
            (a.deadline || '9999').localeCompare(b.deadline || '9999')
        );
      } else if (state.taskLens === 'quick') {
        list = list.filter((t) => t.energy === 'low');
      } else if (state.taskLens === 'deadline') {
        list = list.filter((t) => t.deadline).sort((a, b) => a.deadline.localeCompare(b.deadline));
      }
    }

    if (!list.length) {
      wrap.innerHTML = `<div class="card-box"><p class="muted-text">Nothing matching this calm filter right now.</p></div>`;
      return;
    }

    wrap.innerHTML = list
      .map(
        (t) => `
      <div class="card-box">
        <div class="card-box-head">
          <label class="block-check-item ${t.done ? 'checked' : ''}" style="font-weight:600;font-size:14.5px">
            <input type="checkbox" data-toggle-task="${escapeHtml(t.id)}" ${t.done ? 'checked' : ''} />
            <span>${escapeHtml(t.title)}</span>
          </label>
          <div class="btn-group">
            ${!t.done ? `<button type="button" class="chip-btn" data-schedule-task="${escapeHtml(t.id)}">+ Today</button>` : ''}
            <button type="button" class="icon-btn" data-edit-task="${escapeHtml(t.id)}">&#9998;</button>
          </div>
        </div>
        ${t.notes ? `<div class="muted-small">${escapeHtml(t.notes)}</div>` : ''}
        <div class="task-badges">
          <span class="tag-pill ${t.urgency === 'high' ? 'high' : ''}">Urgency: ${escapeHtml(t.urgency)}</span>
          <span class="tag-pill ${t.importance === 'high' ? 'high' : ''}">Importance: ${escapeHtml(t.importance)}</span>
          <span class="tag-pill ${t.energy === 'low' ? 'good' : ''}">Energy: ${escapeHtml(t.energy)}</span>
          ${t.deadline ? `<span class="tag-pill calm">Target: ${escapeHtml(t.deadline)}</span>` : ''}
          ${t.context ? `<span class="tag-pill">@${escapeHtml(t.context)}</span>` : ''}
        </div>
      </div>`
      )
      .join('');

    wrap.querySelectorAll('[data-toggle-task]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const t = state.tasks[cb.dataset.toggleTask];
        if (!t) return;
        t.done = cb.checked;
        saveDoc('tasks', t.id, t);
        renderTasks();
      });
    });
    wrap.querySelectorAll('[data-edit-task]').forEach((btn) => {
      btn.addEventListener('click', () => openTaskModal(btn.dataset.editTask));
    });
    wrap.querySelectorAll('[data-schedule-task]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = state.tasks[btn.dataset.scheduleTask];
        if (!t) return;
        switchTab('schedule');
        openNewBlockModal(null, {
          title: t.title,
          duration: 30,
          color: t.energy === 'low' ? 'sage' : 'ochre',
          note: t.notes || '',
          checklist: [{ id: uid('ck'), text: t.title, done: false }]
        });
      });
    });
  }

  function openTaskModal(taskId = null) {
    state.editingTaskId = taskId;
    const t = taskId ? state.tasks[taskId] : null;
    $('modal-task-title').textContent = t ? 'Edit Task' : 'New Task';
    $('task-title-input').value = t ? t.title : '';
    $('task-urgency-select').value = t ? t.urgency : 'medium';
    $('task-importance-select').value = t ? t.importance : 'medium';
    $('task-deadline-input').value = t ? t.deadline || '' : '';
    $('task-energy-select').value = t ? t.energy || 'medium' : 'medium';
    $('task-context-input').value = t ? t.context || '' : '';
    $('task-notes-input').value = t ? t.notes || '' : '';
    $('btn-delete-task').classList.toggle('hidden', !t);
    openModal('modal-task');
  }

  function saveTaskFromModal() {
    const title = $('task-title-input').value.trim();
    if (!title) {
      showToast('Enter a short task description.');
      return;
    }
    const id = state.editingTaskId || uid('task');
    const prev = state.tasks[id];
    saveDoc('tasks', id, {
      id,
      title,
      urgency: $('task-urgency-select').value,
      importance: $('task-importance-select').value,
      deadline: $('task-deadline-input').value,
      energy: $('task-energy-select').value,
      context: $('task-context-input').value.trim(),
      notes: $('task-notes-input').value.trim(),
      done: prev ? !!prev.done : false
    });
    closeModal('modal-task');
    renderTasks();
    showToast('Task saved.');
  }

  // =========================================================================
  // LIBRARY & PAGE TEMPLATES
  // =========================================================================
  function renderLibrary() {
    const libWrap = $('library-items-list');
    const items = Object.values(state.library).sort((a, b) => (a.defaultStart || 0) - (b.defaultStart || 0));

    libWrap.innerHTML = items.length
      ? items
          .map(
            (item) => `
          <div class="card-box">
            <div class="card-box-head">
              <div>
                <div class="card-box-title">${escapeHtml(item.title)}</div>
                <div class="muted-small">
                  ${minsToFriendly(item.defaultStart ?? 8 * 60)} · ${item.duration || 30}m · ${(item.checklist || []).length} step(s)
                  ${item.isFutureDefault ? ' · <strong style="color:var(--primary)">Future-Day Default</strong>' : ''}
                </div>
              </div>
              <div class="btn-group">
                <button type="button" class="chip-btn" data-drop-lib="${escapeHtml(item.id)}">+ Add to Day</button>
                <button type="button" class="icon-btn" data-edit-lib="${escapeHtml(item.id)}">&#9998;</button>
              </div>
            </div>
            <label class="checkbox-row">
              <input type="checkbox" data-default-lib="${escapeHtml(item.id)}" ${item.isFutureDefault ? 'checked' : ''} />
              <span class="muted-small">Auto-populate at ${minsToFriendly(item.defaultStart ?? 8 * 60)} on future days</span>
            </label>
          </div>`
          )
          .join('')
      : `<div class="card-box"><p class="muted-text">No saved routines yet.</p></div>`;

    libWrap.querySelectorAll('[data-drop-lib]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = state.library[btn.dataset.dropLib];
        if (!item) return;
        const newBlock = {
          id: uid('blk'),
          title: item.title,
          startMin: item.defaultStart ?? 9 * 60,
          duration: item.duration || 30,
          owner: item.owner || 'me',
          color: item.color || 'sage',
          status: 'planned',
          note: '',
          linkedCardIds: [...(item.linkedCardIds || [])],
          checklist: (item.checklist || []).map((c) => ({ id: uid('ck'), text: c.text, done: false }))
        };
        mutateDay(state.currentDate, { type: 'upsertBlock', block: newBlock });
        switchTab('schedule');
        renderSchedule();
        showToast(`Added "${item.title}" to ${friendlyDateLabel(state.currentDate)}.`);
      });
    });

    libWrap.querySelectorAll('[data-edit-lib]').forEach((btn) => {
      btn.addEventListener('click', () => openEditLibraryModal(btn.dataset.editLib));
    });

    libWrap.querySelectorAll('[data-default-lib]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const item = state.library[cb.dataset.defaultLib];
        if (!item) return;
        item.isFutureDefault = cb.checked;
        saveDoc('library', item.id, item);
        renderLibrary();
        renderSchedule();
      });
    });

    const tplWrap = $('page-templates-list');
    const tplSelect = $('quick-template-select');
    const templates = Object.values(state.templates).sort((a, b) => a.name.localeCompare(b.name));

    tplSelect.innerHTML =
      `<option value="">Apply a Page Template…</option>` +
      templates.map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`).join('');

    tplWrap.innerHTML = templates.length
      ? templates
          .map(
            (t) => `
          <div class="card-box">
            <div class="card-box-head">
              <div>
                <div class="card-box-title">${escapeHtml(t.name)}</div>
                <div class="muted-small">${escapeHtml(t.description || `${(t.blocks || []).length} schedule blocks`)}</div>
              </div>
              <div class="btn-group">
                <button type="button" class="primary-btn" data-apply-tpl="${escapeHtml(t.id)}">Apply</button>
                <button type="button" class="icon-btn" data-del-tpl="${escapeHtml(t.id)}" title="Delete template">&times;</button>
              </div>
            </div>
          </div>`
          )
          .join('')
      : `<div class="card-box"><p class="muted-text">No Page Templates saved yet.</p></div>`;

    tplWrap.querySelectorAll('[data-apply-tpl]').forEach((btn) => {
      btn.addEventListener('click', () => applyPageTemplate(btn.dataset.applyTpl));
    });
    tplWrap.querySelectorAll('[data-del-tpl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (confirm('Delete this Page Template?')) {
          deleteDoc('templates', btn.dataset.delTpl);
          renderLibrary();
        }
      });
    });
  }

  function applyPageTemplate(templateId) {
    const tpl = state.templates[templateId];
    if (!tpl) return;
    const { record } = getDayRecord(state.currentDate);
    let replace = true;
    if (record.blocks && record.blocks.length) {
      replace = confirm(
        `Apply "${tpl.name}" to ${friendlyDateLabel(state.currentDate)}?\n\nOK = Replace today's flexible schedule blocks (Google Calendar stays untouched)\nCancel = Keep existing blocks and cancel`
      );
      if (!replace) return;
    }

    const newBlocks = (tpl.blocks || []).map((b) => ({
      id: uid('blk'),
      title: b.title,
      startMin: b.startMin,
      duration: b.duration || 30,
      owner: b.owner || 'me',
      color: b.color || 'sage',
      status: 'planned',
      note: '',
      linkedCardIds: [...(b.linkedCardIds || [])],
      checklist: (b.checklist || []).map((c) => ({ id: uid('ck'), text: c.text, done: false }))
    }));

    mutateDay(state.currentDate, {
      type: 'replaceDay',
      blocks: newBlocks,
      templateApplied: tpl.name
    });
    switchTab('schedule');
    renderSchedule();
    showToast(`Applied "${tpl.name}" (calendar untouched).`);
  }

  function saveCurrentDayAsTemplate() {
    const { record } = getDayRecord(state.currentDate);
    if (!record.blocks || !record.blocks.length) {
      showToast('Add at least one schedule item to this day before saving it as a template.');
      return;
    }
    const name = prompt('Name this Page Template (e.g., Ordinary Day at Home, Bushcare Day, Quiet Recovery Day):');
    if (!name || !name.trim()) return;
    const id = uid('tpl');
    saveDoc('templates', id, {
      id,
      name: name.trim(),
      description: `${record.blocks.length} blocks saved from ${friendlyDateLabel(state.currentDate)}`,
      blocks: record.blocks.map((b) => ({
        title: b.title,
        startMin: b.startMin,
        duration: b.duration || 30,
        owner: b.owner || 'me',
        color: b.color || 'sage',
        linkedCardIds: [...(b.linkedCardIds || [])],
        checklist: (b.checklist || []).map((c) => ({ id: uid('ck'), text: c.text, done: false }))
      }))
    });
    renderLibrary();
    showToast(`Saved Page Template "${name.trim()}".`);
  }

  // =========================================================================
  // AUTOMATIC SEARCHABLE DAILY LOG + BACKUP/RESTORE
  // =========================================================================
  function renderLog() {
    const query = ($('log-search-input').value || '').trim().toLowerCase();
    const statusFilter = $('log-status-filter').value;
    const wrap = $('daily-log-results');

    const sortedDates = Object.keys(state.days).sort((a, b) => b.localeCompare(a));
    const entries = [];

    sortedDates.forEach((dateKey) => {
      const day = state.days[dateKey];
      (day.blocks || []).forEach((blk) => {
        if (statusFilter !== 'all' && (blk.status || 'planned') !== statusFilter) return;
        const checklistStr = (blk.checklist || []).map((c) => c.text).join(' ');
        const cardsStr = (blk.linkedCardIds || [])
          .map((cid) => (state.contextCards[cid] ? state.contextCards[cid].title : ''))
          .join(' ');
        const haystack = `${dateKey} ${blk.title} ${blk.note || ''} ${checklistStr} ${cardsStr}`.toLowerCase();
        if (!query || haystack.includes(query)) {
          entries.push({ dateKey, blk });
        }
      });
    });

    if (!entries.length) {
      wrap.innerHTML = `<div class="card-box"><p class="muted-text">No log entries match your search yet.</p></div>`;
      return;
    }

    wrap.innerHTML = entries
      .slice(0, 80)
      .map(({ dateKey, blk }) => {
        const doneCount = (blk.checklist || []).filter((c) => c.done).length;
        const totalCount = (blk.checklist || []).length;
        return `
        <div class="card-box">
          <div class="card-box-head">
            <div>
              <div class="card-box-title">${escapeHtml(blk.title)}</div>
              <div class="muted-small">${escapeHtml(dateKey)} · ${minsToFriendly(blk.startMin)} (${blk.duration || 30}m)</div>
            </div>
            <button type="button" class="chip-btn" data-jump-date="${escapeHtml(dateKey)}">Open Day</button>
          </div>
          ${blk.note ? `<div style="font-size:13.5px">${escapeHtml(blk.note)}</div>` : ''}
          <div class="task-badges">
            <span class="tag-pill ${blk.status === 'done' ? 'good' : blk.status === 'adjusted' ? 'calm' : ''}">${escapeHtml(blk.status || 'planned')}</span>
            ${totalCount ? `<span class="tag-pill">${doneCount}/${totalCount} steps checked</span>` : ''}
          </div>
        </div>`;
      })
      .join('');

    wrap.querySelectorAll('[data-jump-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.currentDate = btn.dataset.jumpDate;
        switchTab('schedule');
        fetchGcalEventsForDate(state.currentDate);
        renderSchedule();
      });
    });
  }

  function exportBackupJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'SteadyFlow',
      days: state.days,
      contextCards: state.contextCards,
      tasks: state.tasks,
      library: state.library,
      templates: state.templates,
      settings: state.settings
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `steadyflow-backup-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON downloaded.');
  }

  function importBackupJson(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed || typeof parsed !== 'object') throw new Error('Invalid JSON');
        if (parsed.days) state.days = parsed.days;
        if (parsed.contextCards) state.contextCards = parsed.contextCards;
        if (parsed.tasks) state.tasks = parsed.tasks;
        if (parsed.library) state.library = parsed.library;
        if (parsed.templates) state.templates = parsed.templates;
        if (parsed.settings) state.settings = Object.assign(state.settings, parsed.settings);
        persistLocalStore();
        renderAll();
        showToast('Backup restored locally.');
      } catch (e) {
        showToast('Could not read that backup file.');
      }
    };
    reader.readAsText(file);
  }

  // =========================================================================
  // NAVIGATION, THEME & EVENT WIRING
  // =========================================================================
  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.tab-view').forEach((v) => v.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
    $(`view-${tab}`).classList.add('active');
    document.querySelector(`.nav-btn[data-tab="${tab}"]`).classList.add('active');
    if (tab === 'log') renderLog();
  }

  function applyTheme() {
    const isDark = state.settings.theme === 'dark';
    document.body.classList.toggle('theme-dark', isDark);
    $('btn-theme-toggle').textContent = isDark ? 'Light Mode' : 'Night Mode';
  }

  function renderAll() {
    renderSchedule();
    renderContextCards();
    renderTasks();
    renderLibrary();
    renderLog();
  }

  function bindEvents() {
    if (CFG.memberNames) {
      $('filter-me-label').textContent = CFG.memberNames.me || 'Mine';
      $('filter-partner-label').textContent = CFG.memberNames.partner || 'Partner';
      $('filter-together-label').textContent = CFG.memberNames.together || 'Together';
    }

    $('sync-dot').style.cursor = 'pointer';
    $('sync-dot').addEventListener('click', () => {
      if (state.cloudMode && state.firebaseUser) {
        attachFirestoreListeners();
        forceCloudRefresh(true);
      } else {
        openModal('modal-sync');
      }
    });

    $('btn-prev-day').addEventListener('click', () => {
      state.currentDate = shiftDateKey(state.currentDate, -1);
      state.expandedCalIds.clear();
      fetchGcalEventsForDate(state.currentDate);
      renderSchedule();
    });
    $('btn-next-day').addEventListener('click', () => {
      state.currentDate = shiftDateKey(state.currentDate, 1);
      state.expandedCalIds.clear();
      fetchGcalEventsForDate(state.currentDate);
      renderSchedule();
    });
    $('btn-date-label').addEventListener('click', () => {
      state.currentDate = todayKey();
      state.expandedCalIds.clear();
      fetchGcalEventsForDate(state.currentDate);
      renderSchedule();
      showToast('Jumped to Today');
    });
    $('btn-quick-add').addEventListener('click', () => openNewBlockModal(null));

    $('btn-toggle-controls').addEventListener('click', () => {
      state.controlsOpen = !state.controlsOpen;
      $('global-controls').classList.toggle('hidden', !state.controlsOpen);
      $('btn-toggle-controls').setAttribute('aria-expanded', String(state.controlsOpen));
      $('controls-caret').innerHTML = state.controlsOpen ? '&#9652;' : '&#9662;';
    });

    $('btn-ripple-10').addEventListener('click', () => applyRipple(10, false));
    $('btn-ripple-30').addEventListener('click', () => applyRipple(30, false));
    $('btn-reset-breathe').addEventListener('click', () => applyRipple(20, true));

    document.querySelectorAll('[data-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.zoom = Number(btn.dataset.zoom);
        document.querySelectorAll('[data-zoom]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderSchedule();
      });
    });

    document.querySelectorAll('[data-owner]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.ownerFilter = btn.dataset.owner;
        document.querySelectorAll('[data-owner]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderSchedule();
      });
    });

    $('quick-template-select').addEventListener('change', (e) => {
      if (e.target.value) {
        applyPageTemplate(e.target.value);
        e.target.value = '';
      }
    });
    $('btn-save-day-template').addEventListener('click', saveCurrentDayAsTemplate);
    $('btn-save-template-from-tab').addEventListener('click', saveCurrentDayAsTemplate);

    $('btn-cloud-auth').addEventListener('click', () => openModal('modal-sync'));
    $('btn-gcal-connect').addEventListener('click', () => {
      if (state.gcalToken) openModal('modal-sync');
      else connectGoogleCalendar();
    });
    $('btn-gcal-refresh').addEventListener('click', () => {
      fetchGcalEventsForDate(state.currentDate, true);
      showToast('Refreshing Google Calendar…');
    });
    $('btn-theme-toggle').addEventListener('click', () => {
      state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
      applyTheme();
      saveSettings();
    });

    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.querySelectorAll('.subtab-bar').forEach((bar) => {
      bar.querySelectorAll('.subtab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const parent = bar.parentElement;
          bar.querySelectorAll('.subtab-btn').forEach((b) => b.classList.remove('active'));
          parent.querySelectorAll('.subtab-panel').forEach((p) => p.classList.remove('active'));
          btn.classList.add('active');
          $(`subtab-${btn.dataset.subtab}`).classList.add('active');
        });
      });
    });

    document.querySelectorAll('.lens-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.taskLens = btn.dataset.lens;
        document.querySelectorAll('.lens-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderTasks();
      });
    });

    document.querySelectorAll('.modal-close').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) bg.classList.add('hidden');
      });
    });

    document.querySelectorAll('[data-nudge-start]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = timeStrToMins($('block-start-input').value);
        $('block-start-input').value = minsToTimeStr(cur + Number(btn.dataset.nudgeStart));
      });
    });
    document.querySelectorAll('[data-nudge-dur]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = Number($('block-duration-input').value) || 30;
        $('block-duration-input').value = Math.max(10, cur + Number(btn.dataset.nudgeDur));
      });
    });

    const addChecklistStep = () => {
      const inp = $('new-checklist-item-input');
      const val = inp.value.trim();
      if (!val) return;
      state.draftChecklist.push({ id: uid('ck'), text: val, done: false });
      inp.value = '';
      renderDraftChecklist();
    };
    $('btn-add-checklist-item').addEventListener('click', addChecklistStep);
    $('new-checklist-item-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addChecklistStep();
      }
    });

    $('btn-save-block').addEventListener('click', saveBlockFromModal);

    $('btn-delete-block').addEventListener('click', () => {
      if (state.editingLibraryId && state.editingLibraryId !== '__new__') {
        deleteDoc('library', state.editingLibraryId);
        closeModal('modal-block');
        renderAll();
        showToast('Removed from Library.');
        return;
      }
      if (!state.editingBlockId) return;
      mutateDay(state.currentDate, {
        type: 'deleteBlock',
        blockId: state.editingBlockId,
        sourceLibraryId: state.editingBlockSourceLibId || null
      });
      closeModal('modal-block');
      renderAll();
      showToast('Schedule item removed.');
    });

    $('btn-move-tomorrow').addEventListener('click', () => {
      if (!state.editingBlockId) return;
      const { record } = getDayRecord(state.currentDate);
      const blk = (record.blocks || []).find((b) => b.id === state.editingBlockId);
      if (!blk) return;

      mutateDay(state.currentDate, {
        type: 'deleteBlock',
        blockId: blk.id,
        sourceLibraryId: blk.sourceLibraryId || null
      });

      const tmrwKey = shiftDateKey(state.currentDate, 1);
      const movedBlk = clone(blk);
      if (movedBlk.id.startsWith('def_')) movedBlk.id = uid('blk');
      delete movedBlk.sourceLibraryId;
      movedBlk.status = 'planned';

      mutateDay(tmrwKey, { type: 'upsertBlock', block: movedBlk });

      closeModal('modal-block');
      renderAll();
      showToast('Moved gently to tomorrow.');
    });

    $('btn-watch-ping').addEventListener('click', () => {
      const title = $('block-title-input').value.trim() || 'SteadyFlow Block';
      const startMin = snap10(timeStrToMins($('block-start-input').value));
      const duration = Math.max(10, Number($('block-duration-input').value) || 30);
      pushWatchReminderForBlock({ title, startMin, duration, checklist: state.draftChecklist });
    });

    $('btn-new-context-card').addEventListener('click', () => openContextCardModal(null));
    const addCtxItem = () => {
      const inp = $('new-context-item-input');
      if (!inp.value.trim()) return;
      state.draftContextItems.push({ id: uid('ci'), text: inp.value.trim(), done: false });
      inp.value = '';
      renderDraftContextItems();
    };
    $('btn-add-context-item').addEventListener('click', addCtxItem);
    $('new-context-item-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addCtxItem();
      }
    });
    $('btn-save-context').addEventListener('click', saveContextCardFromModal);
    $('btn-delete-context').addEventListener('click', () => {
      if (!state.editingContextId) return;
      if (confirm('Delete this Context Card?')) {
        deleteDoc('contextCards', state.editingContextId);
        closeModal('modal-context');
        renderAll();
      }
    });

    $('btn-new-task').addEventListener('click', () => openTaskModal(null));
    $('btn-save-task').addEventListener('click', saveTaskFromModal);
    $('btn-delete-task').addEventListener('click', () => {
      if (!state.editingTaskId) return;
      deleteDoc('tasks', state.editingTaskId);
      closeModal('modal-task');
      renderTasks();
    });

    $('btn-new-library-item').addEventListener('click', () => openEditLibraryModal(null));

    $('log-search-input').addEventListener('input', renderLog);
    $('log-status-filter').addEventListener('change', renderLog);
    $('btn-export-json').addEventListener('click', exportBackupJson);
    $('input-import-json').addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) importBackupJson(e.target.files[0]);
      e.target.value = '';
    });

    $('btn-firebase-signin').addEventListener('click', signInFirebase);
    $('btn-firebase-signout').addEventListener('click', () => {
      if (window.firebase && firebase.auth) firebase.auth().signOut();
    });
    $('btn-modal-gcal-connect').addEventListener('click', connectGoogleCalendar);
    $('btn-modal-gcal-disconnect').addEventListener('click', disconnectGoogleCalendar);

    $('btn-clear-today').addEventListener('click', () => {
      if (confirm(`Clear all flexible blocks on ${friendlyDateLabel(state.currentDate)}?`)) {
        mutateDay(state.currentDate, { type: 'replaceDay', blocks: [] });
        closeModal('modal-sync');
        renderSchedule();
        showToast('Cleared flexible blocks for this day.');
      }
    });

    $('btn-reset-demo').addEventListener('click', () => {
      if (confirm('Reset local storage back to starter data? (Does not affect cloud data if signed out)')) {
        localStorage.removeItem(LOCAL_STORAGE_KEY);
        localStorage.removeItem(PENDING_OPS_KEY);
        loadLocalStore();
        closeModal('modal-sync');
        renderAll();
        showToast('Local data reset.');
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        state.lastHiddenAt = Date.now();
        return;
      }
      if (state.cloudMode && state.firebaseUser) {
        const awayMs = state.lastHiddenAt ? Date.now() - state.lastHiddenAt : 0;
        if (awayMs > 8000) {
          attachFirestoreListeners();
        }
        forceCloudRefresh(false);
      }
    });

    window.addEventListener('online', () => {
      if (state.cloudMode && state.firebaseUser) {
        attachFirestoreListeners();
        forceCloudRefresh(false);
      }
    });
  }

  // =========================================================================
  // BOOT
  // =========================================================================
  function boot() {
    loadLocalStore();
    applyTheme();
    bindEvents();
    renderAll();
    initFirebaseIfConfigured();
    restoreCachedGcalToken();

    setInterval(() => {
      if (state.activeTab === 'schedule' && state.currentDate === todayKey()) {
        renderSchedule();
      }
    }, 60000);

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    setTimeout(() => {
      const scrollEl = $('timeline-scroll');
      const pxPerHour = ZOOM_PX_PER_HOUR[state.zoom] || 132;
      const nowH = new Date().getHours();
      const targetHour = Math.max(CFG.dayStartHour ?? 6, Math.min(nowH - 1, 18));
      scrollEl.scrollTop = Math.max(0, (targetHour - (CFG.dayStartHour ?? 6)) * pxPerHour);
    }, 60);
  }

  document.addEventListener('DOMContentLoaded', boot);
})();