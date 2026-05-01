import { useState } from "react";
import { apiRequest } from "../api";

const initialForm = {
  name: "",
  email: "",
  password: "",
  role: "Member"
};

export default function AuthPage({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isSignup = mode === "signup";

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!form.email || !form.password || (isSignup && !form.name)) {
      setError("Please fill in all required fields.");
      return;
    }

    if (form.password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = isSignup
        ? form
        : { email: form.email, password: form.password };
      const session = await apiRequest(`/auth/${isSignup ? "signup" : "login"}`, {
        method: "POST",
        body: JSON.stringify(payload)
      });
      onAuth(session);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-panel">
        <div>
          <p className="eyebrow">Team Task Manager</p>
          <h1>{isSignup ? "Create your workspace account" : "Welcome back"}</h1>
        </div>

        <div className="segmented-control" aria-label="Authentication mode">
          <button className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>
            Login
          </button>
          <button className={mode === "signup" ? "active" : ""} onClick={() => setMode("signup")}>
            Signup
          </button>
        </div>

        <form onSubmit={handleSubmit} className="form-stack">
          {isSignup && (
            <label>
              Name
              <input name="name" value={form.name} onChange={updateField} placeholder="Priya Sharma" />
            </label>
          )}

          <label>
            Email
            <input name="email" type="email" value={form.email} onChange={updateField} placeholder="you@example.com" />
          </label>

          <label>
            Password
            <input name="password" type="password" value={form.password} onChange={updateField} placeholder="Minimum 6 characters" />
          </label>

          {isSignup && (
            <label>
              Role
              <select name="role" value={form.role} onChange={updateField}>
                <option>Member</option>
                <option>Admin</option>
              </select>
            </label>
          )}

          {error && <p className="error-text">{error}</p>}

          <button className="primary-button" disabled={submitting}>
            {submitting ? "Please wait..." : isSignup ? "Create account" : "Login"}
          </button>
        </form>
      </section>
    </main>
  );
}
