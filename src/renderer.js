/* ============================================
   待办事项 — 核心逻辑
   支持：添加/完成/删除/筛选 + 日历 + 优先级
   ============================================ */

const STORAGE_KEY = 'todo-app-tasks';
let tasks = [];
let currentFilter = 'all';

// Calendar state
let calYear, calMonth;
let calSelectedDate = null; // 'YYYY-MM-DD' or null

// --- DOM refs ---
const $ = (sel) => document.querySelector(sel);
const taskInput = $('#taskInput');
const addBtn = $('#addBtn');
const taskList = $('#taskList');
const emptyState = $('#emptyState');
const filterTabs = document.querySelectorAll('.filter-tab');
const clearDoneBtn = $('#clearDoneBtn');
const countAll = $('#countAll');
const countActive = $('#countActive');
const countCompleted = $('#countCompleted');
const totalCount = $('#totalCount');
const remainingCount = $('#remainingCount');

// New DOM refs
const dueDateInput = $('#dueDateInput');
const clearDateBtn = $('#clearDateBtn');
const priorityBtns = document.querySelectorAll('.priority-btn');
const calendarToggle = $('#calendarToggle');
const calendarWidget = $('#calendarWidget');
const calendarGrid = $('#calendarGrid');
const calTitle = $('#calTitle');
const calPrev = $('#calPrev');
const calNext = $('#calNext');

let selectedPriority = 'important'; // default

// ============================================
// Init
// ============================================
function init() {
  loadTasks();
  initCalendar();
  bindEvents();
  render();
}

