# Team Task Manager

A full-stack Team Task Manager built with React, Vite, Node.js, Express, and MongoDB. It supports authentication, role-based workflows, project planning, task assignment, activity tracking, notifications, a calendar view, team browsing, and local profile settings.

## Features

- Signup and login with JWT authentication
- Admin and Member roles
- Admin project creation and team member management
- Admin task creation with assignee, due date, status, and priority
- Task board and list views
- Task status tracking: Pending, In Progress, Completed
- Dashboard counters for total, completed, in-progress, and overdue tasks
- Dashboard insight cards for due today, high priority, and team members
- Activity page with localStorage action logs
- Notifications page with localStorage read/unread alerts
- Calendar page grouped by task due dates
- Team page showing users, emails, and roles
- Settings page for local name and role updates
- REST API backend with MongoDB persistence

## Tech Stack

- Frontend: React + Vite
- Backend: Node.js + Express
- Database: MongoDB + Mongoose
- Auth: JWT + bcrypt
- Local UI storage: browser localStorage

## Project Structure

```text
team-task-manager/
  client/
    src/
      components/
        AuthPage.jsx
        Dashboard.jsx
      api.js
      App.jsx
      main.jsx
      styles.css
  server/
    config/
    middleware/
    models/
    routes/
    index.js
  .env
  .env.example
  package.json
  README.md
```

## Local Setup

Open PowerShell in the project folder:

```powershell
cd C:\Users\saipr\Downloads\Ehter.ai_project\team-task-manager
```

Install backend dependencies:

```powershell
npm install
```

Install frontend dependencies:

```powershell
npm install --prefix client
```

Create a `.env` file in the project root:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/team-task-manager
JWT_SECRET=local-development-secret
CLIENT_URL=http://localhost:5173
```

Make sure MongoDB is running before starting the backend.

## Run The App

You need two terminals.

Terminal 1: start the backend from `team-task-manager`:

```powershell
npm start
```

If you prefer auto-restart during development, you can try:

```powershell
npm run dev
```

If `npm run dev` shows a Windows `nodemon` or `spawn EPERM` error, use `npm start`.

Terminal 2: start the frontend:

```powershell
npm run dev --prefix client
```

Then open:

```text
http://localhost:5173
```

If you are in the parent folder `C:\Users\saipr\Downloads\Ehter.ai_project`, run the frontend with:

```powershell
npm run dev --prefix team-task-manager/client
```

## Common Issues

If the browser shows a backend/proxy error, check that Express is running on port `5000`:

```text
http://localhost:5000/api/health
```

If `npm start` says `EADDRINUSE`, port `5000` is already being used. Usually the backend is already running in another terminal.

If MongoDB is not running, the backend will fail to start. Start your local MongoDB service or use MongoDB Atlas.

## MongoDB Options

Local MongoDB:

```env
MONGO_URI=mongodb://127.0.0.1:27017/team-task-manager
```

MongoDB Atlas:

```env
MONGO_URI=mongodb+srv://yourUser:yourPassword@cluster0.xxxxx.mongodb.net/team-task-manager
```

For Atlas, create a cluster, add a database user, allow your IP address, and paste the connection string into `.env`.

## REST API

Auth:

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/auth/me`

Users:

- `GET /api/users`

Projects:

- `GET /api/projects`
- `POST /api/projects` Admin only
- `POST /api/projects/:id/members` Admin only

Tasks:

- `GET /api/tasks`
- `GET /api/tasks/stats`
- `POST /api/tasks` Admin only
- `PATCH /api/tasks/:id/status`

## Build

Build the frontend:

```powershell
npm run build --prefix client
```

Build from the backend root script:

```powershell
npm run build
```

The Express server serves the production React build from `client/dist`.

## Deployment Notes

1. Push the project to GitHub.
2. Create a production MongoDB database, usually with MongoDB Atlas.
3. Add environment variables on the host:

```env
MONGO_URI=your-production-mongodb-uri
JWT_SECRET=your-production-secret
CLIENT_URL=https://your-production-url
```

4. Use these commands:

```text
Build Command: npm run build
Start Command: npm start
```

## Notes

- Create an Admin account first from the signup page.
- Admins can create projects, add team members, and create tasks.
- Members can view and update tasks assigned to them.
- Activity, notifications, and settings are stored in the browser with localStorage.
- Calendar and team pages use existing task and user data from the app.
