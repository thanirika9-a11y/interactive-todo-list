# TaskFlow Studio — Interactive To-Do List

A responsive, interactive To-Do List web application built with **HTML5**, **CSS3**, and **vanilla JavaScript**, featuring **LocalStorage** persistence.

**Live Demo:** https://thanirika9-a11y.github.io/interactive-todo-list/

---

## Features

- **Task Management:** Add tasks (via button click or `Enter` key), mark tasks complete, edit inline (double-click), pin important tasks, and delete tasks with a 5-second **Undo** toast.
- **LocalStorage Persistence:** Automatically saves tasks, theme preference, and XP progress in browser `localStorage` so data persists across page reloads.
- **Priority & Categories:** Assign **High / Medium / Low** priority and categories (**Personal**, **Work**, **Study**, **Errands**, **Health**).
- **Subtasks & Drag-and-Drop:** Expand any task to add/check off step-by-step subtasks, and drag tasks to reorder them.
- **Search, Filter & Sort:** Filter by **All**, **Active**, **Completed**, or **Pinned**, search by keyword/category, and sort by Custom order, Newest, or Priority.
- **Daily Insights & Focus Timer:** Live SVG progress ring, category breakdown bars, gamified XP + confetti celebration, and a built-in **25m / 5m Pomodoro Focus Timer**.
- **Themes:** Switch between **Warm Paper**, **Midnight Slate**, and **Forest Matcha** with a to-do list notebook background.

---

## Tech Stack

- **HTML5** — Semantic structure & accessible controls
- **CSS3** — Bento-grid responsive layout, CSS custom properties (theming), and notebook-themed SVG/gradient background
- **JavaScript (ES6+)** — DOM manipulation, event listeners (`click`, `keydown`, `change`, drag-and-drop), `localStorage`, and Web Audio / Canvas APIs

---

## Run Locally

1. Clone the repository:
   ```bash
   git clone https://github.com/thanirika9-a11y/interactive-todo-list.git
   ```
2. Open the folder in **VS Code** and launch `index.html` with **Live Server** (or open `index.html` directly in any modern browser).
