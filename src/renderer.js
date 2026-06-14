/* ============================================
   待办事项 — 核心逻辑
   编辑/备注/日期/搜索/归档
   ============================================ */

const STORAGE_KEY = 'todo-app-tasks';
const OPACITY_KEY = 'todo-app-opacity';
const PIN_KEY = 'todo-app-pinned';
let tasks = [];
let currentFilter = 'all';
let searchQuery = '';
let archiveOpen = false;
let editingId = null;
let pinned = false;

// Calendar state
let calYear, calMonth;
let calSelectedDate = null;

// --- DOM refs ---
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const taskInput = $('#taskInput');
const addBtn = $('#addBtn');
const taskList = $('#taskList');
const emptyState = $('#emptyState');
const filterTabs = $$('.filter-tab');
const countAll = $('#countAll');
const countActive = $('#countActive');
const totalCount = $('#totalCount');
const remainingCount = $('#remainingCount');
const dueDateInput = $('#dueDateInput');
const clearDateBtn = $('#clearDateBtn');
const priorityBtns = $$('.priority-dot');
const calendarToggle = $('#calendarToggle');
const calendarWidget = $('#calendarWidget');
const calendarGrid = $('#calendarGrid');
const calTitle = $('#calTitle');
const calPrev = $('#calPrev');
const calNext = $('#calNext');
const searchInput = $('#searchInput');
const clearSearchBtn = $('#clearSearchBtn');
const archiveSection = $('#archiveSection');
const archiveToggle = $('#archiveToggle');
const archiveList = $('#archiveList');
const archiveCount = $('#archiveCount');
const archiveActions = $('#archiveActions');
const archiveArrow = $('.archive-arrow');
const clearDoneBtn = $('#clearDoneBtn');
const notesInput = $('#notesInput');
const opacitySlider = $('#opacitySlider');
const pinOverlay = $('#pinOverlay');
const btnPin = $('#btnPin');
const btnMinimize = $('#btnMinimize');
const btnClose = $('#btnClose');

let selectedPriority = 'important';
let searchTimer = null;

// ============================================
// Init
// ============================================
function init() {
  loadTasks();
  initPin();
  initOpacity();
  initCalendar();
  bindTitleBar();
  bindEvents();
  render();
}

// ============================================
// Persistence
// ============================================
function loadTasks() {
  try {
    tasks = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    // Ensure all tasks have notes field
    tasks.forEach(t => { if (t.notes === undefined) t.notes = ''; });
  } catch { tasks = []; }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

// ============================================
// Task CRUD
// ============================================
function addTask(title) {
  if (pinned) return;
  const t = title.trim();
  if (!t) return;
  tasks.unshift({
    id: generateId(),
    title: t,
    completed: false,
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
  render();
  taskInput.focus();
}

function toggleTask(id) {
  if (pinned) return;
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.completed = !task.completed;
  saveTasks();
  // Close archive if opening and completed
  if (task.completed && !archiveOpen) {
    archiveOpen = true;
  }
  render();
}

function deleteTask(id) {
  if (pinned) return;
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

// ============================================
// Edit Task
// ============================================
function startEdit(id) {
  if (pinned) return;
  if (editingId === id) return;
  // Cancel any existing edit
  if (editingId) cancelEdit(editingId);

  editingId = id;
  const el = taskList.querySelector(`[data-id="${id}"]`) || archiveList.querySelector(`[data-id="${id}"]`);
  if (!el) return;
  const display = el.querySelector('.task-title-display');
  const input = el.querySelector('.task-edit-input');
  display.classList.add('editing');
  input.classList.add('active');
  input.value = tasks.find(t => t.id === id)?.title || '';
  input.focus();
  input.select();
}

function cancelEdit(id) {
  editingId = null;
  const el = taskList.querySelector(`[data-id="${id}"]`) || archiveList.querySelector(`[data-id="${id}"]`);
  if (!el) return;
  const display = el.querySelector('.task-title-display');
  const input = el.querySelector('.task-edit-input');
  display.classList.remove('editing');
  input.classList.remove('active');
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

// ============================================
// Notes
// ============================================
function toggleNotes(id) {
  const el = taskList.querySelector(`[data-id="${id}"]`) || archiveList.querySelector(`[data-id="${id}"]`);
  if (!el) return;
  const area = el.querySelector('.task-notes-area');
  const textarea = el.querySelector('.task-notes-textarea');
  const btn = el.querySelector('.btn-task-action.has-notes, .btn-task-action:not(.has-date)');
  const isOpen = area.classList.toggle('open');
  if (isOpen) {
    textarea.focus();
  }
}

function saveNotes(id, text) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.notes = text;
  saveTasks();
  // Update notes button state
  const el = taskList.querySelector(`[data-id="${id}"]`) || archiveList.querySelector(`[data-id="${id}"]`);
  if (el) {
    const btn = el.querySelector('.btn-notes');
    if (btn) btn.classList.toggle('has-notes', !!text);
  }
}

// ============================================
// Per-task Due Date
// ============================================
function setTaskDueDate(id, dateStr) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.dueDate = dateStr || null;
  saveTasks();
  render();
}

// ============================================
// Filter + Search
// ============================================
function getFilteredTasks() {
  let filtered = tasks;

  // Search filter
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter(t => t.title.toLowerCase().includes(q));
  }

  // Calendar date filter
  if (calSelectedDate) {
    filtered = filtered.filter(t => t.dueDate === calSelectedDate);
  }

  return filtered;
}

function setFilter(filter) {
  currentFilter = filter;
  filterTabs.forEach(tab => tab.classList.toggle('active', tab.dataset.filter === filter));
  render();
}

// ============================================
// Priority UI
// ============================================
function updatePriorityUI() {
  priorityBtns.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.priority === selectedPriority);
  });
}

