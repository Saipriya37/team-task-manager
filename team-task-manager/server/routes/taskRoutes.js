const express = require("express");
const Project = require("../models/Project");
const Task = require("../models/Task");
const { protect, adminOnly } = require("../middleware/auth");

const router = express.Router();

function visibleTaskFilter(user) {
  return user.role === "Admin" ? {} : { assignedTo: user._id };
}

router.get("/", protect, async (req, res) => {
  const tasks = await Task.find(visibleTaskFilter(req.user))
    .populate("project", "name")
    .populate("assignedTo", "name email role")
    .populate("createdBy", "name email role")
    .sort({ createdAt: -1 });

  res.json(tasks);
});

router.get("/stats", protect, async (req, res) => {
  const filter = visibleTaskFilter(req.user);
  const now = new Date();

  const [totalTasks, completedTasks, overdueTasks] = await Promise.all([
    Task.countDocuments(filter),
    Task.countDocuments({ ...filter, status: "Completed" }),
    Task.countDocuments({ ...filter, dueDate: { $lt: now }, status: { $ne: "Completed" } })
  ]);

  res.json({ totalTasks, completedTasks, overdueTasks });
});

router.post("/", protect, adminOnly, async (req, res) => {
  const { title, description, project, assignedTo, dueDate, priority = "Medium" } = req.body;
  const allowedPriorities = ["Low", "Medium", "High", "Urgent"];

  if (!title || !project || !assignedTo || !dueDate) {
    return res.status(400).json({ message: "Title, project, assignee, and due date are required." });
  }

  if (!allowedPriorities.includes(priority)) {
    return res.status(400).json({ message: "Invalid task priority." });
  }

  const selectedProject = await Project.findById(project);
  if (!selectedProject) {
    return res.status(404).json({ message: "Project not found." });
  }

  if (!selectedProject.members.map(String).includes(assignedTo)) {
    return res.status(400).json({ message: "Assignee must be a member of the selected project." });
  }

  const task = await Task.create({
    title,
    description,
    project,
    assignedTo,
    dueDate,
    priority,
    createdBy: req.user._id
  });

  const populatedTask = await task.populate([
    { path: "project", select: "name" },
    { path: "assignedTo", select: "name email role" },
    { path: "createdBy", select: "name email role" }
  ]);

  res.status(201).json(populatedTask);
});

router.patch("/:id/status", protect, async (req, res) => {
  const { status } = req.body;
  const allowedStatuses = ["Pending", "In Progress", "Completed"];

  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ message: "Invalid task status." });
  }

  const task = await Task.findById(req.params.id);
  if (!task) {
    return res.status(404).json({ message: "Task not found." });
  }

  const isAssignedUser = task.assignedTo.toString() === req.user._id.toString();
  if (req.user.role !== "Admin" && !isAssignedUser) {
    return res.status(403).json({ message: "You can only update your assigned tasks." });
  }

  task.status = status;
  await task.save();

  const populatedTask = await task.populate([
    { path: "project", select: "name" },
    { path: "assignedTo", select: "name email role" },
    { path: "createdBy", select: "name email role" }
  ]);

  res.json(populatedTask);
});

module.exports = router;
