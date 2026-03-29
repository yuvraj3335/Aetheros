import { normalizeOperatorUiScript } from '../script/utils.js';

export function getSimulatorPageScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Payload Simulator ── */
function simTargetOptions(cfg){
  let opts=[{value:'',label:'Routing summary only'}];
  let outputs=cfg.outputs||{};
  (outputs.http||[]).forEach(function(output){
    opts.push({value:'output|http|'+output.id,label:'HTTP output: '+output.id+(output.profile?' ('+output.profile+')':'')});
  });
  (outputs.otlp||[]).forEach(function(output){
    opts.push({value:'output|otlp|'+output.id,label:'OTLP output: '+output.id});
  });
  (outputs.sinks||[]).forEach(function(output){
    opts.push({value:'output|sink|'+output.id,label:'Sink output: '+output.id+(output.type?' ('+output.type+')':'')});
  });
  let templates=cfg.templates&&cfg.templates.outputs?cfg.templates.outputs:{};
  Object.keys((templates.http)||{}).forEach(function(name){
    opts.push({value:'template|http|'+name,label:'HTTP template: '+name});
  });
  Object.keys((templates.otlp)||{}).forEach(function(name){
    opts.push({value:'template|otlp|'+name,label:'OTLP template: '+name});
  });
  Object.keys((templates.sinks)||{}).forEach(function(name){
    let sinkTemplate=templates.sinks[name]||{};
    opts.push({value:'template|sink|'+name+(sinkTemplate.type?'|'+sinkTemplate.type:''),label:'Sink template: '+name+(sinkTemplate.type?' ('+sinkTemplate.type+')':'')});
  });
  return opts;
}

function simRefreshRecentEvents(rerender){
  return api('/events/recent?limit=40').then(function(res){
    simRecentEvents=(res&&res.events)||[];
    if(!simSelectedSeq&&simRecentEvents.length)simSelectedSeq=String(simRecentEvents[0].seq);
    if(rerender&&location.hash==='#simulator')navigate();
  });
}

function simBuildTargetPayload(){
  if(!simSelectedTarget)return undefined;
  let parts=simSelectedTarget.split('|');
  if(parts.length<3)return undefined;
  let target={kind:parts[0],transport:parts[1]};
  if(parts[0]==='output')target.id=parts[2];
  if(parts[0]==='template'){target.name=parts[2];if(parts[3])target.sinkType=parts[3];}
  return target;
}

function simParseJsonField(raw,label){
  if(!raw||!raw.trim())return undefined;
  try{return JSON.parse(raw);}catch(e){throw new Error(label+': '+e.message);}
}

function simBuildPayload(){
  let payload={target:simBuildTargetPayload()};
  if(simUseOverride&&simOverrideText.trim())payload.configOverride=simParseJsonField(simOverrideText,'Config override JSON');

  if(simSourceType==='recent'){
    if(!simSelectedSeq)throw new Error('Choose a recent inspector event to simulate');
    payload.source={type:'recent',seq:Number(simSelectedSeq)};
    return payload;
  }

  let sample={
    eventType:simSample.eventType,
    channel:simSample.channel,
    request:{
      method:simSample.method,
      path:simSample.path,
      body:simSample.requestBody||undefined,
      headers:simParseJsonField(simSample.requestHeaders,'Request headers JSON')||undefined,
    },
    response:{
      statusCode:simSample.statusCode?Number(simSample.statusCode):undefined,
      body:simSample.responseBody||undefined,
      headers:simParseJsonField(simSample.responseHeaders,'Response headers JSON')||undefined,
    },
    state:simParseJsonField(simSample.state,'State JSON')||undefined,
  };
  if(sample.eventType==='http.request')delete sample.response;
  payload.source={type:'sample',sample:sample};
  return payload;
}

