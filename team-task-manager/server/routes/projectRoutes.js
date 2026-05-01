const express = require("express");
const Project = require("../models/Project");
const User = require("../models/User");
const { protect, adminOnly } = require("../middleware/auth");

const router = express.Router();

router.get("/", protect, async (req, res) => {
  const filter = req.user.role === "Admin" ? {} : { members: req.user._id };
  const projects = await Project.find(filter)
    .populate("createdBy", "name email role")
    .populate("members", "name email role")
    .sort({ createdAt: -1 });

  res.json(projects);
});

router.post("/", protect, adminOnly, async (req, res) => {
  const { name, description, members = [] } = req.body;

  if (!name) {
    return res.status(400).json({ message: "Project name is required." });
  }

  const memberIds = Array.from(new Set([req.user._id.toString(), ...members]));
  const project = await Project.create({
    name,
    description,
    createdBy: req.user._id,
    members: memberIds
  });

  const populatedProject = await project.populate([
    { path: "createdBy", select: "name email role" },
    { path: "members", select: "name email role" }
  ]);

  res.status(201).json(populatedProject);
});

router.post("/:id/members", protect, adminOnly, async (req, res) => {
  const { userId } = req.body;

  if (!userId) {
    return res.status(400).json({ message: "User is required." });
  }

  const [project, user] = await Promise.all([
    Project.findById(req.params.id),
    User.findById(userId)
  ]);

  if (!project) {
    return res.status(404).json({ message: "Project not found." });
  }

  if (!user) {
    return res.status(404).json({ message: "User not found." });
  }

  if (!project.members.map(String).includes(userId)) {
    project.members.push(userId);
    await project.save();
  }

  const populatedProject = await project.populate([
    { path: "createdBy", select: "name email role" },
    { path: "members", select: "name email role" }
  ]);

  res.json(populatedProject);
});

module.exports = router;
