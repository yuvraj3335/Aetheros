import { NavLink, Outlet } from 'react-router-dom';

function getLinkClassName({ isActive }: { isActive: boolean }): string {
  return isActive ? 'nav-link active' : 'nav-link';
}

export function AppShell(): JSX.Element {
  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Primary">
        <div className="brand">
          <p className="brand-mark">PlugCore</p>
          <p className="brand-copy">Operator UI</p>
        </div>

        <nav className="nav">
          <NavLink end to="/" className={getLinkClassName}>
            Dashboard
          </NavLink>
        </nav>

        <div className="legacy-callout">
          <p className="legacy-title">Need the current full UI?</p>
          <a className="legacy-link" href="/ui-legacy">
            Open legacy operator UI
          </a>
        </div>
      </aside>

      <main className="content" id="react-ui-root-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">Enterprise UI Modernization</p>
            <h1>React + Vite Shell</h1>
          </div>
          <a className="docs-link" href="/api-docs">
            API Docs
          </a>
        </header>

        <Outlet />
      </main>
    </div>
  );
}
