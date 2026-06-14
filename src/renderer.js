/* ============================================
   待办事项 — 核心逻辑 (简化版)
   编辑/备注/日期/搜索/固定/透明度
   ============================================ */

const STORAGE_KEY = 'todo-app-tasks';
const OPACITY_KEY = 'todo-app-opacity';
const PIN_KEY = 'todo-app-pinned';
const THEME_PALETTE_KEY = 'todo-app-theme-palette';
const THEME_MODE_KEY = 'todo-app-theme-mode';
const PALETTES = ['indigo', 'morandi', 'dopamine'];
let tasks = [];
let currentFilter = 'all';
let searchQuery = '';
let editingId = null;
let pinned = false;
let optionsOpen = false;
let lastAddedId = null;
let removingIds = new Set();

// ── DOM refs ─────────────────────────────────
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const taskInput = $('#taskInput');
const addBtn = $('#addBtn');
const addTrigger = $('#addTrigger');
const addOptionsBtn = $('#addOptionsBtn');
const addOptionsPanel = $('#addOptionsPanel');
const taskList = $('#taskList');
const emptyState = $('#emptyState');
const filterPills = $$('.filter-pill');
const countAll = $('#countAll');
const countActive = $('#countActive');
const countCompleted = $('#countCompleted');
const bottomInfo = $('#bottomInfo');
const dueDateInput = $('#dueDateInput');
const clearDateBtn = $('#clearDateBtn');
const priorityBtns = $$('.priority-dot');
const searchInput = $('#searchInput');
const clearSearchBtn = $('#clearSearchBtn');
const searchBox = $('#searchBox');
const notesInput = $('#notesInput');
const clearDoneBtn = $('#clearDoneBtn');
const opacitySlider = $('#opacitySlider');
const pinOverlay = $('#pinOverlay');
const btnPin = $('#btnPin');
const btnMinimize = $('#btnMinimize');
const btnClose = $('#btnClose');
const btnPalette = $('#btnPalette');
const btnTheme = $('#btnTheme');

let selectedPriority = 'important';
let searchTimer = null;

// ═══════════════════════════════════════════
// Init
// ═══════════════════════════════════════════
function init() {
  loadTasks();
  initThemePalette();
  initThemeMode();
  initPin();
  initOpacity();
  bindTitleBar();
  bindEvents();
  bindResizeWatch();
  render();
}

// ═══════════════════════════════════════════
// 窗口大小响应 — 大窗口自动展开备注
// ═══════════════════════════════════════════
function bindResizeWatch() {
  const check = () => {
    const spacious = window.innerWidth >= 500 || window.innerHeight >= 650;
    document.body.classList.toggle('spacious', spacious);
  };
  window.addEventListener('resize', check);
  check();
}

// ═══════════════════════════════════════════
// Persistence
// ═══════════════════════════════════════════
function loadTasks() {
  try {
    tasks = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    tasks.forEach(t => { if (t.notes === undefined) t.notes = ''; });
  } catch { tasks = []; }
}
function saveTasks() { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); }

// ═══════════════════════════════════════════
// Task CRUD
// ═══════════════════════════════════════════
function addTask(title) {
  if (pinned) return;
  const t = title.trim();
  if (!t) return;
  const newId = generateId();
  lastAddedId = newId;
  tasks.unshift({
    id: newId, title: t, completed: false,
    createdAt: new Date().toISOString(),
    dueDate: dueDateInput.value || null,
    priority: selectedPriority,
    notes: notesInput.value.trim(),
  });
  saveTasks();
  taskInput.value = '';
  notesInput.value = '';
  dueDateInput.value = '';
  selectedPriority = 'important';
  updatePriorityUI();
  // 折叠更多选项
  if (optionsOpen) {
    optionsOpen = false;
    addOptionsPanel.classList.add('hidden');
    addOptionsBtn.classList.remove('active');
  }
  render();
  taskInput.focus();
  // 新待办项从上方滑入
  requestAnimationFrame(() => {
    const el = document.querySelector(`[data-id="${newId}"]`);
    if (el) {
      el.classList.add('entering');
      el.addEventListener('animationend', () => el.classList.remove('entering'), { once: true });
    }
  });
}

