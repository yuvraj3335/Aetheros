import { normalizeOperatorUiScript } from '../script/utils.js';

export function getSpilloverPageScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Spillover Ops Center ── */
function spillBadge(status){
  let c=status==='idle'?'success':status==='recovering'?'info':status==='backlogged'?'warning':status==='saturated'?'error':status==='disabled'?'muted':'muted';
  return '<span class="badge badge-'+c+'">'+esc(status||'unknown')+'</span>';
}
function spillAge(ms){
  if(ms===null||ms===undefined)return'-';
  return fmtUp(ms);
}
function spillGuidance(items){
  if(!items||!items.length)return '';
  let o='<ul style="margin:10px 0 0 18px;color:var(--text-secondary);font-size:12px;line-height:1.5">';
  items.forEach(function(item){o+='<li>'+esc(item)+'</li>';});
  return o+'</ul>';
}
function spillSort(a,b){
  let ar=a&&a.spillover&&a.spillover.replaying?1:0;
  let br=b&&b.spillover&&b.spillover.replaying?1:0;
  if(ar!==br)return br-ar;
  let ai=a&&a.spillover&&a.spillover.storedItems?a.spillover.storedItems:0;
  let bi=b&&b.spillover&&b.spillover.storedItems?b.spillover.storedItems:0;
  if(ai!==bi)return bi-ai;
  let aa=a&&a.spillover&&a.spillover.oldestStoredAgeMs?a.spillover.oldestStoredAgeMs:0;
  let ba=b&&b.spillover&&b.spillover.oldestStoredAgeMs?b.spillover.oldestStoredAgeMs:0;
  if(aa!==ba)return ba-aa;
  return String(a&&a.label||'').localeCompare(String(b&&b.label||''));
}
function spillActions(dest){
  let sinkArg=dest.sinkId||null;
  let o='<div class="action-bar">';
  if(dest.paused)o+=actBtn('resume','resume',dest.channel,dest.transport,dest.id,sinkArg,'success');
  else o+=actBtn('pause','pause',dest.channel,dest.transport,dest.id,sinkArg,'warning');
  o+=actBtn('test','test',dest.channel,dest.transport,dest.id,sinkArg);
  if(dest.actions&&dest.actions.canReplay)o+=actBtn('replay','replay',dest.channel,dest.transport,dest.id,sinkArg,'primary');
  if(dest.actions&&dest.actions.canPurge)o+=actBtn('purge','purge',dest.channel,dest.transport,dest.id,sinkArg,'error');
  o+='</div>';
  return o;
}
function spillDestinationCard(dest){
  let hdr=esc(dest.label)+' <span style="margin-left:8px">'+spillBadge(dest.status)+'</span>';
  hdr+=' <span style="margin-left:8px">'+hBadge(dest.health)+'</span>';
  hdr+=' <span style="margin-left:8px">'+pBadge(dest.pressure)+'</span>';
  let body='<div class="grid-2"><div><div class="kv-list">';
  body+=kv('Transport',esc(dest.transport)+(dest.sinkType?' / '+esc(dest.sinkType):''));
  if(dest.sinkId)body+=kv('Sink Id',esc(dest.sinkId));
  body+=kv('Spooled',fmtN(dest.spillover.storedItems)+' / '+fmtB(dest.spillover.storedBytes));
  body+=kv('Oldest Spill',spillAge(dest.spillover.oldestStoredAgeMs));
  body+=kv('Newest Spill',fmtTime(dest.spillover.newestStoredAt));
  body+=kv('Queue Backlog',fmtN(dest.queueSize)+' / '+fmtB(dest.queuedBytes));
  body+=kv('Oldest Queue Age',spillAge(dest.oldestQueuedAgeMs));
  body+='</div></div><div><div class="kv-list">';
  body+=kv('Path','<span class="mono" style="font-size:11px">'+esc(dest.spillover.path||'-')+'</span>');
  body+=kv('Retention Cap',fmtN(dest.retention.maxItems)+' items / '+fmtB(dest.retention.maxBytes));
  body+=kv('Remaining',fmtN(dest.retention.remainingItems)+' items / '+fmtB(dest.retention.remainingBytes));
  body+=kv('Purge On Startup',dest.retention.purgeOnStartup?'Yes':'No');
  body+=kv('Recovered',fmtN(dest.spillover.recoveredItems)+' / '+fmtB(dest.spillover.recoveredBytes));
  body+=kv('Rejected',fmtN(dest.spillover.rejectedEvents));
  body+='</div></div></div>';
  body+='<div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border-light)"><div class="kv-list">';
  body+=kv('Replaying',dest.spillover.replaying?'Yes':'No');
  body+=kv('Replay Count',fmtN(dest.spillover.replayedEvents));
  body+=kv('Purge Count',fmtN(dest.spillover.purgedEvents));
  body+=kv('Last Spill',fmtTime(dest.spillover.lastSpillAt));
  body+=kv('Last Recovered',fmtTime(dest.spillover.lastRecoveredAt));
  body+=kv('Last Replay',fmtTime(dest.spillover.lastReplayAt));
  body+=kv('Last Purge',fmtTime(dest.spillover.lastPurgeAt));
  if(dest.spillover.lastError)body+=kv('Last Error','<span class="text-error" style="font-size:11px">'+esc(dest.spillover.lastError)+'</span>');
  body+='</div></div>';
  if(dest.guidance&&dest.guidance.length){
    body+='<div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border-light)"><strong style="font-size:12px;color:var(--text-secondary)">Incident Guidance</strong>'+spillGuidance(dest.guidance)+'</div>';
  }
  body+=spillActions(dest);
  return card(hdr,body);
}
function spillTransportSection(channelName,transportName,transport){
  if(!transport||!transport.destinations||!transport.destinations.length)return '';
  let o='<div style="margin-top:18px">';
  o+=card(
    esc(transportName.toUpperCase())+' Spillover',
    '<div class="metric-grid">'
      +mc('Destinations',fmtN(transport.destinationCount),'spillover enabled: '+fmtN(transport.spilloverEnabledDestinations))
      +mc('Backlogged',fmtN(transport.backloggedDestinations),'replaying: '+fmtN(transport.replayingDestinations))
      +mc('Spooled',fmtN(transport.totalSpooledItems),fmtB(transport.totalSpooledBytes))
      +mc('Oldest Backlog',spillAge(transport.oldestBacklogAgeMs),'max utilization: '+fmtPct(transport.maxUtilizationPct))
    +'</div>'
  );
  transport.destinations.slice().sort(spillSort).forEach(function(dest){o+=spillDestinationCard(dest);});
  o+='</div>';
  return o;
}
function pgSpill(){
  let p=S.plugin, rt=p&&p.runtime?p.runtime:null, ops=rt&&rt.spilloverOperations?rt.spilloverOperations:null;
  let o=ph('Spillover Ops Center','Inspect disk backlog, retention posture, replay progress, and recovery guidance for every destination.');
  if(!ops)return o+empty('No spillover operations data available.');
  o+='<div class="metric-grid">';
  o+=mc('Status',spillBadge(ops.summary.status),'spillover-enabled destinations: '+fmtN(ops.summary.spilloverEnabledDestinations));
  o+=mc('Backlogged',fmtN(ops.summary.backloggedDestinations),'replaying: '+fmtN(ops.summary.replayingDestinations));
  o+=mc('Spooled Events',fmtN(ops.summary.totalSpooledItems),fmtB(ops.summary.totalSpooledBytes));
  o+=mc('Oldest Backlog',spillAge(ops.summary.oldestBacklogAgeMs),'max utilization: '+fmtPct(ops.summary.maxUtilizationPct));
  o+='</div>';
  o+=card(
    'Recovery Guidance',
    '<p style="color:var(--text-secondary);font-size:13px;margin-bottom:10px">Targeted replay is the preferred recovery path once the downstream destination is healthy again. Purge is intentionally guarded because it permanently deletes queued spill files.</p>'
    +spillGuidance(ops.summary.guidance)
  );
  ['default','audit'].forEach(function(channelName){
    let ch=ops.channels?ops.channels[channelName]:null;
    if(!ch)return;
    o+='<div class="section"><h2>'+esc(channelName.charAt(0).toUpperCase()+channelName.slice(1))+' Channel Spillover</h2>';
    o+=card(
      'Channel Summary',
      '<div class="metric-grid">'
        +mc('Status',spillBadge(ch.status),'queue full: '+esc(ch.queueFullBehavior))
        +mc('Backlogged',fmtN(ch.backloggedDestinations),'spillover enabled: '+fmtN(ch.spilloverEnabledDestinations))
        +mc('Spooled',fmtN(ch.totalSpooledItems),fmtB(ch.totalSpooledBytes))
        +mc('Oldest Backlog',spillAge(ch.oldestBacklogAgeMs),'overflow mode: '+esc(ch.overflow))
      +'</div>'
      +spillGuidance(ch.guidance)
    );
    if(!ch.totalDestinations){
      o+=empty('No remote destinations are configured in this channel.');
      o+='</div>';
      return;
    }
    o+=spillTransportSection(channelName,'http',ch.transports.http);
    o+=spillTransportSection(channelName,'otlp',ch.transports.otlp);
    o+=spillTransportSection(channelName,'sinks',ch.transports.sinks);
    o+='</div>';
  });
  return o;
}
registerHtmlReactivePage('spillover',function(){return pgSpill();},{
  select:function(state){return[state.plugin];},
  afterRender:bindForms
});
`);
}
