/* ============================================
   待办事项桌面应用 — 核心逻辑
   ============================================ */

// --- State ---
const STORAGE_KEY = 'todo-app-tasks';
let tasks = [];
let currentFilter = 'all'; // 'all' | 'active' | 'completed'

// --- DOM refs ---
const taskInput = document.getElementById('taskInput');
const addBtn = document.getElementById('addBtn');
const taskList = document.getElementById('taskList');
const emptyState = document.getElementById('emptyState');
const filterTabs = document.querySelectorAll('.filter-tab');
const clearDoneBtn = document.getElementById('clearDoneBtn');

// --- Init ---
function init() {
  loadTasks();
  bindEvents();
  render();
}

// --- Persistence ---
function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    tasks = raw ? JSON.parse(raw) : [];
  } catch (e) {
    tasks = [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

// --- Task CRUD ---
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
    render();
  }
}

function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  saveTasks();
  render();
}

function clearCompleted() {
  tasks = tasks.filter(t => !t.completed);
  saveTasks();
  render();
}

// --- Filter ---
function getFilteredTasks() {
  switch (currentFilter) {
    case 'active':
      return tasks.filter(t => !t.completed);
    case 'completed':
      return tasks.filter(t => t.completed);
    default:
      return tasks;
  }
}

function setFilter(filter) {
  currentFilter = filter;
  filterTabs.forEach(tab => {
    tab.classList.toggle('active', tab.dataset.filter === filter);
  });
  render();
}

// --- Render ---
function render() {
  const filtered = getFilteredTasks();

  // Task list
  if (filtered.length === 0) {
    taskList.innerHTML = '';
    emptyState.classList.remove('hidden');
  } else {
    emptyState.classList.add('hidden');
    taskList.innerHTML = filtered.map(task => `
      <div class="task-item ${task.completed ? 'completed' : ''}" data-id="${task.id}">
        <input
          type="checkbox"
          class="task-checkbox"
          ${task.completed ? 'checked' : ''}
          title="${task.completed ? '标记为未完成' : '标记为完成'}"
        />
        <div class="task-content">
          <div class="task-title">${escapeHtml(task.title)}</div>
          <div class="task-time">${formatTime(task.createdAt)}</div>
        </div>
        <button class="task-delete" title="删除任务">✕</button>
      </div>
    `).join('');
  }

  // Update counts
  updateCounts();
}

function updateCounts() {
  const total = tasks.length;
  const active = tasks.filter(t => !t.completed).length;
  const completed = tasks.filter(t => t.completed).length;

  document.getElementById('countAll').textContent = total;
  document.getElementById('countActive').textContent = active;
  document.getElementById('countCompleted').textContent = completed;
  document.getElementById('totalCount').textContent = total;
  document.getElementById('remainingCount').textContent = active;

  // Show/hide clear button
  clearDoneBtn.style.visibility = completed > 0 ? 'visible' : 'hidden';
}

// --- Event Binding (event delegation) ---
function bindEvents() {
  // Add task: button
  addBtn.addEventListener('click', () => addTask(taskInput.value));

  // Add task: Enter key
  taskInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addTask(taskInput.value);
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

    // Checkbox toggle
    if (e.target.classList.contains('task-checkbox')) {
      toggleTask(id);
    }

    // Delete button
    if (e.target.classList.contains('task-delete')) {
      deleteTask(id);
    }
  });

  // Clear completed
  clearDoneBtn.addEventListener('click', clearCompleted);
}

// --- Helpers ---
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function formatTime(isoString) {
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now - date;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return '刚刚';
  if (diffMin < 60) return `${diffMin} 分钟前`;
  if (diffHour < 24) return `${diffHour} 小时前`;
  if (diffDay < 7) return `${diffDay} 天前`;

  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function escapeHtml(str) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return str.replace(/[&<>"']/g, c => map[c]);
}

// --- Boot ---
init();