// ============================================
// Persistence
// ============================================
function loadTasks() {
  try {
    tasks = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    tasks = [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

// ============================================
// Task CRUD
// ============================================
function addTask(title) {
  const trimmed = title.trim();
  if (!trimmed) return;

  const task = {
    id: generateId(),
    title: trimmed,
    completed: false,
    createdAt: new Date().toISOString(),
    dueDate: dueDateInput.value || null,
    priority: selectedPriority,
  };

  tasks.unshift(task);
  saveTasks();
  render();
  taskInput.value = '';
  dueDateInput.value = '';
  selectedPriority = 'important';
  updatePriorityUI();
  taskInput.focus();
}

function toggleTask(id) {
  const task = tasks.find(t => t.id === id);
  if (task) {
    task.completed = !task.completed;
    saveTasks();
    const el = taskList.querySelector(`[data-id="${id}"]`);
    if (el) {
      el.querySelector('.task-checkbox').checked = task.completed;
      el.classList.toggle('completed', task.completed);
    }
    updateCounts();
  }
}

function deleteTask(id) {
  const el = taskList.querySelector(`[data-id="${id}"]`);
  if (el) {
    el.classList.add('removing');
    el.addEventListener('animationend', () => {
      tasks = tasks.filter(t => t.id !== id);
      saveTasks();
      render();
    }, { once: true });
  } else {
    tasks = tasks.filter(t => t.id !== id);
    saveTasks();
    render();
  }
}

function clearCompleted() {
  tasks = tasks.filter(t => !t.completed);
  saveTasks();
  render();
}

// ============================================
// Filter
// ============================================
function getFilteredTasks() {
  let filtered = tasks;

  // Apply calendar date filter if selected
  if (calSelectedDate) {
    filtered = filtered.filter(t => t.dueDate === calSelectedDate);
  }

  // Apply status filter
  switch (currentFilter) {
    case 'active':    return filtered.filter(t => !t.completed);
    case 'completed': return filtered.filter(t => t.completed);
    default:          return filtered;
  }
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

  if (filtered.length === 0) {
    taskList.innerHTML = '';
    emptyState.classList.remove('hidden');
  } else {
    emptyState.classList.add('hidden');
    taskList.innerHTML = filtered.map(task => {
      const priorityCls = `priority-${task.priority || 'none'}`;
      const dateBadge = task.dueDate ? renderDateBadge(task.dueDate) : '';
      const priorityLabel = getPriorityLabel(task.priority);

      return `
        <div class="task-item ${priorityCls} ${task.completed ? 'completed' : ''}" data-id="${task.id}">
          <label class="task-checkbox-wrap">
            <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''} />
          </label>
          <div class="task-content">
            <div class="task-title">${escapeHtml(task.title)}</div>
            <div class="task-meta">
              <span class="task-time">${formatTime(task.createdAt)}</span>
              ${priorityLabel ? `<span class="task-priority-tag">${priorityLabel}</span>` : ''}
              ${dateBadge}
            </div>
          </div>
          <button class="task-delete" title="删除">✕</button>
        </div>
      `;
    }).join('');
  }

  updateCounts();
  renderCalendar();
}

function updateCounts() {
  const total = tasks.length;
  const active = tasks.filter(t => !t.completed).length;
  const completed = tasks.filter(t => t.completed).length;

  countAll.textContent = total;
  countActive.textContent = active;
  countCompleted.textContent = completed;
  totalCount.textContent = total;
  remainingCount.textContent = active;
  clearDoneBtn.style.visibility = completed > 0 ? 'visible' : 'hidden';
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

function daysBetween(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 86400000);
}

function formatDateShort(iso) {
  const d = new Date(iso);
  return `${d.getMonth()+1}/${d.getDate()}`;
}

// ============================================
// Calendar
// ============================================
function initCalendar() {
  const now = new Date();
  calYear = now.getFullYear();
  calMonth = now.getMonth(); // 0-based
}

function renderCalendar() {
  // Title
  calTitle.textContent = `${calYear}年${calMonth + 1}月`;

  // Build date → has-tasks map
  const taskDates = new Set();
  tasks.forEach(t => {
    if (t.dueDate) taskDates.add(t.dueDate);
  });

  const today = toDateStr(new Date());

  // First day of month and days in month
  const firstDay = new Date(calYear, calMonth, 1);
  const lastDay = new Date(calYear, calMonth + 1, 0);
  const daysInMonth = lastDay.getDate();
  const startDow = firstDay.getDay(); // 0=Sun

  // Previous month fill
  const prevLast = new Date(calYear, calMonth, 0);
  const prevDays = prevLast.getDate();

  let html = '';

  // Day headers
  const headers = ['日', '一', '二', '三', '四', '五', '六'];
  headers.forEach(h => { html += `<div class="cal-day-header">${h}</div>`; });

  // Previous month days
  for (let i = startDow - 1; i >= 0; i--) {
    const d = prevDays - i;
    const ds = toDateStr(new Date(calYear, calMonth - 1, d));
    html += `<div class="cal-day other-month">${d}</div>`;
  }

  // Current month days
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = toDateStr(new Date(calYear, calMonth, d));
    let cls = 'cal-day';
    if (ds === today) cls += ' today';
    if (taskDates.has(ds)) cls += ' has-tasks';
    if (ds === calSelectedDate) cls += ' selected';
    html += `<div class="${cls}" data-date="${ds}">${d}</div>`;
  }

  // Next month fill
  const remaining = 7 - ((startDow + daysInMonth) % 7);
  if (remaining < 7) {
    for (let d = 1; d <= remaining; d++) {
      html += `<div class="cal-day other-month">${d}</div>`;
    }
  }

  calendarGrid.innerHTML = html;
}

// ============================================
// Events
// ============================================
function bindEvents() {
  // Add task
  addBtn.addEventListener('click', () => addTask(taskInput.value));
  taskInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addTask(taskInput.value);
  });

  // Clear date
  clearDateBtn.addEventListener('click', () => {
    dueDateInput.value = '';
  });

  // Priority buttons
  priorityBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      selectedPriority = btn.dataset.priority;
      updatePriorityUI();
    });
  });

  // Calendar toggle
  calendarToggle.addEventListener('click', () => {
    const hidden = calendarWidget.classList.toggle('hidden');
    calendarToggle.innerHTML = hidden ? '📆 展开日历 ▸' : '📆 收起日历 ▾';
    if (!hidden) {
      initCalendar();
      renderCalendar();
    }
  });

  // Calendar navigation
  calPrev.addEventListener('click', () => {
    calMonth--;
    if (calMonth < 0) { calMonth = 11; calYear--; }
    renderCalendar();
  });
  calNext.addEventListener('click', () => {
    calMonth++;
    if (calMonth > 11) { calMonth = 0; calYear++; }
    renderCalendar();
  });

  // Calendar day click
  calendarGrid.addEventListener('click', (e) => {
    const dayEl = e.target.closest('.cal-day');
    if (!dayEl) return;
    const dateStr = dayEl.dataset.date;
    if (!dateStr) return;

    // Toggle: clicking same date clears the filter
    if (calSelectedDate === dateStr) {
      calSelectedDate = null;
    } else {
      calSelectedDate = dateStr;
    }
    render();
  });

  // Filter tabs
  filterTabs.forEach(tab => {
    tab.addEventListener('click', () => setFilter(tab.dataset.filter));
  });

  // Task actions (delegated)
  taskList.addEventListener('click', (e) => {
    const item = e.target.closest('.task-item');
    if (!item) return;
    const id = item.dataset.id;

    if (e.target.classList.contains('task-checkbox')) {
      toggleTask(id);
    }
    if (e.target.classList.contains('task-delete')) {
      deleteTask(id);
    }
  });

  // Clear completed
  clearDoneBtn.addEventListener('click', clearCompleted);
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