function simRun(){
  let payload;
  try{payload=simBuildPayload();}
  catch(e){showToast(e.message);return;}
  simLoading=true;
  let runBtn=document.getElementById('sim-run');
  if(runBtn){runBtn.disabled=true;runBtn.textContent='Simulating...';}
  fetch('/events/simulate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)})
  .then(function(r){return r.json().then(function(body){return{ok:r.ok,body:body};});})
  .then(function(res){
    if(res.ok){simResult=res.body;showToast('Simulation complete');}
    else{simResult={error:res.body&&res.body.error?res.body.error:'Simulation failed'};showToast('Simulation failed');}
    if(location.hash==='#simulator')navigate();
  }).catch(function(err){
    simResult={error:err.message||'Simulation failed'};
    if(location.hash==='#simulator')navigate();
    showToast('Simulation failed: '+err.message);
  }).finally(function(){
    simLoading=false;
  });
}

function simSourceSummary(res){
  if(!res||!res.source)return'<span class="text-muted">No simulation has been run yet.</span>';
  let src=res.source;
  let bits=[tag(src.type,'info'),tag(src.eventType),tag(src.channel==='audit'?'audit':'default')];
  bits.push('<span class="mono">'+esc(src.method||'-')+'</span>');
  bits.push('<span class="mono">'+esc(src.path||'-')+'</span>');
  if(src.statusCode)bits.push(tag(String(src.statusCode)));
  if(src.seq)bits.push(tag('seq:'+src.seq,'info'));
  return bits.join(' ');
}

function simRoutingTable(res){
  if(!res||!res.routing||!res.routing.length)return card('Routing Summary',empty('No configured outputs exist on this channel.'));
  let body='<div class="table-wrap"><table class="tbl"><thead><tr><th>Kind</th><th>Transport</th><th>ID</th><th>Match</th><th>Profile/Type</th><th>Reuse</th><th>Routing</th></tr></thead><tbody>';
  res.routing.forEach(function(item){
    body+='<tr>';
    body+='<td>'+tag(item.kind,'info')+'</td>';
    body+='<td>'+tag(item.transport)+'</td>';
    body+='<td class="mono">'+esc(item.label||item.id)+'</td>';
    body+='<td>'+(item.matched?hBadge('healthy'):'<span class="badge badge-muted">not matched</span>')+'</td>';
    body+='<td>'+esc(item.profile||item.sinkType||'-')+'</td>';
    body+='<td>'+reuseTags({template:item.template,defaultsApplied:item.defaultsApplied})+'</td>';
    body+='<td>'+routeTags(item.routing)+'</td>';
    body+='</tr>';
  });
  body+='</tbody></table></div>';
  return card('Routing Summary',body);
}

function simResultCards(res){
  if(!res||res.error)return'';
  let policy=res.policy||{};
  let processors=(policy.processors&&policy.processors.length)?policy.processors.length:0;
  let target=res.targetPreview?res.targetPreview.label:'routing only';
  let dropped=res.droppedByProcessor;
  let o='<div class="metric-grid">';
  o+=mc('Schema Profile',esc(policy.schemaProfile||'-'),'selected channel preview');
  o+=mc('Processors',fmtN(processors),processors?'resolved processor chain':'no processors');
  o+=mc('Target',esc(target),res.targetPreview?res.targetPreview.transport:'configured outputs only');
  o+=mc('Result',dropped?esc('Dropped'):'Preview Ready',dropped?('processor '+dropped):'canonical + destination payload');
  o+='</div>';
  return o;
}

function simRender(){
  let cfg=curLoggingCfg();
  let targets=simTargetOptions(cfg);
  if(!targets.some(function(opt){return opt.value===simSelectedTarget;}))simSelectedTarget='';
  let o=ph('Payload Simulator','Replay a recent event or guided sample through PlugCore processing, shaping, routing, and destination payload generation without real delivery.');
  o+='<div class="grid-2">';
  let sourceBody='';
  sourceBody+='<div class="fg"><label>Source Type</label><select id="sim-source-type"><option value="recent"'+(simSourceType==='recent'?' selected':'')+'>Recent Inspector Event</option><option value="sample"'+(simSourceType==='sample'?' selected':'')+'>Guided Sample</option></select><div class="hint">Recent events reuse the post-capture replay snapshot stored in the inspector buffer. Samples let you model a request manually.</div></div>';
  if(simSourceType==='recent'){
    sourceBody+='<div class="fg"><label>Recent Event</label><select id="sim-recent-select">';
    if(simRecentEvents.length){simRecentEvents.forEach(function(evt){
      let label='#'+evt.seq+' '+evt.method+' '+evt.path+(evt.statusCode?' '+evt.statusCode:'')+' ['+evt.eventType+']';
      sourceBody+='<option value="'+evt.seq+'"'+(String(evt.seq)===String(simSelectedSeq)?' selected':'')+'>'+esc(label)+'</option>';
    });}
    else{sourceBody+='<option value="">No recent events available</option>';}
    sourceBody+='</select><div class="hint">Need fresh traffic? Generate a request through PlugCore, then refresh the list here.</div></div>';
    sourceBody+='<div class="action-bar"><button class="btn" id="sim-refresh-events">Refresh Recent Events</button></div>';
  } else{
    sourceBody+='<div class="fg-row">';
    sourceBody+='<div class="fg"><label>Event Type</label><select id="sim-sample-event-type"><option value="http.request"'+(simSample.eventType==='http.request'?' selected':'')+'>http.request</option><option value="http.response"'+(simSample.eventType==='http.response'?' selected':'')+'>http.response</option><option value="http.error"'+(simSample.eventType==='http.error'?' selected':'')+'>http.error</option></select></div>';
    sourceBody+='<div class="fg"><label>Channel</label><select id="sim-sample-channel"><option value="http"'+(simSample.channel==='http'?' selected':'')+'>default</option><option value="audit"'+(simSample.channel==='audit'?' selected':'')+'>audit</option></select></div>';
    sourceBody+='</div>';
    sourceBody+='<div class="fg-row">';
    sourceBody+='<div class="fg"><label>Method</label><input id="sim-sample-method" value="'+esc(simSample.method)+'"></div>';
    sourceBody+='<div class="fg"><label>HTTP Status</label><input id="sim-sample-status" type="number" value="'+esc(simSample.statusCode)+'"></div>';
    sourceBody+='</div>';
    sourceBody+='<div class="fg"><label>Path</label><input id="sim-sample-path" value="'+esc(simSample.path)+'"><div class="hint">The simulator derives a full URL from this path unless you supply one through the advanced JSON flow later.</div></div>';
    sourceBody+='<div class="fg"><label>Request Headers JSON</label><textarea id="sim-sample-request-headers">'+esc(simSample.requestHeaders)+'</textarea></div>';
    if(simSample.eventType!=='http.request')sourceBody+='<div class="fg"><label>Response Headers JSON</label><textarea id="sim-sample-response-headers">'+esc(simSample.responseHeaders)+'</textarea></div>';
    sourceBody+='<div class="fg"><label>State JSON</label><textarea id="sim-sample-state">'+esc(simSample.state)+'</textarea><div class="hint">Use _log.* or _audit.* keys to mimic enrichment fields and add other state values for state-enricher mappings.</div></div>';
    sourceBody+='<div class="fg"><label>Request Body</label><textarea id="sim-sample-request-body">'+esc(simSample.requestBody)+'</textarea></div>';
    if(simSample.eventType!=='http.request')sourceBody+='<div class="fg"><label>'+(simSample.eventType==='http.error'?'Error/Response Body':'Response Body')+'</label><textarea id="sim-sample-response-body">'+esc(simSample.responseBody)+'</textarea></div>';
  }
  o+=card('Source Input',sourceBody);

  let targetBody='';
  targetBody+='<div class="fg"><label>Target Output or Template</label><select id="sim-target-select">';
  targets.forEach(function(opt){targetBody+='<option value="'+esc(opt.value)+'"'+(opt.value===simSelectedTarget?' selected':'')+'>'+esc(opt.label)+'</option>';});
  targetBody+='</select><div class="hint">Choose a concrete output or reusable template for a destination-specific request preview, or leave it on routing summary only.</div></div>';
  let simState=S.plugin&&S.plugin.runtime&&S.plugin.runtime.simulator?S.plugin.runtime.simulator:null;
  if(simState&&simState.limits){
    targetBody+='<div class="secret-hint">Simulator limits: '+esc(simState.limits.maxTextBytes)+' max input bytes, '+esc(simState.limits.maxPreviewBytes)+' max preview bytes.</div>';
  }
  targetBody+='<div class="toggle-row"><label class="toggle"><input type="checkbox" id="sim-use-override"'+(simUseOverride?' checked':'')+'><span class="slider"></span></label><label class="toggle-label" for="sim-use-override">Use config override draft</label></div>';
  if(simUseOverride){
    targetBody+='<div class="fg"><label>Logging Config Override JSON</label><textarea id="sim-override-json" style="min-height:220px">'+esc(simOverrideText)+'</textarea><div class="hint">Optional partial logging config override. This is merged over the active logging config for simulation only.</div></div>';
    targetBody+='<div class="action-bar"><button class="btn" id="sim-load-current-config">Load Current Logging Config</button></div>';
  }
  targetBody+='<div class="action-bar"><button class="btn btn-primary" id="sim-run">Run Simulation</button><button class="btn" id="sim-reset">Reset</button></div>';
  targetBody+='<div style="margin-top:14px"><strong style="font-size:12px;color:var(--text-secondary)">Current Source</strong><div style="margin-top:6px">'+simSourceSummary(simResult)+'</div></div>';
  o+=card('Target & Policy',targetBody);
  o+='</div>';

  if(simLoading)o+='<div class="section">'+card('Simulation','<p class="text-muted">Running simulation...</p>')+'</div>';
  if(simResult&&simResult.error)o+='<div class="section">'+card('Simulation Error','<p class="text-error">'+esc(simResult.error)+'</p>')+'</div>';
  if(simResult&&!simResult.error){
    o+='<div class="section">'+simResultCards(simResult)+'</div>';
    o+='<div class="section">'+simRoutingTable(simResult)+'</div>';
    if(simResult.targetPreview){
      let preview=simResult.targetPreview;
      let body='<div class="kv-list">';
      body+=kv('Target',esc(preview.label||preview.id));
      body+=kv('Transport',tag(preview.transport));
      body+=kv('Matched Routing',preview.matched?'<span class="badge badge-success">yes</span>':'<span class="badge badge-warning">no</span>');
      body+=kv('Content Type',esc(preview.request.contentType||'-'));
      body+=kv('Compression',esc(preview.request.compression||'none'));
      body+='</div>';
      body+='<div style="margin-top:14px"><strong style="font-size:12px;color:var(--text-secondary)">Request Headers</strong>'+jsonBlock(preview.request.headers)+'</div>';
      body+='<div style="margin-top:14px"><strong style="font-size:12px;color:var(--text-secondary)">Request Body Preview</strong><pre class="json-block"><code>'+esc(preview.request.body)+'</code></pre>';
      if(preview.request.truncated)body+='<p class="text-warning" style="margin-top:8px;font-size:12px">The request body preview was truncated to stay within simulator limits.</p>';
      body+='</div>';
      o+='<div class="section">'+card('Destination Preview',body)+'</div>';
    }
    o+='<div class="grid-2">';
    o+=card('Base Event',jsonBlock(simResult.baseEvent||{}));
    o+=card('Canonical Event',simResult.canonicalEvent?jsonBlock(simResult.canonicalEvent):'<p class="text-warning">A processor dropped this event before final canonical shaping.</p>');
    o+='</div>';
    o+='<div class="section">'+card('Shaped Event',simResult.shapedEvent?jsonBlock(simResult.shapedEvent):'<p class="text-warning">No shaped payload was produced because the processor chain dropped the event.</p>')+'</div>';
  }
  return o;
}

function pgSimulator(){
  return simRender();
}
registerHtmlReactivePage('simulator',function(){return pgSimulator();},{
  select:function(state){return[state.plugin];},
  afterRender:function(){
    bindForms();
    if(!simRecentEvents.length){simRefreshRecentEvents(true);}
  }
});
`);
}
