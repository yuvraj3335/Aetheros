export function getOperatorUiStyles(): string {
  return String.raw`
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

:root {
  --bg: #f1f5f9;
  --surface: #ffffff;
  --sidebar-bg: #0f172a;
  --sidebar-hover: #1e293b;
  --sidebar-active: #6366f1;
  --text: #0f172a;
  --text-secondary: #64748b;
  --text-muted: #94a3b8;
  --text-inverse: #f1f5f9;
  --border: #e2e8f0;
  --border-light: #f1f5f9;
  --primary: #6366f1;
  --primary-light: #eef2ff;
  --success: #059669;
  --success-bg: #ecfdf5;
  --warning: #d97706;
  --warning-bg: #fffbeb;
  --error: #dc2626;
  --error-bg: #fef2f2;
  --info: #2563eb;
  --info-bg: #eff6ff;
  --font: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
  --mono: 'SF Mono', SFMono-Regular, ui-monospace, Menlo, Monaco, Consolas, monospace;
  --sidebar-w: 256px;
  --topbar-h: 56px;
  --radius: 8px;
  --shadow: 0 1px 3px rgba(0,0,0,.08), 0 1px 2px rgba(0,0,0,.04);
  --shadow-lg: 0 4px 12px rgba(0,0,0,.08), 0 2px 4px rgba(0,0,0,.04);
}

html { font-size: 14px; }
body { font-family: var(--font); color: var(--text); background: var(--bg); -webkit-font-smoothing: antialiased; }

.app { display: flex; min-height: 100vh; }

/* ── Sidebar ── */
.sidebar {
  position: fixed; top: 0; left: 0; bottom: 0; width: var(--sidebar-w);
  background: var(--sidebar-bg); color: var(--text-inverse);
  display: flex; flex-direction: column; z-index: 100;
  transition: transform .2s ease;
}
.sidebar-brand {
  display: flex; align-items: center; gap: 10px;
  padding: 20px 20px 24px; border-bottom: 1px solid rgba(255,255,255,.08);
}
.brand-mark {
  width: 32px; height: 32px; border-radius: 8px;
  background: var(--sidebar-active); color: #fff;
  display: flex; align-items: center; justify-content: center;
  font-weight: 700; font-size: 15px; flex-shrink: 0;
}
.brand-name { font-size: 16px; font-weight: 600; letter-spacing: -.02em; }

.sidebar-nav { flex: 1; padding: 12px 8px; overflow-y: auto; }
.nav-item {
  display: block; padding: 8px 12px; border-radius: 6px;
  color: rgba(255,255,255,.65); text-decoration: none;
  font-size: 13px; font-weight: 500; transition: all .15s;
  margin-bottom: 2px;
}
.nav-item:hover { color: #fff; background: var(--sidebar-hover); }
.nav-item.active { color: #fff; background: var(--sidebar-active); }
.nav-group-label {
  padding: 16px 12px 6px; font-size: 10px; font-weight: 600;
  text-transform: uppercase; letter-spacing: .08em;
  color: rgba(255,255,255,.35);
}

/* ── Main ── */
.main { flex: 1; margin-left: var(--sidebar-w); min-width: 0; }
.topbar {
  height: var(--topbar-h); display: flex; align-items: center;
  padding: 0 24px; background: var(--surface);
  border-bottom: 1px solid var(--border); position: sticky; top: 0; z-index: 50;
}
.menu-toggle { display: none; background: none; border: none; font-size: 20px; cursor: pointer; padding: 4px 8px; color: var(--text); }
.topbar-title { font-size: 15px; font-weight: 600; flex: 1; }
.topbar-status { font-size: 12px; color: var(--text-secondary); }
.content { padding: 24px; max-width: 1200px; }

/* ── Cards ── */
.card {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: var(--radius); box-shadow: var(--shadow);
  margin-bottom: 16px; overflow: hidden;
}
.card-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 18px; border-bottom: 1px solid var(--border-light);
}
.card-header h3 { font-size: 14px; font-weight: 600; }
.card-body { padding: 18px; }

.metric-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; margin-bottom: 24px; }
.metric-card {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: var(--radius); padding: 16px 18px;
}
.metric-label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: var(--text-muted); margin-bottom: 6px; }
.metric-value { font-size: 22px; font-weight: 700; line-height: 1.2; }
.metric-detail { font-size: 12px; color: var(--text-secondary); margin-top: 4px; }

/* ── Badges ── */
.badge {
  display: inline-block; padding: 2px 8px; border-radius: 10px;
  font-size: 11px; font-weight: 600; line-height: 1.6;
}
.badge-success { background: var(--success-bg); color: var(--success); }
.badge-warning { background: var(--warning-bg); color: var(--warning); }
.badge-error { background: var(--error-bg); color: var(--error); }
.badge-info { background: var(--info-bg); color: var(--info); }
.badge-muted { background: var(--border-light); color: var(--text-muted); }

.tag {
  display: inline-block; padding: 1px 7px; border-radius: 4px;
  font-size: 11px; font-weight: 500; background: var(--border-light); color: var(--text-secondary);
  margin: 1px;
}
.tag-info { background: var(--info-bg); color: var(--info); }

/* ── Buttons ── */
.btn {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 6px 14px; border-radius: 6px; border: 1px solid var(--border);
  font-size: 12px; font-weight: 600; cursor: pointer;
  background: var(--surface); color: var(--text); transition: all .15s;
  font-family: var(--font);
}
.btn:hover { border-color: var(--text-muted); }
.btn-primary { background: var(--primary); color: #fff; border-color: var(--primary); }
.btn-primary:hover { opacity: .9; }
.btn-success { background: var(--success); color: #fff; border-color: var(--success); }
.btn-warning { background: var(--warning); color: #fff; border-color: var(--warning); }
.btn-danger { background: var(--error); color: #fff; border-color: var(--error); }
.btn-danger:hover { opacity: .85; }
.btn-error { background: var(--error); color: #fff; border-color: var(--error); }
.btn-sm { padding: 3px 10px; font-size: 11px; }

/* ── Tables ── */
.table-wrap { overflow-x: auto; margin: -18px; margin-top: 0; }
.tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
.tbl th { text-align: left; padding: 10px 18px; font-weight: 600; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: var(--text-muted); border-bottom: 1px solid var(--border); background: var(--bg); }
.tbl td { padding: 10px 18px; border-bottom: 1px solid var(--border-light); vertical-align: top; }
.tbl tr:last-child td { border-bottom: none; }
.tbl .mono { font-family: var(--mono); font-size: 12px; }

/* ── Sections ── */
.section { margin-bottom: 32px; }
.section > h2 { font-size: 16px; font-weight: 700; margin-bottom: 14px; }

.page-header { margin-bottom: 24px; }
.page-header h1 { font-size: 22px; font-weight: 700; letter-spacing: -.02em; }
.page-subtitle { color: var(--text-secondary); margin-top: 4px; font-size: 14px; }

/* ── Feature cards ── */
.feature-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 14px; margin-bottom: 24px; }
.feature-card {
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
  padding: 18px; transition: border-color .15s, box-shadow .15s;
}
.feature-card:hover { border-color: var(--primary); box-shadow: var(--shadow-lg); }
.feature-card h4 { font-size: 14px; font-weight: 600; margin-bottom: 6px; }
.feature-card p { font-size: 13px; color: var(--text-secondary); line-height: 1.5; margin-bottom: 10px; }
.feature-card ul { list-style: none; padding: 0; }
.feature-card li { font-size: 12px; color: var(--text-muted); padding: 2px 0 2px 14px; position: relative; }
.feature-card li::before { content: ''; position: absolute; left: 0; top: 9px; width: 5px; height: 5px; border-radius: 50%; background: var(--primary); opacity: .5; }

.cat-header { margin-bottom: 10px; }
.cat-header h3 { font-size: 15px; font-weight: 700; }
.cat-header p { font-size: 13px; color: var(--text-secondary); margin-top: 2px; }

.workflow-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; margin-bottom: 16px; }
.workflow-card {
  appearance: none; width: 100%; text-align: left; cursor: pointer; font-family: var(--font);
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
  padding: 16px; transition: border-color .15s, box-shadow .15s, transform .15s;
}
.workflow-card:hover { border-color: var(--primary); box-shadow: var(--shadow-lg); transform: translateY(-1px); }
.workflow-card.active { border-color: var(--primary); background: var(--primary-light); box-shadow: var(--shadow-lg); }
.workflow-card-head { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; margin-bottom: 8px; }
.workflow-card h4 { font-size: 14px; font-weight: 700; }
.workflow-card p { font-size: 12px; line-height: 1.6; color: var(--text-secondary); margin-bottom: 10px; }
.workflow-card-meta { display: block; font-size: 11px; color: var(--text-muted); overflow-wrap: anywhere; }
.workflow-guide-card { margin-bottom: 18px; }
.workflow-hints { list-style: none; display: grid; gap: 8px; }
.workflow-hints li { position: relative; padding-left: 14px; font-size: 12px; color: var(--text-secondary); line-height: 1.6; }
.workflow-hints li::before {
  content: ''; position: absolute; left: 0; top: 8px; width: 6px; height: 6px; border-radius: 999px;
  background: var(--primary);
}

/* ── KV Lists ── */
.kv-list { display: grid; gap: 8px; }
.kv { display: flex; justify-content: space-between; align-items: baseline; padding: 4px 0; }
.kv-key { font-size: 12px; color: var(--text-secondary); font-weight: 500; }
.kv-val { font-size: 13px; font-weight: 600; text-align: right; }

/* ── Grid helpers ── */
.grid-2 { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 16px; }
.grid-3 { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 14px; }

/* ── Quick links ── */
.quick-links { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; }
.quick-link-card {
  display: block; padding: 14px 16px; border-radius: var(--radius);
  background: var(--surface); border: 1px solid var(--border);
  text-decoration: none; color: var(--text); transition: all .15s;
}
.quick-link-card:hover { border-color: var(--primary); box-shadow: var(--shadow); }
.ql-label { font-size: 13px; font-weight: 600; margin-bottom: 3px; }
.ql-desc { font-size: 12px; color: var(--text-secondary); }

/* ── Misc ── */
.empty-state { text-align: center; padding: 40px 20px; color: var(--text-muted); font-size: 13px; }

.json-block {
  background: var(--bg); border: 1px solid var(--border); border-radius: 6px;
  padding: 14px 16px; overflow-x: auto; max-height: 480px; overflow-y: auto;
}
.json-block code { font-family: var(--mono); font-size: 12px; line-height: 1.6; white-space: pre; }

.text-success { color: var(--success); }
.text-warning { color: var(--warning); }
.text-error { color: var(--error); }
.text-muted { color: var(--text-muted); }

.action-bar { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }

.dest-section { margin-bottom: 20px; }
.dest-section h4 { font-size: 13px; font-weight: 600; margin-bottom: 8px; color: var(--text-secondary); text-transform: uppercase; letter-spacing: .04em; }

/* ── Dashboard hero ── */
.dashboard-hero {
  background: linear-gradient(135deg, #312e81 0%, #4338ca 50%, #6366f1 100%);
  color: #fff; padding: 32px; border-radius: var(--radius); margin-bottom: 24px;
}
.dashboard-hero h1 { font-size: 28px; font-weight: 800; letter-spacing: -.03em; }
.dashboard-hero p { opacity: .8; margin-top: 6px; font-size: 15px; }

/* ── Forms ── */
.fg { margin-bottom: 16px; }
.fg label { display: block; font-size: 12px; font-weight: 600; color: var(--text-secondary); margin-bottom: 5px; }
.fg input, .fg select, .fg textarea {
  width: 100%; padding: 8px 12px; border: 1px solid var(--border); border-radius: 6px;
  font-size: 13px; font-family: var(--font); background: var(--surface); color: var(--text);
  transition: border-color .15s;
}
.fg input:focus, .fg select:focus, .fg textarea:focus { outline: none; border-color: var(--primary); box-shadow: 0 0 0 3px rgba(99,102,241,.12); }
.fg textarea { resize: vertical; min-height: 60px; }
.fg .hint { font-size: 11px; color: var(--text-muted); margin-top: 3px; }
.fg .ferr { font-size: 11px; color: var(--error); margin-top: 3px; }
.fg.has-error input, .fg.has-error select { border-color: var(--error); }

.fg-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 640px) { .fg-row { grid-template-columns: 1fr; } }

.toggle-row { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
.toggle { position: relative; width: 40px; height: 22px; flex-shrink: 0; }
.toggle input { opacity: 0; width: 0; height: 0; }
.toggle .slider { position: absolute; inset: 0; background: var(--border); border-radius: 11px; cursor: pointer; transition: background .2s; }
.toggle .slider::before { content: ''; position: absolute; left: 3px; top: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform .2s; }
.toggle input:checked + .slider { background: var(--primary); }
.toggle input:checked + .slider::before { transform: translateX(18px); }
.toggle-label { font-size: 13px; font-weight: 500; cursor: pointer; }

.form-actions { display: flex; gap: 8px; margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--border-light); }

/* ── Wizard ── */
.wz-steps { display: flex; gap: 4px; margin-bottom: 24px; overflow-x: auto; }
.wz-step { padding: 6px 14px; border-radius: 20px; font-size: 12px; font-weight: 600; white-space: nowrap;
  background: var(--border-light); color: var(--text-muted); transition: all .15s; }
.wz-step.active { background: var(--primary); color: #fff; }
.wz-step.done { background: var(--success-bg); color: var(--success); }

/* ── Preview Panel ── */
.preview-panel { background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px; margin-top: 16px; }
.preview-tabs { display: flex; gap: 4px; margin-bottom: 12px; }
.preview-tab { padding: 5px 14px; border-radius: 6px; border: 1px solid var(--border); background: var(--surface);
  font-size: 12px; font-weight: 600; cursor: pointer; font-family: var(--font); }
.preview-tab.active { background: var(--primary); color: #fff; border-color: var(--primary); }
.preview-content { max-height: 400px; overflow: auto; }

.secret-hint { display: flex; align-items: center; gap: 6px; padding: 8px 12px; border-radius: 6px;
  background: var(--info-bg); color: var(--info); font-size: 11px; margin-bottom: 14px; }

.setup-hero { background: linear-gradient(135deg, #312e81 0%, #4338ca 50%, #6366f1 100%);
  color: #fff; padding: 28px 32px; border-radius: var(--radius); margin-bottom: 24px; }
.setup-hero h1 { font-size: 22px; font-weight: 800; }
.setup-hero p { opacity: .8; margin-top: 6px; font-size: 14px; }

/* ── Toast ── */
.toast {
  position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%) translateY(80px);
  background: var(--sidebar-bg); color: #fff; padding: 10px 24px; border-radius: 8px;
  font-size: 13px; font-weight: 500; z-index: 200; transition: transform .25s ease;
  box-shadow: 0 8px 24px rgba(0,0,0,.2);
}
.toast.show { transform: translateX(-50%) translateY(0); }

/* ── Responsive ── */
@media (max-width: 768px) {
  :root { --sidebar-w: 0px; }
  .sidebar { transform: translateX(-260px); width: 260px; }
  .sidebar.open { transform: translateX(0); }
  .main { margin-left: 0; }
  .menu-toggle { display: block; margin-right: 12px; }
  .content { padding: 16px; }
  .metric-grid { grid-template-columns: 1fr 1fr; }
  .feature-grid, .grid-2 { grid-template-columns: 1fr; }
  .quick-links { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 480px) {
  .metric-grid, .quick-links { grid-template-columns: 1fr; }
}

/* ── Event Inspector ── */
.evt-toolbar {
  display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
  margin-bottom: 16px; padding: 12px 16px;
  background: var(--surface); border: 1px solid var(--border);
  border-radius: var(--radius);
}
.evt-toolbar select, .evt-toolbar input {
  font-family: var(--font); font-size: 12px; padding: 5px 8px;
  border: 1px solid var(--border); border-radius: 4px;
  background: var(--bg); color: var(--text);
}
.evt-toolbar select { min-width: 100px; }
.evt-toolbar input[type="text"] { min-width: 140px; }
.evt-toolbar input[type="number"] { width: 88px; }
.evt-toolbar .evt-spacer { flex: 1; min-width: 0; }
.evt-list { display: flex; flex-direction: column; gap: 6px; }
.evt-row {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: var(--radius); cursor: pointer; transition: all .15s;
}
.evt-row:hover { border-color: var(--primary); box-shadow: var(--shadow); }
.evt-row-header {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
  padding: 10px 14px; font-size: 12px;
}
.evt-method {
  font-family: var(--mono); font-weight: 700; font-size: 11px;
  padding: 2px 6px; border-radius: 3px;
  background: var(--info-bg); color: var(--info);
}
.evt-path { font-family: var(--mono); color: var(--text); font-size: 12px; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.evt-status { font-family: var(--mono); font-weight: 600; font-size: 11px; }
.evt-status.s2xx { color: var(--success); }
.evt-status.s3xx { color: var(--info); }
.evt-status.s4xx { color: var(--warning); }
.evt-status.s5xx { color: var(--error); }
.evt-dur { font-family: var(--mono); color: var(--text-secondary); font-size: 11px; }
.evt-ts { color: var(--text-muted); font-size: 11px; white-space: nowrap; }
.evt-type-badge {
  font-size: 10px; font-weight: 600; padding: 1px 5px;
  border-radius: 3px; text-transform: uppercase;
}
.evt-type-badge.request { background: var(--info-bg); color: var(--info); }
.evt-type-badge.response { background: var(--success-bg); color: var(--success); }
.evt-type-badge.error { background: var(--error-bg); color: var(--error); }
.evt-channel-badge {
  font-size: 10px; font-weight: 500; padding: 1px 5px;
  border-radius: 3px; background: #f3e8ff; color: #7c3aed;
}
.evt-detail {
  display: none; padding: 0 14px 14px;
  border-top: 1px solid var(--border-light);
}
.evt-row.open .evt-detail { display: block; padding-top: 12px; }
.evt-detail pre {
  font-family: var(--mono); font-size: 11px; line-height: 1.5;
  background: var(--bg); padding: 12px; border-radius: 6px;
  overflow-x: auto; max-height: 400px; overflow-y: auto;
  white-space: pre-wrap; word-break: break-all;
}
.evt-stats {
  display: flex; gap: 16px; align-items: center; font-size: 12px;
  color: var(--text-secondary); margin-bottom: 12px;
}
.evt-stats strong { color: var(--text); font-weight: 600; }
.evt-summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 16px; }
.evt-breakdown-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
.evt-breakdown-card { background: var(--bg); border: 1px solid var(--border-light); border-radius: 6px; padding: 12px; }
.evt-breakdown-tags { display: flex; flex-wrap: wrap; gap: 4px; }
.evt-table-note { font-size: 12px; color: var(--text-secondary); margin-bottom: 10px; }
`;
}
