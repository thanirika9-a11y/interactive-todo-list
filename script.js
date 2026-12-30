// LocalStorage keys
const STORAGE_KEY = "taskflow_studio_tasks_v1";
const THEME_KEY = "taskflow_studio_theme_v1";
const XP_KEY = "taskflow_studio_xp_v1";

// State
let tasks = loadTasks();
let xp = loadXP();
let currentFilter = "all";
let searchQuery = "";
let currentSort = "custom";
let editingTaskId = null;
let expandedSubtasks = new Set();
let draggedTaskId = null;
let lastDeletedSnapshot = null;
let undoTimeout = null;

// Focus Timer State
let timerDurationSec = 25 * 60;
let timerRemainingSec = 25 * 60;
let timerInterval = null;
let focusedTaskId = null;

// DOM Elements
const taskInput = document.getElementById("task-input");
const addTaskBtn = document.getElementById("add-task-btn");
const prioritySelect = document.getElementById("priority-select");
const categorySelect = document.getElementById("category-select");
const inputError = document.getElementById("input-error");
const searchInput = document.getElementById("search-input");
const sortSelect = document.getElementById("sort-select");
const taskList = document.getElementById("task-list");
const emptyState = document.getElementById("empty-state");
const emptyTitle = document.getElementById("empty-title");
const emptySubtitle = document.getElementById("empty-subtitle");
const filterButtons = document.querySelectorAll(".filter-btn");
const clearCompletedBtn = document.getElementById("clear-completed-btn");
const itemsLeftEl = document.getElementById("items-left");
const xpCountEl = document.getElementById("xp-count");
const themeDots = document.querySelectorAll(".theme-dot");

// Stats Elements
const doneRatioEl = document.getElementById("done-ratio");
const ringFgEl = document.getElementById("ring-fg");
const ringPercentEl = document.getElementById("ring-percent");
const statHighEl = document.getElementById("stat-high");
const statActiveEl = document.getElementById("stat-active");
const statPinnedEl = document.getElementById("stat-pinned");
const categoryBarsEl = document.getElementById("category-bars");

// Timer Elements
const modeButtons = document.querySelectorAll(".mode-btn");
const focusTargetEl = document.getElementById("focus-target");
const timerDisplayEl = document.getElementById("timer-display");
const timerStartBtn = document.getElementById("timer-start-btn");
const timerResetBtn = document.getElementById("timer-reset-btn");

// Tools & Toast
const loadDemoBtn = document.getElementById("load-demo-btn");
const exportJsonBtn = document.getElementById("export-json-btn");
const undoToast = document.getElementById("undo-toast");
const undoMessage = document.getElementById("undo-message");
const undoBtn = document.getElementById("undo-btn");

const PRIORITY_RANK = { high: 3, medium: 2, low: 1 };
const RING_RADIUS = 44;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
ringFgEl.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;

// =========================================
// Persistence Helpers
// =========================================
function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem("taskflow_tasks_v1");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((t) => ({
      id: t.id ?? Date.now(),
      text: String(t.text ?? ""),
      done: Boolean(t.done),
      priority: t.priority || "medium",
      category: t.category || "Personal",
      pinned: Boolean(t.pinned),
      subtasks: Array.isArray(t.subtasks) ? t.subtasks : []
    }));
  } catch {
    return [];
  }
}

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (err) {
    console.error("Could not save tasks:", err);
  }
}

function loadXP() {
  try {
    return Number(localStorage.getItem(XP_KEY)) || 0;
  } catch {
    return 0;
  }
}

function addXP(amount) {
  xp = Math.max(0, xp + amount);
  xpCountEl.textContent = `${xp} XP`;
  try {
    localStorage.setItem(XP_KEY, String(xp));
  } catch {
    // ignore storage quota errors
  }
}