// ============================================
// Render
// ============================================
function render() {
  const filtered = getFilteredTasks();
  const activeTasks = filtered.filter(t => !t.completed);
  const completedTasks = filtered.filter(t => t.completed);

  // Active task list
  if (activeTasks.length === 0 && completedTasks.length === 0) {
    taskList.innerHTML = '';
    emptyState.classList.remove('hidden');
  } else {
    emptyState.classList.add('hidden');
    taskList.innerHTML = activeTasks.map(task => renderTaskItem(task)).join('');
  }

  // Archive section
  archiveCount.textContent = completedTasks.length;

  if (completedTasks.length > 0) {
    archiveSection.style.display = 'block';
    if (archiveOpen) {
      archiveList.classList.remove('hidden');
      archiveActions.classList.remove('hidden');
      archiveArrow.classList.add('open');
      archiveList.innerHTML = completedTasks.map(task => renderTaskItem(task)).join('');
    } else {
      archiveList.classList.add('hidden');
      archiveActions.classList.add('hidden');
      archiveArrow.classList.remove('open');
      archiveList.innerHTML = '';
    }
  } else {
    archiveSection.style.display = 'none';
    archiveList.classList.add('hidden');
    archiveActions.classList.add('hidden');
    archiveList.innerHTML = '';
  }

  updateCounts();
  renderCalendar();

  // 固定模式下，每次渲染后重新锁定动态生成的元素
  if (pinned) lockInputs(true);
}

function renderTaskItem(task) {
  const priorityCls = `priority-${task.priority || 'none'}`;
  const dateBadge = task.dueDate ? renderDateBadge(task.dueDate) : '';
  const priorityLabel = getPriorityLabel(task.priority);
  const hasNotes = task.notes ? ' has-notes' : '';
  const hasDate = task.dueDate ? ' has-date' : '';

  return `
    <div class="task-item ${priorityCls} ${task.completed ? 'completed' : ''}" data-id="${task.id}">
      <label class="task-checkbox-wrap">
        <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''} />
      </label>
      <div class="task-content">
        <div class="task-title-wrap">
          <div class="task-title-display">${escapeHtml(task.title)}</div>
          <input class="task-edit-input" value="${escapeHtml(task.title)}" maxlength="200" />
        </div>
        <div class="task-meta">
          <span class="task-time">${formatTime(task.createdAt)}</span>
          ${priorityLabel ? `<span class="task-priority-tag">${priorityLabel}</span>` : ''}
          ${dateBadge ? `<span class="task-date-badge-wrap" onclick="event.stopPropagation();document.querySelector('[data-id=\\'${task.id}\\'] .task-date-hidden-input').showPicker()">${dateBadge}</span>` : ''}
        </div>
        <div class="task-notes-area">
          <textarea class="task-notes-textarea" placeholder="添加备注..." rows="2">${escapeHtml(task.notes || '')}</textarea>
        </div>
      </div>
      <div class="task-actions">
        <button class="btn-task-action btn-notes ${hasNotes}" title="备注" data-action="notes">📝</button>
        <button class="btn-task-action ${hasDate}" title="截止日期" data-action="date">📅</button>
        <button class="btn-task-action" title="删除" data-action="delete">✕</button>
        <input type="date" class="task-date-hidden-input" value="${task.dueDate || ''}" data-action="date-input" />
      </div>
    </div>
  `;
}

