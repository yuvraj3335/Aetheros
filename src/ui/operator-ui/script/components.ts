import { normalizeOperatorUiScript } from './utils.js';

export function getOperatorUiComponentScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── helpers ── */
function esc(s){if(s===null||s===undefined)return'';return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function fmtUp(ms){if(!ms)return'N/A';let s=Math.floor(ms/1000),m=Math.floor(s/60);s%=60;let h=Math.floor(m/60);m%=60;let d=Math.floor(h/24);h%=24;if(d>0)return d+'d '+h+'h '+m+'m';if(h>0)return h+'h '+m+'m '+s+'s';if(m>0)return m+'m '+s+'s';return s+'s';}
function fmtN(n){if(n===null||n===undefined)return'-';return Number(n).toLocaleString();}
function fmtB(b){if(!b)return'0 B';if(b<1024)return b+' B';if(b<1048576)return(b/1024).toFixed(1)+' KB';if(b<1073741824)return(b/1048576).toFixed(1)+' MB';return(b/1073741824).toFixed(2)+' GB';}
function fmtPct(n){if(n===null||n===undefined)return'-';return Number(n).toFixed(1)+'%';}
function fmtTime(t){if(!t)return'-';try{return new Date(t).toLocaleString();}catch(e){return String(t);}}
function fmtMs(n){if(n===null||n===undefined)return'-';return Number(n).toFixed(1)+'ms';}

function hBadge(h){if(!h)return'<span class="badge badge-muted">unknown</span>';let c=h==='healthy'?'success':h==='retrying'?'warning':h==='degraded'?'error':h==='paused'?'info':'muted';return'<span class="badge badge-'+c+'">'+esc(h)+'</span>';}
function pBadge(p){if(!p)return'';let c=p==='idle'?'muted':p==='nominal'?'success':p==='elevated'?'warning':'error';return'<span class="badge badge-'+c+'">'+esc(p)+'</span>';}
function tag(t,c){return'<span class="tag'+(c?' tag-'+c:'')+'">'+esc(t)+'</span>';}
function routeTags(r){if(!r)return tag('all traffic');let p=[];if(r.channels&&r.channels.length)r.channels.forEach(function(v){p.push(tag(v,'info'));});if(r.events&&r.events.length)r.events.forEach(function(v){p.push(tag(v));});if(r.levels&&r.levels.length)r.levels.forEach(function(v){p.push(tag(v));});if(r.outcomes&&r.outcomes.length)r.outcomes.forEach(function(v){p.push(tag(v));});return p.join(' ')||tag('all traffic');}
function reuseTags(item){
  if(!item)return'<span class="text-muted">direct</span>';
  let parts=[];
  if(item.template)parts.push(tag('template:'+item.template,'info'));
  if(item.defaultsApplied)parts.push(tag('defaults','info'));
  return parts.length?parts.join(' '):'<span class="text-muted">direct</span>';
}
function deliveryTemplateTag(delivery){
  return delivery&&delivery.template?tag(delivery.template,'info'):'<span class="text-muted">direct</span>';
}

function ph(title,sub){return'<div class="page-header"><h1>'+esc(title)+'</h1>'+(sub?'<p class="page-subtitle">'+esc(sub)+'</p>':'')+'</div>';}
function card(t,body,extra){return'<div class="card">'+(t?'<div class="card-header"><h3>'+t+'</h3>'+(extra||'')+'</div>':'')+'<div class="card-body">'+body+'</div></div>';}
function mc(label,value,detail,cls){return'<div class="metric-card"><div class="metric-label">'+esc(label)+'</div><div class="metric-value'+(cls?' text-'+cls:'')+'">'+value+'</div>'+(detail?'<div class="metric-detail">'+detail+'</div>':'')+'</div>';}
function empty(m){return'<div class="empty-state"><p>'+esc(m)+'</p></div>';}
function jsonBlock(o){return'<pre class="json-block"><code>'+esc(JSON.stringify(o,null,2))+'</code></pre>';}
function kv(k,v){return'<div class="kv"><span class="kv-key">'+esc(k)+'</span><span class="kv-val">'+v+'</span></div>';}

function actBtn(label,action,ch,tp,dest,sink,cls){
  return'<button class="btn btn-sm'+(cls?' btn-'+cls:'')+'" data-action="'+esc(action)+'"'
    +(ch?' data-channel="'+esc(ch)+'"':'')
    +(tp?' data-transport="'+esc(tp)+'"':'')
    +(dest?' data-destination="'+esc(dest)+'"':'')
    +(sink?' data-sink-id="'+esc(sink)+'"':'')
    +'>'+esc(label)+'</button>';
}
`);
}
