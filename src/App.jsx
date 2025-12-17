import React, { useEffect, useMemo, useState } from "react";
import "./App.css";

const STORAGE_KEY = "task_manager_tasks_v1";
const REMINDER_THRESHOLD_MINUTES = 24 * 60; // 24 hours

function App() {
  const [tasks, setTasks] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [currentFilter, setCurrentFilter] = useState("all"); // all | active | completed

  // form state
  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState(""); // value for datetime-local

  const [toast, setToast] = useState("");
  const [showToast, setShowToast] = useState(false);

  // Save tasks to localStorage when they change
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  }, [tasks]);

  // Reminder loop: re-render time labels every minute by bumping a dummy state
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60 * 1000);
    return () => clearInterval(id);
  }, []);

  // Toast logic
  useEffect(() => {
    if (!toast) return;
    setShowToast(true);
    const id = setTimeout(() => setShowToast(false), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  function showToastMessage(message) {
    setToast(message);
  }

  function createId() {
    return Date.now().toString(36) + Math.random().toString(16).slice(2);
  }

  function formatDateTime(value) {
    if (!value) return "No due date";
    const date = new Date(value);
    if (isNaN(date.getTime())) return "Invalid date";
    return date.toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function getTimeDifferenceInfo(task) {
    const now = new Date();
    const due = new Date(task.dueDate);
    if (isNaN(due.getTime())) return { status: "none", label: "No due date" };

    const diffMs = due.getTime() - now.getTime();
    const diffMinutes = diffMs / (1000 * 60);

    if (task.completed) {
      return { status: "done", label: "Completed" };
    }

    if (diffMinutes < 0) {
      const minutesLate = Math.abs(diffMinutes);
      if (minutesLate < 60) {
        return { status: "overdue", label: `Overdue by ${Math.round(minutesLate)} min` };
      } else if (minutesLate < 60 * 24) {
        return {
          status: "overdue",
          label: `Overdue by ${Math.round(minutesLate / 60)} hr`,
        };
      } else {
        return {
          status: "overdue",
          label: `Overdue by ${Math.round(minutesLate / (60 * 24))} day(s)`,
        };
      }
    }

    if (diffMinutes <= REMINDER_THRESHOLD_MINUTES) {
      if (diffMinutes < 60) {
        return { status: "soon", label: `Due in ${Math.round(diffMinutes)} min` };
      } else if (diffMinutes < 60 * 24) {
        return { status: "soon", label: `Due in ${Math.round(diffMinutes / 60)} hr` };
      } else {
        return { status: "soon", label: "Due soon" };
      }
    }

    return { status: "scheduled", label: "Upcoming" };
  }

  const filteredTasks = useMemo(() => {
    const base = tasks.filter((t) => {
      if (currentFilter === "active") return !t.completed;
      if (currentFilter === "completed") return t.completed;
      return true;
    });

    // sort by due date ascending
    return [...base].sort(
      (a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
    );
  }, [tasks, currentFilter]);

  const stats = useMemo(() => {
    const total = tasks.length;
    const active = tasks.filter((t) => !t.completed).length;
    const completed = tasks.filter((t) => t.completed).length;

    const reminderTasks = tasks.filter((t) => {
      const info = getTimeDifferenceInfo(t);
      return (info.status === "soon" || info.status === "overdue") && !t.completed;
    });

    return {
      total,
      active,
      completed,
      dueSoonCount: reminderTasks.length,
    };
  }, [tasks]);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setDueDate("");
  }

  function handleSubmit(e) {
    e.preventDefault();

    if (!title.trim()) {
      showToastMessage("Please enter a title.");
      return;
    }

    if (!dueDate) {
      showToastMessage("Please select a due date & time.");
      return;
    }

    if (editingId) {
      setTasks((prev) =>
        prev.map((task) =>
          task.id === editingId
            ? {
                ...task,
                title: title.trim(),
                description: description.trim(),
                dueDate: new Date(dueDate).toISOString(),
              }
            : task
        )
      );
      showToastMessage("Task updated.");
    } else {
      const newTask = {
        id: createId(),
        title: title.trim(),
        description: description.trim(),
        dueDate: new Date(dueDate).toISOString(),
        completed: false,
        createdAt: new Date().toISOString(),
      };
      setTasks((prev) => [...prev, newTask]);
      showToastMessage("Task added.");
    }

    resetForm();
  }

  function handleEdit(task) {
    setEditingId(task.id);
    setTitle(task.title || "");
    setDescription(task.description || "");

    const d = new Date(task.dueDate);
    if (!isNaN(d.getTime())) {
      // convert to yyyy-MM-ddTHH:mm for datetime-local
      const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
      setDueDate(localIso);
    } else {
      setDueDate("");
    }
  }

  function handleDelete(id) {
    if (!window.confirm("Delete this task?")) return;
    setTasks((prev) => prev.filter((t) => t.id !== id));
    if (editingId === id) resetForm();
    showToastMessage("Task deleted.");
  }

  function toggleComplete(id) {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === id ? { ...task, completed: !task.completed } : task
      )
    );
    const t = tasks.find((t) => t.id === id);
    if (t && !t.completed) {
      showToastMessage("Task marked as completed.");
    } else {
      showToastMessage("Task marked as active.");
    }
  }

  return (
    <div className="app">
      <header>
        <div>
          <div className="app-title">
            <div className="logo-dot" />
            Task Manager
          </div>
          <div className="app-subtitle">
            Add, track, and get reminders for your tasks.
          </div>
        </div>

        <div className="summary">
          <div className="pill">
            <strong id="summaryTotal">{stats.total}</strong> tasks
          </div>
          <div className="pill">
            <strong id="summaryActive">{stats.active}</strong> active
          </div>
          <div className="pill">
            <strong id="summaryDueSoon">{stats.dueSoonCount}</strong> due soon
          </div>
        </div>
      </header>

      <main>
        {/* LEFT: FORM */}
        <section className="card">
          <div className="card-header">
            <div className="card-title">
              New Task{" "}
              <span id="formModeLabel">
                {editingId ? "(editing)" : "(create)"}
              </span>
            </div>
            <div className="badge reminder">Saved in your browser</div>
          </div>

          <form id="taskForm" className="task-form" onSubmit={handleSubmit}>
            <div className="field-group">
              <label htmlFor="title">
                Title <span className="required">*</span>
              </label>
              <input
                type="text"
                id="title"
                placeholder="e.g., Finish project report"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label htmlFor="description">Description</label>
              <textarea
                id="description"
                placeholder="Optional: add details or links"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label htmlFor="dueDate">
                Due date &amp; time <span className="required">*</span>
              </label>
              <input
                type="datetime-local"
                id="dueDate"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>

            <div className="form-footer">
              <div className="hint">
                <span className="hint-dot" />
                Reminders highlight tasks that are overdue or due within 24 hours.
              </div>
              <div className="btn-row">
                <button type="submit" className="btn-primary">
                  <span id="submitLabel">
                    {editingId ? "Update Task" : "Add Task"}
                  </span>
                </button>
                {editingId && (
                  <button
                    type="button"
                    className="btn-ghost"
                    id="cancelEditBtn"
                    onClick={resetForm}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </form>
        </section>

        {/* RIGHT: TASK LIST */}
        <section className="card">
          <div className="card-header">
            <div className="card-title">
              Tasks <span>view &amp; manage</span>
            </div>
            <div className="badge">Filters &amp; reminders</div>
          </div>

          <div className="controls">
            <div className="filters">
              <button
                className={`filter-btn ${
                  currentFilter === "all" ? "active" : ""
                }`}
                onClick={() => setCurrentFilter("all")}
              >
                <span className="filter-dot" /> All
              </button>
              <button
                className={`filter-btn ${
                  currentFilter === "active" ? "active" : ""
                }`}
                onClick={() => setCurrentFilter("active")}
              >
                <span className="filter-dot" /> Active
              </button>
              <button
                className={`filter-btn ${
                  currentFilter === "completed" ? "active" : ""
                }`}
                onClick={() => setCurrentFilter("completed")}
              >
                <span className="filter-dot" /> Completed
              </button>
            </div>

            <div className="stats">
              <span id="statsText">
                {stats.total === 0
                  ? "No tasks yet."
                  : `${stats.active} active • ${stats.completed} completed`}
              </span>
            </div>

            <div
              id="reminderBar"
              className={`reminder-bar ${
                stats.dueSoonCount > 0 ? "visible" : ""
              }`}
            >
              <span>
                <span className="reminder-count" id="reminderCount">
                  {stats.dueSoonCount}
                </span>{" "}
                task(s) are overdue or due within 24 hours.
              </span>
              <span>Check and complete them!</span>
            </div>
          </div>

          <div id="taskList" className="task-list">
            {stats.total === 0 ? (
              <div className="task-empty">
                No tasks yet. Add one on the left!
              </div>
            ) : filteredTasks.length === 0 ? (
              <div className="task-empty">
                No tasks in this filter. Try switching the filter above.
              </div>
            ) : (
              filteredTasks.map((task) => {
                const info = getTimeDifferenceInfo(task);

                const itemClasses = ["task-item"];
                if (info.status === "soon") itemClasses.push("due-soon");
                if (info.status === "overdue") itemClasses.push("overdue");
                if (task.completed) itemClasses.push("completed");

                return (
                  <div
                    key={task.id}
                    className={itemClasses.join(" ")}
                  >
                    <div className="task-check">
                      <input
                        type="checkbox"
                        checked={task.completed}
                        onChange={() => toggleComplete(task.id)}
                      />
                    </div>
                    <div className="task-main">
                      <div className="task-title-row">
                        <div
                          className={`task-title ${
                            task.completed ? "completed" : ""
                          }`}
                        >
                          {task.title || "(No title)"}
                        </div>
                      </div>
                      {task.description && (
                        <div className="task-desc">{task.description}</div>
                      )}
                      <div className="task-meta">
                        <div className="chip chip-due">
                          <span className="chip-icon" />
                          {formatDateTime(task.dueDate)}
                        </div>

                        {info.status === "soon" && (
                          <div className="chip chip-soon">
                            <span className="chip-icon" />
                            {info.label}
                          </div>
                        )}
                        {info.status === "overdue" && (
                          <div className="chip chip-overdue">
                            <span className="chip-icon" />
                            {info.label}
                          </div>
                        )}
                        {info.status === "done" && (
                          <div className="chip chip-done">
                            <span className="chip-icon" />
                            Completed
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="task-actions">
                      <button
                        type="button"
                        className="btn-edit"
                        onClick={() => handleEdit(task)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn-delete"
                        onClick={() => handleDelete(task.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>

      <div id="toast" className={`toast ${showToast ? "visible" : ""}`}>
        {toast}
      </div>
    </div>
  );
}

export default App;
