const mongoose = require("mongoose");

async function connectDB() {
  const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/team-task-manager";

  try {
    await mongoose.connect(mongoUri);
    console.log("MongoDB connected");
  } catch (error) {
    if (error.message.includes("ECONNREFUSED")) {
      throw new Error(
        "MongoDB is not running or not installed. Install MongoDB locally, start it, or use a MongoDB Atlas URI in .env."
      );
    }

    throw error;
  }
}

module.exports = connectDB;