function updateCounts() {
  const filtered = getFilteredTasks();
  const total = filtered.length;
  const active = filtered.filter(t => !t.completed).length;

  countAll.textContent = total;
  countActive.textContent = active;
  totalCount.textContent = total;
  remainingCount.textContent = active;
}

// ============================================
// Date Helpers
// ============================================
function renderDateBadge(dueDate) {
  const today = toDateStr(new Date());
  const tomorrow = toDateStr(addDays(new Date(), 1));
  const dayAfter = toDateStr(addDays(new Date(), 2));

  let cls, text;
  if (dueDate < today) {
    cls = 'overdue';
    const days = daysBetween(dueDate, today);
    text = `⚠ 已过期 ${days} 天`;
  } else if (dueDate === today) {
    cls = 'today';
    text = '📅 今天截止';
  } else if (dueDate === tomorrow) {
    cls = 'soon';
    text = '📅 明天截止';
  } else if (dueDate === dayAfter) {
    cls = 'soon';
    text = '📅 后天截止';
  } else if (daysBetween(today, dueDate) <= 7) {
    cls = 'soon';
    text = `📅 ${formatDateShort(dueDate)} 截止`;
  } else {
    cls = 'normal';
    text = `📅 ${formatDateShort(dueDate)}`;
  }

  return `<span class="task-date-badge ${cls}">${text}</span>`;
}

function getPriorityLabel(priority) {
  const map = { urgent: '🔴', important: '🟠', normal: '🔵', none: '' };
  return map[priority] || '';
}

function toDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate()+n); return r; }
function daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }
function formatDateShort(iso) { const d = new Date(iso); return `${d.getMonth()+1}/${d.getDate()}`; }

// ============================================
// Calendar
// ============================================
function initCalendar() {
  const now = new Date();
  calYear = now.getFullYear();
  calMonth = now.getMonth();
}

function renderCalendar() {
  calTitle.textContent = `${calYear}年${calMonth + 1}月`;
  const taskDates = new Set();
  tasks.forEach(t => { if (t.dueDate) taskDates.add(t.dueDate); });
  const today = toDateStr(new Date());
  const firstDay = new Date(calYear, calMonth, 1);
  const lastDay = new Date(calYear, calMonth + 1, 0);
  const daysInMonth = lastDay.getDate();
  const startDow = firstDay.getDay();
  const prevLast = new Date(calYear, calMonth, 0);
  const prevDays = prevLast.getDate();

  let html = '';
  ['日','一','二','三','四','五','六'].forEach(h => { html += `<div class="cal-day-header">${h}</div>`; });

  for (let i = startDow - 1; i >= 0; i--) {
    html += `<div class="cal-day other-month">${prevDays - i}</div>`;
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const ds = toDateStr(new Date(calYear, calMonth, d));
    let cls = 'cal-day';
    if (ds === today) cls += ' today';
    if (taskDates.has(ds)) cls += ' has-tasks';
    if (ds === calSelectedDate) cls += ' selected';
    html += `<div class="${cls}" data-date="${ds}">${d}</div>`;
  }

  const remaining = 7 - ((startDow + daysInMonth) % 7);
  if (remaining < 7) {
    for (let d = 1; d <= remaining; d++) {
      html += `<div class="cal-day other-month">${d}</div>`;
    }
  }

  calendarGrid.innerHTML = html;
}

// ============================================
// Title Bar, Pin & Opacity
// ============================================
function bindTitleBar() {
  if (btnMinimize) {
    btnMinimize.addEventListener('click', () => {
      window.electronAPI?.minimizeWindow();
    });
  }
  if (btnClose) {
    btnClose.addEventListener('click', () => {
      window.electronAPI?.closeWindow();
    });
  }
  if (btnPin) {
    btnPin.addEventListener('click', () => {
      togglePin();
    });
  }
  if (opacitySlider) {
    opacitySlider.addEventListener('input', () => {
      applyOpacity(opacitySlider.value);
      localStorage.setItem(OPACITY_KEY, opacitySlider.value);
    });
  }
}

function initPin() {
  const saved = localStorage.getItem(PIN_KEY);
  if (saved === 'true') {
    pinned = true;
    document.body.classList.add('pinned');
    btnPin?.classList.add('active');
    window.electronAPI?.setAlwaysOnTop(true);
  }
}

