import { useEffect, useMemo, useState } from "react";
import { apiRequest, clearSession, getStoredSession, saveSession } from "./api";
import AuthPage from "./components/AuthPage";
import Dashboard from "./components/Dashboard";

export default function App() {
  const storedSession = useMemo(() => getStoredSession(), []);
  const [user, setUser] = useState(storedSession.user);
  const [loading, setLoading] = useState(Boolean(storedSession.token));

  useEffect(() => {
    if (!storedSession.token) {
      setLoading(false);
      return;
    }

    apiRequest("/auth/me")
      .then(({ user: currentUser }) => {
        localStorage.setItem("user", JSON.stringify(currentUser));
        setUser(currentUser);
      })
      .catch(() => {
        clearSession();
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [storedSession.token]);

  function handleAuth(session) {
    saveSession(session);
    setUser(session.user);
  }

  function handleLogout() {
    clearSession();
    setUser(null);
  }

  if (loading) {
    return <div className="center-screen">Loading workspace...</div>;
  }

  return user ? (
    <Dashboard user={user} onLogout={handleLogout} />
  ) : (
    <AuthPage onAuth={handleAuth} />
  );
}
