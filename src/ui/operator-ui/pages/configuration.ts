import { normalizeOperatorUiScript } from '../script/utils.js';

export function getConfigurationPageScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Configuration ── */
function fmtAgo(ts){
  if(!ts)return'never';
  let sec=Math.floor((Date.now()-ts)/1000);
  if(sec<5)return'just now';if(sec<60)return sec+'s ago';
  let m=Math.floor(sec/60);if(m<60)return m+'m ago';
  let h=Math.floor(m/60);if(h<24)return h+'h ago';
  return Math.floor(h/24)+'d ago';
}
function configHistorySourceLabel(source){
  if(source==='operator-ui')return'Operator UI';
  if(source==='admin-api')return'Admin API';
  if(source==='rollback')return'Rollback';
  if(source==='bootstrap')return'Bootstrap';
  return source||'system';
}
function configHistoryDiffSummary(summary){
  if(!summary||!summary.total)return'<span class="text-muted">no config changes</span>';
  let parts=[];
  if(summary.changed)parts.push(tag(summary.changed+' changed',summary.changed?'warning':''));
  if(summary.added)parts.push(tag(summary.added+' added','success'));
  if(summary.removed)parts.push(tag(summary.removed+' removed','error'));
  return parts.join(' ');
}
function configHistoryValue(value){
  if(value===undefined)return'<span class="text-muted">not set</span>';
  if(value===null)return'<span class="mono">null</span>';
  if(value&&typeof value==='object')return'<span class="mono" style="font-size:11px">'+esc(JSON.stringify(value))+'</span>';
  return'<span class="mono">'+esc(String(value))+'</span>';
}
function resetConfigHistoryDiff(){
  configHistoryDiff=null;
  configHistoryLoading=false;
  configRollbackSummary='';
}
function renderConfigHistoryPanel(){
  let panel=document.getElementById('cfg-history-diff-panel');
  if(panel)panel.innerHTML=renderConfigHistoryDiffPanel();
  bindConfigHistoryPanel();
}
function bindConfigHistoryPanel(){
  let close=document.getElementById('cfg-history-diff-close');
  if(close)close.addEventListener('click',function(){
    resetConfigHistoryDiff();
    formActive=false;
    renderConfigHistoryPanel();
  });
  let rollbackSummary=document.getElementById('cfg-rollback-summary');
  if(rollbackSummary)rollbackSummary.addEventListener('input',function(){
    configRollbackSummary=rollbackSummary.value;
  });
  let rollbackBtn=document.getElementById('cfg-history-rollback');
  if(rollbackBtn)rollbackBtn.addEventListener('click',function(){
    let revisionId=rollbackBtn.getAttribute('data-revision-id');
    if(!revisionId)return;
    let summary=gVal('cfg-rollback-summary').trim();
    configRollbackSummary=summary;
    if(!confirm('Rollback to revision "'+revisionId+'"? PlugCore will create a new live revision so you can still inspect the current config later.'))return;
    rollbackBtn.disabled=true;
    rollbackBtn.textContent='Rolling Back...';
    rollbackOperatorConfig(revisionId,summary)
    .then(function(res){
      if(res.ok){
        showToast('Rolled back to revision '+revisionId);
        resetConfigHistoryDiff();
        configChangeSummary='';
        formActive=false;
        return loadAll().then(function(){navigate();});
      }
      rollbackBtn.disabled=false;
      rollbackBtn.textContent='Rollback to This Revision';
      showToast('Rollback error: '+((res.body&&res.body.error)||'failed'));
    })
    .catch(function(err){
      rollbackBtn.disabled=false;
      rollbackBtn.textContent='Rollback to This Revision';
      showToast('Rollback error: '+err.message);
    });
  });
}
function openConfigHistoryDiff(fromId,toId,mode,revisionId){
  formActive=true;
  configHistoryLoading=true;
  configHistoryDiff=null;
  configRollbackSummary='';
  renderConfigHistoryPanel();
  jsonRequest('/plugins/logging/config/history/diff?from='+encodeURIComponent(fromId)+'&to='+encodeURIComponent(toId))
  .then(function(res){
    configHistoryLoading=false;
    if(res.ok&&res.body){
      configHistoryDiff={
        mode:mode||'compare',
        targetRevisionId:revisionId||null,
        from:res.body.from,
        to:res.body.to,
        summary:res.body.summary,
        entries:res.body.entries||[],
        truncated:!!res.body.truncated,
        beforeConfig:res.body.beforeConfig,
        afterConfig:res.body.afterConfig,
      };
      renderConfigHistoryPanel();
      return;
    }
    formActive=false;
    resetConfigHistoryDiff();
    renderConfigHistoryPanel();
    showToast('Diff error: '+((res.body&&res.body.error)||'failed'));
  })
  .catch(function(err){
    formActive=false;
    resetConfigHistoryDiff();
    renderConfigHistoryPanel();
    showToast('Diff error: '+err.message);
  });
}
function openConfigHistoryRevision(revisionId){
  formActive=true;
  configHistoryLoading=true;
  configHistoryDiff=null;
  renderConfigHistoryPanel();
  jsonRequest('/plugins/logging/config/history/'+encodeURIComponent(revisionId))
  .then(function(res){
    configHistoryLoading=false;
    if(res.ok&&res.body&&res.body.revision){
      configHistoryDiff={
        mode:'view',
        revision:res.body.revision,
      };
      renderConfigHistoryPanel();
      return;
    }
    formActive=false;
    resetConfigHistoryDiff();
    renderConfigHistoryPanel();
    showToast('Revision error: '+((res.body&&res.body.error)||'failed'));
  })
  .catch(function(err){
    formActive=false;
    resetConfigHistoryDiff();
    renderConfigHistoryPanel();
    showToast('Revision error: '+err.message);
  });
}
function renderConfigHistoryDiffPanel(){
  if(configHistoryLoading){
    return card('Revision Diff','<p class="text-muted">Loading revision diff...</p>');
  }
  if(!configHistoryDiff)return'';
  let diff=configHistoryDiff;
  if(diff.mode==='view'&&diff.revision){
    let revision=diff.revision;
    let viewBody='<div class="kv-list">';
    viewBody+=kv('Revision','<span class="mono">'+esc(revision.id||'-')+'</span>');
    viewBody+=kv('When',esc(fmtTime(revision.createdAt)));
    viewBody+=kv('Source','<span class="mono">'+esc(configHistorySourceLabel(revision.source))+'</span>');
    viewBody+=kv('Summary',esc(revision.changeSummary||'Updated configuration'));
    if(revision.rollbackTargetId)viewBody+=kv('Rollback Target','<span class="mono">'+esc(revision.rollbackTargetId)+'</span>');
    viewBody+='</div>';
    viewBody+='<div style="margin-top:16px"><h4 style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--text-muted);margin-bottom:10px">Sanitized Config Snapshot</h4>'+jsonBlock(revision.config||{})+'</div>';
    return card('Revision Details',viewBody,'<button class="btn btn-sm" id="cfg-history-diff-close" style="margin-left:auto">Close</button>');
  }
  let body='<div class="kv-list">';
  body+=kv('From',esc((diff.from&&diff.from.changeSummary)||diff.from.id||'-')+' <span class="text-muted">('+esc(fmtTime(diff.from&&diff.from.createdAt))+')</span>');
  body+=kv('To',esc((diff.to&&diff.to.changeSummary)||diff.to.id||'-')+' <span class="text-muted">('+esc(fmtTime(diff.to&&diff.to.createdAt))+')</span>');
  body+=kv('Source','<span class="mono">'+esc(configHistorySourceLabel(diff.to&&diff.to.source))+'</span>');
  body+=kv('Changes',configHistoryDiffSummary(diff.summary));
  body+='</div>';
  if(diff.truncated)body+='<p style="font-size:12px;color:var(--warning);margin-top:10px">Diff is truncated to the first '+fmtN((diff.entries||[]).length)+' changed paths.</p>';
  if(diff.entries&&diff.entries.length){
    body+='<div class="table-wrap" style="margin-top:16px"><table class="tbl"><thead><tr><th>Path</th><th>Change</th><th>Before</th><th>After</th></tr></thead><tbody>';
    diff.entries.forEach(function(entry){
      let kindClass=entry.kind==='added'?'success':entry.kind==='removed'?'error':'warning';
      body+='<tr><td class="mono" style="font-size:11px">'+esc(entry.path||'(root)')+'</td><td>'+tag(entry.kind,kindClass)+'</td><td>'+configHistoryValue(entry.before)+'</td><td>'+configHistoryValue(entry.after)+'</td></tr>';
    });
    body+='</tbody></table></div>';
  }else{
    body+='<div style="margin-top:14px">'+empty('No sanitized config differences in this comparison.')+'</div>';
  }
  if(diff.mode==='rollback'&&diff.targetRevisionId){
    body+='<div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border-light)">';
    body+='<p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">Rollback reapplies the selected revision as a new live revision. The current revision stays in history, so you can inspect or restore it later.</p>';
    body+=fg('cfg-rollback-summary','Rollback Summary',fInput('cfg-rollback-summary','text',configRollbackSummary,'placeholder="Explain why you are rolling back (optional)"'),'Stored with the rollback revision for audit context');
    body+='<div class="form-actions"><button class="btn btn-warning" id="cfg-history-rollback" data-revision-id="'+esc(diff.targetRevisionId)+'">Rollback to This Revision</button></div>';
    body+='</div>';
  }
  return card('Revision Diff',body,'<button class="btn btn-sm" id="cfg-history-diff-close" style="margin-left:auto">Close</button>');
}
function renderConfigHistorySection(){
  let history=S.configHistory;
  let o='<div class="section"><h2>Config History</h2>';
  if(!history||!history.revisions)return o+empty('Could not load config revision history.')+'</div>';
  o+='<div class="card" style="margin-bottom:12px"><div class="card-body"><p style="font-size:13px;line-height:1.6;color:var(--text-secondary)">Every successful logging-config apply is captured as a redacted revision with timestamps, change summaries, and rollback targets. Older revisions can be diffed against the live config before you roll them back.</p></div></div>';
  if(!history.revisions.length){
    o+=empty('No config revisions captured yet.');
  }else{
    o+='<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>Revision</th><th>When</th><th>Source</th><th>Summary</th><th>Changes</th><th style="width:190px">Actions</th></tr></thead><tbody>';
    history.revisions.forEach(function(revision){
      let canDiff=revision.isCurrent?!!revision.baseRevisionId:true;
      o+='<tr><td><div class="mono" style="font-weight:600">'+esc(revision.id)+'</div><div style="margin-top:4px">'+tag('#'+revision.sequence,'info')+(revision.isCurrent?' '+tag('current','success'):'')+'</div></td>';
      o+='<td><div>'+esc(fmtTime(revision.createdAt))+'</div><div class="text-muted" style="font-size:12px">'+esc(fmtAgo(revision.createdAt))+'</div></td>';
      o+='<td><div>'+tag(configHistorySourceLabel(revision.source),revision.source==='rollback'?'warning':'info')+'</div>'+(revision.actor?'<div class="text-muted" style="font-size:12px;margin-top:4px">'+esc(revision.actor)+'</div>':'')+'</td>';
      o+='<td><div style="font-weight:600">'+esc(revision.changeSummary||'Updated configuration')+'</div>'+(revision.rollbackTargetId?'<div class="text-muted" style="font-size:12px;margin-top:4px">targets '+esc(revision.rollbackTargetId)+'</div>':'')+'</td>';
      o+='<td>'+configHistoryDiffSummary(revision.diffSummary)+'</td>';
      o+='<td><div style="display:flex;gap:6px;flex-wrap:wrap">';
      if(canDiff){
        o+='<button class="btn btn-sm cfg-history-diff" data-from="'+esc(revision.isCurrent?revision.baseRevisionId:history.currentRevisionId||'current')+'" data-to="'+esc(revision.id)+'" data-mode="'+esc(revision.isCurrent?'compare':'rollback')+'" data-revision-id="'+esc(revision.id)+'">'+esc(revision.isCurrent?'Diff vs Previous':'Preview Rollback')+'</button>';
      }
      if(!revision.isCurrent){
        o+='<button class="btn btn-sm cfg-history-view" data-revision-id="'+esc(revision.id)+'">View Config</button>';
      }
      o+='</div></td></tr>';
    });
    o+='</tbody></table></div></div>';
  }
  o+='<div id="cfg-history-diff-panel">'+renderConfigHistoryDiffPanel()+'</div>';
  o+='</div>';
  return o;
}
function pgConf(){
  let cfg=S.config, rules=S.rules, p=S.plugin;
  let o=ph('Configuration','Current bootstrap configuration and active logging rules.');
  if(cfg){
    o+='<div class="section"><h2>System</h2><div class="grid-2">';
    o+=card('Server','<div class="kv-list">'+kv('Port',cfg.server?cfg.server.port:'-')+kv('Host',cfg.server?esc(cfg.server.host):'-')+kv('Trust Proxy',cfg.server?String(cfg.server.trustProxy):'-')+'</div>');
    o+=card('Proxy','<div class="kv-list">'+kv('Target','<span class="mono">'+esc(cfg.proxy?cfg.proxy.target:'-')+'</span>')+kv('Timeout',cfg.proxy?cfg.proxy.timeout+'ms':'-')+kv('Change Origin',cfg.proxy?String(cfg.proxy.changeOrigin):'-')+'</div>');
    o+='</div></div>';
  }
  if(p&&p.config){
    o+='<div class="section"><h2>Logging Plugin Configuration</h2>';
    o+=card(null,jsonBlock(p.config));
    o+='</div>';
  }
  o+='<div class="section"><h2>Delivery Readiness</h2>';
  o+=renderPreflightSection('live','live-preflight-run','Live Config Preflight','Run readiness checks against the active logging config before making more delivery changes. This verifies reusable config, credential posture, spillover paths, and bounded remote connectivity probes.');
  o+='</div>';
  o+=renderConfigHistorySection();
  if(rules){
    o+='<div class="section"><h2>Active Rules ('+rules.length+')</h2>';
    if(!rules.length){o+=empty('No logging rules configured. Add a rule to customize logging for specific routes or traffic patterns.');}
    else{
      o+='<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Match</th><th>Delivery</th><th>Status</th><th>Matches</th><th>Last Match</th><th style="width:180px">Actions</th></tr></thead><tbody>';
      rules.forEach(function(r){
        let st=r.stats||{totalMatches:0,lastMatchAt:null};
        o+='<tr><td class="mono" style="font-weight:600">'+esc(r.id)+'</td>';
        o+='<td class="mono" style="font-size:11px">'+esc(JSON.stringify(r.match))+'</td>';
        o+='<td style="min-width:220px">'+ruleDeliverySummaryTags(r.deliverySummary)+'</td>';
        o+='<td>'+(r.enabled===false?'<span class="badge badge-muted">disabled</span>':'<span class="badge badge-success">active</span>')+'</td>';
        o+='<td style="text-align:center;font-weight:600">'+(st.totalMatches>0?'<span class="badge badge-info">'+st.totalMatches+'</span>':'<span style="color:var(--text-secondary)">0</span>')+'</td>';
        o+='<td style="font-size:12px;color:var(--text-secondary)">'+fmtAgo(st.lastMatchAt)+'</td>';
        o+='<td><div style="display:flex;gap:6px;flex-wrap:wrap">';
        o+='<button class="btn btn-sm rule-toggle" data-id="'+esc(r.id)+'" data-enabled="'+(r.enabled===false?'false':'true')+'">'+(r.enabled===false?'Enable':'Disable')+'</button>';
        o+='<button class="btn btn-sm rule-edit" data-id="'+esc(r.id)+'">Edit</button>';
        o+='<button class="btn btn-sm rule-test" data-id="'+esc(r.id)+'">Test</button>';
        o+='<button class="btn btn-sm btn-danger rule-delete" data-id="'+esc(r.id)+'">Delete</button>';
        o+='</div></td></tr>';
      });
      o+='</tbody></table></div></div>';
    }
    o+='<div id="rule-test-panel"></div>';
    o+='</div>';
  }
  return o;
}
registerHtmlReactivePage('config',function(){return pgConf();},{
  afterRender:bindForms
});
`);
}