function applyTheme(theme) {
  document.body.dataset.theme = theme;
  themeDots.forEach((dot) => dot.classList.toggle("active", dot.dataset.theme === theme));
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

// =========================================
// Confetti Celebration
// =========================================
function launchConfetti() {
  const canvas = document.getElementById("confetti-canvas");
  const ctx = canvas.getContext("2d");
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ["#0f766e", "#0284c7", "#f59e0b", "#10b981", "#ec4899"];
  const pieces = Array.from({ length: 48 }, () => ({
    x: canvas.width * (0.3 + Math.random() * 0.4),
    y: canvas.height * 0.35,
    vx: (Math.random() - 0.5) * 11,
    vy: -Math.random() * 9 - 3,
    size: Math.random() * 6 + 4,
    color: colors[Math.floor(Math.random() * colors.length)],
    alpha: 1
  }));

  function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    pieces.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.32;
      p.alpha -= 0.018;
      if (p.alpha > 0) {
        alive = true;
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
      }
    });
    ctx.globalAlpha = 1;
    if (alive) requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  requestAnimationFrame(tick);
}

// =========================================
// Task CRUD & Interactions
// =========================================
function addTask() {
  const text = taskInput.value.trim();
  if (!text) {
    inputError.textContent = "Please enter a task before adding.";
    taskInput.focus();
    return;
  }
  inputError.textContent = "";

  tasks.unshift({
    id: Date.now(),
    text,
    done: false,
    priority: prioritySelect.value,
    category: categorySelect.value,
    pinned: false,
    subtasks: []
  });

  saveTasks();
  taskInput.value = "";
  taskInput.focus();
  renderAll();
}

function toggleTask(id) {
  let becameDone = false;
  tasks = tasks.map((task) => {
    if (task.id === id) {
      becameDone = !task.done;
      return { ...task, done: !task.done };
    }
    return task;
  });

  if (becameDone) {
    addXP(10);
    launchConfetti();
  }
  saveTasks();
  renderAll();
}

function togglePin(id) {
  tasks = tasks.map((t) => (t.id === id ? { ...t, pinned: !t.pinned } : t));
  saveTasks();
  renderAll();
}

function deleteTask(id) {
  lastDeletedSnapshot = [...tasks];
  tasks = tasks.filter((t) => t.id !== id);
  if (focusedTaskId === id) {
    focusedTaskId = null;
    updateFocusLabel();
  }
  saveTasks();
  renderAll();
  showUndoToast("Task deleted");
}

function clearCompletedTasks() {
  lastDeletedSnapshot = [...tasks];
  tasks = tasks.filter((t) => !t.done);
  saveTasks();
  renderAll();
  showUndoToast("Cleared completed tasks");
}

function showUndoToast(message) {
  undoMessage.textContent = message;
  undoToast.hidden = false;
  clearTimeout(undoTimeout);
  undoTimeout = setTimeout(() => {
    undoToast.hidden = true;
    lastDeletedSnapshot = null;
  }, 5000);
}

function saveEditedTask(id, nextText) {
  const trimmed = nextText.trim();
  if (trimmed) {
    tasks = tasks.map((t) => (t.id === id ? { ...t, text: trimmed } : t));
    saveTasks();
  }
  editingTaskId = null;
  renderAll();
}

function addSubtask(taskId, text) {
  const trimmed = text.trim();
  if (!trimmed) return;
  tasks = tasks.map((t) =>
    t.id === taskId
      ? {
          ...t,
          subtasks: [...t.subtasks, { id: Date.now(), text: trimmed, done: false }]
        }
      : t
  );
  saveTasks();
  renderAll();
}

function toggleSubtask(taskId, subId) {
  tasks = tasks.map((t) =>
    t.id === taskId
      ? {
          ...t,
          subtasks: t.subtasks.map((s) =>
            s.id === subId ? { ...s, done: !s.done } : s
          )
        }
      : t
  );
  saveTasks();
  renderAll();
}