function toggleTask(id) {
  if (pinned) return;
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  const wasCompleted = task.completed;
  task.completed = !task.completed;
  saveTasks();
  render();
  // 标记完成时，删除线从左向右绘出
  if (!wasCompleted && task.completed) {
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-id="${id}"]`);
      if (el) {
        el.classList.add('strikethrough-enter');
        el.addEventListener('animationend', () => el.classList.remove('strikethrough-enter'), { once: true });
      }
    });
  }
}

function deleteTask(id) {
  if (pinned) return;
  // 先播放滑出动画，再移除
  const el = document.querySelector(`[data-id="${id}"]`);
  if (el && !el.classList.contains('removing')) {
    removingIds.add(id);
    el.classList.add('removing');
    el.addEventListener('animationend', () => {
      removingIds.delete(id);
      tasks = tasks.filter(t => t.id !== id);
      saveTasks();
      render();
    }, { once: true });
    return;
  }
  // 后备：直接删除 (元素不在 DOM 中时)
  tasks = tasks.filter(t => t.id !== id);
  saveTasks();
  render();
}

function clearCompleted() {
  if (pinned) return;
  tasks = tasks.filter(t => !t.completed);
  saveTasks();
  render();
}

// ═══════════════════════════════════════════
// Edit
// ═══════════════════════════════════════════
function startEdit(id) {
  if (pinned) return;
  if (editingId === id) return;
  if (editingId) cancelEdit(editingId);
  editingId = id;
  const el = document.querySelector(`[data-id="${id}"]`);
  if (!el) return;
  const display = el.querySelector('.task-title-display');
  const input = el.querySelector('.task-edit-input');
  display.classList.add('editing');
  input.classList.add('active');
  input.value = tasks.find(t => t.id === id)?.title || '';
  input.focus(); input.select();
}

function cancelEdit(id) {
  editingId = null;
  const el = document.querySelector(`[data-id="${id}"]`);
  if (!el) return;
  el.querySelector('.task-title-display').classList.remove('editing');
  el.querySelector('.task-edit-input').classList.remove('active');
}

function commitEdit(id, newTitle) {
  const t = newTitle.trim();
  const task = tasks.find(tk => tk.id === id);
  if (!task) return;
  if (t) task.title = t;
  saveTasks();
  editingId = null;
  render();
}

// ═══════════════════════════════════════════
// Notes
// ═══════════════════════════════════════════
function toggleNotes(id) {
  const el = document.querySelector(`[data-id="${id}"]`);
  if (!el) return;
  const area = el.querySelector('.task-notes-area');
  const textarea = el.querySelector('.task-notes-textarea');
  const isOpen = area.classList.toggle('open');
  if (isOpen) textarea.focus();
}

function saveNotes(id, text) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.notes = text;
  saveTasks();
}

function setTaskDueDate(id, dateStr) {
  if (pinned) return;
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.dueDate = dateStr || null;
  saveTasks();
  render();
}

// ═══════════════════════════════════════════
// Filter & Search
// ═══════════════════════════════════════════
function getFilteredTasks() {
  let filtered = tasks;
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter(t => t.title.toLowerCase().includes(q));
  }
  return filtered;
}

function setFilter(filter) {
  currentFilter = filter;
  filterPills.forEach(p => p.classList.toggle('active', p.dataset.filter === filter));
  render();
}

function updatePriorityUI() {
  priorityBtns.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.priority === selectedPriority);
  });
}

// ═══════════════════════════════════════════
// Render (简化 — 无单独归档区)
// ═══════════════════════════════════════════
function render() {
  const filtered = getFilteredTasks();
  const allTasks = [...filtered];
  let displayTasks;

  if (currentFilter === 'active') {
    displayTasks = allTasks.filter(t => !t.completed);
  } else if (currentFilter === 'completed') {
    displayTasks = allTasks.filter(t => t.completed);
  } else {
    // 'all' — 未完成在上，已完成在下
    const active = allTasks.filter(t => !t.completed);
    const completed = allTasks.filter(t => t.completed);
    displayTasks = [...active, ...completed];
  }

  if (displayTasks.length === 0) {
    taskList.innerHTML = '';
    emptyState.classList.remove('hidden');
  } else {
    emptyState.classList.add('hidden');
    taskList.innerHTML = displayTasks.map(task => renderTaskItem(task)).join('');
  }

  updateCounts(allTasks);
  if (pinned) lockInputs(true);
}

function renderTaskItem(task) {
  const priCls = `priority-${task.priority || 'none'}`;
  const dateText = task.dueDate ? renderDateText(task.dueDate) : '';
  const priDot = task.priority && task.priority !== 'none'
    ? `<span class="task-priority-dot ${task.priority}"></span>` : '';
  const hasNotes = task.notes ? ' has-notes' : '';
  const hasDate = task.dueDate ? ' has-date' : '';

  const hasNotesContent = task.notes ? ' has-notes-content' : '';

  return `
    <div class="task-item ${priCls} ${task.completed ? 'completed' : ''}${hasNotesContent}" data-id="${task.id}">
      <label class="task-checkbox-wrap">
        <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''} />
      </label>
      <div class="task-content">
        <div class="task-title-wrap">
          <div class="task-title-display">${escapeHtml(task.title)}</div>
          <input class="task-edit-input" value="${escapeHtml(task.title)}" maxlength="200" />
        </div>
        <div class="task-notes-area">
          <textarea class="task-notes-textarea" placeholder="备注..." rows="2">${escapeHtml(task.notes || '')}</textarea>
        </div>
      </div>
      <div class="task-meta-right">
        ${dateText ? `<span class="task-date-text ${dateText.cls}" data-action="date">${dateText.text}</span>` : ''}
        ${priDot}
        <span class="task-time">${formatTimeShort(task.createdAt)}</span>
      </div>
      <div class="task-actions">
        <button class="btn-task-action btn-notes ${hasNotes}" title="备注" data-action="notes">📝</button>
        <button class="btn-task-action ${hasDate}" title="日期" data-action="date">📅</button>
        <button class="btn-task-action" title="删除" data-action="delete">✕</button>
        <input type="date" class="task-date-hidden-input" value="${task.dueDate || ''}" data-action="date-input" />
      </div>
    </div>
  `;
}

function updateCounts(all) {
  const total = all.length;
  const active = all.filter(t => !t.completed).length;
  const completed = all.filter(t => t.completed).length;
  countAll.textContent = total;
  countActive.textContent = active;
  countCompleted.textContent = completed;
  bottomInfo.textContent = `共 ${total} 项任务`;
}

// ═══════════════════════════════════════════
// Date Helpers
// ═══════════════════════════════════════════
function renderDateText(dueDate) {
  const today = toDateStr(new Date());
  const tomorrow = toDateStr(addDays(new Date(), 1));
  if (dueDate < today) {
    const days = daysBetween(dueDate, today);
    return { text: `过期 ${days} 天`, cls: 'overdue' };
  }
  if (dueDate === today) return { text: '今天', cls: 'today' };
  if (dueDate === tomorrow) return { text: '明天', cls: 'soon' };
  if (daysBetween(today, dueDate) <= 7) return { text: formatDateShort(dueDate), cls: 'soon' };
  return { text: formatDateShort(dueDate), cls: '' };
}

function toDateStr(d) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate()+n); return r; }
function daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }
function formatDateShort(iso) { const d = new Date(iso); return `${d.getMonth()+1}/${d.getDate()}`; }

// ═══════════════════════════════════════════
// Title Bar, Pin & Opacity
// ═══════════════════════════════════════════
function bindTitleBar() {
  btnMinimize?.addEventListener('click', () => window.electronAPI?.minimizeWindow());
  btnClose?.addEventListener('click', () => window.electronAPI?.closeWindow());
  btnPin?.addEventListener('click', () => togglePin());
  btnPalette?.addEventListener('click', () => cyclePalette());
  btnTheme?.addEventListener('click', () => toggleThemeMode());
  opacitySlider?.addEventListener('input', () => {
    applyOpacity(opacitySlider.value);
    localStorage.setItem(OPACITY_KEY, opacitySlider.value);
  });
}

function initPin() {
  if (localStorage.getItem(PIN_KEY) === 'true') {
    pinned = true;
    document.body.classList.add('pinned');
    btnPin?.classList.add('active');
    window.electronAPI?.setAlwaysOnTop(true);
  }
}

function initOpacity() {
  if (!opacitySlider) return;
  const saved = localStorage.getItem(OPACITY_KEY) || '100';
  opacitySlider.value = saved;
  applyOpacity(saved);
}

// ═══════════════════════════════════════════
// Theme — 配色方案 + 深浅模式
// ═══════════════════════════════════════════
function initThemePalette() {
  // 兼容旧版 THEME_KEY
  const old = localStorage.getItem('todo-app-theme');
  if (old === 'dark' || old === 'light') {
    localStorage.removeItem('todo-app-theme');
    if (old === 'dark') localStorage.setItem(THEME_MODE_KEY, 'dark');
  }
  const saved = localStorage.getItem(THEME_PALETTE_KEY) || 'indigo';
  applyPalette(saved);
}

function initThemeMode() {
  const saved = localStorage.getItem(THEME_MODE_KEY);
  if (saved) {
    applyMode(saved);
  } else {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyMode(prefersDark ? 'dark' : 'light');
  }
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
    if (!localStorage.getItem(THEME_MODE_KEY)) {
      applyMode(e.matches ? 'dark' : 'light');
    }
  });
}

function cyclePalette() {
  const current = document.documentElement.getAttribute('data-theme') || 'indigo';
  const idx = PALETTES.indexOf(current);
  const next = PALETTES[(idx + 1) % PALETTES.length];
  applyPalette(next);
  localStorage.setItem(THEME_PALETTE_KEY, next);
}

function toggleThemeMode() {
  const current = document.documentElement.getAttribute('data-theme-mode') || 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  applyMode(next);
  localStorage.setItem(THEME_MODE_KEY, next);
}

function applyPalette(palette) {
  document.documentElement.setAttribute('data-theme', palette);
  updateThemeButtonIcons();
}

function applyMode(mode) {
  if (mode === 'dark') {
    document.documentElement.setAttribute('data-theme-mode', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme-mode');
  }
  updateThemeButtonIcons();
}

function updateThemeButtonIcons() {
  if (!btnTheme || !btnPalette) return;
  const palette = document.documentElement.getAttribute('data-theme') || 'indigo';
  const isDark = document.documentElement.hasAttribute('data-theme-mode');
  btnTheme.textContent = isDark ? '☀️' : '🌓';
  const icons = { indigo: '🎨', morandi: '🖌️', dopamine: '💖' };
  btnPalette.textContent = icons[palette] || '🎨';
  btnPalette.title = `配色：${palette}`;
}

function togglePin() {
  pinned = !pinned;
  if (pinned) {
    document.body.classList.add('pinned');
    btnPin?.classList.add('active');
    window.electronAPI?.setAlwaysOnTop(true);
    lockInputs(true);
  } else {
    document.body.classList.remove('pinned');
    btnPin?.classList.remove('active');
    window.electronAPI?.setAlwaysOnTop(false);
    lockInputs(false);
  }
  localStorage.setItem(PIN_KEY, pinned.toString());
}

function lockInputs(locked) {
  taskInput && (taskInput.readOnly = locked);
  notesInput && (notesInput.readOnly = locked);
  dueDateInput && (dueDateInput.disabled = locked);
  document.querySelectorAll('.task-edit-input, .task-notes-textarea, .task-date-hidden-input')
    .forEach(el => { el.readOnly = locked; el.disabled = locked; });
  document.querySelectorAll('.task-checkbox')
    .forEach(el => { el.disabled = locked; });
  document.querySelectorAll('.btn-task-action, .add-submit-btn, .add-trigger, .add-options-btn, .btn-option-clear, .search-clear, .btn-clear-done, .filter-pill, .priority-dot')
    .forEach(el => { if (locked) el.setAttribute('disabled', ''); else el.removeAttribute('disabled'); });
  if (pinOverlay) pinOverlay.style.display = locked ? 'block' : 'none';
}

function applyOpacity(sliderValue) {
  // 统一使用 CSS 背景透明度，文字始终保持不透明
  applyBgAlpha(parseInt(sliderValue) / 100);
}

function applyBgAlpha(alpha) { document.documentElement.style.setProperty('--bg-alpha', String(alpha)); }

// ═══════════════════════════════════════════
// Events
// ═══════════════════════════════════════════
function bindEvents() {
  // 全局键盘拦截 (固定模式)
  document.addEventListener('keydown', e => {
    if (!pinned) return;
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target.isContentEditable) {
      e.preventDefault(); e.stopPropagation();
    }
  }, true);

  // 添加任务
  addBtn?.addEventListener('click', () => addTask(taskInput.value));
  addTrigger?.addEventListener('click', () => { taskInput.focus(); });
  taskInput.addEventListener('keydown', e => {
    if (pinned) { e.preventDefault(); return; }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addTask(taskInput.value); }
  });
  // 输入时自动展开更多选项
  taskInput.addEventListener('input', () => {
    if (pinned) return;
    if (taskInput.value.trim() && !optionsOpen) {
      optionsOpen = true;
      addOptionsPanel.classList.remove('hidden');
      addOptionsBtn.classList.add('active');
    }
  });
  notesInput.addEventListener('keydown', e => {
    if (pinned) { e.preventDefault(); return; }
    if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); addTask(taskInput.value); }
  });

  // 选项面板
  addOptionsBtn?.addEventListener('click', () => {
    if (pinned) return;
    optionsOpen = !optionsOpen;
    addOptionsPanel.classList.toggle('hidden', !optionsOpen);
    addOptionsBtn.classList.toggle('active', optionsOpen);
  });

  // 日期清除
  clearDateBtn?.addEventListener('click', () => { if (!pinned) dueDateInput.value = ''; });

  // 优先级
  priorityBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      if (pinned) return;
      selectedPriority = btn.dataset.priority;
      updatePriorityUI();
    });
  });

  // 搜索
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      searchQuery = searchInput.value.trim();
      clearSearchBtn.classList.toggle('visible', !!searchQuery);
      render();
    }, 150);
  });
  clearSearchBtn.addEventListener('click', () => {
    if (pinned) return;
    searchInput.value = ''; searchQuery = '';
    clearSearchBtn.classList.remove('visible');
    render(); searchInput.focus();
  });

  // 筛选
  filterPills.forEach(pill => {
    pill.addEventListener('click', () => { if (!pinned) setFilter(pill.dataset.filter); });
  });

  // 清除已完成
  clearDoneBtn?.addEventListener('click', () => { if (!pinned) clearCompleted(); });

  // 任务列表事件委托
  taskList.addEventListener('click', e => handleTaskClick(e));
  taskList.addEventListener('dblclick', e => handleTaskDblClick(e));
  taskList.addEventListener('change', e => handleTaskChange(e));
  taskList.addEventListener('keydown', e => handleTaskKeydown(e));
  taskList.addEventListener('blur', e => handleTaskBlur(e), true);
  taskList.addEventListener('focusout', e => handleTaskFocusOut(e));
}

// ═══════════════════════════════════════════
// Task Event Handlers
// ═══════════════════════════════════════════
function getTaskId(e) { return e.target.closest('.task-item')?.dataset.id || null; }

function handleTaskClick(e) {
  if (pinned) return;
  const id = getTaskId(e); if (!id) return;
  // 正在移除中的项目忽略所有点击
  if (removingIds.has(id)) return;
  if (e.target.classList.contains('task-checkbox')) { toggleTask(id); return; }
  if (e.target.closest('[data-action="delete"]')) { deleteTask(id); return; }
  if (e.target.closest('[data-action="notes"]')) { toggleNotes(id); return; }
  if (e.target.closest('[data-action="date"]')) {
    const hi = e.target.closest('.task-item').querySelector('.task-date-hidden-input');
    if (hi) hi.showPicker(); return;
  }
}

function handleTaskDblClick(e) {
  if (pinned) return;
  const id = getTaskId(e); if (!id) return;
  if (e.target.closest('.task-title-display') || e.target.closest('.task-content')) startEdit(id);
}

function handleTaskChange(e) {
  if (pinned) return;
  if (e.target.classList.contains('task-date-hidden-input')) {
    const id = getTaskId(e); if (id) setTaskDueDate(id, e.target.value);
  }
}

function handleTaskKeydown(e) {
  if (pinned) { e.preventDefault(); return; }
  if (e.target.classList.contains('task-edit-input')) {
    const id = getTaskId(e); if (!id) return;
    if (e.key === 'Enter') { e.preventDefault(); commitEdit(id, e.target.value); }
    else if (e.key === 'Escape') { e.preventDefault(); cancelEdit(id); render(); }
  }
  if (e.target.classList.contains('task-notes-textarea') && e.ctrlKey && e.key === 'Enter') {
    const id = getTaskId(e); if (id) saveNotes(id, e.target.value);
  }
}

function handleTaskBlur(e) {
  if (pinned) return;
  if (e.target.classList.contains('task-edit-input')) {
    const id = getTaskId(e); if (id && editingId === id) commitEdit(id, e.target.value);
  }
}

function handleTaskFocusOut(e) {
  if (pinned) return;
  if (e.target.classList.contains('task-notes-textarea')) {
    const id = getTaskId(e); if (id) saveNotes(id, e.target.value);
  }
}

// ═══════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════
function generateId() { return Date.now().toString(36) + Math.random().toString(36).slice(2,10); }

function formatTimeShort(iso) {
  const date = new Date(iso); const now = new Date();
  const mins = Math.floor((now - date) / 60000);
  if (mins < 1)  return '刚刚';
  if (mins < 60) return `${mins}分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}天前`;
  return `${date.getMonth()+1}/${date.getDate()}`;
}

function escapeHtml(s) {
  const m = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
  return s.replace(/[&<>"']/g, c => m[c]);
}

// ═══════════════════════════════════════════
// Boot
// ═══════════════════════════════════════════
init();
