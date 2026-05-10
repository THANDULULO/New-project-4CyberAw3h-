import { type FormEvent, useState } from "react";
import { Moon, ShieldCheck, Sun } from "lucide-react";
import { type LoginResponse, login } from "../../lib/api";
import { type Theme } from "../types";

export function LoginPage({
  onLogin,
  onNavigate,
  theme,
  onToggleTheme
}: {
  onLogin: (session: LoginResponse) => void;
  onNavigate: (path: string) => void;
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const [tenantSlug, setTenantSlug] = useState("ump");
  const [email, setEmail] = useState("admin@ump.example.edu");
  const [password, setPassword] = useState("CyberAw3hAdmin!2026");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      onLogin(await login({ tenantSlug, email, password }));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Login failed.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="login-screen">
      <section className="login-card">
        <button
          className="floating-theme-toggle"
          type="button"
          onClick={onToggleTheme}
          title="Switch light or dark theme"
        >
          {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
          {theme === "light" ? "Dark" : "Light"}
        </button>
        <div className="brand-row">
          <span className="logo-box">
            <ShieldCheck size={24} />
          </span>
          <strong>CyberAw3h</strong>
        </div>
        <span className="kicker">Institutional Sign In</span>
        <h1>Tenant-aware access control</h1>
        <p>
          Sign in through a provisioned tenant account. UMP is configured as the pilot tenant,
          while the platform remains CyberAw3h branded.
        </p>

        <form className="form-stack" onSubmit={handleSubmit}>
          <label>
            Tenant Slug
            <input value={tenantSlug} onChange={(event) => setTenantSlug(event.target.value)} />
          </label>
          <label>
            Institutional Email
            <input value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {error ? <div className="notice error">{error}</div> : null}
          <button className="gradient-button" disabled={isLoading} type="submit">
            {isLoading ? "Authenticating..." : "Continue to CyberAw3h"}
          </button>
        </form>
        <button className="link-button" type="button" onClick={() => onNavigate("/")}>
          Back to CyberAw3h overview
        </button>
      </section>
    </main>
  );
}