function initOpacity() {
  if (!opacitySlider) return;
  const saved = localStorage.getItem(OPACITY_KEY);
  const initial = saved || '100';
  opacitySlider.value = initial;
  applyOpacity(initial);
}

function togglePin() {
  pinned = !pinned;
  if (pinned) {
    document.body.classList.add('pinned');
    btnPin?.classList.add('active');
    window.electronAPI?.setAlwaysOnTop(true);
    // 固定模式：窗口完全不透明，背景独立控制
    window.electronAPI?.setOpacity(1);
    applyBgAlpha(opacitySlider ? parseInt(opacitySlider.value) / 100 : 1);
    // 禁用所有输入控件
    lockInputs(true);
  } else {
    document.body.classList.remove('pinned');
    btnPin?.classList.remove('active');
    window.electronAPI?.setAlwaysOnTop(false);
    // 正常模式：窗口整体透明，背景不透明
    document.documentElement.style.setProperty('--bg-alpha', '1');
    applyOpacity(opacitySlider ? opacitySlider.value : '100');
    // 恢复所有输入控件
    lockInputs(false);
  }
  localStorage.setItem(PIN_KEY, pinned.toString());
}

function lockInputs(locked) {
  // 标题栏输入 (保留标题栏按钮可用)
  if (taskInput) taskInput.readOnly = locked;
  if (notesInput) notesInput.readOnly = locked;
  if (dueDateInput) dueDateInput.disabled = locked;
  // 搜索保留可输入 (仅过滤视图，不修改数据)
  // 所有动态渲染的任务内元素
  document.querySelectorAll('.task-edit-input, .task-notes-textarea, .task-date-hidden-input')
    .forEach(el => { el.readOnly = locked; el.disabled = locked; });
  document.querySelectorAll('.task-checkbox')
    .forEach(el => { el.disabled = locked; });
  document.querySelectorAll('.btn-task-action, .btn-add-icon, .btn-option-clear, .btn-search-clear, .btn-calendar-toggle, .btn-clear-done, .cal-nav, .archive-toggle, .filter-tab, .priority-dot')
    .forEach(el => { if (locked) el.setAttribute('disabled', ''); else el.removeAttribute('disabled'); });

  // 显示/隐藏遮罩
  if (pinOverlay) {
    pinOverlay.style.display = locked ? 'block' : 'none';
  }
}

function applyOpacity(sliderValue) {
  const val = parseInt(sliderValue) / 100;
  if (pinned) {
    applyBgAlpha(val);
  } else {
    window.electronAPI?.setOpacity(val);
  }
}

function applyBgAlpha(alpha) {
  document.documentElement.style.setProperty('--bg-alpha', String(alpha));
}

// ============================================
// Events
// ============================================
function bindEvents() {
  // 固定模式下全局拦截键盘输入
  document.addEventListener('keydown', e => {
    if (!pinned) return;
    const tag = e.target.tagName;
    // 阻止所有可编辑元素的键盘输入
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target.isContentEditable) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true); // 捕获阶段，优先级最高

  // Add task
  addBtn.addEventListener('click', () => { if (!pinned) addTask(taskInput.value); });
  taskInput.addEventListener('keydown', e => {
    if (pinned) { e.preventDefault(); return; }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      addTask(taskInput.value);
    }
  });
  // Allow Ctrl+Enter in notes to add
  notesInput.addEventListener('keydown', e => {
    if (pinned) { e.preventDefault(); return; }
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault();
      addTask(taskInput.value);
    }
  });

  // Clear date
  clearDateBtn.addEventListener('click', () => { if (!pinned) dueDateInput.value = ''; });

  // Priority
  priorityBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      if (pinned) return;
      selectedPriority = btn.dataset.priority;
      updatePriorityUI();
    });
  });

  // Search (allow reading, just no editing suggested)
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
    searchInput.value = '';
    searchQuery = '';
    clearSearchBtn.classList.remove('visible');
    render();
    searchInput.focus();
  });

  // Calendar toggle
  calendarToggle.addEventListener('click', () => {
    if (pinned) return;
    const hidden = calendarWidget.classList.toggle('hidden');
    calendarToggle.textContent = hidden ? '📆 日历 ▸' : '📆 日历 ▾';
    if (!hidden) { initCalendar(); renderCalendar(); }
  });
  calPrev.addEventListener('click', () => { if (pinned) return; calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(); });
  calNext.addEventListener('click', () => { if (pinned) return; calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(); });
  calendarGrid.addEventListener('click', e => {
    if (pinned) return;
    const dayEl = e.target.closest('.cal-day');
    if (!dayEl) return;
    const ds = dayEl.dataset.date;
    if (!ds) return;
    calSelectedDate = calSelectedDate === ds ? null : ds;
    render();
  });

  // Archive toggle
  archiveToggle.addEventListener('click', () => {
    if (pinned) return;
    archiveOpen = !archiveOpen;
    render();
  });

  // Task list delegated events
  taskList.addEventListener('click', e => handleTaskClick(e));
  taskList.addEventListener('dblclick', e => handleTaskDblClick(e));
  taskList.addEventListener('change', e => handleTaskChange(e));
  taskList.addEventListener('keydown', e => handleTaskKeydown(e));
  taskList.addEventListener('blur', e => handleTaskBlur(e), true);
  taskList.addEventListener('focusout', e => handleTaskFocusOut(e));

  // Archive list events (same handlers)
  archiveList.addEventListener('click', e => handleTaskClick(e));
  archiveList.addEventListener('dblclick', e => handleTaskDblClick(e));
  archiveList.addEventListener('change', e => handleTaskChange(e));
  archiveList.addEventListener('keydown', e => handleTaskKeydown(e));
  archiveList.addEventListener('blur', e => handleTaskBlur(e), true);
  archiveList.addEventListener('focusout', e => handleTaskFocusOut(e));

  // Filter tabs
  filterTabs.forEach(tab => {
    tab.addEventListener('click', () => { if (!pinned) setFilter(tab.dataset.filter); });
  });

  // Clear completed
  clearDoneBtn.addEventListener('click', () => { if (!pinned) clearCompleted(); });
}