// =========================================
// Filtering, Sorting & Rendering
// =========================================
function getVisibleTasks() {
  let list = tasks.filter((t) => {
    if (currentFilter === "active" && t.done) return false;
    if (currentFilter === "completed" && !t.done) return false;
    if (currentFilter === "pinned" && !t.pinned) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      if (!t.text.toLowerCase().includes(q) && !t.category.toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });

  if (currentSort === "newest") {
    list = [...list].sort((a, b) => b.id - a.id);
  } else if (currentSort === "priority") {
    list = [...list].sort((a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority]);
  }

  // Keep pinned tasks at the top in custom mode
  if (currentSort === "custom") {
    list = [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }
  return list;
}

function renderTasks() {
  const visible = getVisibleTasks();
  taskList.innerHTML = "";

  visible.forEach((task) => {
    const li = document.createElement("li");
    li.className = `task-item${task.done ? " completed" : ""}${task.pinned ? " pinned" : ""}`;
    li.draggable = currentSort === "custom" && editingTaskId !== task.id;
    li.dataset.id = String(task.id);

    // Drag & Drop handlers
    li.addEventListener("dragstart", () => {
      draggedTaskId = task.id;
      li.classList.add("dragging");
    });
    li.addEventListener("dragend", () => {
      draggedTaskId = null;
      li.classList.remove("dragging");
    });
    li.addEventListener("dragover", (e) => e.preventDefault());
    li.addEventListener("drop", (e) => {
      e.preventDefault();
      if (draggedTaskId === null || draggedTaskId === task.id) return;
      const fromIndex = tasks.findIndex((t) => t.id === draggedTaskId);
      const toIndex = tasks.findIndex((t) => t.id === task.id);
      if (fromIndex === -1 || toIndex === -1) return;
      const [moved] = tasks.splice(fromIndex, 1);
      tasks.splice(toIndex, 0, moved);
      saveTasks();
      renderAll();
    });

    const mainRow = document.createElement("div");
    mainRow.className = "task-main-row";

    const dragHandle = document.createElement("span");
    dragHandle.className = "drag-handle";
    dragHandle.title = "Drag to reorder";
    dragHandle.innerHTML = "&#8942;&#8942;";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "task-checkbox";
    checkbox.checked = task.done;
    checkbox.addEventListener("change", () => toggleTask(task.id));

    const content = document.createElement("div");
    content.className = "task-content";

    if (editingTaskId === task.id) {
      const editInput = document.createElement("input");
      editInput.type = "text";
      editInput.className = "task-edit-input";
      editInput.value = task.text;
      editInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") saveEditedTask(task.id, editInput.value);
        else if (e.key === "Escape") {
          editingTaskId = null;
          renderAll();
        }
      });
      editInput.addEventListener("blur", () => saveEditedTask(task.id, editInput.value));
      content.appendChild(editInput);
      setTimeout(() => editInput.focus(), 0);
    } else {
      const label = document.createElement("span");
      label.className = "task-text";
      label.textContent = task.text;
      label.addEventListener("click", () => toggleTask(task.id));
      label.addEventListener("dblclick", () => {
        editingTaskId = task.id;
        renderAll();
      });
      content.appendChild(label);
    }

    // Metadata badges
    const meta = document.createElement("div");
    meta.className = "task-meta";

    const pBadge = document.createElement("span");
    pBadge.className = `badge badge-priority-${task.priority}`;
    pBadge.textContent = task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
    meta.appendChild(pBadge);

    const cBadge = document.createElement("span");
    cBadge.className = "badge badge-category";
    cBadge.textContent = task.category;
    meta.appendChild(cBadge);

    if (task.subtasks.length > 0) {
      const doneSubs = task.subtasks.filter((s) => s.done).length;
      const sBadge = document.createElement("span");
      sBadge.className = "badge badge-subcount";
      sBadge.textContent = `${doneSubs}/${task.subtasks.length} steps`;
      meta.appendChild(sBadge);
    }

    content.appendChild(meta);

    // Action Buttons
    const actions = document.createElement("div");
    actions.className = "task-actions";

    const focusBtn = document.createElement("button");
    focusBtn.type = "button";
    focusBtn.className = "action-btn";
    focusBtn.title = "Focus timer on this task";
    focusBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/></svg>`;
    focusBtn.addEventListener("click", () => {
      focusedTaskId = task.id;
      updateFocusLabel();
    });

    const subBtn = document.createElement("button");
    subBtn.type = "button";
    subBtn.className = "action-btn";
    subBtn.title = "Toggle subtasks";
    subBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>`;
    subBtn.addEventListener("click", () => {
      if (expandedSubtasks.has(task.id)) expandedSubtasks.delete(task.id);
      else expandedSubtasks.add(task.id);
      renderTasks();
    });

    const pinBtn = document.createElement("button");
    pinBtn.type = "button";
    pinBtn.className = `action-btn${task.pinned ? " active-pin" : ""}`;
    pinBtn.title = task.pinned ? "Unpin task" : "Pin to top";
    pinBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="${task.pinned ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
    pinBtn.addEventListener("click", () => togglePin(task.id));

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "action-btn delete-btn";
    deleteBtn.title = "Delete task";
    deleteBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>`;
    deleteBtn.addEventListener("click", () => deleteTask(task.id));

    actions.append(focusBtn, subBtn, pinBtn, deleteBtn);
    mainRow.append(dragHandle, checkbox, content, actions);
    li.appendChild(mainRow);

    // Subtasks Drawer
    if (expandedSubtasks.has(task.id)) {
      const subBox = document.createElement("div");
      subBox.className = "subtasks-box";

      task.subtasks.forEach((sub) => {
        const row = document.createElement("label");
        row.className = "subtask-row";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = sub.done;
        cb.addEventListener("change", () => toggleSubtask(task.id, sub.id));
        const span = document.createElement("span");
        span.textContent = sub.text;
        if (sub.done) span.className = "done";
        row.append(cb, span);
        subBox.appendChild(row);
      });

      const addRow = document.createElement("div");
      addRow.className = "subtask-add-row";
      const subInput = document.createElement("input");
      subInput.type = "text";
      subInput.placeholder = "Add a step...";
      subInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") addSubtask(task.id, subInput.value);
      });
      const subAddBtn = document.createElement("button");
      subAddBtn.type = "button";
      subAddBtn.textContent = "Add";
      subAddBtn.addEventListener("click", () => addSubtask(task.id, subInput.value));
      addRow.append(subInput, subAddBtn);
      subBox.appendChild(addRow);
      li.appendChild(subBox);
    }

    taskList.appendChild(li);
  });

  emptyState.hidden = visible.length > 0;
  if (visible.length === 0) {
    emptyTitle.textContent = tasks.length === 0 ? "Your canvas is clear" : "No matching tasks";
    emptySubtitle.textContent =
      tasks.length === 0
        ? "Add a task above, or load sample tasks from Workspace Tools."
        : "Try adjusting your search or filter.";
  }
}

function renderInsights() {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.done).length;
  const remaining = total - completed;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

  doneRatioEl.textContent = `${completed} / ${total}`;
  ringPercentEl.textContent = `${percent}%`;
  ringFgEl.style.strokeDashoffset = `${RING_CIRCUMFERENCE * (1 - percent / 100)}`;

  statHighEl.textContent = tasks.filter((t) => !t.done && t.priority === "high").length;
  statActiveEl.textContent = remaining;
  statPinnedEl.textContent = tasks.filter((t) => t.pinned).length;

  itemsLeftEl.textContent = `${remaining} ${remaining === 1 ? "task" : "tasks"} remaining`;
  clearCompletedBtn.disabled = completed === 0;

  // Category Breakdown
  const counts = {};
  tasks.forEach((t) => {
    counts[t.category] = (counts[t.category] || 0) + 1;
  });
  categoryBarsEl.innerHTML = "";
  Object.entries(counts).forEach(([cat, count]) => {
    const pct = Math.round((count / total) * 100);
    const row = document.createElement("div");
    row.className = "cat-bar-row";
    row.innerHTML = `
      <div class="cat-bar-label"><span>${cat}</span><span>${count}</span></div>
      <div class="cat-bar-track"><div class="cat-bar-fill" style="width:${pct}%"></div></div>
    `;
    categoryBarsEl.appendChild(row);
  });
}

function renderAll() {
  renderTasks();
  renderInsights();
}

// =========================================
// Focus Timer Logic
// =========================================
function updateFocusLabel() {
  const task = tasks.find((t) => t.id === focusedTaskId);
  focusTargetEl.textContent = task
    ? `Focusing on: ${task.text}`
    : "Select any task's target icon to focus";
}

function renderTimer() {
  const mins = String(Math.floor(timerRemainingSec / 60)).padStart(2, "0");
  const secs = String(timerRemainingSec % 60).padStart(2, "0");
  timerDisplayEl.textContent = `${mins}:${secs}`;
}

function playChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.8);
  } catch {
    // ignore if audio blocked
  }
}

function toggleTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
    timerStartBtn.textContent = "Resume";
    return;
  }
  timerStartBtn.textContent = "Pause";
  timerInterval = setInterval(() => {
    timerRemainingSec--;
    renderTimer();
    if (timerRemainingSec <= 0) {
      clearInterval(timerInterval);
      timerInterval = null;
      timerStartBtn.textContent = "Start";
      playChime();
      launchConfetti();
      addXP(25);
    }
  }, 1000);
}

function resetTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  timerRemainingSec = timerDurationSec;
  timerStartBtn.textContent = "Start";
  renderTimer();
}

// =========================================
// Event Listeners
// =========================================
addTaskBtn.addEventListener("click", addTask);
taskInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") addTask();
});
taskInput.addEventListener("input", () => {
  if (inputError.textContent) inputError.textContent = "";
});

searchInput.addEventListener("input", (e) => {
  searchQuery = e.target.value.trim();
  renderTasks();
});

sortSelect.addEventListener("change", (e) => {
  currentSort = e.target.value;
  renderTasks();
});

filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    currentFilter = btn.dataset.filter;
    filterButtons.forEach((b) => {
      const active = b === btn;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
    renderTasks();
  });
});

clearCompletedBtn.addEventListener("click", clearCompletedTasks);

themeDots.forEach((dot) => {
  dot.addEventListener("click", () => applyTheme(dot.dataset.theme));
});

modeButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    modeButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    timerDurationSec = Number(btn.dataset.minutes) * 60;
    resetTimer();
  });
});

timerStartBtn.addEventListener("click", toggleTimer);
timerResetBtn.addEventListener("click", resetTimer);

undoBtn.addEventListener("click", () => {
  if (lastDeletedSnapshot) {
    tasks = lastDeletedSnapshot;
    lastDeletedSnapshot = null;
    saveTasks();
    renderAll();
  }
  undoToast.hidden = true;
});

loadDemoBtn.addEventListener("click", () => {
  tasks = [
    {
      id: Date.now() + 1,
      text: "Submit InternCircle Project 2 on dashboard",
      done: false,
      priority: "high",
      category: "Study",
      pinned: true,
      subtasks: [
        { id: 11, text: "Test LocalStorage on page reload", done: true },
        { id: 12, text: "Push code to GitHub Pages", done: false }
      ]
    },
    {
      id: Date.now() + 2,
      text: "Practice 25-minute Pomodoro deep work",
      done: false,
      priority: "medium",
      category: "Work",
      pinned: false,
      subtasks: []
    },
    {
      id: Date.now() + 3,
      text: "Evening walk & hydration",
      done: true,
      priority: "low",
      category: "Health",
      pinned: false,
      subtasks: []
    }
  ];
  expandedSubtasks.add(tasks[0].id);
  saveTasks();
  renderAll();
});

exportJsonBtn.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "taskflow-backup.json";
  a.click();
  URL.revokeObjectURL(url);
});

// Initialize
const savedTheme = (() => {
  try {
    return localStorage.getItem(THEME_KEY) || "paper";
  } catch {
    return "paper";
  }
})();
applyTheme(savedTheme);
xpCountEl.textContent = `${xp} XP`;
renderTimer();
renderAll();
