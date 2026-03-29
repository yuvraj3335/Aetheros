import { normalizeOperatorUiScript } from './utils.js';

export function getOperatorUiInitScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Init ── */
document.addEventListener('DOMContentLoaded', function(){
  let toggle=document.getElementById('menu-toggle');
  let sb=document.getElementById('sidebar');
  if(toggle&&sb)toggle.addEventListener('click',function(){sb.classList.toggle('open');});
  loadAll().then(function(){navigate();startRealtimeUpdates();});
  window.addEventListener('hashchange',navigate);
});`);
}