function getTaskIdFromEvent(e) {
  const item = e.target.closest('.task-item');
  return item ? item.dataset.id : null;
}

function handleTaskClick(e) {
  if (pinned) return;
  const id = getTaskIdFromEvent(e);
  if (!id) return;

  if (e.target.classList.contains('task-checkbox')) {
    toggleTask(id);
    return;
  }
  if (e.target.closest('[data-action="delete"]')) {
    deleteTask(id);
    return;
  }
  if (e.target.closest('[data-action="notes"]')) {
    toggleNotes(id);
    return;
  }
  if (e.target.closest('[data-action="date"]')) {
    const hiddenInput = e.target.closest('.task-item').querySelector('.task-date-hidden-input');
    if (hiddenInput) hiddenInput.showPicker();
    return;
  }
}

function handleTaskDblClick(e) {
  if (pinned) return;
  const id = getTaskIdFromEvent(e);
  if (!id) return;
  // Only start edit on double-clicking title area
  if (e.target.closest('.task-title-display') || e.target.closest('.task-title-wrap') || e.target.closest('.task-content')) {
    startEdit(id);
  }
}

function handleTaskChange(e) {
  if (pinned) return;
  if (e.target.classList.contains('task-date-hidden-input')) {
    const id = getTaskIdFromEvent(e);
    if (id) setTaskDueDate(id, e.target.value);
  }
}

function handleTaskKeydown(e) {
  if (pinned) { e.preventDefault(); return; }
  if (e.target.classList.contains('task-edit-input')) {
    const id = getTaskIdFromEvent(e);
    if (!id) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      commitEdit(id, e.target.value);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelEdit(id);
      render();
    }
  }

  // Save notes on Ctrl+Enter in notes textarea
  if (e.target.classList.contains('task-notes-textarea') && e.ctrlKey && e.key === 'Enter') {
    const id = getTaskIdFromEvent(e);
    if (id) saveNotes(id, e.target.value);
  }
}

function handleTaskBlur(e) {
  if (pinned) return;
  if (e.target.classList.contains('task-edit-input')) {
    const id = getTaskIdFromEvent(e);
    if (id && editingId === id) {
      commitEdit(id, e.target.value);
    }
  }
}

function handleTaskFocusOut(e) {
  if (pinned) return;
  if (e.target.classList.contains('task-notes-textarea')) {
    const id = getTaskIdFromEvent(e);
    if (id) saveNotes(id, e.target.value);
  }
}

// ============================================
// Helpers
// ============================================
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function formatTime(iso) {
  const date = new Date(iso);
  const now = new Date();
  const mins = Math.floor((now - date) / 60000);
  if (mins < 1)  return '刚刚';
  if (mins < 60) return `${mins} 分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} 天前`;
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}

function escapeHtml(s) {
  const m = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
  return s.replace(/[&<>"']/g, c => m[c]);
}

// ============================================
// Boot
// ============================================
init();
