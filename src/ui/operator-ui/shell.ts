export function getOperatorUiShell(): string {
  return String.raw`<div id="app" class="app">
  <aside id="sidebar" class="sidebar">
    <div class="sidebar-brand">
      <span class="brand-mark">P</span>
      <span class="brand-name">PlugCore</span>
    </div>
    <nav class="sidebar-nav">
      <a href="#dashboard" class="nav-item active" data-page="dashboard">Dashboard</a>
      <a href="#capabilities" class="nav-item" data-page="capabilities">Capabilities</a>
      <a href="#setup" class="nav-item" data-page="setup">Setup</a>
      <div class="nav-group-label">Runtime</div>
      <a href="#channels" class="nav-item" data-page="channels">Channels</a>
      <a href="#outputs" class="nav-item" data-page="outputs">Outputs</a>
      <a href="#events" class="nav-item" data-page="events">Event Inspector</a>
      <a href="#simulator" class="nav-item" data-page="simulator">Payload Simulator</a>
      <a href="#delivery" class="nav-item" data-page="delivery">Delivery &amp; Controls</a>
      <a href="#spillover" class="nav-item" data-page="spillover">Spillover Ops</a>
      <a href="#metrics" class="nav-item" data-page="metrics">Metrics &amp; Alerts</a>
      <div class="nav-group-label">Configure</div>
      <a href="#reuse" class="nav-item" data-page="reuse">Reusable Config</a>
      <a href="#processing" class="nav-item" data-page="processing">Processing</a>
      <a href="#config" class="nav-item" data-page="config">Configuration</a>
    </nav>
  </aside>
  <main class="main">
    <header class="topbar">
      <button id="menu-toggle" class="menu-toggle" aria-label="Toggle navigation">&#9776;</button>
      <div id="topbar-title" class="topbar-title">Dashboard</div>
      <div class="topbar-actions">
        <span id="topbar-status" class="topbar-status"></span>
      </div>
    </header>
    <div id="content" class="content">
      <div class="empty-state">Loading&hellip;</div>
    </div>
  </main>
</div>`;
}
