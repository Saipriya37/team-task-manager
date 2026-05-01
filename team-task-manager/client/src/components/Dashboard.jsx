import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";

const emptyProjectForm = { name: "", description: "", members: [] };
const emptyTaskForm = {
  title: "",
  description: "",
  project: "",
  assignedTo: "",
  dueDate: "",
  status: "Pending",
  priority: "Medium"
};

const statusColumns = ["Pending", "In Progress", "Completed"];
const storageKeys = {
  activities: "teamTaskManagerActivities",
  notifications: "teamTaskManagerNotifications",
  settings: "teamTaskManagerSettings"
};

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export default function Dashboard({ user, onLogout }) {
  const storedSettings = useMemo(() => readStorage(storageKeys.settings, {}), []);
  const [localUser, setLocalUser] = useState({ ...user, ...storedSettings });
  const [settingsForm, setSettingsForm] = useState({
    name: storedSettings.name || user.name,
    role: storedSettings.role || user.role
  });
  const [activeView, setActiveView] = useState("dashboard");
  const [taskViewMode, setTaskViewMode] = useState("board");
  const [statusFilter, setStatusFilter] = useState("All");
  const [projectFilter, setProjectFilter] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState({ totalTasks: 0, completedTasks: 0, overdueTasks: 0 });
  const [activities, setActivities] = useState(() => readStorage(storageKeys.activities, []));
  const [notifications, setNotifications] = useState(() => readStorage(storageKeys.notifications, []));
  const [projectForm, setProjectForm] = useState(emptyProjectForm);
  const [taskForm, setTaskForm] = useState(emptyTaskForm);
  const [selectedProject, setSelectedProject] = useState("");
  const [selectedMember, setSelectedMember] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);

  const isAdmin = localUser.role === "Admin";
  const today = startOfDay(new Date());
  const inProgressTasks = tasks.filter((task) => task.status === "In Progress").length;
  const completionRate = stats.totalTasks ? Math.round((stats.completedTasks / stats.totalTasks) * 100) : 0;
  const overdueRate = stats.totalTasks ? Math.round((stats.overdueTasks / stats.totalTasks) * 100) : 0;
  const currentDate = new Intl.DateTimeFormat("en", { weekday: "long", month: "short", day: "numeric" }).format(new Date());
  const dueTodayTasks = tasks.filter((task) => isSameDay(task.dueDate, today) && task.status !== "Completed");
  const urgentTasks = tasks.filter((task) => ["High", "Urgent"].includes(task.priority || "Medium") && task.status !== "Completed");
  const unreadCount = notifications.filter((item) => !item.read).length;
  const upcomingTasks = tasks
    .filter((task) => task.status !== "Completed")
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
    .slice(0, 4);

  const projectMembers = useMemo(() => {
    const project = projects.find((item) => item._id === taskForm.project);
    return project?.members || [];
  }, [projects, taskForm.project]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const matchesStatus = statusFilter === "All" || task.status === statusFilter;
      const matchesProject = projectFilter === "All" || task.project?._id === projectFilter;
      const searchableText = `${task.title} ${task.description} ${task.project?.name} ${task.assignedTo?.name} ${task.priority}`.toLowerCase();
      return matchesStatus && matchesProject && searchableText.includes(searchTerm.toLowerCase());
    });
  }, [tasks, statusFilter, projectFilter, searchTerm]);

  const calendarGroups = useMemo(() => {
    const groups = {};
    tasks
      .slice()
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
      .forEach((task) => {
        const key = new Date(task.dueDate).toDateString();
        groups[key] = groups[key] || [];
        groups[key].push(task);
      });
    return Object.entries(groups);
  }, [tasks]);

  useEffect(() => {
    loadDashboard();
  }, []);

  function saveActivities(nextActivities) {
    setActivities(nextActivities);
    writeStorage(storageKeys.activities, nextActivities);
  }

  function saveNotifications(nextNotifications) {
    setNotifications(nextNotifications);
    writeStorage(storageKeys.notifications, nextNotifications);
  }

  function addActivity(type, message) {
    const entry = {
      id: crypto.randomUUID(),
      type,
      message,
      timestamp: new Date().toISOString()
    };
    saveActivities([entry, ...activities].slice(0, 50));
  }

  function addNotification(type, message, existingNotifications = notifications) {
    const entry = {
      id: crypto.randomUUID(),
      type,
      message,
      read: false,
      timestamp: new Date().toISOString()
    };
    const nextNotifications = [entry, ...existingNotifications].slice(0, 50);
    saveNotifications(nextNotifications);
    return nextNotifications;
  }

  function syncOverdueNotifications(taskData) {
    const stored = readStorage(storageKeys.notifications, []);
    let nextNotifications = stored;
    taskData
      .filter((task) => getDueState(task).className === "due-overdue")
      .forEach((task) => {
        const key = `overdue-${task._id}`;
        if (!nextNotifications.some((item) => item.key === key)) {
          nextNotifications = [{
            id: crypto.randomUUID(),
            key,
            type: "Task overdue",
            message: `${task.title} is overdue`,
            read: false,
            timestamp: new Date().toISOString()
          }, ...nextNotifications].slice(0, 50);
        }
      });
    setNotifications(nextNotifications);
    writeStorage(storageKeys.notifications, nextNotifications);
  }

  async function loadDashboard() {
    setLoading(true);
    setError("");
    try {
      const [taskData, projectData, userData, statData] = await Promise.all([
        apiRequest("/tasks"),
        apiRequest("/projects"),
        apiRequest("/users"),
        apiRequest("/tasks/stats")
      ]);

      setTasks(taskData);
      setProjects(projectData);
      setUsers(userData);
      setStats(statData);
      syncOverdueNotifications(taskData);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  function updateProjectForm(event) {
    const { name, value, selectedOptions } = event.target;
    setProjectForm((current) => ({
      ...current,
      [name]: name === "members" ? Array.from(selectedOptions, (option) => option.value) : value
    }));
  }

  function updateTaskForm(event) {
    const { name, value } = event.target;
    setTaskForm((current) => ({
      ...current,
      [name]: value,
      ...(name === "project" ? { assignedTo: "" } : {})
    }));
  }

  async function createProject(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!projectForm.name.trim()) {
      setError("Project name is required.");
      return;
    }

    try {
      const createdProject = await apiRequest("/projects", {
        method: "POST",
        body: JSON.stringify(projectForm)
      });
      setProjectForm(emptyProjectForm);
      setShowProjectForm(false);
      setNotice("Project created.");
      addActivity("Project created", `${createdProject.name || projectForm.name} was created`);
      addNotification("New project created", `${createdProject.name || projectForm.name} is ready for planning`);
      await loadDashboard();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function addProjectMember(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!selectedProject || !selectedMember) {
      setError("Choose a project and team member.");
      return;
    }

    try {
      await apiRequest(`/projects/${selectedProject}/members`, {
        method: "POST",
        body: JSON.stringify({ userId: selectedMember })
      });
      setSelectedMember("");
      setNotice("Team member added.");
      await loadDashboard();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function createTask(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!taskForm.title.trim() || !taskForm.project || !taskForm.assignedTo || !taskForm.dueDate) {
      setError("Task title, project, assignee, and due date are required.");
      return;
    }

    try {
      const createdTask = await apiRequest("/tasks", {
        method: "POST",
        body: JSON.stringify(taskForm)
      });
      setTaskForm(emptyTaskForm);
      setShowTaskForm(false);
      setNotice("Task created.");
      addActivity("Task created", `${createdTask.title || taskForm.title} was created`);
      addNotification("Task assigned", `${createdTask.title || taskForm.title} assigned to ${createdTask.assignedTo?.name || "a team member"}`);
      await loadDashboard();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function updateStatus(taskId, status) {
    setError("");
    setNotice("");
    const existingTask = tasks.find((task) => task._id === taskId);

    try {
      const updatedTask = await apiRequest(`/tasks/${taskId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      if (status === "Completed" && existingTask?.status !== "Completed") {
        addActivity("Task completed", `${updatedTask.title || existingTask.title} was completed`);
      }
      await loadDashboard();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function markNotificationRead(id) {
    saveNotifications(notifications.map((item) => item.id === id ? { ...item, read: true } : item));
  }

  function markAllNotificationsRead() {
    saveNotifications(notifications.map((item) => ({ ...item, read: true })));
  }

  function saveSettings(event) {
    event.preventDefault();
    const nextUser = { ...localUser, name: settingsForm.name.trim() || localUser.name, role: settingsForm.role };
    setLocalUser(nextUser);
    writeStorage(storageKeys.settings, { name: nextUser.name, role: nextUser.role });
    localStorage.setItem("user", JSON.stringify(nextUser));
    setNotice("Settings saved locally.");
  }

  const pageTitle = getPageTitle(activeView);
  const pageSubtitle = getPageSubtitle(activeView);

  return (
    <main className="app-frame">
      <aside className="app-sidebar">
        <div className="brand-block">
          <div className="brand-icon">TM</div>
          <div>
            <strong>Task Manager</strong>
            <span>Team Workspace</span>
          </div>
        </div>

        <nav className="side-nav">
          <NavButton id="dashboard" label="Dashboard" icon="DB" activeView={activeView} setActiveView={setActiveView} />
          <NavButton id="projects" label="Projects" icon="PR" activeView={activeView} setActiveView={setActiveView} />
          <NavButton id="tasks" label="Tasks" icon="TK" activeView={activeView} setActiveView={setActiveView} />
          <NavButton id="activity" label="Activity" icon="AC" activeView={activeView} setActiveView={setActiveView} />
          <NavButton id="notifications" label="Notifications" icon="NT" badge={unreadCount} activeView={activeView} setActiveView={setActiveView} />
          <NavButton id="calendar" label="Calendar" icon="CA" activeView={activeView} setActiveView={setActiveView} />
          <NavButton id="team" label="Team" icon="TM" activeView={activeView} setActiveView={setActiveView} />
          <NavButton id="settings" label="Settings" icon="ST" activeView={activeView} setActiveView={setActiveView} />
        </nav>

        <div className="sidebar-user">
          <div className="avatar">{localUser.name.charAt(0).toUpperCase()}</div>
          <div>
            <strong>{localUser.name}</strong>
            <span>{localUser.role}</span>
          </div>
          <button className="icon-button" onClick={onLogout} title="Logout">Out</button>
        </div>
      </aside>

      <section className="app-content">
        <header className="content-header">
          <div>
            <h1>{pageTitle}</h1>
            <p>{pageSubtitle}</p>
          </div>
          <div className="header-actions">
            <button className="icon-button refresh-button" onClick={loadDashboard} title="Refresh">R</button>
            {activeView === "projects" && (
              <button className="primary-action" disabled={!isAdmin} onClick={() => setShowProjectForm(true)}>
                {isAdmin ? "+ New Project" : "Admin only"}
              </button>
            )}
            {activeView === "tasks" && (
              <button className="primary-action" disabled={!isAdmin} onClick={() => setShowTaskForm(true)}>
                {isAdmin ? "+ New Task" : "Admin only"}
              </button>
            )}
            {activeView === "notifications" && notifications.length > 0 && (
              <button className="primary-action subtle" onClick={markAllNotificationsRead}>Mark all read</button>
            )}
          </div>
        </header>

        <section className="workspace-hero">
          <div>
            <span className="hero-kicker">{currentDate}</span>
            <h2>Hi {localUser.name.split(" ")[0]}, keep the team moving.</h2>
            <p>{completionRate}% complete across {projects.length} projects, with {inProgressTasks} task{inProgressTasks === 1 ? "" : "s"} currently in progress.</p>
          </div>
          <div className="hero-progress" aria-label="Completion rate">
            <strong>{completionRate}%</strong>
            <span>Completion</span>
            <div className="hero-meter"><div style={{ width: `${completionRate}%` }} /></div>
          </div>
        </section>

        {(error || notice) && (
          <div className={error ? "alert error" : "alert success"}>{error || notice}</div>
        )}

        {["dashboard", "projects", "tasks"].includes(activeView) && (
          <section className="stats-grid">
            <Stat tone="blue" label="Total Tasks" value={stats.totalTasks} icon="All" />
            <Stat tone="green" label="Completed" value={stats.completedTasks} icon="Done" />
            <Stat tone="amber" label="In Progress" value={inProgressTasks} icon="Run" />
            <Stat tone="red" label="Overdue" value={stats.overdueTasks} icon="Risk" />
          </section>
        )}

        {loading ? (
          <div className="panel loading-panel">Loading dashboard...</div>
        ) : (
          <>
            {activeView === "dashboard" && (
              <>
                <section className="insight-grid">
                  <InsightCard label="Due Today" value={dueTodayTasks.length} detail="Needs attention before the day ends" tone="sky" />
                  <InsightCard label="High Priority" value={urgentTasks.length} detail="High or urgent active tasks" tone="rose" />
                  <InsightCard label="Team Members" value={users.length} detail="People available across projects" tone="emerald" />
                </section>

                <div className="overview-grid">
                  <section className="panel recent-panel">
                    <div className="panel-title">
                      <h2>Recent Tasks</h2>
                      <span>Latest</span>
                    </div>
                    <TaskList tasks={tasks.slice(0, 5)} updateStatus={updateStatus} emptyText="No tasks yet. Create a project and add tasks to get started." />
                  </section>

                  <section className="panel quick-stats">
                    <h2>Quick Stats</h2>
                    <Metric label="Projects" value={projects.length} />
                    <Metric label="Completion Rate" value={`${completionRate}%`} percent={completionRate} />
                    <Metric label="Overdue Rate" value={`${overdueRate}%`} percent={overdueRate} danger />
                    <UpcomingList tasks={upcomingTasks} />
                  </section>
                </div>
              </>
            )}

            {activeView === "projects" && (
              <ProjectsPage
                projects={projects}
                tasks={tasks}
                users={users}
                isAdmin={isAdmin}
                showProjectForm={showProjectForm}
                setShowProjectForm={setShowProjectForm}
                projectForm={projectForm}
                updateProjectForm={updateProjectForm}
                createProject={createProject}
                selectedProject={selectedProject}
                selectedMember={selectedMember}
                setSelectedProject={setSelectedProject}
                setSelectedMember={setSelectedMember}
                addProjectMember={addProjectMember}
              />
            )}

            {activeView === "tasks" && (
              <TasksPage
                isAdmin={isAdmin}
                showTaskForm={showTaskForm}
                setShowTaskForm={setShowTaskForm}
                taskForm={taskForm}
                updateTaskForm={updateTaskForm}
                projects={projects}
                projectMembers={projectMembers}
                createTask={createTask}
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                statusFilter={statusFilter}
                setStatusFilter={setStatusFilter}
                projectFilter={projectFilter}
                setProjectFilter={setProjectFilter}
                taskViewMode={taskViewMode}
                setTaskViewMode={setTaskViewMode}
                filteredTasks={filteredTasks}
                tasks={tasks}
                updateStatus={updateStatus}
              />
            )}

            {activeView === "activity" && <ActivityPage activities={activities} />}
            {activeView === "notifications" && <NotificationsPage notifications={notifications} markNotificationRead={markNotificationRead} />}
            {activeView === "calendar" && <CalendarPage calendarGroups={calendarGroups} />}
            {activeView === "team" && <TeamPage users={users} />}
            {activeView === "settings" && (
              <SettingsPage
                localUser={localUser}
                settingsForm={settingsForm}
                setSettingsForm={setSettingsForm}
                saveSettings={saveSettings}
              />
            )}
          </>
        )}
      </section>
    </main>
  );
}

function NavButton({ id, label, icon, badge, activeView, setActiveView }) {
  return (
    <button className={activeView === id ? "active" : ""} onClick={() => setActiveView(id)}>
      <span>{icon}</span>
      <b>{label}</b>
      {badge > 0 && <em>{badge}</em>}
    </button>
  );
}

function ProjectsPage(props) {
  const {
    projects, tasks, users, isAdmin, showProjectForm, setShowProjectForm, projectForm,
    updateProjectForm, createProject, selectedProject, selectedMember, setSelectedProject,
    setSelectedMember, addProjectMember
  } = props;

  return (
    <>
      {showProjectForm && (
        <div className="modal-backdrop" onClick={() => setShowProjectForm(false)}>
          <div className="modal-panel" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" onClick={() => setShowProjectForm(false)}>x</button>
            <CreateProjectPanel users={users} projectForm={projectForm} updateProjectForm={updateProjectForm} createProject={createProject} />
          </div>
        </div>
      )}

      <section>
        <div className="project-board">
          {projects.length === 0 ? (
            <div className="big-empty-state">
              <div className="empty-icon">PR</div>
              <h2>No projects yet</h2>
              <p>Create your first project to start managing tasks</p>
              <button className="primary-action" disabled={!isAdmin} onClick={() => setShowProjectForm(true)}>
                {isAdmin ? "Create Project" : "Admin can create projects"}
              </button>
            </div>
          ) : (
            projects.map((project) => {
              const projectTasks = tasks.filter((task) => task.project?._id === project._id);
              const done = projectTasks.filter((task) => task.status === "Completed").length;
              const rate = projectTasks.length ? Math.round((done / projectTasks.length) * 100) : 0;

              return (
                <article className="project-card" key={project._id}>
                  <div className="project-card-top">
                    <strong>{project.name}</strong>
                    <span>{rate}%</span>
                  </div>
                  <p>{project.description || "No description added."}</p>
                  <div className="meter project-meter"><div style={{ width: `${rate}%` }} /></div>
                  <div className="member-stack">
                    {project.members.slice(0, 4).map((member) => (
                      <span key={member._id}>{member.name.charAt(0).toUpperCase()}</span>
                    ))}
                    <small>{project.members.length} members</small>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
      {isAdmin && projects.length > 0 && (
        <section className="team-dock">
          <TeamPanel projects={projects} users={users} selectedProject={selectedProject} selectedMember={selectedMember} setSelectedProject={setSelectedProject} setSelectedMember={setSelectedMember} addProjectMember={addProjectMember} />
        </section>
      )}
    </>
  );
}

function TasksPage(props) {
  const {
    isAdmin, showTaskForm, setShowTaskForm, taskForm, updateTaskForm, projects,
    projectMembers, createTask, searchTerm, setSearchTerm, statusFilter, setStatusFilter,
    projectFilter, setProjectFilter, taskViewMode, setTaskViewMode, filteredTasks, tasks, updateStatus
  } = props;

  return (
    <>
      {showTaskForm && (
        <div className="modal-backdrop" onClick={() => setShowTaskForm(false)}>
          <div className="modal-panel" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" onClick={() => setShowTaskForm(false)}>x</button>
            <CreateTaskPanel taskForm={taskForm} updateTaskForm={updateTaskForm} projects={projects} projectMembers={projectMembers} createTask={createTask} />
          </div>
        </div>
      )}

      <section>
        <div className="task-toolbar">
          <span className="filter-icon">Find</span>
          <input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search tasks, projects, people, or priority" />
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option>All</option>
            <option>Pending</option>
            <option>In Progress</option>
            <option>Completed</option>
          </select>
          <select value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
            <option value="All">All Projects</option>
            {projects.map((project) => (
              <option key={project._id} value={project._id}>{project.name}</option>
            ))}
          </select>
          <div className="view-toggle" aria-label="Task view">
            <button className={taskViewMode === "board" ? "active" : ""} onClick={() => setTaskViewMode("board")}>Board</button>
            <button className={taskViewMode === "list" ? "active" : ""} onClick={() => setTaskViewMode("list")}>List</button>
          </div>
        </div>
        {filteredTasks.length === 0 ? (
          <div className="big-empty-state">
            <div className="empty-icon">TK</div>
            <h2>No tasks found</h2>
            <p>{tasks.length === 0 ? "Create your first task to get started" : "Try changing your filters or search"}</p>
            <button className="primary-action" disabled={!isAdmin} onClick={() => setShowTaskForm(true)}>
              {isAdmin ? "Create Task" : "Admin can create tasks"}
            </button>
          </div>
        ) : taskViewMode === "board" ? (
          <KanbanBoard tasks={filteredTasks} updateStatus={updateStatus} />
        ) : (
          <TaskList tasks={filteredTasks} updateStatus={updateStatus} emptyText="No tasks match your filters." />
        )}
      </section>
    </>
  );
}

function ActivityPage({ activities }) {
  return (
    <section className="panel feature-panel">
      <div className="panel-title">
        <h2>Recent Actions</h2>
        <span>{activities.length} items</span>
      </div>
      {activities.length === 0 ? (
        <div className="empty-state">Activity will appear when tasks or projects are created and completed.</div>
      ) : (
        <div className="timeline-list">
          {activities.map((item) => (
            <article className="timeline-row" key={item.id}>
              <span>{item.type.slice(0, 2).toUpperCase()}</span>
              <div>
                <strong>{item.type}</strong>
                <p>{item.message}</p>
              </div>
              <time>{formatDateTime(item.timestamp)}</time>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function NotificationsPage({ notifications, markNotificationRead }) {
  return (
    <section className="panel feature-panel">
      <div className="panel-title">
        <h2>Important Alerts</h2>
        <span>{notifications.filter((item) => !item.read).length} unread</span>
      </div>
      {notifications.length === 0 ? (
        <div className="empty-state">Notifications will appear for assigned tasks, overdue tasks, and new projects.</div>
      ) : (
        <div className="notification-list">
          {notifications.map((item) => (
            <article className={`notification-row ${item.read ? "read" : "unread"}`} key={item.id}>
              <div>
                <strong>{item.type}</strong>
                <p>{item.message}</p>
                <time>{formatDateTime(item.timestamp)}</time>
              </div>
              <button className="ghost-button" disabled={item.read} onClick={() => markNotificationRead(item.id)}>
                {item.read ? "Read" : "Mark read"}
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function CalendarPage({ calendarGroups }) {
  return (
    <section className="panel feature-panel">
      <div className="panel-title">
        <h2>Due Date Calendar</h2>
        <span>{calendarGroups.length} dates</span>
      </div>
      {calendarGroups.length === 0 ? (
        <div className="empty-state">Tasks with due dates will appear here.</div>
      ) : (
        <div className="calendar-list">
          {calendarGroups.map(([date, tasks]) => (
            <article className="calendar-day" key={date}>
              <div className="calendar-date">
                <strong>{formatCalendarDate(date)}</strong>
                <span>{tasks.length} task{tasks.length === 1 ? "" : "s"}</span>
              </div>
              <div className="calendar-tasks">
                {tasks.map((task) => {
                  const dueState = getDueState(task);
                  return (
                    <div className={`calendar-task ${dueState.className === "due-overdue" ? "overdue" : ""}`} key={task._id}>
                      <strong>{task.title}</strong>
                      <span>{task.project?.name || "No project"} · {task.status}</span>
                    </div>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function TeamPage({ users }) {
  return (
    <section className="team-grid">
      {users.length === 0 ? (
        <div className="empty-state">No team members found.</div>
      ) : (
        users.map((member) => (
          <article className="team-card" key={member._id}>
            <div className="avatar">{member.name.charAt(0).toUpperCase()}</div>
            <div>
              <strong>{member.name}</strong>
              <span>{member.email}</span>
            </div>
            <em>{member.role}</em>
          </article>
        ))
      )}
    </section>
  );
}

function SettingsPage({ localUser, settingsForm, setSettingsForm, saveSettings }) {
  return (
    <section className="panel settings-panel">
      <h2>Profile Settings</h2>
      <form className="form-stack" onSubmit={saveSettings}>
        <label>
          Name
          <input value={settingsForm.name} onChange={(event) => setSettingsForm((current) => ({ ...current, name: event.target.value }))} />
        </label>
        <label>
          Email
          <input value={localUser.email} disabled />
        </label>
        <label>
          Role
          <select value={settingsForm.role} onChange={(event) => setSettingsForm((current) => ({ ...current, role: event.target.value }))}>
            <option>Admin</option>
            <option>Member</option>
          </select>
        </label>
        <button className="primary-button">Save settings</button>
      </form>
    </section>
  );
}

function Stat({ label, value, tone, icon }) {
  return (
    <div className={`stat-card ${tone}`}>
      <div>
        <span>{label}</span>
        <i>{icon}</i>
      </div>
      <strong>{value}</strong>
    </div>
  );
}

function InsightCard({ label, value, detail, tone }) {
  return (
    <article className={`insight-card ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <p>{detail}</p>
    </article>
  );
}

function TaskList({ tasks, updateStatus, emptyText }) {
  return (
    <div className="task-list">
      {tasks.length === 0 ? (
        <div className="empty-state">{emptyText}</div>
      ) : (
        tasks.map((task) => (
          <TaskCard key={task._id} task={task} updateStatus={updateStatus} />
        ))
      )}
    </div>
  );
}

function KanbanBoard({ tasks, updateStatus }) {
  return (
    <div className="kanban-board">
      {statusColumns.map((status) => {
        const columnTasks = tasks.filter((task) => task.status === status);
        return (
          <section className="kanban-column" key={status}>
            <div className="kanban-header">
              <h2>{status}</h2>
              <span>{columnTasks.length}</span>
            </div>
            <div className="kanban-list">
              {columnTasks.length === 0 ? (
                <div className="empty-state compact">No tasks here</div>
              ) : (
                columnTasks.map((task) => (
                  <TaskCard key={task._id} task={task} updateStatus={updateStatus} compact />
                ))
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function TaskCard({ task, updateStatus, compact = false }) {
  const dueState = getDueState(task);
  const priority = task.priority || "Medium";

  return (
    <article className={`task-card priority-${priority.toLowerCase()} ${compact ? "compact" : ""}`}>
      <div>
        <div className="task-card-topline">
          <span className={`status-pill ${task.status.replaceAll(" ", "-").toLowerCase()}`}>{task.status}</span>
          <span className={`priority-pill ${priority.toLowerCase()}`}>{priority}</span>
        </div>
        <h3>{task.title}</h3>
        <p>{task.description || "No description"}</p>
      </div>
      <div className="task-meta">
        <span>{task.project?.name}</span>
        <span>{task.assignedTo?.name}</span>
        <span className={dueState.className}>{dueState.label}</span>
      </div>
      <select value={task.status} onChange={(event) => updateStatus(task._id, event.target.value)}>
        <option>Pending</option>
        <option>In Progress</option>
        <option>Completed</option>
      </select>
    </article>
  );
}

function Metric({ label, value, percent, danger }) {
  return (
    <div className="metric-row">
      <span>{label}</span>
      <strong className={danger ? "danger-text" : ""}>{value}</strong>
      {typeof percent === "number" && (
        <div className="meter">
          <div style={{ width: `${percent}%` }} />
        </div>
      )}
    </div>
  );
}

function UpcomingList({ tasks }) {
  return (
    <div className="upcoming-list">
      <h3>Upcoming</h3>
      {tasks.length === 0 ? (
        <p className="muted-text">No active due dates.</p>
      ) : (
        tasks.map((task) => (
          <div className="upcoming-row" key={task._id}>
            <span>{task.title}</span>
            <strong>{formatShortDate(task.dueDate)}</strong>
          </div>
        ))
      )}
    </div>
  );
}

function CreateProjectPanel({ users, projectForm, updateProjectForm, createProject }) {
  return (
    <section className="panel">
      <h2>Create Project</h2>
      <form className="form-stack" onSubmit={createProject}>
        <label>
          Project name
          <input name="name" value={projectForm.name} onChange={updateProjectForm} placeholder="Website redesign" />
        </label>
        <label>
          Description
          <textarea name="description" value={projectForm.description} onChange={updateProjectForm} placeholder="Short project summary" />
        </label>
        <label>
          Initial members
          <select name="members" multiple value={projectForm.members} onChange={updateProjectForm}>
            {users.map((item) => (
              <option key={item._id} value={item._id}>{item.name} - {item.role}</option>
            ))}
          </select>
        </label>
        <button className="primary-button">Create project</button>
      </form>
    </section>
  );
}

function TeamPanel({ projects, users, selectedProject, selectedMember, setSelectedProject, setSelectedMember, addProjectMember }) {
  return (
    <section className="panel">
      <h2>Team Management</h2>
      <form className="form-stack" onSubmit={addProjectMember}>
        <label>
          Project
          <select value={selectedProject} onChange={(event) => setSelectedProject(event.target.value)}>
            <option value="">Select project</option>
            {projects.map((project) => (
              <option key={project._id} value={project._id}>{project.name}</option>
            ))}
          </select>
        </label>
        <label>
          Member
          <select value={selectedMember} onChange={(event) => setSelectedMember(event.target.value)}>
            <option value="">Select user</option>
            {users.map((item) => (
              <option key={item._id} value={item._id}>{item.name} - {item.role}</option>
            ))}
          </select>
        </label>
        <button className="primary-button">Add member</button>
      </form>
    </section>
  );
}

function CreateTaskPanel({ taskForm, updateTaskForm, projects, projectMembers, createTask }) {
  return (
    <section className="panel">
      <h2>Create Task</h2>
      <form className="form-stack" onSubmit={createTask}>
        <label>
          Title
          <input name="title" value={taskForm.title} onChange={updateTaskForm} placeholder="Prepare sprint report" />
        </label>
        <label>
          Description
          <textarea name="description" value={taskForm.description} onChange={updateTaskForm} placeholder="Task details" />
        </label>
        <label>
          Priority
          <select name="priority" value={taskForm.priority} onChange={updateTaskForm}>
            <option>Low</option>
            <option>Medium</option>
            <option>High</option>
            <option>Urgent</option>
          </select>
        </label>
        <label>
          Project
          <select name="project" value={taskForm.project} onChange={updateTaskForm}>
            <option value="">Select project</option>
            {projects.map((project) => (
              <option key={project._id} value={project._id}>{project.name}</option>
            ))}
          </select>
        </label>
        <label>
          Assign to
          <select name="assignedTo" value={taskForm.assignedTo} onChange={updateTaskForm} disabled={!taskForm.project}>
            <option value="">Select assignee</option>
            {projectMembers.map((member) => (
              <option key={member._id} value={member._id}>{member.name}</option>
            ))}
          </select>
        </label>
        <label>
          Due date
          <input name="dueDate" type="date" value={taskForm.dueDate} onChange={updateTaskForm} />
        </label>
        <button className="primary-button">Create task</button>
      </form>
    </section>
  );
}

function getPageTitle(view) {
  return {
    dashboard: "Dashboard",
    projects: "Projects",
    tasks: "Tasks",
    activity: "Activity",
    notifications: "Notifications",
    calendar: "Calendar",
    team: "Team",
    settings: "Settings"
  }[view];
}

function getPageSubtitle(view) {
  return {
    dashboard: "Overview of your team's task activity",
    projects: "Create projects and manage team members",
    tasks: "Plan, prioritize, and move work across the board",
    activity: "Track recent workspace actions",
    notifications: "Review alerts that need attention",
    calendar: "See tasks grouped by due date",
    team: "Browse everyone in the workspace",
    settings: "Manage your local profile preferences"
  }[view];
}

function getDueState(task) {
  const due = startOfDay(new Date(task.dueDate));
  const today = startOfDay(new Date());
  const days = Math.round((due - today) / 86400000);

  if (task.status === "Completed") {
    return { label: `Done ${formatShortDate(task.dueDate)}`, className: "due-done" };
  }

  if (days < 0) {
    return { label: `Overdue by ${Math.abs(days)}d`, className: "due-overdue" };
  }

  if (days === 0) {
    return { label: "Due today", className: "due-today" };
  }

  if (days <= 3) {
    return { label: `Due in ${days}d`, className: "due-soon" };
  }

  return { label: `Due ${formatShortDate(task.dueDate)}`, className: "" };
}

function isSameDay(value, day) {
  return startOfDay(new Date(value)).getTime() === startOfDay(day).getTime();
}

function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function formatShortDate(value) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(value));
}

function formatCalendarDate(value) {
  return new Intl.DateTimeFormat("en", { weekday: "long", month: "short", day: "numeric" }).format(new Date(value));
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}
