import { normalizeOperatorUiScript } from '../script/utils.js';

export function getProcessingPageScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Processing ── */
let showEpForm=null, showPtForm=null, showRpForm=null, showMpForm=null;
function procProfileUsage(cfg,name){
  let used=[];
  if(cfg.enrichment&&cfg.enrichment.profiles&&cfg.enrichment.profiles.indexOf(name)>=0)used.push('default');
  if(cfg.audit&&cfg.audit.enrichment&&cfg.audit.enrichment.profiles&&cfg.audit.enrichment.profiles.indexOf(name)>=0)used.push('audit');
  return used;
}
function procTemplateUsage(cfg,name){
  let used=[];
  let tpl=cfg.templates||{};
  if(tpl.enrichmentProfiles){
    Object.keys(tpl.enrichmentProfiles).forEach(function(epName){
      let ep=tpl.enrichmentProfiles[epName];
      if(ep.processors){ep.processors.forEach(function(e){if(e.template===name&&used.indexOf('profile:'+epName)<0)used.push('profile:'+epName);});}
    });
  }
  if(cfg.processors){cfg.processors.forEach(function(e){if(e.template===name&&used.indexOf('default channel')<0)used.push('default channel');});}
  if(cfg.audit&&cfg.audit.processors){cfg.audit.processors.forEach(function(e){if(e.template===name&&used.indexOf('audit channel')<0)used.push('audit channel');});}
  return used;
}
function privacyWorkingCfg(){return privacyDraftConfig?JSON.parse(JSON.stringify(privacyDraftConfig)):curLoggingCfg();}
function redactionProfileUsage(cfg,name){
  let used=[];
  if(cfg.redaction&&cfg.redaction.template===name)used.push('default');
  if(cfg.audit&&cfg.audit.redaction&&cfg.audit.redaction.template===name)used.push('audit');
  return used;
}
function maskingProfileUsage(cfg,name){
  let used=[];
  if(cfg.redaction&&cfg.redaction.masking&&cfg.redaction.masking.template===name)used.push('default');
  if(cfg.audit&&cfg.audit.redaction&&cfg.audit.redaction.masking&&cfg.audit.redaction.masking.template===name)used.push('audit');
  return used;
}
function redactionProfileOptions(blankLabel){
  let cfg=privacyWorkingCfg();
  let names=cfg.templates&&cfg.templates.redactionProfiles?Object.keys(cfg.templates.redactionProfiles).sort():[];
  return [{v:'',l:blankLabel||'No reusable redaction profile'}].concat(names.map(function(name){return{v:name,l:name};}));
}
function maskingProfileOptions(blankLabel){
  let cfg=privacyWorkingCfg();
  let names=cfg.templates&&cfg.templates.maskingProfiles?Object.keys(cfg.templates.maskingProfiles).sort():[];
  return [{v:'',l:blankLabel||'No reusable masking profile'}].concat(names.map(function(name){return{v:name,l:name};}));
}
function maskingPatternLabels(entries){
  return (entries||[]).map(function(entry){return typeof entry==='string'?entry:(entry.name+' ('+entry.mode+')');});
}
function cleanupPrivacyAssignments(cfg){
  [cfg,cfg.audit].forEach(function(scope){
    if(!scope||!scope.redaction)return;
    if(scope.redaction.masking&&!Object.keys(scope.redaction.masking).length)delete scope.redaction.masking;
    if(!Object.keys(scope.redaction).length)delete scope.redaction;
  });
}
function privacyBuildSamplePayload(){
  return {
    eventType:privacyPreviewSample.eventType,
    channel:privacyPreviewSample.channel,
    request:{
      method:privacyPreviewSample.method,
      path:privacyPreviewSample.path,
      body:privacyPreviewSample.requestBody||undefined,
      headers:simParseJsonField(privacyPreviewSample.requestHeaders,'Privacy preview request headers JSON')||undefined,
    },
    response:privacyPreviewSample.eventType==='http.request'?undefined:{
      statusCode:privacyPreviewSample.statusCode?Number(privacyPreviewSample.statusCode):undefined,
      body:privacyPreviewSample.responseBody||undefined,
      headers:simParseJsonField(privacyPreviewSample.responseHeaders,'Privacy preview response headers JSON')||undefined,
    },
    state:simParseJsonField(privacyPreviewSample.state,'Privacy preview state JSON')||undefined,
  };
}
function privacyBuildPayload(){
  let payload={configOverride:privacyWorkingCfg()};
  if(privacyPreviewSourceType==='recent'){
    if(!privacyPreviewSelectedSeq)throw new Error('Choose a recent inspector event for privacy preview');
    payload.source={type:'recent',seq:Number(privacyPreviewSelectedSeq)};
    return payload;
  }
  payload.source={type:'sample',sample:privacyBuildSamplePayload()};
  return payload;
}
function privacyRunPreview(){
  let payload;
  try{payload=privacyBuildPayload();}
  catch(e){showToast(e.message);return;}
  privacyPreviewLoading=true;
  let btn=document.getElementById('privacy-preview-run');
  if(btn){btn.disabled=true;btn.textContent='Previewing...';}
  jsonRequest('/events/privacy-preview','POST',payload)
  .then(function(res){
    if(res.ok){privacyPreviewResult=res.body;showToast('Privacy preview ready');}
    else{privacyPreviewResult={error:res.body&&res.body.error?res.body.error:'Privacy preview failed'};showToast('Privacy preview failed');}
    if(location.hash==='#processing')navigate();
  }).catch(function(err){
    privacyPreviewResult={error:err.message||'Privacy preview failed'};
    if(location.hash==='#processing')navigate();
    showToast('Privacy preview failed: '+err.message);
  }).finally(function(){privacyPreviewLoading=false;});
}
function privacyPreviewSourceSummary(result){
  if(!result||!result.source)return'<span class="text-muted">No privacy preview has been run yet.</span>';
  let src=result.source;
  let bits=[tag(src.type,'info'),tag(src.eventType),tag(src.channel==='audit'?'audit':'default')];
  bits.push('<span class="mono">'+esc(src.method||'-')+'</span>');
  bits.push('<span class="mono">'+esc(src.path||'-')+'</span>');
  if(src.statusCode)bits.push(tag(String(src.statusCode)));
  if(src.seq)bits.push(tag('seq:'+src.seq,'info'));
  return bits.join(' ');
}
function privacyPreviewChangesTable(result){
  if(!result||!result.changes||!result.changes.length)return card('Protected Fields',empty('No field changes were detected for this preview.'));
  let body='<div class="table-wrap"><table class="tbl"><thead><tr><th>Path</th><th>Action</th><th>Before</th><th>After</th></tr></thead><tbody>';
  result.changes.forEach(function(change){
    body+='<tr><td class="mono">'+esc(change.path)+'</td><td>'+tag(change.type,change.type==='redacted'?'warning':'info')+'</td><td><code class="mono" style="font-size:11px">'+esc(JSON.stringify(change.before))+'</code></td><td><code class="mono" style="font-size:11px">'+esc(JSON.stringify(change.after))+'</code></td></tr>';
  });
  body+='</tbody></table></div>';
  return card('Protected Fields',body);
}
function renderPrivacyPreviewSection(){
  if(!simRecentEvents.length&&privacyPreviewSourceType==='recent'){simRefreshRecentEvents(false);}
  if(!privacyPreviewSelectedSeq&&simRecentEvents.length)privacyPreviewSelectedSeq=String(simRecentEvents[0].seq);
  let draftActive=!!privacyDraftConfig;
  let body='';
  body+='<p style="font-size:13px;color:var(--text-secondary);margin-bottom:14px">Run a safe before/after privacy preview against a recent inspector event or a guided sample. Preview results never expose original sensitive values, and if a draft config preview is open, this section tests that draft instead of the live config.</p>';
  body+='<div class="fg-row">';
  body+=fg('privacy-source-type','Source Type',fSel('privacy-source-type',[{v:'recent',l:'Recent Inspector Event'},{v:'sample',l:'Guided Sample'}],privacyPreviewSourceType),'Choose the traffic shape to test');
  body+=fg('privacy-source-scope','Config Scope',fInput('privacy-source-scope','text',draftActive?'Draft config preview':'Live active config','readonly'),'Privacy preview uses the active config unless a draft preview is currently open');
  body+='</div>';
  if(privacyPreviewSourceType==='recent'){
    body+=fg('privacy-recent-select','Recent Event',function(){
      let options=simRecentEvents.length?simRecentEvents.map(function(evt){
        let label='#'+evt.seq+' '+evt.method+' '+evt.path+(evt.statusCode?' '+evt.statusCode:'')+' ['+evt.eventType+']';
        return{v:String(evt.seq),l:label};
      }):[{v:'',l:'No recent events available'}];
      return fSel('privacy-recent-select',options,privacyPreviewSelectedSeq);
    }(),'Recent events come from the post-capture inspector buffer, so they are already safe to reuse for preview');
    body+='<div class="action-bar"><button class="btn" id="privacy-refresh-events">Refresh Recent Events</button></div>';
  }else{
    body+='<div class="fg-row">';
    body+=fg('privacy-sample-event-type','Event Type',fSel('privacy-sample-event-type',[{v:'http.request',l:'http.request'},{v:'http.response',l:'http.response'},{v:'http.error',l:'http.error'}],privacyPreviewSample.eventType));
    body+=fg('privacy-sample-channel','Channel',fSel('privacy-sample-channel',[{v:'http',l:'default'},{v:'audit',l:'audit'}],privacyPreviewSample.channel));
    body+='</div>';
    body+='<div class="fg-row">';
    body+=fg('privacy-sample-method','Method',fInput('privacy-sample-method','text',privacyPreviewSample.method));
    body+=fg('privacy-sample-status','HTTP Status',fInput('privacy-sample-status','number',privacyPreviewSample.statusCode));
    body+='</div>';
    body+=fg('privacy-sample-path','Path',fInput('privacy-sample-path','text',privacyPreviewSample.path,'placeholder="/checkout"'),'Used only for preview context');
    body+=fg('privacy-sample-request-headers','Request Headers JSON',fArea('privacy-sample-request-headers',privacyPreviewSample.requestHeaders,4),'Optional JSON object of request headers');
    body+=fg('privacy-sample-request-body','Request Body',fArea('privacy-sample-request-body',privacyPreviewSample.requestBody,5),'Use realistic sensitive fields like email, password, or card data');
    if(privacyPreviewSample.eventType!=='http.request'){
      body+=fg('privacy-sample-response-headers','Response Headers JSON',fArea('privacy-sample-response-headers',privacyPreviewSample.responseHeaders,3),'Optional JSON object of response headers');
      body+=fg('privacy-sample-response-body','Response Body',fArea('privacy-sample-response-body',privacyPreviewSample.responseBody,4),'Optional response body text');
    }
    body+=fg('privacy-sample-state','State JSON',fArea('privacy-sample-state',privacyPreviewSample.state,4),'Optional _log.* / _audit.* fields to test enrichment masking');
  }
  body+='<div class="action-bar"><button class="btn btn-primary" id="privacy-preview-run">Run Privacy Preview</button></div>';
  body+='<div style="margin-top:12px"><strong style="font-size:12px;color:var(--text-secondary)">Current Source</strong><div style="margin-top:6px">'+privacyPreviewSourceSummary(privacyPreviewResult)+'</div></div>';
  let o='<div class="section"><h2>Privacy Preview</h2>'+card('Preview Input',body)+'</div>';
  if(privacyPreviewLoading)o+='<div class="section">'+card('Privacy Preview','<p class="text-muted">Running privacy preview...</p>')+'</div>';
  if(privacyPreviewResult&&privacyPreviewResult.error)o+='<div class="section">'+card('Privacy Preview Error','<p class="text-error">'+esc(privacyPreviewResult.error)+'</p>')+'</div>';
  if(privacyPreviewResult&&!privacyPreviewResult.error){
    let privacy=privacyPreviewResult.privacy||{};
    let redaction=privacy.redaction||{};
    let masking=privacy.masking||{};
    let metrics='<div class="metric-grid">';
    metrics+=mc('Redaction Profile',esc(redaction.template||redaction.profile||'-'),redaction.template?'reusable profile':'built-in only');
    metrics+=mc('Masking Profile',esc(masking.template||'-'),masking.enabled?'masking active':'masking disabled');
    metrics+=mc('Masked Fields',fmtN((masking.maskFields||[]).length),masking.maskFields&&masking.maskFields.length?'field-specific masking active':'pattern-only or disabled');
    metrics+=mc('Changed Paths',fmtN((privacyPreviewResult.changes||[]).length),'safe before/after differences');
    metrics+='</div>';
    o+='<div class="section">'+metrics+'</div>';
    o+='<div class="section"><div class="grid-2">';
    o+=card('Before (Safe Baseline)','<pre class="json-block"><code>'+esc(JSON.stringify(privacyPreviewResult.before||{},null,2))+'</code></pre>');
    o+=card('After (Protected Event)','<pre class="json-block"><code>'+esc(JSON.stringify(privacyPreviewResult.after||{},null,2))+'</code></pre>');
    o+='</div></div>';
    o+='<div class="section">'+privacyPreviewChangesTable(privacyPreviewResult)+'</div>';
  }
  return o;
}
function procTypeOptions(){
  let opts=[{v:'',l:'Choose type...'},{v:'template',l:'Template Reference'},
    {v:'header-enricher',l:'header-enricher'},{v:'query-enricher',l:'query-enricher'},
    {v:'request-enricher',l:'request-enricher'},{v:'state-enricher',l:'state-enricher'},
    {v:'field-map',l:'field-map'},{v:'datadog-log-correlation',l:'datadog-log-correlation'}];
  runtimeArray(['processorRegistry','custom']).forEach(function(t){opts.push({v:t,l:t+' (custom)'});});
  return opts;
}
function procTemplateSelectOpts(){
  let cfg=curLoggingCfg();let names=cfg.templates&&cfg.templates.processors?Object.keys(cfg.templates.processors):[];
  return [{v:'',l:'Choose template...'}].concat(names.map(function(n){return{v:n,l:n};}));
}
function renderQuickAddProc(prefix){
  let o='<div class="card" style="margin-top:12px;background:var(--bg);border:1px dashed var(--border)">';
  o+='<div class="card-header"><h4 style="font-size:13px;font-weight:600">Quick-Add Processor</h4></div>';
  o+='<div class="card-body" style="padding:14px">';
  o+='<p style="font-size:12px;color:var(--text-muted);margin-bottom:10px">Select a type and fill in the fields. Click "Add to Chain" to append the entry to the Processors JSON above.</p>';
  o+=fg(prefix+'-qa-type','Processor Type',fSel(prefix+'-qa-type',procTypeOptions(),''),'Built-in, custom, or template reference');
  o+='<div id="'+prefix+'-qa-template-fields" style="display:none">';
  o+=fg(prefix+'-qa-template','Template Name',fSel(prefix+'-qa-template',procTemplateSelectOpts(),''),'Processor template to reference');
  o+='</div>';
  o+='<div id="'+prefix+'-qa-inline-fields" style="display:none">';
  o+=fg(prefix+'-qa-id','Processor ID (optional)',fInput(prefix+'-qa-id','text','','placeholder="e.g. extract-request-id"'),'Optional unique identifier');
  o+='<div class="fg-row">';
  o+=fg(prefix+'-qa-channels','Channels',fInput(prefix+'-qa-channels','text','','placeholder="http, audit (default: all)"'),'Comma-separated channel filter');
  o+=fg(prefix+'-qa-events','Events',fInput(prefix+'-qa-events','text','','placeholder="http.request, http.response (default: all)"'),'Comma-separated event filter');
  o+='</div>';
  o+='<div id="'+prefix+'-qa-header-enricher" style="display:none">';
  o+=fg(prefix+'-qa-he-mappings','Mappings',fArea(prefix+'-qa-he-mappings','',3),'One per line: from=to or from=to:transform (e.g. x-request-id=requestId)');
  o+=fg(prefix+'-qa-he-redact','Redact Headers',fInput(prefix+'-qa-he-redact','text','','placeholder="authorization, cookie"'),'Comma-separated headers to redact before enrichment');
  o+='</div>';
  o+='<div id="'+prefix+'-qa-query-enricher" style="display:none">';
  o+=fg(prefix+'-qa-qe-mappings','Mappings',fArea(prefix+'-qa-qe-mappings','',3),'One per line: from=to (e.g. q=searchQuery, page=pageNumber)');
  o+=fg(prefix+'-qa-qe-redact','Redact Params',fInput(prefix+'-qa-qe-redact','text','','placeholder="token, api_key"'),'Comma-separated query params to redact');
  o+='</div>';
  o+='<div id="'+prefix+'-qa-request-enricher" style="display:none">';
  o+=fg(prefix+'-qa-re-mappings','Mappings',fArea(prefix+'-qa-re-mappings','',3),'One per line: from=to. Sources: requestId, correlationId, traceId, spanId, method, path, url, clientIp, userAgent');
  o+='</div>';
  o+='<div id="'+prefix+'-qa-state-enricher" style="display:none">';
  o+=fg(prefix+'-qa-se-mappings','Mappings',fArea(prefix+'-qa-se-mappings','',3),'One per line: from=to (dot-notation, e.g. tenant.id=tenantId)');
  o+='</div>';
  o+='<div id="'+prefix+'-qa-field-map" style="display:none">';
  o+=fg(prefix+'-qa-fm-mappings','Mappings',fArea(prefix+'-qa-fm-mappings','',3),'One per line: from=to or from=to:transform. Transforms: trim, lowercase, uppercase, first, join, number, boolean');
  o+='</div>';
  o+='<div id="'+prefix+'-qa-datadog-log-correlation" style="display:none">';
  o+=fToggle(prefix+'-qa-dd-otel','Include OTel IDs',true);
  o+=fToggle(prefix+'-qa-dd-ddids','Include Datadog IDs',true);
  o+=fToggle(prefix+'-qa-dd-ust','Include Unified Service Tags',true);
  o+='</div>';
  o+='<div id="'+prefix+'-qa-custom" style="display:none">';
  o+=fg(prefix+'-qa-custom-json','Processor Config JSON',fArea(prefix+'-qa-custom-json','{}',4),'Full JSON config for this processor type');
  o+='</div>';
  o+='</div>';
  o+='<div style="margin-top:12px"><button class="btn btn-sm btn-primary" id="'+prefix+'-qa-add">Add to Chain</button></div>';
  o+='</div></div>';
  return o;
}
function parseMappingLines(text){
  return text.split('\\n').map(function(line){return line.trim();}).filter(Boolean).map(function(line){
    let eqIdx=line.indexOf('=');
    if(eqIdx<1)return{from:line,to:line};
    let from=line.slice(0,eqIdx).trim();
    let rest=line.slice(eqIdx+1).trim();
    let colonIdx=rest.lastIndexOf(':');
    if(colonIdx>0){
      let maybeTransform=rest.slice(colonIdx+1).trim();
      if(['trim','lowercase','uppercase','first','join','number','boolean'].indexOf(maybeTransform)>=0)
        return{from:from,to:rest.slice(0,colonIdx).trim(),transform:maybeTransform};
    }
    return{from:from,to:rest};
  });
}
function buildQuickAddEntry(prefix){
  let type=gVal(prefix+'-qa-type');
  if(!type){showToast('Select a processor type first');return null;}
  if(type==='template'){
    let tName=gVal(prefix+'-qa-template');
    if(!tName){showToast('Select a template');return null;}
    return{template:tName};
  }
  let entry={type:type};
  let id=gVal(prefix+'-qa-id').trim();if(id)entry.id=id;
  let channels=splitCsv(gVal(prefix+'-qa-channels').trim());if(channels.length)entry.channels=channels;
  let events=splitCsv(gVal(prefix+'-qa-events').trim());if(events.length)entry.events=events;
  let knownTypes=['header-enricher','query-enricher','request-enricher','state-enricher','field-map','datadog-log-correlation'];
  if(type==='header-enricher'){
    entry.config={mappings:parseMappingLines(gVal(prefix+'-qa-he-mappings'))};
    let rh=splitCsv(gVal(prefix+'-qa-he-redact').trim());if(rh.length)entry.config.redactHeaders=rh;
  }else if(type==='query-enricher'){
    entry.config={mappings:parseMappingLines(gVal(prefix+'-qa-qe-mappings'))};
    let rq=splitCsv(gVal(prefix+'-qa-qe-redact').trim());if(rq.length)entry.config.redactQueryParams=rq;
  }else if(type==='request-enricher'){
    entry.config={mappings:parseMappingLines(gVal(prefix+'-qa-re-mappings'))};
  }else if(type==='state-enricher'){
    entry.config={mappings:parseMappingLines(gVal(prefix+'-qa-se-mappings'))};
  }else if(type==='field-map'){
    entry.config={mappings:parseMappingLines(gVal(prefix+'-qa-fm-mappings'))};
  }else if(type==='datadog-log-correlation'){
    entry.config={includeOtelIds:gChk(prefix+'-qa-dd-otel'),includeDatadogIds:gChk(prefix+'-qa-dd-ddids'),includeUnifiedServiceTags:gChk(prefix+'-qa-dd-ust')};
  }else{
    try{entry.config=JSON.parse(gVal(prefix+'-qa-custom-json')||'{}');}catch(e){showToast('Invalid config JSON');return null;}
  }
  if(entry.config&&entry.config.mappings&&!entry.config.mappings.length){showToast('Add at least one mapping');return null;}
  return entry;
}
function syncProcFormFields(){
  ['ep','pt'].forEach(function(prefix){
    let typeEl=document.getElementById(prefix+'-qa-type');if(!typeEl)return;
    let type=typeEl.value;
    setSectionVisible(prefix+'-qa-template-fields',type==='template');
    setSectionVisible(prefix+'-qa-inline-fields',!!type&&type!=='template');
    let known=['header-enricher','query-enricher','request-enricher','state-enricher','field-map','datadog-log-correlation'];
    known.forEach(function(k){setSectionVisible(prefix+'-qa-'+k,type===k);});
    setSectionVisible(prefix+'-qa-custom',!!type&&type!=='template'&&known.indexOf(type)<0);
  });
}
function renderEpForm(){
  let cfg=curLoggingCfg();let tpl=cfg.templates||{};let profiles=tpl.enrichmentProfiles||{};
  let isEdit=!!(showEpForm&&showEpForm.name);
  let current=isEdit?profiles[showEpForm.name]||{}:{};
  let o='<div class="card"><div class="card-body" style="padding:20px">';
  o+='<p style="color:var(--text-secondary);font-size:13px;margin-bottom:14px">Enrichment profiles bundle reusable static metadata and processor chains. Apply them to default or audit logging policies so every event gets consistent team, environment, and enrichment context.</p>';
  o+=fg('ep-name','Profile Name',fInput('ep-name','text',showEpForm.name||'','placeholder="e.g. team-platform"'+(isEdit?' readonly':'')),'Stable identifier referenced from enrichment.profiles');
  let sf=current.staticFields||{};
  let sfStr=Object.keys(sf).map(function(k){return k+'='+sf[k];}).join(', ');
  o+=fg('ep-static','Static Fields',fInput('ep-static','text',sfStr,'placeholder="team=platform, env=prod, region=us-east-1"'),'Comma-separated key=value pairs merged into every event');
  o+='<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)">';
  o+='<h4 style="font-size:13px;font-weight:600;margin-bottom:8px;color:var(--text-secondary)">Processor Chain</h4>';
  o+='<p style="font-size:12px;color:var(--text-muted);margin-bottom:10px">Add processors to this profile. Use the quick-add section to build entries, or edit the JSON directly.</p>';
  let procJson=current.processors?JSON.stringify(current.processors,null,2):'[]';
  o+=fg('ep-procs','Processors JSON',fArea('ep-procs',procJson,6),'JSON array of processor entries');
  o+=renderQuickAddProc('ep');
  o+='</div>';
  o+='<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)">';
  o+='<h4 style="font-size:13px;font-weight:600;margin-bottom:8px;color:var(--text-secondary)">Channel Assignment</h4>';
  o+='<p style="font-size:12px;color:var(--text-muted);margin-bottom:10px">Choose which channels apply this enrichment profile.</p>';
  let assignDef=cfg.enrichment&&cfg.enrichment.profiles?cfg.enrichment.profiles:[];
  let assignAud=cfg.audit&&cfg.audit.enrichment&&cfg.audit.enrichment.profiles?cfg.audit.enrichment.profiles:[];
  let epn=showEpForm.name||'';
  o+=fToggle('ep-assign-default','Apply to default channel',!!(epn&&assignDef.indexOf(epn)>=0));
  o+=fToggle('ep-assign-audit','Apply to audit channel',!!(epn&&assignAud.indexOf(epn)>=0));
  o+='</div>';
  o+='<div class="form-actions">';
  o+='<button class="btn btn-primary" id="ep-preview">'+(isEdit?'Preview Changes':'Preview & Create')+'</button>';
  o+='<button class="btn" id="ep-cancel">Cancel</button>';
  o+='</div></div></div>';
  o+='<div id="preview-target"></div>';
  return o;
}
function renderPtForm(){
  let cfg=curLoggingCfg();let tpl=cfg.templates||{};let templates=tpl.processors||{};
  let isEdit=!!(showPtForm&&showPtForm.name);
  let current=isEdit?templates[showPtForm.name]||[]:[];
  let o='<div class="card"><div class="card-body" style="padding:20px">';
  o+='<p style="color:var(--text-secondary);font-size:13px;margin-bottom:14px">Processor templates are reusable processor chains. Reference them from enrichment profiles or directly in logging policies to avoid repeating processor blocks.</p>';
  o+=fg('pt-name','Template Name',fInput('pt-name','text',showPtForm.name||'','placeholder="e.g. api-headers"'+(isEdit?' readonly':'')),'Stable identifier referenced via {template} entries');
  o+='<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)">';
  o+='<h4 style="font-size:13px;font-weight:600;margin-bottom:8px;color:var(--text-secondary)">Processor Chain</h4>';
  o+='<p style="font-size:12px;color:var(--text-muted);margin-bottom:10px">Build the processor chain. Use the quick-add section or edit the JSON directly.</p>';
  let procJson=current.length?JSON.stringify(current,null,2):'[]';
  o+=fg('pt-procs','Processors JSON',fArea('pt-procs',procJson,6),'JSON array of processor entries');
  o+=renderQuickAddProc('pt');
  o+='</div>';
  o+='<div class="form-actions">';
  o+='<button class="btn btn-primary" id="pt-preview">'+(isEdit?'Preview Changes':'Preview & Create')+'</button>';
  o+='<button class="btn" id="pt-cancel">Cancel</button>';
  o+='</div></div></div>';
  o+='<div id="preview-target"></div>';
  return o;
}
function renderRpForm(){
  let cfg=privacyWorkingCfg();let tpl=cfg.templates||{};let profiles=tpl.redactionProfiles||{};
  let isEdit=!!(showRpForm&&showRpForm.name);
  let current=isEdit?profiles[showRpForm.name]||{}:{};
  let headers=(current.headers||[]).join(', ');
  let queryParams=(current.queryParams||[]).join(', ');
  let bodyFields=(current.bodyFields||[]).join(', ');
  let name=showRpForm.name||'';
  let o='<div class="card"><div class="card-body" style="padding:20px">';
  o+='<p style="color:var(--text-secondary);font-size:13px;margin-bottom:14px">Redaction profiles let teams standardize which headers, query params, and body fields PlugCore removes before logs are emitted or previewed.</p>';
  o+=fg('rp-name','Profile Name',fInput('rp-name','text',name,'placeholder="e.g. service-safe"'+(isEdit?' readonly':'')),'Stable identifier referenced from channel redaction assignments');
  o+=fg('rp-base-profile','Base Redaction Profile',fSel('rp-base-profile',[{v:'',l:'No built-in base'},{v:'default',l:'Default'},{v:'strict',l:'Strict'}],current.baseProfile||''),'Optional built-in baseline before explicit override lists are applied');
  o+=fg('rp-headers','Headers',fInput('rp-headers','text',headers,'placeholder="authorization, cookie, x-api-key"'),'Comma-separated header names to redact');
  o+=fg('rp-query','Query Params',fInput('rp-query','text',queryParams,'placeholder="token, email, api_key"'),'Comma-separated query parameters to redact');
  o+=fg('rp-body','Body Fields',fInput('rp-body','text',bodyFields,'placeholder="password, ssn, cardNumber"'),'Comma-separated JSON body field names to redact');
  o+='<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)">';
  o+='<h4 style="font-size:13px;font-weight:600;margin-bottom:8px;color:var(--text-secondary)">Channel Assignment</h4>';
  o+=fToggle('rp-assign-default','Assign to default channel',!!(name&&cfg.redaction&&cfg.redaction.template===name));
  o+=fToggle('rp-assign-audit','Assign to audit channel',!!(name&&cfg.audit&&cfg.audit.redaction&&cfg.audit.redaction.template===name));
  o+='</div>';
  o+='<div class="form-actions">';
  o+='<button class="btn btn-primary" id="rp-preview">'+(isEdit?'Preview Changes':'Preview & Create')+'</button>';
  o+='<button class="btn" id="rp-cancel">Cancel</button>';
  o+='</div></div></div>';
  o+=renderPrivacyPreviewSection();
  o+='<div id="preview-target"></div>';
  return o;
}
function renderMpForm(){
  let cfg=privacyWorkingCfg();let tpl=cfg.templates||{};let profiles=tpl.maskingProfiles||{};
  let isEdit=!!(showMpForm&&showMpForm.name);
  let current=isEdit?profiles[showMpForm.name]||{}:{enabled:true};
  let fullPatterns=[];let partialPatterns=[];
  (current.builtinPatterns||[]).forEach(function(entry){
    if(typeof entry==='string')fullPatterns.push(entry);
    else if(entry.mode==='partial')partialPatterns.push(entry.name);
    else fullPatterns.push(entry.name);
  });
  let customJson=current.customPatterns&&current.customPatterns.length?JSON.stringify(current.customPatterns,null,2):'[]';
  let name=showMpForm.name||'';
  let o='<div class="card"><div class="card-body" style="padding:20px">';
  o+='<p style="color:var(--text-secondary);font-size:13px;margin-bottom:14px">Masking profiles define pattern-based and field-based obfuscation for sensitive values that should stay present but unreadable in logs and previews.</p>';
  o+=fg('mp-name','Profile Name',fInput('mp-name','text',name,'placeholder="e.g. pii-default"'+(isEdit?' readonly':'')),'Stable identifier referenced from channel masking assignments');
  o+=fToggle('mp-enabled','Enable masking when this profile is assigned',current.enabled!==false);
  o+=fg('mp-full-patterns','Built-in Full-Mask Patterns',fInput('mp-full-patterns','text',fullPatterns.join(', '),'placeholder="email, phone"'),'Comma-separated built-in patterns to fully mask');
  o+=fg('mp-partial-patterns','Built-in Partial-Mask Patterns',fInput('mp-partial-patterns','text',partialPatterns.join(', '),'placeholder="creditCard, ssn"'),'Comma-separated built-in patterns to partially mask');
  o+=fg('mp-mask-fields','Masked Fields',fInput('mp-mask-fields','text',(current.maskFields||[]).join(', '),'placeholder="customerEmail, billing.phone"'),'Comma-separated field names to replace entirely');
  o+=fg('mp-replacement','Replacement Text',fInput('mp-replacement','text',current.replacement||'[MASKED]'),'Replacement value for fully masked fields');
  o+=fg('mp-custom-patterns','Custom Pattern JSON',fArea('mp-custom-patterns',customJson,6),'Advanced fallback: JSON array of {name, pattern, flags?, replacement?}');
  o+='<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)">';
  o+='<h4 style="font-size:13px;font-weight:600;margin-bottom:8px;color:var(--text-secondary)">Channel Assignment</h4>';
  o+=fToggle('mp-assign-default','Assign to default channel',!!(name&&cfg.redaction&&cfg.redaction.masking&&cfg.redaction.masking.template===name));
  o+=fToggle('mp-assign-audit','Assign to audit channel',!!(name&&cfg.audit&&cfg.audit.redaction&&cfg.audit.redaction.masking&&cfg.audit.redaction.masking.template===name));
  o+='</div>';
  o+='<div class="form-actions">';
  o+='<button class="btn btn-primary" id="mp-preview">'+(isEdit?'Preview Changes':'Preview & Create')+'</button>';
  o+='<button class="btn" id="mp-cancel">Cancel</button>';
  o+='</div></div></div>';
  o+=renderPrivacyPreviewSection();
  o+='<div id="preview-target"></div>';
  return o;
}
function pgProc(){
  if(showEpForm){return ph('Processing',showEpForm.name?'Edit enrichment profile: '+showEpForm.name:'Create a new enrichment profile.')+renderEpForm();}
  if(showPtForm){return ph('Processing',showPtForm.name?'Edit processor template: '+showPtForm.name:'Create a new processor template.')+renderPtForm();}
  if(showRpForm){return ph('Processing',showRpForm.name?'Edit redaction profile: '+showRpForm.name:'Create a new redaction profile.')+renderRpForm();}
  if(showMpForm){return ph('Processing',showMpForm.name?'Edit masking profile: '+showMpForm.name:'Create a new masking profile.')+renderMpForm();}
  let p=S.plugin, rt=p?p.runtime:null, cfg=p?p.config:null;
  let o=ph('Processing','Enrichment profiles, processor chains, masking, and partner profiles.');
  if(!rt)return o+empty('No runtime data available.');
  if(rt.vendorProfileRegistry){
    let vp=rt.vendorProfileRegistry;
    o+='<div class="section"><h2>Partner Profiles</h2><div class="grid-3">';
    (vp.builtIn||[]).forEach(function(name){
      o+='<div class="feature-card"><h4>'+esc(name)+'</h4><p>Built-in partner delivery profile for '+esc(name)+' payload shaping and field mapping.</p>'
        +tag('built-in','info')+'</div>';
    });
    (vp.custom||[]).forEach(function(name){
      o+='<div class="feature-card"><h4>'+esc(name)+'</h4><p>Custom-registered vendor profile.</p>'
        +tag('custom')+'</div>';
    });
    o+='</div></div>';
  }
  if(rt.processorRegistry){
    let pr=rt.processorRegistry;
    o+='<div class="section"><h2>Processor Types</h2><div class="grid-3">';
    (pr.builtIn||[]).forEach(function(t){
      o+='<div class="feature-card"><h4>'+esc(t)+'</h4>'+tag('built-in','info')+'</div>';
    });
    (pr.custom||[]).forEach(function(t){
      o+='<div class="feature-card"><h4>'+esc(t)+'</h4>'+tag('custom')+'</div>';
    });
    o+='</div></div>';
  }
  ['default','audit'].forEach(function(cn){
    let ch=rt.channels?rt.channels[cn]:null;if(!ch)return;
    if(ch.processors&&ch.processors.length){
      o+='<div class="section"><h2>'+cn.charAt(0).toUpperCase()+cn.slice(1)+' Channel Processors</h2>';
      o+='<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>Type</th><th>ID</th><th>Channels</th><th>Events</th><th>Source</th></tr></thead><tbody>';
      ch.processors.forEach(function(pr){
        let src='-';
        if(pr.resolvedFrom){
          if(pr.resolvedFrom.enrichmentProfile)src='profile: '+pr.resolvedFrom.enrichmentProfile;
          else if(pr.resolvedFrom.templateChain)src='template: '+pr.resolvedFrom.templateChain;
        }
        o+='<tr><td>'+tag(pr.type||'?','info')+'</td>';
        o+='<td class="mono">'+esc(pr.id||'-')+'</td>';
        o+='<td>'+(pr.channels?pr.channels.map(function(c){return tag(c);}).join(' '):'-')+'</td>';
        o+='<td>'+(pr.events?pr.events.map(function(e){return tag(e);}).join(' '):'-')+'</td>';
        o+='<td>'+esc(src)+'</td></tr>';
      });
      o+='</tbody></table></div></div></div>';
    }
  });
  if(cfg){
    let tpl=cfg.templates||{};
    let defaultPrivacy=rt.channels&&rt.channels.default?rt.channels.default.privacy:null;
    let auditPrivacy=rt.channels&&rt.channels.audit?rt.channels.audit.privacy:null;
    o+='<div class="section"><h2>Active Privacy Policy</h2><div class="grid-2">';
    [defaultPrivacy,auditPrivacy].forEach(function(privacy,index){
      let label=index===0?'Default Channel':'Audit Channel';
      if(!privacy){o+=card(label,empty('No privacy policy data available.'));return;}
      let rb='<div class="kv-list">';
      rb+=kv('Redaction Profile',esc((privacy.redaction&&privacy.redaction.template)||((privacy.redaction&&privacy.redaction.profile)||'-')));
      rb+=kv('Headers',privacy.redaction&&privacy.redaction.headers&&privacy.redaction.headers.length?privacy.redaction.headers.map(function(h){return tag(h);}).join(' '):'<span class="text-muted">none</span>');
      rb+=kv('Query Params',privacy.redaction&&privacy.redaction.queryParams&&privacy.redaction.queryParams.length?privacy.redaction.queryParams.map(function(q){return tag(q);}).join(' '):'<span class="text-muted">none</span>');
      rb+=kv('Body Fields',privacy.redaction&&privacy.redaction.bodyFields&&privacy.redaction.bodyFields.length?privacy.redaction.bodyFields.map(function(q){return tag(q);}).join(' '):'<span class="text-muted">none</span>');
      rb+=kv('Masking Profile',esc((privacy.masking&&privacy.masking.template)||'-'));
      rb+=kv('Masking Enabled',privacy.masking&&privacy.masking.enabled?tag('enabled','info'):'<span class="text-muted">disabled</span>');
      if(privacy.masking&&privacy.masking.builtinPatterns&&privacy.masking.builtinPatterns.length)rb+=kv('Built-in Patterns',privacy.masking.builtinPatterns.map(function(p){return tag(typeof p==='string'?p:p.name,'info');}).join(' '));
      if(privacy.masking&&privacy.masking.maskFields&&privacy.masking.maskFields.length)rb+=kv('Masked Fields',privacy.masking.maskFields.map(function(f){return tag(f);}).join(' '));
      rb+='</div>';
      o+=card(label,rb);
    });
    o+='</div></div>';
    o+='<div class="section"><h2>Redaction Profiles</h2>';
    o+='<div style="margin-bottom:12px"><button class="btn btn-primary btn-sm rp-open" data-name="">Create Redaction Profile</button></div>';
    if(tpl.redactionProfiles&&Object.keys(tpl.redactionProfiles).length){
      o+='<div class="grid-3">';
      Object.keys(tpl.redactionProfiles).forEach(function(name){
        let profile=tpl.redactionProfiles[name]||{};
        let b='<div class="kv-list">';
        b+=kv('Base Profile',esc(profile.baseProfile||'none'));
        b+=kv('Headers',profile.headers&&profile.headers.length?profile.headers.length+' item(s)':'none');
        b+=kv('Query Params',profile.queryParams&&profile.queryParams.length?profile.queryParams.length+' item(s)':'none');
        b+=kv('Body Fields',profile.bodyFields&&profile.bodyFields.length?profile.bodyFields.length+' item(s)':'none');
        let used=redactionProfileUsage(cfg,name);
        b+=kv('Assigned To',used.length?used.map(function(ch){return tag(ch,'info');}).join(' '):'<span class="text-muted">not assigned</span>');
        b+='</div><div style="margin-top:8px;display:flex;gap:6px">';
        b+='<button class="btn btn-sm rp-open" data-name="'+esc(name)+'">Edit</button>';
        b+='<button class="btn btn-sm rp-delete" data-name="'+esc(name)+'">Delete</button>';
        b+='</div>';
        o+='<div class="feature-card"><h4>'+esc(name)+'</h4>'+b+'</div>';
      });
      o+='</div>';
    }else{
      o+=empty('No reusable redaction profiles defined yet. Create one to standardize safe header, query, and body redaction across channels.');
    }
    o+='</div>';
    o+='<div class="section"><h2>Masking Profiles</h2>';
    o+='<div style="margin-bottom:12px"><button class="btn btn-primary btn-sm mp-open" data-name="">Create Masking Profile</button></div>';
    if(tpl.maskingProfiles&&Object.keys(tpl.maskingProfiles).length){
      o+='<div class="grid-3">';
      Object.keys(tpl.maskingProfiles).forEach(function(name){
        let profile=tpl.maskingProfiles[name]||{};
        let b='<div class="kv-list">';
        b+=kv('Enabled',profile.enabled!==false?'Yes':'No');
        let builtins=maskingPatternLabels(profile.builtinPatterns);
        b+=kv('Built-in Patterns',builtins.length?builtins.map(function(entry){return tag(entry,'info');}).join(' '):'<span class="text-muted">none</span>');
        b+=kv('Custom Patterns',profile.customPatterns&&profile.customPatterns.length?profile.customPatterns.map(function(entry){return tag(entry.name);}).join(' '):'<span class="text-muted">none</span>');
        b+=kv('Masked Fields',profile.maskFields&&profile.maskFields.length?profile.maskFields.map(function(field){return tag(field);}).join(' '):'<span class="text-muted">none</span>');
        let used=maskingProfileUsage(cfg,name);
        b+=kv('Assigned To',used.length?used.map(function(ch){return tag(ch,'info');}).join(' '):'<span class="text-muted">not assigned</span>');
        b+='</div><div style="margin-top:8px;display:flex;gap:6px">';
        b+='<button class="btn btn-sm mp-open" data-name="'+esc(name)+'">Edit</button>';
        b+='<button class="btn btn-sm mp-delete" data-name="'+esc(name)+'">Delete</button>';
        b+='</div>';
        o+='<div class="feature-card"><h4>'+esc(name)+'</h4>'+b+'</div>';
      });
      o+='</div>';
    }else{
      o+=empty('No reusable masking profiles defined yet. Create one to standardize pattern masking and field replacement across channels.');
    }
    o+='</div>';
    o+='<div class="section"><h2>Enrichment Profiles</h2>';
    o+='<div style="margin-bottom:12px"><button class="btn btn-primary btn-sm ep-open" data-name="">Create Enrichment Profile</button></div>';
    if(tpl.enrichmentProfiles&&Object.keys(tpl.enrichmentProfiles).length){
      o+='<div class="grid-3">';
      Object.keys(tpl.enrichmentProfiles).forEach(function(name){
        let ep=tpl.enrichmentProfiles[name];
        let b='<div class="kv-list">';
        if(ep.staticFields)b+=kv('Static Fields',Object.keys(ep.staticFields).length+' field(s)');
        if(ep.processors)b+=kv('Processors',ep.processors.length+' entr'+((ep.processors.length===1)?'y':'ies'));
        let used=procProfileUsage(cfg,name);
        b+=kv('Used by',used.length?used.map(function(ch){return tag(ch,'info');}).join(' '):'<span class="text-muted">not assigned</span>');
        b+='</div>';
        b+='<div style="margin-top:8px;display:flex;gap:6px">';
        b+='<button class="btn btn-sm ep-open" data-name="'+esc(name)+'">Edit</button>';
        b+='<button class="btn btn-sm ep-delete" data-name="'+esc(name)+'">Delete</button>';
        b+='</div>';
        o+='<div class="feature-card"><h4>'+esc(name)+'</h4>'+b+'</div>';
      });
      o+='</div>';
    }else{
      o+=empty('No enrichment profiles defined. Create one to reuse metadata across logging policies.');
    }
    o+='</div>';
    o+='<div class="section"><h2>Processor Templates</h2>';
    o+='<div style="margin-bottom:12px"><button class="btn btn-primary btn-sm pt-open" data-name="">Create Processor Template</button></div>';
    if(tpl.processors&&Object.keys(tpl.processors).length){
      o+='<div class="grid-3">';
      Object.keys(tpl.processors).forEach(function(name){
        let chain=tpl.processors[name];
        let b='<div class="kv-list">';
        b+=kv('Chain Length',chain.length+' processor(s)');
        let used=procTemplateUsage(cfg,name);
        b+=kv('Referenced by',used.length?used.map(function(u){return tag(u,'info');}).join(' '):'<span class="text-muted">not referenced</span>');
        b+='</div>';
        b+='<div style="margin-top:8px;display:flex;gap:6px">';
        b+='<button class="btn btn-sm pt-open" data-name="'+esc(name)+'">Edit</button>';
        b+='<button class="btn btn-sm pt-delete" data-name="'+esc(name)+'">Delete</button>';
        b+='</div>';
        o+='<div class="feature-card"><h4>'+esc(name)+'</h4>'+b+'</div>';
      });
      o+='</div>';
    }else{
      o+=empty('No processor templates defined. Create one to reuse processor chains across profiles and policies.');
    }
    o+='</div>';
    o+=renderPrivacyPreviewSection();
  }
  o+='<div id="preview-target"></div>';
  return o;
}
registerHtmlReactivePage('processing',function(){return pgProc();},{
  afterRender:bindForms
});
`);
}
