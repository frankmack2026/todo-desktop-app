/* ============================================
   待办事项 — 核心逻辑
   ============================================ */

const STORAGE_KEY = 'todo-app-tasks';
let tasks = [];
let currentFilter = 'all';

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

// ============================================
// Init
// ============================================
function init() {
  loadTasks();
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

  tasks.unshift({
    id: generateId(),
    title: trimmed,
    completed: false,
    createdAt: new Date().toISOString(),
  });

  saveTasks();
  render();
  taskInput.value = '';
  taskInput.focus();
}

function toggleTask(id) {
  const task = tasks.find(t => t.id === id);
  if (task) {
    task.completed = !task.completed;
    saveTasks();

    // 只更新当前项，不重新渲染整个列表
    const el = taskList.querySelector(`[data-id="${id}"]`);
    if (el) {
      const checkbox = el.querySelector('.task-checkbox');
      checkbox.checked = task.completed;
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
  switch (currentFilter) {
    case 'active':    return tasks.filter(t => !t.completed);
    case 'completed': return tasks.filter(t => t.completed);
    default:          return tasks;
  }
}

function setFilter(filter) {
  currentFilter = filter;
  filterTabs.forEach(tab => tab.classList.toggle('active', tab.dataset.filter === filter));
  render();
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
    taskList.innerHTML = filtered.map(task => `
      <div class="task-item ${task.completed ? 'completed' : ''}" data-id="${task.id}">
        <label class="task-checkbox-wrap">
          <input
            type="checkbox"
            class="task-checkbox"
            ${task.completed ? 'checked' : ''}
          />
        </label>
        <div class="task-content">
          <div class="task-title">${escapeHtml(task.title)}</div>
          <div class="task-time">${formatTime(task.createdAt)}</div>
        </div>
        <button class="task-delete" title="删除">✕</button>
      </div>
    `).join('');
  }

  updateCounts();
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
// Events
// ============================================
function bindEvents() {
  // Add: button click
  addBtn.addEventListener('click', () => addTask(taskInput.value));

  // Add: Enter key
  taskInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addTask(taskInput.value);
  });

  // Filter tabs
  filterTabs.forEach(tab => {
    tab.addEventListener('click', () => setFilter(tab.dataset.filter));
  });

  // Task actions (event delegation)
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
