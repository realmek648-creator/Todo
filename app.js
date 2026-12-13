/**
 * Microsoft To Do Inspired Task & Focus Manager (v2)
 * Clean, modular Vanilla ES6+ JavaScript with localStorage persistence.
 */

(() => {
  'use strict';

  const STORAGE_KEY = 'ms_todo_clone_state_v1';

  const ACCENT_COLORS = [
    { name: 'Blue', hex: '#2564cf' },
    { name: 'Indigo', hex: '#5c2d91' },
    { name: 'Magenta', hex: '#c239b3' },
    { name: 'Crimson', hex: '#c4314b' },
    { name: 'Orange', hex: '#ca5010' },
    { name: 'Green', hex: '#107c10' },
    { name: 'Teal', hex: '#038387' },
    { name: 'Slate', hex: '#5c5a58' }
  ];

  const SMART_LISTS = [
    { id: 'my-day', name: 'My Day', color: '#2564cf' },
    { id: 'today', name: 'Today', color: '#2564cf' },
    { id: 'tomorrow', name: 'Tomorrow', color: '#038387' },
    { id: 'important', name: 'Important', color: '#c4314b' },
    { id: 'planned', name: 'Planned', color: '#038387' },
    { id: 'tasks', name: 'Tasks', color: '#2564cf' },
    { id: 'notes', name: 'Notes', color: '#ca5010' }
  ];

  const PRIORITY_WEIGHT = { high: 3, medium: 2, low: 1, none: 0 };
  const FOCUS_DURATIONS = { focus: 25 * 60, short: 5 * 60, long: 15 * 60 };

  // =========================================================================
  // Date & Utility Helpers
  // =========================================================================

  function toLocalISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getTodayISO() {
    return toLocalISODate(new Date());
  }

  function addDaysISO(days, baseISO = null) {
    const d = baseISO ? parseLocalISO(baseISO) || new Date() : new Date();
    d.setDate(d.getDate() + days);
    return toLocalISODate(d);
  }

  function addMonthsISO(months, baseISO = null) {
    const d = baseISO ? parseLocalISO(baseISO) || new Date() : new Date();
    d.setMonth(d.getMonth() + months);
    return toLocalISODate(d);
  }

  function getNextRepeatDate(repeat, currentDueISO) {
    const base = currentDueISO || getTodayISO();
    if (repeat === 'daily') return addDaysISO(1, base);
    if (repeat === 'weekly') return addDaysISO(7, base);
    if (repeat === 'monthly') return addMonthsISO(1, base);
    return null;
  }

  function parseLocalISO(iso) {
    if (!iso || typeof iso !== 'string') return null;
    const parts = iso.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function formatTodayBanner() {
    return new Date().toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric'
    });
  }

  function formatDueDate(iso) {
    const target = parseLocalISO(iso);
    if (!target) return null;

    const todayStr = getTodayISO();
    const tomorrowStr = addDaysISO(1);
    const yesterdayStr = addDaysISO(-1);

    if (iso === todayStr) return { label: 'Today', isOverdue: false, isToday: true };
    if (iso === tomorrowStr) return { label: 'Tomorrow', isOverdue: false, isToday: false };
    if (iso === yesterdayStr) return { label: 'Yesterday', isOverdue: true, isToday: false };

    const isOverdue = iso < todayStr;
    const sameYear = target.getFullYear() === new Date().getFullYear();
    const label = target.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      ...(sameYear ? {} : { year: 'numeric' })
    });

    return { label, isOverdue, isToday: false };
  }

  function formatCreatedDate(timestamp) {
    const d = new Date(timestamp);
    return `Created ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
  }

  function generateId(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function hexToRgba(hex, alpha) {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function playFocusChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      [523.25, 659.25].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.08, ctx.currentTime + i * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.18 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.18);
        osc.stop(ctx.currentTime + i * 0.18 + 0.46);
      });
    } catch (err) {
      // Audio playback blocked or unsupported; fail silently.
    }
  }

  // =========================================================================
  // SVG Icon Templates
  // =========================================================================

  const ICONS = {
    sun: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path></svg>`,
    moon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`,
    starOutline: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`,
    starFilled: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`,
    calendar: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>`,
    home: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>`,
    list: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>`,
    search: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>`,
    check: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`,
    checkSmall: `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`,
    edit: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>`,
    trash: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`,
    closeSmall: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`,
    note: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>`,
    steps: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>`,
    repeat: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>`
  };

  function getSmartListIcon(id) {
    switch (id) {
      case 'my-day': return ICONS.sun;
      case 'today': return ICONS.calendar;
      case 'tomorrow': return ICONS.calendar;
      case 'important': return ICONS.starOutline;
      case 'planned': return ICONS.calendar;
      case 'notes': return ICONS.note.replace('width="12" height="12"', 'width="19" height="19"');
      default: return ICONS.home;
    }
  }

  // =========================================================================
  // State & Persistence
  // =========================================================================

  function normalizeTask(t) {
    return {
      ...t,
      priority: t.priority || 'none',
      repeat: t.repeat || 'none',
      tags: Array.isArray(t.tags) ? t.tags : [],
      steps: Array.isArray(t.steps) ? t.steps : [],
      notes: t.notes || ''
    };
  }

  function createInitialData() {
    const now = Date.now();
    const sampleListId = 'list_product_launch';

    return {
      activeListId: 'my-day',
      theme: 'light',
      compact: false,
      sortBy: 'default',
      focusSessions: { date: getTodayISO(), count: 0 },
      dailyNotes: {},
      completedExpanded: {},
      customLists: [
        {
          id: sampleListId,
          name: 'Product Launch',
          color: '#5c2d91',
          createdAt: now - 86400000
        }
      ],
      tasks: [
        {
          id: 'task_sample_1',
          title: 'Finalize Q1 launch checklist & timeline',
          listId: sampleListId,
          completed: false,
          important: true,
          isMyDay: true,
          dueDate: getTodayISO(),
          priority: 'high',
          repeat: 'none',
          tags: ['launch', 'work'],
          notes: 'Coordinate final sign-off with design and engineering before Friday.',
          createdAt: now - 7200000,
          steps: [
            { id: 'step_1', title: 'Audit landing page copy', completed: true },
            { id: 'step_2', title: 'Verify analytics tracking events', completed: true },
            { id: 'step_3', title: 'Schedule social media announcement', completed: false },
            { id: 'step_4', title: 'Send press kit to partners', completed: false }
          ]
        },
        {
          id: 'task_sample_2',
          title: 'Review design system accessibility contrast',
          listId: sampleListId,
          completed: false,
          important: false,
          isMyDay: true,
          dueDate: addDaysISO(1),
          priority: 'medium',
          repeat: 'weekly',
          tags: ['design'],
          notes: 'Verify WCAG AA contrast ratios across primary buttons and badges.',
          createdAt: now - 5400000,
          steps: []
        },
        {
          id: 'task_sample_3',
          title: 'Book dentist checkup appointment',
          listId: 'tasks',
          completed: false,
          important: true,
          isMyDay: false,
          dueDate: addDaysISO(4),
          priority: 'low',
          repeat: 'none',
          tags: ['health'],
          notes: '',
          createdAt: now - 3600000,
          steps: []
        },
        {
          id: 'task_sample_4',
          title: 'Organize desktop workspace & archive old files',
          listId: 'tasks',
          completed: false,
          important: false,
          isMyDay: false,
          dueDate: null,
          priority: 'none',
          repeat: 'monthly',
          tags: ['routine'],
          notes: 'Move Q4 assets into the shared archive folder.',
          createdAt: now - 1800000,
          steps: [
            { id: 'step_5', title: 'Clear Downloads folder', completed: false },
            { id: 'step_6', title: 'Back up project assets', completed: false }
          ]
        }
      ]
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const initial = createInitialData();
        saveState(initial);
        return initial;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.customLists)) {
        return createInitialData();
      }
      const today = getTodayISO();
      const savedSessions = parsed.focusSessions && parsed.focusSessions.date === today
        ? parsed.focusSessions
        : { date: today, count: 0 };
      return {
        activeListId: parsed.activeListId || 'my-day',
        theme: parsed.theme === 'dark' ? 'dark' : 'light',
        compact: Boolean(parsed.compact),
        sortBy: parsed.sortBy || 'default',
        focusSessions: savedSessions,
        dailyNotes: parsed.dailyNotes || {},
        completedExpanded: parsed.completedExpanded || {},
        customLists: parsed.customLists,
        tasks: parsed.tasks.map(normalizeTask)
      };
    } catch (err) {
      return createInitialData();
    }
  }

  function saveState(data = state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (err) {
      // Storage unavailable; continue in memory.
    }
  }

  let state = loadState();
  let selectedTaskId = null;
  let searchQuery = '';
  let activeTagFilter = null;
  let newListColor = ACCENT_COLORS[0].hex;
  let quickAddMyDay = state.activeListId === 'my-day';
  let quickAddDueDate = state.activeListId === 'planned' ? getTodayISO() : '';
  let deletedTaskBuffer = null;
  let clearedTasksBuffer = null;
  let draggedTaskId = null;
  let selectedNotesDate = getTodayISO();
  const expandedInlineSteps = new Set();
  let toastTimer = null;

  // Focus Pomodoro Timer State
  let focusMode = 'focus';
  let focusSecondsLeft = FOCUS_DURATIONS.focus;
  let focusRunning = false;
  let focusInterval = null;
  let focusTaskTitle = '';

  // =========================================================================
  // DOM Elements
  // =========================================================================

  const els = {
    sidebar: document.getElementById('sidebar'),
    sidebarBackdrop: document.getElementById('sidebarBackdrop'),
    openSidebarBtn: document.getElementById('openSidebarBtn'),
    closeSidebarBtn: document.getElementById('closeSidebarBtn'),
    compactBtn: document.getElementById('compactBtn'),
    shortcutsBtn: document.getElementById('shortcutsBtn'),
    statsBtn: document.getElementById('statsBtn'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    backupBtn: document.getElementById('backupBtn'),
    searchInput: document.getElementById('searchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    smartListsNav: document.getElementById('smartListsNav'),
    customListsNav: document.getElementById('customListsNav'),
    sidebarTagsWrap: document.getElementById('sidebarTagsWrap'),
    sidebarTagsList: document.getElementById('sidebarTagsList'),
    newListForm: document.getElementById('newListForm'),
    newListInput: document.getElementById('newListInput'),
    newListColorBtn: document.getElementById('newListColorBtn'),
    newListColorPopover: document.getElementById('newListColorPopover'),

    headerIcon: document.getElementById('headerIcon'),
    listTitle: document.getElementById('listTitle'),
    listSubtitle: document.getElementById('listSubtitle'),
    listProgressWrap: document.getElementById('listProgressWrap'),
    listProgressFill: document.getElementById('listProgressFill'),
    listProgressLabel: document.getElementById('listProgressLabel'),
    sortSelect: document.getElementById('sortSelect'),
    toggleFocusTimerBtn: document.getElementById('toggleFocusTimerBtn'),
    focusHeaderLabel: document.getElementById('focusHeaderLabel'),
    headerActions: document.getElementById('headerActions'),

    focusBar: document.getElementById('focusBar'),
    focusTaskName: document.getElementById('focusTaskName'),
    focusSessionsBadge: document.getElementById('focusSessionsBadge'),
    focusClock: document.getElementById('focusClock'),
    focusStartPauseBtn: document.getElementById('focusStartPauseBtn'),
    focusResetBtn: document.getElementById('focusResetBtn'),
    focusCloseBtn: document.getElementById('focusCloseBtn'),

    notesView: document.getElementById('notesView'),
    notesPrevDayBtn: document.getElementById('notesPrevDayBtn'),
    notesNextDayBtn: document.getElementById('notesNextDayBtn'),
    notesDateDisplay: document.getElementById('notesDateDisplay'),
    notesDateInput: document.getElementById('notesDateInput'),
    notesTodayBtn: document.getElementById('notesTodayBtn'),
    dailyNoteForm: document.getElementById('dailyNoteForm'),
    dailyNoteInput: document.getElementById('dailyNoteInput'),
    dailyNotesList: document.getElementById('dailyNotesList'),
    taskScrollRegion: document.getElementById('taskScrollRegion'),
    activeTaskList: document.getElementById('activeTaskList'),
    emptyState: document.getElementById('emptyState'),
    emptyIllustration: document.getElementById('emptyIllustration'),
    emptyTitle: document.getElementById('emptyTitle'),
    emptyDesc: document.getElementById('emptyDesc'),
    completedSection: document.getElementById('completedSection'),
    completedToggleBtn: document.getElementById('completedToggleBtn'),
    clearCompletedBtn: document.getElementById('clearCompletedBtn'),
    completedCount: document.getElementById('completedCount'),
    completedTaskList: document.getElementById('completedTaskList'),

    quickAddWrapper: document.getElementById('quickAddWrapper'),
    quickAddForm: document.getElementById('quickAddForm'),
    quickAddInput: document.getElementById('quickAddInput'),
    quickMyDayBtn: document.getElementById('quickMyDayBtn'),
    quickDueDateLabel: document.getElementById('quickDueDateLabel'),
    quickDueDateText: document.getElementById('quickDueDateText'),
    quickDueDateInput: document.getElementById('quickDueDateInput'),
    quickDueDateClear: document.getElementById('quickDueDateClear'),
    quickPrioritySelect: document.getElementById('quickPrioritySelect'),

    detailDrawer: document.getElementById('detailDrawer'),
    closeDrawerBtn: document.getElementById('closeDrawerBtn'),
    drawerFocusBtn: document.getElementById('drawerFocusBtn'),
    drawerTaskCheckbox: document.getElementById('drawerTaskCheckbox'),
    drawerTitleInput: document.getElementById('drawerTitleInput'),
    drawerStarBtn: document.getElementById('drawerStarBtn'),
    drawerStepsProgress: document.getElementById('drawerStepsProgress'),
    drawerStepsFill: document.getElementById('drawerStepsFill'),
    drawerStepsLabel: document.getElementById('drawerStepsLabel'),
    drawerStepsList: document.getElementById('drawerStepsList'),
    addStepForm: document.getElementById('addStepForm'),
    addStepInput: document.getElementById('addStepInput'),
    addStepBtn: document.getElementById('addStepBtn'),
    drawerMyDayBtn: document.getElementById('drawerMyDayBtn'),
    drawerMyDayLabel: document.getElementById('drawerMyDayLabel'),
    drawerDueDateInput: document.getElementById('drawerDueDateInput'),
    drawerDueDateLabel: document.getElementById('drawerDueDateLabel'),
    drawerClearDateBtn: document.getElementById('drawerClearDateBtn'),
    drawerRepeatSelect: document.getElementById('drawerRepeatSelect'),
    drawerPrioritySelect: document.getElementById('drawerPrioritySelect'),
    drawerListSelect: document.getElementById('drawerListSelect'),
    drawerTagsList: document.getElementById('drawerTagsList'),
    addTagForm: document.getElementById('addTagForm'),
    addTagInput: document.getElementById('addTagInput'),
    drawerNotesInput: document.getElementById('drawerNotesInput'),
    drawerCreatedText: document.getElementById('drawerCreatedText'),
    drawerCopyBtn: document.getElementById('drawerCopyBtn'),
    drawerDuplicateBtn: document.getElementById('drawerDuplicateBtn'),
    drawerDeleteBtn: document.getElementById('drawerDeleteBtn'),

    modalOverlay: document.getElementById('modalOverlay'),
    modalTitle: document.getElementById('modalTitle'),
    modalBody: document.getElementById('modalBody'),
    modalActions: document.getElementById('modalActions'),
    importFileInput: document.getElementById('importFileInput'),

    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toastMessage'),
    toastUndoBtn: document.getElementById('toastUndoBtn')
  };

  // =========================================================================
  // Query & Filtering Logic
  // =========================================================================

  function getListMeta(listId) {
    const smart = SMART_LISTS.find(l => l.id === listId);
    if (smart) return { ...smart, isCustom: false };
    const custom = state.customLists.find(l => l.id === listId);
    if (custom) return { ...custom, isCustom: true };
    return { ...SMART_LISTS[0], isCustom: false };
  }

  function getListNameById(listId) {
    if (listId === 'tasks') return 'Tasks';
    const custom = state.customLists.find(l => l.id === listId);
    return custom ? custom.name : 'Tasks';
  }

  function filterTasksForList(listId) {
    const todayStr = getTodayISO();
    const tomorrowStr = addDaysISO(1);
    switch (listId) {
      case 'my-day':
        return state.tasks.filter(t => t.isMyDay);
      case 'today':
        return state.tasks.filter(t => t.dueDate === todayStr);
      case 'tomorrow':
        return state.tasks.filter(t => t.dueDate === tomorrowStr);
      case 'important':
        return state.tasks.filter(t => t.important);
      case 'planned':
        return state.tasks.filter(t => Boolean(t.dueDate));
      case 'tasks':
        return state.tasks.slice();
      case 'notes':
        return [];
      default:
        return state.tasks.filter(t => t.listId === listId);
    }
  }

  function getIncompleteCount(listId) {
    if (listId === 'notes') {
      return (state.dailyNotes[getTodayISO()] || []).length;
    }
    return filterTasksForList(listId).filter(t => !t.completed).length;
  }

  function getAllTags() {
    const set = new Set();
    state.tasks.forEach(t => (t.tags || []).forEach(tag => set.add(tag)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  function getVisibleTasks() {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return state.tasks.filter(t => {
        if (t.title.toLowerCase().includes(q)) return true;
        if (t.notes && t.notes.toLowerCase().includes(q)) return true;
        if ((t.tags || []).some(tag => `#${tag}`.toLowerCase().includes(q) || tag.toLowerCase().includes(q))) return true;
        return t.steps.some(s => s.title.toLowerCase().includes(q));
      });
    }
    if (activeTagFilter) {
      return state.tasks.filter(t => (t.tags || []).includes(activeTagFilter));
    }
    return filterTasksForList(state.activeListId);
  }

  function sortTasks(tasks) {
    const list = tasks.slice();
    const mode = state.sortBy;
    if (mode === 'dueDate') {
      list.sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'));
    } else if (mode === 'priority') {
      list.sort((a, b) => (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0) || b.createdAt - a.createdAt);
    } else if (mode === 'alpha') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else if (state.activeListId === 'planned' && !searchQuery.trim() && !activeTagFilter) {
      list.sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
    }
    return list;
  }

  function getTaskById(taskId) {
    return state.tasks.find(t => t.id === taskId) || null;
  }

  // =========================================================================
  // Theme & Accent Color
  // =========================================================================

  function applyThemeMode() {
    document.documentElement.setAttribute('data-theme', state.theme);
    document.documentElement.setAttribute('data-density', state.compact ? 'compact' : 'comfortable');
    els.themeToggleBtn.innerHTML = state.theme === 'dark' ? ICONS.sun.replace('width="20" height="20"', 'width="17" height="17"') : ICONS.moon;
  }

  function applyAccentColor(hex) {
    const root = document.documentElement;
    root.style.setProperty('--accent-color', hex);
    root.style.setProperty('--accent-soft', hexToRgba(hex, 0.12));
    root.style.setProperty('--accent-hover', hexToRgba(hex, 0.2));
  }

  // =========================================================================
  // Render Functions
  // =========================================================================

  function renderSidebar() {
    els.smartListsNav.innerHTML = '';
    SMART_LISTS.forEach(list => {
      const count = getIncompleteCount(list.id);
      const isActive = !searchQuery.trim() && !activeTagFilter && state.activeListId === list.id;

      const li = document.createElement('li');
      li.className = `nav-item${isActive ? ' active' : ''}`;
      li.style.setProperty('--item-accent', list.color);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-link';
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');

      const iconSpan = document.createElement('span');
      iconSpan.className = 'nav-icon';
      iconSpan.innerHTML = getSmartListIcon(list.id);

      const labelSpan = document.createElement('span');
      labelSpan.className = 'nav-label';
      labelSpan.textContent = list.name;

      btn.append(iconSpan, labelSpan);

      if (count > 0) {
        const countSpan = document.createElement('span');
        countSpan.className = 'nav-count';
        countSpan.textContent = String(count);
        btn.appendChild(countSpan);
      }

      btn.addEventListener('click', () => selectList(list.id));
      li.appendChild(btn);
      els.smartListsNav.appendChild(li);
    });

    els.customListsNav.innerHTML = '';
    state.customLists.forEach(list => {
      const count = getIncompleteCount(list.id);
      const isActive = !searchQuery.trim() && !activeTagFilter && state.activeListId === list.id;

      const li = document.createElement('li');
      li.className = `nav-item${isActive ? ' active' : ''}`;
      li.style.setProperty('--item-accent', list.color);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-link';
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');

      const iconSpan = document.createElement('span');
      iconSpan.className = 'nav-icon';
      iconSpan.innerHTML = ICONS.list;

      const labelSpan = document.createElement('span');
      labelSpan.className = 'nav-label';
      labelSpan.textContent = list.name;

      btn.append(iconSpan, labelSpan);

      if (count > 0) {
        const countSpan = document.createElement('span');
        countSpan.className = 'nav-count';
        countSpan.textContent = String(count);
        btn.appendChild(countSpan);
      }

      btn.addEventListener('click', () => selectList(list.id));

      const actions = document.createElement('div');
      actions.className = 'nav-item-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'nav-action-btn';
      editBtn.title = 'Rename or change color';
      editBtn.setAttribute('aria-label', `Edit ${list.name}`);
      editBtn.innerHTML = ICONS.edit;
      editBtn.addEventListener('click', e => {
        e.stopPropagation();
        openEditListModal(list);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'nav-action-btn danger';
      delBtn.title = 'Delete list';
      delBtn.setAttribute('aria-label', `Delete ${list.name}`);
      delBtn.innerHTML = ICONS.trash;
      delBtn.addEventListener('click', e => {
        e.stopPropagation();
        openDeleteListModal(list);
      });

      actions.append(editBtn, delBtn);
      li.append(btn, actions);
      els.customListsNav.appendChild(li);
    });

    // Tags section
    const tags = getAllTags();
    els.sidebarTagsWrap.classList.toggle('hidden', tags.length === 0);
    els.sidebarTagsList.innerHTML = '';
    tags.forEach(tag => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `sidebar-tag-chip${activeTagFilter === tag ? ' active' : ''}`;
      chip.textContent = `#${tag}`;
      chip.addEventListener('click', () => {
        activeTagFilter = activeTagFilter === tag ? null : tag;
        searchQuery = '';
        els.searchInput.value = '';
        els.clearSearchBtn.classList.add('hidden');
        closeMobileSidebar();
        renderAll();
      });
      els.sidebarTagsList.appendChild(chip);
    });

    els.newListColorBtn.style.backgroundColor = newListColor;
  }

  function renderNewListColorPopover() {
    els.newListColorPopover.innerHTML = '';
    ACCENT_COLORS.forEach(c => {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = `color-swatch${c.hex === newListColor ? ' selected' : ''}`;
      swatch.style.backgroundColor = c.hex;
      swatch.setAttribute('role', 'radio');
      swatch.setAttribute('aria-checked', c.hex === newListColor ? 'true' : 'false');
      swatch.setAttribute('aria-label', c.name);
      swatch.title = c.name;
      swatch.addEventListener('click', () => {
        newListColor = c.hex;
        els.newListColorBtn.style.backgroundColor = newListColor;
        renderNewListColorPopover();
        els.newListColorPopover.classList.add('hidden');
      });
      els.newListColorPopover.appendChild(swatch);
    });
  }

  function renderHeader() {
    els.sortSelect.value = state.sortBy;
    const visible = getVisibleTasks();
    const totalCount = visible.length;
    const doneCount = visible.filter(t => t.completed).length;

    if (totalCount > 0) {
      const pct = Math.round((doneCount / totalCount) * 100);
      els.listProgressWrap.classList.remove('hidden');
      els.listProgressFill.style.width = `${pct}%`;
      els.listProgressLabel.textContent = `${doneCount} of ${totalCount} done`;
    } else {
      els.listProgressWrap.classList.add('hidden');
    }

    const q = searchQuery.trim();
    if (q) {
      applyAccentColor('#2564cf');
      els.headerIcon.innerHTML = ICONS.search;
      els.listTitle.textContent = `Search: "${q}"`;
      els.listSubtitle.textContent = 'Searching across all lists';
      els.headerActions.innerHTML = '';
      return;
    }

    if (activeTagFilter) {
      applyAccentColor('#2564cf');
      els.headerIcon.innerHTML = ICONS.list;
      els.listTitle.textContent = `#${activeTagFilter}`;
      els.listSubtitle.textContent = 'Filtered by tag across all lists';
      els.headerActions.innerHTML = '';
      const clearTagBtn = document.createElement('button');
      clearTagBtn.type = 'button';
      clearTagBtn.className = 'header-action-btn';
      clearTagBtn.textContent = 'Clear filter';
      clearTagBtn.addEventListener('click', () => {
        activeTagFilter = null;
        renderAll();
      });
      els.headerActions.appendChild(clearTagBtn);
      return;
    }

    const meta = getListMeta(state.activeListId);
    applyAccentColor(meta.color);
    els.headerIcon.innerHTML = meta.isCustom ? ICONS.list : getSmartListIcon(meta.id);
    els.listTitle.textContent = meta.name;

    if (meta.id === 'my-day') {
      els.listSubtitle.textContent = formatTodayBanner();
    } else if (meta.id === 'today') {
      els.listSubtitle.textContent = `Hassle-free tasks for ${formatTodayBanner()}`;
    } else if (meta.id === 'tomorrow') {
      const tmr = parseLocalISO(addDaysISO(1));
      els.listSubtitle.textContent = tmr ? tmr.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : 'Tasks scheduled for tomorrow';
    } else if (meta.id === 'notes') {
      els.listSubtitle.textContent = 'Daily notes & reflections';
    } else if (meta.id === 'planned') {
      els.listSubtitle.textContent = 'Tasks with scheduled due dates';
    } else if (meta.id === 'important') {
      els.listSubtitle.textContent = 'Starred priority tasks';
    } else {
      els.listSubtitle.textContent = '';
    }

    els.headerActions.innerHTML = '';
    if (meta.isCustom) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'header-action-btn';
      editBtn.innerHTML = `${ICONS.edit}<span>Rename</span>`;
      editBtn.addEventListener('click', () => openEditListModal(meta));

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'header-action-btn danger';
      deleteBtn.innerHTML = `${ICONS.trash}<span>Delete</span>`;
      deleteBtn.addEventListener('click', () => openDeleteListModal(meta));

      els.headerActions.append(editBtn, deleteBtn);
    }
  }

  function createTaskRowElement(task) {
    const li = document.createElement('li');
    li.className = `task-row${task.completed ? ' completed' : ''}${selectedTaskId === task.id ? ' selected' : ''}`;
    li.dataset.taskId = task.id;

    const checkbox = document.createElement('button');
    checkbox.type = 'button';
    checkbox.className = `task-checkbox${task.completed ? ' checked' : ''}`;
    checkbox.setAttribute('aria-label', task.completed ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`);
    checkbox.innerHTML = ICONS.check;
    checkbox.addEventListener('click', e => {
      e.stopPropagation();
      toggleTaskCompleted(task.id);
    });

    const content = document.createElement('div');
    content.className = 'task-content';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'task-title-wrap';
    const titleEl = document.createElement('span');
    titleEl.className = 'task-title';
    titleEl.textContent = task.title;
    titleEl.title = 'Double-click to rename';
    titleEl.addEventListener('dblclick', e => {
      e.stopPropagation();
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'inline-title-edit';
      input.value = task.title;
      titleWrap.innerHTML = '';
      titleWrap.appendChild(input);
      input.focus();
      input.select();

      const commit = () => {
        const val = input.value.trim();
        if (val && val !== task.title) {
          updateTaskTitle(task.id, val);
          renderDrawer();
        } else {
          renderTasks();
        }
      };
      input.addEventListener('click', ev => ev.stopPropagation());
      input.addEventListener('blur', commit);
      input.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          input.blur();
        } else if (ev.key === 'Escape') {
          ev.stopPropagation();
          renderTasks();
        }
      });
    });
    titleWrap.appendChild(titleEl);
    content.appendChild(titleWrap);

    const metaItems = [];
    const showListName = Boolean(searchQuery.trim()) || Boolean(activeTagFilter) || SMART_LISTS.some(s => s.id === state.activeListId);
    if (showListName) {
      metaItems.push({ type: 'text', label: getListNameById(task.listId) });
    }

    if (task.isMyDay && state.activeListId !== 'my-day') {
      metaItems.push({ type: 'myday', label: 'My Day' });
    }

    if (task.steps && task.steps.length > 0) {
      const doneSteps = task.steps.filter(s => s.completed).length;
      metaItems.push({ type: 'steps', label: `${doneSteps} of ${task.steps.length}` });
    }

    if (task.dueDate) {
      const due = formatDueDate(task.dueDate);
      if (due) {
        metaItems.push({
          type: 'due',
          label: due.label,
          isOverdue: !task.completed && due.isOverdue,
          isToday: !task.completed && due.isToday
        });
      }
    }

    if (task.repeat && task.repeat !== 'none') {
      metaItems.push({ type: 'repeat', label: task.repeat.charAt(0).toUpperCase() + task.repeat.slice(1) });
    }

    if (task.notes && task.notes.trim()) {
      metaItems.push({ type: 'note', label: 'Note' });
    }

    const hasPriority = task.priority && task.priority !== 'none';
    const hasTags = task.tags && task.tags.length > 0;

    if (metaItems.length > 0 || hasPriority || hasTags) {
      const metaRow = document.createElement('div');
      metaRow.className = 'task-meta';

      if (hasPriority) {
        const badge = document.createElement('span');
        badge.className = `priority-badge ${task.priority}`;
        badge.textContent = task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
        metaRow.appendChild(badge);
      }

      metaItems.forEach((item, idx) => {
        if (idx > 0 || hasPriority) {
          const dot = document.createElement('span');
          dot.className = 'meta-dot';
          dot.setAttribute('aria-hidden', 'true');
          metaRow.appendChild(dot);
        }
        const pill = document.createElement('span');
        pill.className = 'meta-pill';
        if (item.isOverdue) pill.classList.add('overdue');
        if (item.isToday) pill.classList.add('today');

        if (item.type === 'steps') {
          pill.classList.add('steps-pill-btn');
          pill.title = 'Click to expand steps inline';
          pill.innerHTML = `${ICONS.steps}<span>${item.label}</span>`;
          pill.addEventListener('click', e => {
            e.stopPropagation();
            if (expandedInlineSteps.has(task.id)) expandedInlineSteps.delete(task.id);
            else expandedInlineSteps.add(task.id);
            renderTasks();
          });
        } else if (item.type === 'due') {
          pill.innerHTML = `${ICONS.calendar.replace('width="19" height="19"', 'width="12" height="12"')}<span>${item.label}</span>`;
        } else if (item.type === 'myday') {
          pill.innerHTML = `${ICONS.sun.replace('width="20" height="20"', 'width="12" height="12"')}<span>${item.label}</span>`;
        } else if (item.type === 'repeat') {
          pill.innerHTML = `${ICONS.repeat}<span>${item.label}</span>`;
        } else if (item.type === 'note') {
          pill.innerHTML = `${ICONS.note}<span>${item.label}</span>`;
        } else {
          pill.textContent = item.label;
        }
        metaRow.appendChild(pill);
      });

      if (hasTags) {
        task.tags.forEach(tag => {
          const tagEl = document.createElement('button');
          tagEl.type = 'button';
          tagEl.className = 'tag-pill';
          tagEl.textContent = `#${tag}`;
          tagEl.addEventListener('click', e => {
            e.stopPropagation();
            activeTagFilter = tag;
            searchQuery = '';
            els.searchInput.value = '';
            renderAll();
          });
          metaRow.appendChild(tagEl);
        });
      }

      content.appendChild(metaRow);
    }

    if (expandedInlineSteps.has(task.id) && task.steps && task.steps.length > 0) {
      const inlineList = document.createElement('div');
      inlineList.className = 'inline-steps-list';
      task.steps.forEach(step => {
        const row = document.createElement('div');
        row.className = `inline-step-item${step.completed ? ' completed' : ''}`;
        const cb = document.createElement('button');
        cb.type = 'button';
        cb.className = `step-checkbox${step.completed ? ' checked' : ''}`;
        cb.setAttribute('aria-label', `Toggle step ${step.title}`);
        cb.innerHTML = step.completed ? ICONS.checkSmall : '';
        cb.addEventListener('click', e => {
          e.stopPropagation();
          toggleStepCompleted(task.id, step.id);
        });
        const lbl = document.createElement('span');
        lbl.textContent = step.title;
        row.append(cb, lbl);
        inlineList.appendChild(row);
      });
      content.appendChild(inlineList);
    }

    const starBtn = document.createElement('button');
    starBtn.type = 'button';
    starBtn.className = `star-btn${task.important ? ' starred' : ''}`;
    starBtn.setAttribute('aria-label', task.important ? `Remove importance from "${task.title}"` : `Mark "${task.title}" as important`);
    starBtn.innerHTML = task.important ? ICONS.starFilled : ICONS.starOutline;
    starBtn.addEventListener('click', e => {
      e.stopPropagation();
      toggleTaskImportant(task.id);
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'task-delete-btn';
    deleteBtn.setAttribute('aria-label', `Delete "${task.title}"`);
    deleteBtn.title = 'Delete task';
    deleteBtn.innerHTML = ICONS.trash;
    deleteBtn.addEventListener('click', e => {
      e.stopPropagation();
      deleteTask(task.id);
    });

    const rowActions = document.createElement('div');
    rowActions.className = 'task-row-actions';
    rowActions.append(starBtn, deleteBtn);

    li.append(checkbox, content, rowActions);
    li.addEventListener('click', () => openDrawer(task.id));

    // Drag-and-drop reordering for active tasks in default sort
    if (!task.completed && state.sortBy === 'default' && !searchQuery.trim() && !activeTagFilter) {
      li.draggable = true;
      li.addEventListener('dragstart', e => {
        draggedTaskId = task.id;
        li.classList.add('dragging');
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
      });
      li.addEventListener('dragend', () => {
        draggedTaskId = null;
        li.classList.remove('dragging');
        document.querySelectorAll('.task-row.drag-over').forEach(el => el.classList.remove('drag-over'));
      });
      li.addEventListener('dragover', e => {
        if (!draggedTaskId || draggedTaskId === task.id) return;
        e.preventDefault();
        li.classList.add('drag-over');
      });
      li.addEventListener('dragleave', () => {
        li.classList.remove('drag-over');
      });
      li.addEventListener('drop', e => {
        e.preventDefault();
        li.classList.remove('drag-over');
        if (draggedTaskId && draggedTaskId !== task.id) {
          reorderTasks(draggedTaskId, task.id);
        }
      });
    }

    return li;
  }

  function renderDailyNotes() {
    const notesForDay = (state.dailyNotes[selectedNotesDate] || []).slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.createdAt - a.createdAt);
    const formatted = formatDueDate(selectedNotesDate);
    const dateObj = parseLocalISO(selectedNotesDate);
    const fullStr = dateObj ? dateObj.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : selectedNotesDate;
    els.notesDateDisplay.textContent = formatted && (formatted.label === 'Today' || formatted.label === 'Tomorrow' || formatted.label === 'Yesterday')
      ? `${formatted.label} · ${fullStr}`
      : fullStr;
    els.notesDateInput.value = selectedNotesDate;

    els.dailyNotesList.innerHTML = '';
    if (notesForDay.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = `<div class="empty-illustration">${ICONS.note.replace('width="12" height="12"', 'width="26" height="26"')}</div><p class="empty-title">No notes for this day</p><p class="empty-desc">Write a quick note above to capture thoughts for ${formatted ? formatted.label : selectedNotesDate}.</p>`;
      els.dailyNotesList.appendChild(empty);
      return;
    }

    notesForDay.forEach(note => {
      const card = document.createElement('article');
      card.className = `daily-note-card${note.pinned ? ' pinned' : ''}`;

      const header = document.createElement('div');
      header.className = 'daily-note-card-header';
      const timeSpan = document.createElement('span');
      timeSpan.className = 'daily-note-time';
      timeSpan.textContent = new Date(note.createdAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

      const actions = document.createElement('div');
      actions.className = 'daily-note-actions';

      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.className = `star-btn${note.pinned ? ' starred' : ''}`;
      pinBtn.title = note.pinned ? 'Unpin note' : 'Pin note';
      pinBtn.setAttribute('aria-label', note.pinned ? 'Unpin note' : 'Pin note');
      pinBtn.innerHTML = note.pinned ? ICONS.starFilled : ICONS.starOutline;
      pinBtn.addEventListener('click', () => {
        note.pinned = !note.pinned;
        saveState();
        renderDailyNotes();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'nav-action-btn danger';
      delBtn.title = 'Delete note';
      delBtn.setAttribute('aria-label', 'Delete note');
      delBtn.innerHTML = ICONS.trash;
      delBtn.addEventListener('click', () => {
        state.dailyNotes[selectedNotesDate] = (state.dailyNotes[selectedNotesDate] || []).filter(n => n.id !== note.id);
        saveState();
        renderAll();
      });

      actions.append(pinBtn, delBtn);
      header.append(timeSpan, actions);

      const body = document.createElement('p');
      body.className = 'daily-note-body';
      body.textContent = note.text;

      card.append(header, body);
      els.dailyNotesList.appendChild(card);
    });
  }

  function renderTasks() {
    const isNotesView = state.activeListId === 'notes' && !searchQuery.trim() && !activeTagFilter;
    els.notesView.classList.toggle('hidden', !isNotesView);
    els.taskScrollRegion.classList.toggle('hidden', isNotesView);
    if (isNotesView) {
      els.quickAddWrapper.classList.add('hidden');
      renderDailyNotes();
      return;
    }

    const visible = getVisibleTasks();
    const activeTasks = sortTasks(visible.filter(t => !t.completed));
    const completedTasks = sortTasks(visible.filter(t => t.completed));

    els.activeTaskList.innerHTML = '';
    activeTasks.forEach(task => {
      els.activeTaskList.appendChild(createTaskRowElement(task));
    });

    if (completedTasks.length > 0) {
      els.completedSection.classList.remove('hidden');
      els.completedCount.textContent = String(completedTasks.length);

      const expandKey = searchQuery.trim() ? '__search__' : activeTagFilter ? `__tag_${activeTagFilter}` : state.activeListId;
      const isExpanded = Boolean(state.completedExpanded[expandKey]);
      els.completedToggleBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
      els.completedTaskList.classList.toggle('hidden', !isExpanded);

      els.completedTaskList.innerHTML = '';
      completedTasks.forEach(task => {
        els.completedTaskList.appendChild(createTaskRowElement(task));
      });
    } else {
      els.completedSection.classList.add('hidden');
      els.completedTaskList.innerHTML = '';
    }

    const showEmpty = activeTasks.length === 0 && completedTasks.length === 0;
    els.emptyState.classList.toggle('hidden', !showEmpty);
    if (showEmpty) {
      if (searchQuery.trim()) {
        els.emptyIllustration.innerHTML = ICONS.search;
        els.emptyTitle.textContent = 'No matching tasks';
        els.emptyDesc.textContent = `We couldn't find any tasks matching "${searchQuery.trim()}".`;
      } else if (activeTagFilter) {
        els.emptyIllustration.innerHTML = ICONS.list;
        els.emptyTitle.textContent = `No tasks tagged #${activeTagFilter}`;
        els.emptyDesc.textContent = 'Add this tag to any task in its detail drawer.';
      } else if (state.activeListId === 'my-day') {
        els.emptyIllustration.innerHTML = ICONS.sun;
        els.emptyTitle.textContent = 'Focus on your day';
        els.emptyDesc.textContent = 'Get things done with My Day. Add a task below to get started.';
      } else if (state.activeListId === 'important') {
        els.emptyIllustration.innerHTML = ICONS.starOutline;
        els.emptyTitle.textContent = 'No important tasks';
        els.emptyDesc.textContent = 'Star tasks that matter most to see them collected here.';
      } else if (state.activeListId === 'planned') {
        els.emptyIllustration.innerHTML = ICONS.calendar;
        els.emptyTitle.textContent = 'Nothing planned yet';
        els.emptyDesc.textContent = 'Tasks with due dates appear here so you can stay ahead.';
      } else {
        els.emptyIllustration.innerHTML = ICONS.list;
        els.emptyTitle.textContent = 'This list is empty';
        els.emptyDesc.textContent = 'Use the bar below to add your first task to this list.';
      }
    }

    els.quickAddWrapper.classList.toggle('hidden', Boolean(searchQuery.trim()));
  }

  function renderQuickAddOptions() {
    els.quickMyDayBtn.classList.toggle('active', quickAddMyDay);
    els.quickMyDayBtn.setAttribute('aria-pressed', quickAddMyDay ? 'true' : 'false');

    if (quickAddDueDate) {
      const formatted = formatDueDate(quickAddDueDate);
      els.quickDueDateText.textContent = formatted ? formatted.label : quickAddDueDate;
      els.quickDueDateLabel.classList.add('active');
      els.quickDueDateClear.classList.remove('hidden');
      els.quickDueDateInput.value = quickAddDueDate;
    } else {
      els.quickDueDateText.textContent = 'Due date';
      els.quickDueDateLabel.classList.remove('active');
      els.quickDueDateClear.classList.add('hidden');
      els.quickDueDateInput.value = '';
    }
  }

  function renderDrawer() {
    const task = selectedTaskId ? getTaskById(selectedTaskId) : null;
    if (!task) {
      els.detailDrawer.classList.remove('open');
      els.detailDrawer.setAttribute('aria-hidden', 'true');
      return;
    }

    els.detailDrawer.classList.add('open');
    els.detailDrawer.setAttribute('aria-hidden', 'false');

    els.drawerTaskCheckbox.classList.toggle('checked', task.completed);
    els.drawerTaskCheckbox.innerHTML = ICONS.check;
    els.drawerTitleInput.value = task.title;
    els.drawerTitleInput.classList.toggle('completed', task.completed);
    autoResizeTextarea(els.drawerTitleInput);

    els.drawerStarBtn.classList.toggle('starred', task.important);
    els.drawerStarBtn.innerHTML = task.important ? ICONS.starFilled : ICONS.starOutline;

    // Steps & Progress
    if (task.steps && task.steps.length > 0) {
      const doneSteps = task.steps.filter(s => s.completed).length;
      const pct = Math.round((doneSteps / task.steps.length) * 100);
      els.drawerStepsProgress.classList.remove('hidden');
      els.drawerStepsFill.style.width = `${pct}%`;
      els.drawerStepsLabel.textContent = `${doneSteps} of ${task.steps.length}`;
    } else {
      els.drawerStepsProgress.classList.add('hidden');
    }

    els.drawerStepsList.innerHTML = '';
    task.steps.forEach(step => {
      const li = document.createElement('li');
      li.className = `step-row${step.completed ? ' completed' : ''}`;

      const cb = document.createElement('button');
      cb.type = 'button';
      cb.className = `step-checkbox${step.completed ? ' checked' : ''}`;
      cb.setAttribute('aria-label', step.completed ? `Mark step "${step.title}" incomplete` : `Complete step "${step.title}"`);
      cb.innerHTML = step.completed ? ICONS.checkSmall : '';
      cb.addEventListener('click', () => toggleStepCompleted(task.id, step.id));

      const span = document.createElement('span');
      span.className = 'step-title';
      span.textContent = step.title;

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'step-delete-btn';
      del.setAttribute('aria-label', `Remove step "${step.title}"`);
      del.innerHTML = ICONS.closeSmall;
      del.addEventListener('click', () => deleteStep(task.id, step.id));

      li.append(cb, span, del);
      els.drawerStepsList.appendChild(li);
    });

    // My Day
    els.drawerMyDayBtn.classList.toggle('active', task.isMyDay);
    els.drawerMyDayLabel.textContent = task.isMyDay ? 'Added to My Day' : 'Add to My Day';

    // Due Date
    els.drawerDueDateInput.value = task.dueDate || '';
    els.drawerDueDateInput.closest('.drawer-action-row').classList.remove('active', 'overdue');
    if (task.dueDate) {
      const due = formatDueDate(task.dueDate);
      els.drawerDueDateLabel.textContent = due ? `Due ${due.label}` : `Due ${task.dueDate}`;
      const row = els.drawerDueDateInput.closest('.drawer-action-row');
      if (!task.completed && due && due.isOverdue) row.classList.add('overdue');
      else row.classList.add('active');
      els.drawerClearDateBtn.classList.remove('hidden');
    } else {
      els.drawerDueDateLabel.textContent = 'Add due date';
      els.drawerClearDateBtn.classList.add('hidden');
    }

    // Repeat, Priority & List
    els.drawerRepeatSelect.value = task.repeat || 'none';
    els.drawerPrioritySelect.value = task.priority || 'none';

    els.drawerListSelect.innerHTML = '';
    const defaultOpt = document.createElement('option');
    defaultOpt.value = 'tasks';
    defaultOpt.textContent = 'Tasks';
    els.drawerListSelect.appendChild(defaultOpt);
    state.customLists.forEach(cl => {
      const opt = document.createElement('option');
      opt.value = cl.id;
      opt.textContent = cl.name;
      els.drawerListSelect.appendChild(opt);
    });
    els.drawerListSelect.value = task.listId || 'tasks';

    // Tags
    els.drawerTagsList.innerHTML = '';
    (task.tags || []).forEach(tag => {
      const chip = document.createElement('span');
      chip.className = 'drawer-tag-chip';
      const label = document.createElement('span');
      label.textContent = `#${tag}`;
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'drawer-tag-remove';
      removeBtn.setAttribute('aria-label', `Remove tag ${tag}`);
      removeBtn.innerHTML = ICONS.closeSmall;
      removeBtn.addEventListener('click', () => removeTagFromTask(task.id, tag));
      chip.append(label, removeBtn);
      els.drawerTagsList.appendChild(chip);
    });

    els.drawerNotesInput.value = task.notes || '';
    els.drawerCreatedText.textContent = formatCreatedDate(task.createdAt);
  }

  function renderFocusTimer() {
    const mins = String(Math.floor(focusSecondsLeft / 60)).padStart(2, '0');
    const secs = String(focusSecondsLeft % 60).padStart(2, '0');
    const timeStr = `${mins}:${secs}`;
    const sessCount = (state.focusSessions && state.focusSessions.date === getTodayISO()) ? state.focusSessions.count : 0;
    els.focusSessionsBadge.textContent = `${sessCount} session${sessCount === 1 ? '' : 's'}`;
    els.focusClock.textContent = timeStr;
    els.focusStartPauseBtn.textContent = focusRunning ? 'Pause' : 'Start';
    els.focusTaskName.textContent = focusTaskTitle ? `Focusing: ${focusTaskTitle}` : 'Ready to focus';
    els.focusHeaderLabel.textContent = focusRunning ? timeStr : 'Focus';
    els.toggleFocusTimerBtn.classList.toggle('active', !els.focusBar.classList.contains('hidden'));
  }

  function renderAll() {
    applyThemeMode();
    renderSidebar();
    renderHeader();
    renderTasks();
    renderQuickAddOptions();
    renderDrawer();
    renderFocusTimer();
  }

  function autoResizeTextarea(el) {
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }

  // =========================================================================
  // State Mutations
  // =========================================================================

  function selectList(listId) {
    state.activeListId = listId;
    searchQuery = '';
    activeTagFilter = null;
    els.searchInput.value = '';
    els.clearSearchBtn.classList.add('hidden');

    quickAddMyDay = listId === 'my-day';
    if (listId === 'today' || listId === 'planned') quickAddDueDate = getTodayISO();
    else if (listId === 'tomorrow') quickAddDueDate = addDaysISO(1);
    else quickAddDueDate = '';

    saveState();
    closeMobileSidebar();
    renderAll();
  }

  function parseQuickAddTokens(raw) {
    let text = raw.trim();
    const parsedTags = [];
    let parsedPriority = null;
    let parsedDue = null;

    text = text.replace(/(?:^|\s)#([a-zA-Z0-9_-]+)/g, (_, tag) => {
      const clean = tag.toLowerCase();
      if (!parsedTags.includes(clean)) parsedTags.push(clean);
      return '';
    });

    text = text.replace(/(?:^|\s)!(high|medium|med|low)\b/gi, (_, p) => {
      const low = p.toLowerCase();
      parsedPriority = low === 'med' ? 'medium' : low;
      return '';
    });

    text = text.replace(/(?:^|\s)@(today|tomorrow)\b/gi, (_, d) => {
      parsedDue = d.toLowerCase() === 'tomorrow' ? addDaysISO(1) : getTodayISO();
      return '';
    });

    return {
      title: text.replace(/\s{2,}/g, ' ').trim() || raw.trim(),
      parsedTags,
      parsedPriority,
      parsedDue
    };
  }

  function addTask(title) {
    const trimmed = title.trim();
    if (!trimmed) return;

    const { title: cleanTitle, parsedTags, parsedPriority, parsedDue } = parseQuickAddTokens(trimmed);
    const isSmart = SMART_LISTS.some(s => s.id === state.activeListId);
    const targetListId = isSmart ? 'tasks' : state.activeListId;

    const mergedTags = activeTagFilter ? [activeTagFilter] : [];
    parsedTags.forEach(t => { if (!mergedTags.includes(t)) mergedTags.push(t); });

    const newTask = {
      id: generateId('task'),
      title: cleanTitle,
      listId: targetListId,
      completed: false,
      important: state.activeListId === 'important',
      isMyDay: quickAddMyDay || state.activeListId === 'my-day',
      dueDate: parsedDue || quickAddDueDate || (state.activeListId === 'today' || state.activeListId === 'planned' ? getTodayISO() : state.activeListId === 'tomorrow' ? addDaysISO(1) : null),
      priority: parsedPriority || els.quickPrioritySelect.value || 'none',
      repeat: 'none',
      tags: mergedTags,
      notes: '',
      createdAt: Date.now(),
      steps: []
    };

    state.tasks.unshift(newTask);
    saveState();
    renderAll();
  }

  function toggleTaskCompleted(taskId) {
    const task = getTaskById(taskId);
    if (!task) return;
    const wasCompleted = task.completed;
    task.completed = !wasCompleted;

    // Schedule next occurrence if completing a recurring task
    if (!wasCompleted && task.repeat && task.repeat !== 'none') {
      const nextDue = getNextRepeatDate(task.repeat, task.dueDate);
      const nextTask = {
        ...task,
        id: generateId('task'),
        completed: false,
        dueDate: nextDue,
        createdAt: Date.now(),
        steps: (task.steps || []).map(s => ({ ...s, id: generateId('step'), completed: false }))
      };
      task.repeat = 'none';
      state.tasks.unshift(nextTask);
      const formatted = formatDueDate(nextDue);
      showToast(`Scheduled next occurrence for ${formatted ? formatted.label : nextDue}`);
    }

    saveState();
    renderAll();
  }

  function toggleTaskImportant(taskId) {
    const task = getTaskById(taskId);
    if (!task) return;
    task.important = !task.important;
    saveState();
    renderAll();
  }

  function updateTaskTitle(taskId, newTitle) {
    const task = getTaskById(taskId);
    if (!task) return;
    const trimmed = newTitle.trim();
    if (trimmed) {
      task.title = trimmed;
      saveState();
      renderSidebar();
      renderTasks();
    }
  }

  function toggleTaskMyDay(taskId) {
    const task = getTaskById(taskId);
    if (!task) return;
    task.isMyDay = !task.isMyDay;
    saveState();
    renderAll();
  }

  function setTaskDueDate(taskId, isoDate) {
    const task = getTaskById(taskId);
    if (!task) return;
    task.dueDate = isoDate || null;
    saveState();
    renderAll();
  }

  function setTaskRepeat(taskId, repeatVal) {
    const task = getTaskById(taskId);
    if (!task) return;
    task.repeat = repeatVal || 'none';
    saveState();
    renderAll();
  }

  function setTaskPriority(taskId, priorityVal) {
    const task = getTaskById(taskId);
    if (!task) return;
    task.priority = priorityVal || 'none';
    saveState();
    renderAll();
  }

  function addTagToTask(taskId, rawTag) {
    const task = getTaskById(taskId);
    if (!task) return;
    const clean = rawTag.trim().replace(/^#/, '').toLowerCase().replace(/\s+/g, '-');
    if (!clean) return;
    if (!task.tags.includes(clean)) {
      task.tags.push(clean);
      saveState();
      renderAll();
    }
  }

  function removeTagFromTask(taskId, tag) {
    const task = getTaskById(taskId);
    if (!task) return;
    task.tags = task.tags.filter(t => t !== tag);
    saveState();
    renderAll();
  }

  function updateTaskNotes(taskId, notes) {
    const task = getTaskById(taskId);
    if (!task) return;
    task.notes = notes;
    saveState();
    renderTasks();
  }

  function addStep(taskId, stepTitle) {
    const task = getTaskById(taskId);
    const trimmed = stepTitle.trim();
    if (!task || !trimmed) return;
    task.steps.push({
      id: generateId('step'),
      title: trimmed,
      completed: false
    });
    saveState();
    renderAll();
  }

  function toggleStepCompleted(taskId, stepId) {
    const task = getTaskById(taskId);
    if (!task) return;
    const step = task.steps.find(s => s.id === stepId);
    if (!step) return;
    step.completed = !step.completed;
    saveState();
    renderAll();
  }

  function deleteStep(taskId, stepId) {
    const task = getTaskById(taskId);
    if (!task) return;
    task.steps = task.steps.filter(s => s.id !== stepId);
    saveState();
    renderAll();
  }

  function deleteTask(taskId) {
    const idx = state.tasks.findIndex(t => t.id === taskId);
    if (idx === -1) return;
    const [removed] = state.tasks.splice(idx, 1);
    deletedTaskBuffer = { task: removed, index: idx };

    if (selectedTaskId === taskId) selectedTaskId = null;
    saveState();
    renderAll();
    showToast(`Deleted "${removed.title}"`, true);
  }

  function reorderTasks(sourceId, targetId) {
    const fromIdx = state.tasks.findIndex(t => t.id === sourceId);
    const toIdx = state.tasks.findIndex(t => t.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = state.tasks.splice(fromIdx, 1);
    state.tasks.splice(toIdx, 0, moved);
    saveState();
    renderTasks();
  }

  function moveTaskToList(taskId, listId) {
    const task = getTaskById(taskId);
    if (!task) return;
    task.listId = listId || 'tasks';
    saveState();
    renderAll();
    showToast(`Moved to ${getListNameById(task.listId)}`);
  }

  function copyTaskToClipboard(taskId) {
    const task = getTaskById(taskId);
    if (!task) return;
    const lines = [`- [${task.completed ? 'x' : ' '}] ${task.title}`];
    if (task.dueDate) lines.push(`  Due: ${task.dueDate}`);
    if (task.priority && task.priority !== 'none') lines.push(`  Priority: ${task.priority}`);
    if (task.tags && task.tags.length) lines.push(`  Tags: ${task.tags.map(t => `#${t}`).join(' ')}`);
    if (task.steps && task.steps.length) {
      task.steps.forEach(s => lines.push(`  - [${s.completed ? 'x' : ' '}] ${s.title}`));
    }
    if (task.notes && task.notes.trim()) lines.push(`  Notes: ${task.notes.trim()}`);
    const text = lines.join('\n');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast('Copied task to clipboard')).catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('Copied task to clipboard');
    } catch (err) {
      showToast('Copy unavailable');
    }
    document.body.removeChild(ta);
  }

  function duplicateTask(taskId) {
    const task = getTaskById(taskId);
    if (!task) return;
    const copy = {
      ...task,
      id: generateId('task'),
      title: `${task.title} (Copy)`,
      completed: false,
      createdAt: Date.now(),
      tags: [...(task.tags || [])],
      steps: (task.steps || []).map(s => ({ ...s, id: generateId('step') }))
    };
    state.tasks.unshift(copy);
    selectedTaskId = copy.id;
    saveState();
    renderAll();
    showToast('Task duplicated');
  }

  function clearCompletedTasks() {
    const visibleIds = new Set(getVisibleTasks().filter(t => t.completed).map(t => t.id));
    if (visibleIds.size === 0) return;
    clearedTasksBuffer = state.tasks.filter(t => visibleIds.has(t.id));
    deletedTaskBuffer = null;
    state.tasks = state.tasks.filter(t => !visibleIds.has(t.id));
    if (selectedTaskId && visibleIds.has(selectedTaskId)) selectedTaskId = null;
    saveState();
    renderAll();
    showToast(`Cleared ${clearedTasksBuffer.length} completed task${clearedTasksBuffer.length > 1 ? 's' : ''}`, true);
  }

  function undoDeleteTask() {
    if (clearedTasksBuffer && clearedTasksBuffer.length > 0) {
      state.tasks.unshift(...clearedTasksBuffer);
      clearedTasksBuffer = null;
      hideToast();
      saveState();
      renderAll();
      return;
    }
    if (!deletedTaskBuffer) return;
    const { task, index } = deletedTaskBuffer;
    state.tasks.splice(Math.min(index, state.tasks.length), 0, task);
    deletedTaskBuffer = null;
    hideToast();
    saveState();
    renderAll();
  }

  function createCustomList(name) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const newList = {
      id: generateId('list'),
      name: trimmed,
      color: newListColor,
      createdAt: Date.now()
    };
    state.customLists.push(newList);
    selectList(newList.id);
  }

  function updateCustomList(listId, newName, newColor) {
    const list = state.customLists.find(l => l.id === listId);
    if (!list) return;
    const trimmed = newName.trim();
    if (trimmed) list.name = trimmed;
    if (newColor) list.color = newColor;
    saveState();
    renderAll();
  }

  function deleteCustomList(listId) {
    state.customLists = state.customLists.filter(l => l.id !== listId);
    const removedTasks = state.tasks.filter(t => t.listId === listId);
    state.tasks = state.tasks.filter(t => t.listId !== listId);

    if (selectedTaskId && removedTasks.some(t => t.id === selectedTaskId)) {
      selectedTaskId = null;
    }
    if (state.activeListId === listId) {
      state.activeListId = 'my-day';
      quickAddMyDay = true;
      quickAddDueDate = '';
    }
    saveState();
    renderAll();
  }

  // =========================================================================
  // Focus Pomodoro Timer Controls
  // =========================================================================

  function setFocusMode(mode) {
    pauseFocusTimer();
    focusMode = mode;
    focusSecondsLeft = FOCUS_DURATIONS[mode] || FOCUS_DURATIONS.focus;
    document.querySelectorAll('.focus-mode-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });
    renderFocusTimer();
  }

  function startFocusTimer() {
    if (focusRunning) return;
    focusRunning = true;
    focusInterval = setInterval(() => {
      if (focusSecondsLeft > 0) {
        focusSecondsLeft -= 1;
        renderFocusTimer();
      } else {
        pauseFocusTimer();
        playFocusChime();
        if (focusMode === 'focus') {
          const today = getTodayISO();
          if (!state.focusSessions || state.focusSessions.date !== today) {
            state.focusSessions = { date: today, count: 0 };
          }
          state.focusSessions.count += 1;
          saveState();
          renderFocusTimer();
        }
        showToast(focusMode === 'focus' ? 'Focus session complete! Time for a break.' : 'Break finished! Ready to focus.');
      }
    }, 1000);
    renderFocusTimer();
  }

  function pauseFocusTimer() {
    focusRunning = false;
    if (focusInterval) {
      clearInterval(focusInterval);
      focusInterval = null;
    }
    renderFocusTimer();
  }

  function resetFocusTimer() {
    pauseFocusTimer();
    focusSecondsLeft = FOCUS_DURATIONS[focusMode] || FOCUS_DURATIONS.focus;
    renderFocusTimer();
  }

  // =========================================================================
  // Backup & Export (JSON / CSV)
  // =========================================================================

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function exportJSONBackup() {
    const payload = JSON.stringify(state, null, 2);
    downloadBlob(payload, `todo-backup-${getTodayISO()}.json`, 'application/json');
    showToast('Exported JSON backup');
  }

  function exportCSV() {
    const headers = ['Title', 'List', 'Completed', 'Important', 'My Day', 'Due Date', 'Priority', 'Repeat', 'Tags', 'Subtasks', 'Notes'];
    const escapeCell = val => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = state.tasks.map(t => {
      const doneSteps = (t.steps || []).filter(s => s.completed).length;
      const stepSummary = t.steps && t.steps.length ? `${doneSteps}/${t.steps.length}` : '';
      return [
        t.title,
        getListNameById(t.listId),
        t.completed ? 'Yes' : 'No',
        t.important ? 'Yes' : 'No',
        t.isMyDay ? 'Yes' : 'No',
        t.dueDate || '',
        t.priority || 'none',
        t.repeat || 'none',
        (t.tags || []).join(', '),
        stepSummary,
        t.notes || ''
      ].map(escapeCell).join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    downloadBlob(csv, `todo-tasks-${getTodayISO()}.csv`, 'text/csv;charset=utf-8;');
    showToast('Exported CSV spreadsheet');
  }

  function openShortcutsModal() {
    els.modalTitle.textContent = 'Keyboard Shortcuts';
    els.modalBody.innerHTML = '';
    els.modalActions.innerHTML = '';

    const list = document.createElement('div');
    list.className = 'shortcuts-list';
    [
      ['Focus search bar', '/'],
      ['Quick-add new task', 'N'],
      ['Double-click task title', 'Inline rename'],
      ['Close drawer / modal', 'Esc'],
      ['Show this guide', '?']
    ].forEach(([desc, key]) => {
      const row = document.createElement('div');
      row.className = 'shortcut-row';
      row.innerHTML = `<span>${desc}</span><kbd class="kbd">${key}</kbd>`;
      list.appendChild(row);
    });
    els.modalBody.appendChild(list);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn-primary';
    closeBtn.textContent = 'Got it';
    closeBtn.addEventListener('click', closeModal);
    els.modalActions.appendChild(closeBtn);
    els.modalOverlay.classList.remove('hidden');
  }

  function openStatsModal() {
    els.modalTitle.textContent = 'Productivity Overview';
    els.modalBody.innerHTML = '';
    els.modalActions.innerHTML = '';

    const total = state.tasks.length;
    const completed = state.tasks.filter(t => t.completed).length;
    const active = total - completed;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    const todayStr = getTodayISO();
    const overdue = state.tasks.filter(t => !t.completed && t.dueDate && t.dueDate < todayStr).length;

    const grid = document.createElement('div');
    grid.className = 'stats-grid';
    [
      { val: active, lbl: 'Active tasks' },
      { val: `${rate}%`, lbl: `Completed (${completed}/${total})` },
      { val: state.tasks.filter(t => !t.completed && t.isMyDay).length, lbl: 'In My Day' },
      { val: overdue, lbl: 'Overdue' }
    ].forEach(item => {
      const card = document.createElement('div');
      card.className = 'stat-card';
      card.innerHTML = `<div class="stat-value">${item.val}</div><div class="stat-label">${item.lbl}</div>`;
      grid.appendChild(card);
    });

    const breakdownTitle = document.createElement('div');
    breakdownTitle.style.fontSize = '12.5px';
    breakdownTitle.style.fontWeight = '600';
    breakdownTitle.style.marginBottom = '6px';
    breakdownTitle.textContent = 'Active tasks by list';

    const breakdown = document.createElement('div');
    breakdown.className = 'stats-list-breakdown';
    const allLists = [{ id: 'tasks', name: 'Tasks' }, ...state.customLists];
    allLists.forEach(l => {
      const cnt = state.tasks.filter(t => !t.completed && t.listId === l.id).length;
      const row = document.createElement('div');
      row.className = 'stats-breakdown-row';
      row.innerHTML = `<span>${l.name}</span><strong>${cnt}</strong>`;
      breakdown.appendChild(row);
    });

    els.modalBody.append(grid, breakdownTitle, breakdown);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn-primary';
    closeBtn.textContent = 'Done';
    closeBtn.addEventListener('click', closeModal);
    els.modalActions.appendChild(closeBtn);
    els.modalOverlay.classList.remove('hidden');
  }

  function openBackupModal() {
    els.modalTitle.textContent = 'Backup & Export';
    els.modalBody.innerHTML = '';
    els.modalActions.innerHTML = '';

    const desc = document.createElement('p');
    desc.style.margin = '0';
    desc.textContent = 'Your tasks are stored locally in your browser. Export a backup anytime or restore from a previous JSON file.';

    const grid = document.createElement('div');
    grid.className = 'backup-actions-grid';

    const jsonBtn = document.createElement('button');
    jsonBtn.type = 'button';
    jsonBtn.className = 'backup-card-btn';
    jsonBtn.innerHTML = `<span>Export JSON Backup</span><span class="backup-card-sub">Full restore</span>`;
    jsonBtn.addEventListener('click', () => {
      exportJSONBackup();
      closeModal();
    });

    const csvBtn = document.createElement('button');
    csvBtn.type = 'button';
    csvBtn.className = 'backup-card-btn';
    csvBtn.innerHTML = `<span>Export CSV Spreadsheet</span><span class="backup-card-sub">Excel / Sheets</span>`;
    csvBtn.addEventListener('click', () => {
      exportCSV();
      closeModal();
    });

    const importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'backup-card-btn';
    importBtn.innerHTML = `<span>Restore from JSON</span><span class="backup-card-sub">Import backup</span>`;
    importBtn.addEventListener('click', () => {
      els.importFileInput.click();
    });

    grid.append(jsonBtn, csvBtn, importBtn);
    els.modalBody.append(desc, grid);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn-secondary';
    closeBtn.textContent = 'Close';
    closeBtn.addEventListener('click', closeModal);
    els.modalActions.appendChild(closeBtn);

    els.modalOverlay.classList.remove('hidden');
  }

  // =========================================================================
  // Drawer, Sidebar & Modals
  // =========================================================================

  function openDrawer(taskId) {
    selectedTaskId = taskId;
    renderTasks();
    renderDrawer();
  }

  function closeDrawer() {
    selectedTaskId = null;
    renderTasks();
    renderDrawer();
  }

  function openMobileSidebar() {
    els.sidebar.classList.add('open');
    els.sidebarBackdrop.classList.add('visible');
  }

  function closeMobileSidebar() {
    els.sidebar.classList.remove('open');
    els.sidebarBackdrop.classList.remove('visible');
  }

  function closeModal() {
    els.modalOverlay.classList.add('hidden');
    els.modalBody.innerHTML = '';
    els.modalActions.innerHTML = '';
  }

  function openEditListModal(list) {
    let chosenColor = list.color;
    els.modalTitle.textContent = 'Edit list';
    els.modalBody.innerHTML = '';
    els.modalActions.innerHTML = '';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'modal-input';
    input.value = list.name;
    input.maxLength = 50;
    input.setAttribute('aria-label', 'List name');

    const colorLabel = document.createElement('div');
    colorLabel.textContent = 'Accent color';
    colorLabel.style.fontSize = '12.5px';
    colorLabel.style.fontWeight = '600';

    const colorGrid = document.createElement('div');
    colorGrid.className = 'modal-color-grid';

    ACCENT_COLORS.forEach(c => {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = `color-swatch${c.hex === chosenColor ? ' selected' : ''}`;
      swatch.style.backgroundColor = c.hex;
      swatch.title = c.name;
      swatch.setAttribute('aria-label', c.name);
      swatch.addEventListener('click', () => {
        chosenColor = c.hex;
        colorGrid.querySelectorAll('.color-swatch').forEach(el => el.classList.remove('selected'));
        swatch.classList.add('selected');
      });
      colorGrid.appendChild(swatch);
    });

    els.modalBody.append(input, colorLabel, colorGrid);

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn-secondary';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', closeModal);

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn-primary';
    saveBtn.textContent = 'Save';
    saveBtn.addEventListener('click', () => {
      if (input.value.trim()) {
        updateCustomList(list.id, input.value, chosenColor);
        closeModal();
      }
    });

    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveBtn.click();
      }
    });

    els.modalActions.append(cancelBtn, saveBtn);
    els.modalOverlay.classList.remove('hidden');
    input.focus();
    input.select();
  }

  function openDeleteListModal(list) {
    els.modalTitle.textContent = `Delete "${list.name}"?`;
    els.modalBody.textContent = 'All tasks in this list will be permanently deleted.';
    els.modalActions.innerHTML = '';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn-secondary';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', closeModal);

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn-danger';
    deleteBtn.textContent = 'Delete list';
    deleteBtn.addEventListener('click', () => {
      deleteCustomList(list.id);
      closeModal();
    });

    els.modalActions.append(cancelBtn, deleteBtn);
    els.modalOverlay.classList.remove('hidden');
  }

  function showToast(message, showUndo = false) {
    if (toastTimer) clearTimeout(toastTimer);
    els.toastMessage.textContent = message;
    els.toastUndoBtn.classList.toggle('hidden', !showUndo);
    els.toast.classList.remove('hidden');
    toastTimer = setTimeout(hideToast, 4500);
  }

  function hideToast() {
    if (toastTimer) clearTimeout(toastTimer);
    els.toast.classList.add('hidden');
  }

  // =========================================================================
  // Event Listeners
  // =========================================================================

  function bindEvents() {
    els.openSidebarBtn.addEventListener('click', openMobileSidebar);
    els.closeSidebarBtn.addEventListener('click', closeMobileSidebar);
    els.sidebarBackdrop.addEventListener('click', closeMobileSidebar);

    // Theme & Backup
    els.themeToggleBtn.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      saveState();
      applyThemeMode();
    });

    els.compactBtn.addEventListener('click', () => {
      state.compact = !state.compact;
      saveState();
      applyThemeMode();
      showToast(state.compact ? 'Compact view enabled' : 'Comfortable view enabled');
    });

    // Daily Notes controls
    els.notesPrevDayBtn.addEventListener('click', () => {
      selectedNotesDate = addDaysISO(-1, selectedNotesDate);
      renderDailyNotes();
    });
    els.notesNextDayBtn.addEventListener('click', () => {
      selectedNotesDate = addDaysISO(1, selectedNotesDate);
      renderDailyNotes();
    });
    els.notesDateInput.addEventListener('change', () => {
      if (els.notesDateInput.value) {
        selectedNotesDate = els.notesDateInput.value;
        renderDailyNotes();
      }
    });
    els.notesTodayBtn.addEventListener('click', () => {
      selectedNotesDate = getTodayISO();
      renderDailyNotes();
    });
    els.dailyNoteForm.addEventListener('submit', e => {
      e.preventDefault();
      const text = els.dailyNoteInput.value.trim();
      if (!text) return;
      if (!state.dailyNotes[selectedNotesDate]) state.dailyNotes[selectedNotesDate] = [];
      state.dailyNotes[selectedNotesDate].unshift({
        id: generateId('dnote'),
        text,
        pinned: false,
        createdAt: Date.now()
      });
      els.dailyNoteInput.value = '';
      saveState();
      renderAll();
    });

    els.shortcutsBtn.addEventListener('click', openShortcutsModal);
    els.statsBtn.addEventListener('click', openStatsModal);
    els.backupBtn.addEventListener('click', openBackupModal);

    els.importFileInput.addEventListener('change', e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ev => {
        try {
          const parsed = JSON.parse(ev.target.result);
          if (!parsed || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.customLists)) {
            showToast('Invalid backup file format');
            return;
          }
          state = {
            activeListId: parsed.activeListId || 'my-day',
            theme: parsed.theme === 'dark' ? 'dark' : 'light',
            sortBy: parsed.sortBy || 'default',
            completedExpanded: parsed.completedExpanded || {},
            customLists: parsed.customLists,
            tasks: parsed.tasks.map(normalizeTask)
          };
          selectedTaskId = null;
          saveState();
          closeModal();
          renderAll();
          showToast('Backup restored successfully');
        } catch (err) {
          showToast('Could not read backup file');
        }
      };
      reader.readAsText(file);
      els.importFileInput.value = '';
    });

    // Sort
    els.sortSelect.addEventListener('change', () => {
      state.sortBy = els.sortSelect.value;
      saveState();
      renderTasks();
    });

    // Focus Timer
    els.toggleFocusTimerBtn.addEventListener('click', () => {
      els.focusBar.classList.toggle('hidden');
      renderFocusTimer();
    });

    els.focusCloseBtn.addEventListener('click', () => {
      pauseFocusTimer();
      els.focusBar.classList.add('hidden');
      renderFocusTimer();
    });

    els.focusStartPauseBtn.addEventListener('click', () => {
      if (focusRunning) pauseFocusTimer();
      else startFocusTimer();
    });

    els.focusResetBtn.addEventListener('click', resetFocusTimer);

    document.querySelectorAll('.focus-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => setFocusMode(btn.dataset.mode));
    });

    els.drawerFocusBtn.addEventListener('click', () => {
      const task = selectedTaskId ? getTaskById(selectedTaskId) : null;
      if (!task) return;
      focusTaskTitle = task.title;
      els.focusBar.classList.remove('hidden');
      setFocusMode('focus');
      startFocusTimer();
    });

    // Search
    els.searchInput.addEventListener('input', () => {
      searchQuery = els.searchInput.value;
      if (searchQuery.trim()) activeTagFilter = null;
      els.clearSearchBtn.classList.toggle('hidden', !searchQuery.trim());
      renderAll();
    });

    els.clearSearchBtn.addEventListener('click', () => {
      searchQuery = '';
      els.searchInput.value = '';
      els.clearSearchBtn.classList.add('hidden');
      renderAll();
      els.searchInput.focus();
    });

    // New Custom List
    els.newListColorBtn.addEventListener('click', e => {
      e.stopPropagation();
      renderNewListColorPopover();
      els.newListColorPopover.classList.toggle('hidden');
    });

    els.newListForm.addEventListener('submit', e => {
      e.preventDefault();
      if (els.newListInput.value.trim()) {
        createCustomList(els.newListInput.value);
        els.newListInput.value = '';
        els.newListColorPopover.classList.add('hidden');
      }
    });

    document.addEventListener('click', e => {
      if (
        !els.newListColorPopover.classList.contains('hidden') &&
        !els.newListColorPopover.contains(e.target) &&
        e.target !== els.newListColorBtn
      ) {
        els.newListColorPopover.classList.add('hidden');
      }
    });

    // Completed Toggle
    els.completedToggleBtn.addEventListener('click', () => {
      const expandKey = searchQuery.trim() ? '__search__' : activeTagFilter ? `__tag_${activeTagFilter}` : state.activeListId;
      state.completedExpanded[expandKey] = !state.completedExpanded[expandKey];
      saveState();
      renderTasks();
    });

    els.clearCompletedBtn.addEventListener('click', clearCompletedTasks);

    // Quick-Add Task
    els.quickMyDayBtn.addEventListener('click', () => {
      quickAddMyDay = !quickAddMyDay;
      renderQuickAddOptions();
    });

    els.quickDueDateInput.addEventListener('change', () => {
      quickAddDueDate = els.quickDueDateInput.value;
      renderQuickAddOptions();
    });

    els.quickDueDateClear.addEventListener('click', e => {
      e.preventDefault();
      quickAddDueDate = '';
      renderQuickAddOptions();
    });

    els.quickAddForm.addEventListener('submit', e => {
      e.preventDefault();
      if (els.quickAddInput.value.trim()) {
        addTask(els.quickAddInput.value);
        els.quickAddInput.value = '';
        els.quickPrioritySelect.value = 'none';
        quickAddMyDay = state.activeListId === 'my-day';
        if (state.activeListId === 'today' || state.activeListId === 'planned') quickAddDueDate = getTodayISO();
        else if (state.activeListId === 'tomorrow') quickAddDueDate = addDaysISO(1);
        else quickAddDueDate = '';
        renderQuickAddOptions();
      }
    });

    // Detail Drawer
    els.closeDrawerBtn.addEventListener('click', closeDrawer);

    els.drawerTaskCheckbox.addEventListener('click', () => {
      if (selectedTaskId) toggleTaskCompleted(selectedTaskId);
    });

    els.drawerStarBtn.addEventListener('click', () => {
      if (selectedTaskId) toggleTaskImportant(selectedTaskId);
    });

    els.drawerTitleInput.addEventListener('input', () => {
      autoResizeTextarea(els.drawerTitleInput);
      if (selectedTaskId) updateTaskTitle(selectedTaskId, els.drawerTitleInput.value);
    });

    els.drawerTitleInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        els.drawerTitleInput.blur();
      }
    });

    els.addStepInput.addEventListener('input', () => {
      els.addStepBtn.classList.toggle('hidden', !els.addStepInput.value.trim());
    });

    els.addStepForm.addEventListener('submit', e => {
      e.preventDefault();
      if (selectedTaskId && els.addStepInput.value.trim()) {
        addStep(selectedTaskId, els.addStepInput.value);
        els.addStepInput.value = '';
        els.addStepBtn.classList.add('hidden');
        els.addStepInput.focus();
      }
    });

    els.drawerMyDayBtn.addEventListener('click', () => {
      if (selectedTaskId) toggleTaskMyDay(selectedTaskId);
    });

    els.drawerDueDateInput.addEventListener('change', () => {
      if (selectedTaskId) setTaskDueDate(selectedTaskId, els.drawerDueDateInput.value);
    });

    els.drawerClearDateBtn.addEventListener('click', () => {
      if (selectedTaskId) setTaskDueDate(selectedTaskId, null);
    });

    els.drawerRepeatSelect.addEventListener('change', () => {
      if (selectedTaskId) setTaskRepeat(selectedTaskId, els.drawerRepeatSelect.value);
    });

    els.drawerPrioritySelect.addEventListener('change', () => {
      if (selectedTaskId) setTaskPriority(selectedTaskId, els.drawerPrioritySelect.value);
    });

    els.drawerListSelect.addEventListener('change', () => {
      if (selectedTaskId) moveTaskToList(selectedTaskId, els.drawerListSelect.value);
    });

    els.addTagForm.addEventListener('submit', e => {
      e.preventDefault();
      if (selectedTaskId && els.addTagInput.value.trim()) {
        addTagToTask(selectedTaskId, els.addTagInput.value);
        els.addTagInput.value = '';
      }
    });

    document.querySelectorAll('.preset-btn[data-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!selectedTaskId) return;
        const preset = btn.dataset.preset;
        if (preset === 'today') setTaskDueDate(selectedTaskId, getTodayISO());
        else if (preset === 'tomorrow') setTaskDueDate(selectedTaskId, addDaysISO(1));
        else if (preset === 'nextweek') setTaskDueDate(selectedTaskId, addDaysISO(7));
      });
    });

    els.drawerNotesInput.addEventListener('input', () => {
      if (selectedTaskId) updateTaskNotes(selectedTaskId, els.drawerNotesInput.value);
    });

    els.drawerCopyBtn.addEventListener('click', () => {
      if (selectedTaskId) copyTaskToClipboard(selectedTaskId);
    });

    els.drawerDuplicateBtn.addEventListener('click', () => {
      if (selectedTaskId) duplicateTask(selectedTaskId);
    });

    els.drawerDeleteBtn.addEventListener('click', () => {
      if (selectedTaskId) deleteTask(selectedTaskId);
    });

    // Modal & Toast
    els.modalOverlay.addEventListener('click', e => {
      if (e.target === els.modalOverlay) closeModal();
    });

    els.toastUndoBtn.addEventListener('click', undoDeleteTask);

    // Keyboard Shortcuts
    document.addEventListener('keydown', e => {
      const tag = e.target.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        if (!els.modalOverlay.classList.contains('hidden')) closeModal();
        else if (!els.newListColorPopover.classList.contains('hidden')) els.newListColorPopover.classList.add('hidden');
        else if (els.sidebar.classList.contains('open')) closeMobileSidebar();
        else if (selectedTaskId) closeDrawer();
        return;
      }

      if (!isTyping && e.key === '/') {
        e.preventDefault();
        els.searchInput.focus();
      } else if (!isTyping && (e.key === 'n' || e.key === 'N')) {
        if (!els.quickAddWrapper.classList.contains('hidden')) {
          e.preventDefault();
          els.quickAddInput.focus();
        }
      } else if (!isTyping && e.key === '?') {
        e.preventDefault();
        openShortcutsModal();
      }
    });
  }

  // =========================================================================
  // Initialize
  // =========================================================================

  bindEvents();
  renderAll();
})();
