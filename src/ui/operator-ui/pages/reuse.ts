import { normalizeOperatorUiScript } from '../script/utils.js';

export function getReusePageScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Reusable Config ── */
function outputReusableSummaryBody(config,transport,usageLabel,usageValue,posture){
  let sinkConfig=transport==='sinks'&&config.config&&typeof config.config==='object'&&!Array.isArray(config.config)?config.config:{};
  let body='<div class="kv-list">';
  body+=kv(usageLabel,String(usageValue));
  if(transport==='sinks'){
    body+=kv('Sink Type',esc(config.type||'not set'));
  }
  if(config.url)body+=kv('URL','<span class="mono">'+esc(config.url)+'</span>');
  if(transport==='sinks'&&sinkConfig.url)body+=kv('URL','<span class="mono">'+esc(sinkConfig.url)+'</span>');
  if(transport==='http'&&config.profile)body+=kv('Profile',tag(config.profile,'info'));
  if(transport==='sinks'&&config.profile)body+=kv('Profile',tag(config.profile,'info'));
  if(transport==='http'&&config.format)body+=kv('Format',esc(config.format));
  if(transport==='sinks'&&sinkConfig.format)body+=kv('Format',esc(sinkConfig.format));
  if(transport==='otlp'&&config.protocol)body+=kv('Protocol',tag(config.protocol,'info'));
  if(transport==='sinks'&&sinkConfig.timeoutMs!==undefined)body+=kv('Timeout',esc(String(sinkConfig.timeoutMs))+'ms');
  if(config.timeoutMs!==undefined)body+=kv('Timeout',esc(String(config.timeoutMs))+'ms');
  if(config.compression)body+=kv('Compression',esc(config.compression));
  if(transport==='sinks'&&sinkConfig.compression)body+=kv('Compression',esc(sinkConfig.compression));
  if(config.headers&&Object.keys(config.headers).length)body+=kv('Headers',String(Object.keys(config.headers).length));
  if(transport==='sinks'&&sinkConfig.headers&&Object.keys(sinkConfig.headers).length)body+=kv('Headers',String(Object.keys(sinkConfig.headers).length));
  body+=kv('Auth',esc(authSummary(config.auth)));
  if(transport==='sinks')body+=kv('Auth',esc(authSummary(sinkConfig.auth)));
  body+=kv('TLS',esc(tlsSummary(config.tls)));
  if(transport==='sinks')body+=kv('TLS',esc(tlsSummary(sinkConfig.tls)));
  if(transport==='http'&&(config.profileConfig||config.datadog))body+=kv('Partner Config','configured');
  if(transport==='sinks'&&sinkConfig.profileConfig)body+=kv('Partner Config','configured');
  if(transport==='sinks'&&!isBufferedHttpSinkType(config.type)&&hasOwnKeys(sinkConfig))body+=kv('Custom Config',String(Object.keys(sinkConfig).length)+' key(s)');
  if(transport==='otlp'&&config.resourceAttributes&&Object.keys(config.resourceAttributes).length)body+=kv('Resource Attributes',String(Object.keys(config.resourceAttributes).length));
  if(transport==='otlp'&&config.scopeName)body+=kv('Scope',esc(config.scopeName+(config.scopeVersion?' @ '+config.scopeVersion:'')));
  if(config.routing)body+=kv('Routing',routeTags(config.routing));
  body+='</div>';
  body+=secretPostureBody(posture,true);
  return body;
}
function runtimeArray(path){
  let current=S.plugin&&S.plugin.runtime?S.plugin.runtime:null;
  path.forEach(function(key){
    current=current&&current[key]!==undefined?current[key]:null;
  });
  return Array.isArray(current)?current:[];
}
function isBufferedHttpSinkType(type){return (type||'')==='buffered-http';}
function sinkTypeOptions(includeBlank){
  let builtIn=runtimeArray(['sinkRegistry','builtIn']);
  let custom=runtimeArray(['sinkRegistry','custom']);
  let opts=(includeBlank===false?[]:[{v:'',l:'Not set'}]);
  builtIn.forEach(function(type){opts.push({v:type,l:type+' (built-in)'});});
  custom.forEach(function(type){opts.push({v:type,l:type+' (custom)'});});
  if(opts.length===0)opts.push({v:'buffered-http',l:'buffered-http (built-in)'});
  return opts;
}
function sinkProfileOptions(includeBlank){
  let builtIn=runtimeArray(['vendorProfileRegistry','builtIn']);
  let custom=runtimeArray(['vendorProfileRegistry','custom']);
  let opts=(includeBlank===false?[]:[{v:'',l:'Not set'}]);
  builtIn.forEach(function(type){opts.push({v:type,l:type+' (built-in)'});});
  custom.forEach(function(type){opts.push({v:type,l:type+' (custom)'});});
  if(opts.length===0)opts.push({v:'generic',l:'generic'});
  return opts;
}
function sinkReusableCurrentType(kind,current){
  if(kind==='remote-sink'&&showReuseForm.name)return showReuseForm.name;
  if(current&&current.type)return current.type;
  return '';
}
function reuseTransport(kind){
  if(kind&&kind.indexOf('sink')>=0)return'sinks';
  return kind&&kind.indexOf('otlp')>=0?'otlp':'http';
}
function reuseTransportLabel(transport){
  return transport==='http'?'HTTP':transport==='otlp'?'OTLP':'Sink';
}
function sinkConfigBody(prefix,currentSink,options){
  options=options||{};
  let sinkType=currentSink.type||'';
  let sinkConfig=currentSink.config&&typeof currentSink.config==='object'&&!Array.isArray(currentSink.config)?currentSink.config:{};
  let sinkHeaders=currentSink._rawHeaders!==undefined
    ? currentSink._rawHeaders
    : sinkConfig.headers?Object.keys(sinkConfig.headers).map(function(key){return key+'='+sinkConfig.headers[key];}).join(', '):'';
  let sinkProfileJson=currentSink._rawProfileJson!==undefined
    ? currentSink._rawProfileJson
    : sinkConfig.profileConfig?JSON.stringify(sinkConfig.profileConfig,null,2):'';
  let sinkCustomJson=currentSink._rawConfigJson!==undefined
    ? currentSink._rawConfigJson
    : hasOwnKeys(sinkConfig)&&!isBufferedHttpSinkType(sinkType)?JSON.stringify(sinkConfig,null,2):'';
  let body=fg(prefix+'-sink-type','Sink Type',fSel(prefix+'-sink-type',sinkTypeOptions(options.allowBlank===true),sinkType),'Choose the registered sink type PlugCore should instantiate');
  body+='<div id="'+prefix+'-sink-buffered-fields">';
  body+=fg(prefix+'-sink-url','Sink Endpoint URL',fInput(prefix+'-sink-url','url',sinkConfig.url||'','placeholder="https://logs.example.com/services/collector/event"'),'Buffered-http sink URL');
  body+=fg(prefix+'-sink-profile','Partner Profile',fSel(prefix+'-sink-profile',sinkProfileOptions(),currentSink.profile||''),'Optional vendor profile override for buffered-http sinks');
  body+='<div class="fg-row">';
  body+=fg(prefix+'-sink-format','Payload Format',fSel(prefix+'-sink-format',[
    {v:'',l:'Not set'},
    {v:'json',l:'JSON'},
    {v:'json-array',l:'JSON Array'},
    {v:'ndjson',l:'NDJSON'}
  ],sinkConfig.format||''),'Shared buffered-http payload format');
  body+=fg(prefix+'-sink-compression','Compression',fSel(prefix+'-sink-compression',[
    {v:'',l:'Not set'},
    {v:'none',l:'None'},
    {v:'gzip',l:'Gzip'}
  ],sinkConfig.compression||''),'Optional buffered-http compression');
  body+='</div>';
  body+=fg(prefix+'-sink-timeout','Timeout (ms)',fInput(prefix+'-sink-timeout','number',sinkConfig.timeoutMs!==undefined?String(sinkConfig.timeoutMs):'','min="0" step="100"'),'Buffered-http request timeout');
  body+=fg(prefix+'-sink-headers','Headers',fInput(prefix+'-sink-headers','text',sinkHeaders,'placeholder="x-org-id=platform, x-env=prod"'),'Comma-separated header=value pairs');
  body+=fg(prefix+'-sink-profile-json','Partner-Specific JSON',fArea(prefix+'-sink-profile-json',sinkProfileJson,5),'Advanced fallback for buffered-http profileConfig');
  body+=renderAuthSection(prefix+'-sink',sinkConfig.auth);
  body+=renderTlsSection(prefix+'-sink',sinkConfig.tls);
  body+='</div>';
  body+='<div id="'+prefix+'-sink-custom-fields">';
  body+='<div class="card" style="margin-top:12px"><div class="card-body" style="padding:14px"><p style="font-size:13px;line-height:1.6;color:var(--text-secondary)">Custom sink types can expose arbitrary config shapes. PlugCore keeps these workflows on the validated config path, but the UI falls back to a JSON object when it cannot infer richer fields.</p></div></div>';
  body+=fg(prefix+'-sink-config-json','Custom Sink Config JSON',fArea(prefix+'-sink-config-json',sinkCustomJson,6),'JSON object written to outputs.sinks[*].config or sink templates/defaults');
  body+='</div>';
  body+=renderRoutingSection(prefix+'-sink',currentSink.routing);
  return body;
}
function deliveryTemplateSummaryBody(config,usageValue){
  let body='<div class="kv-list">';
  body+=kv('Used by',String(usageValue));
  if(config.queue){
    let q=config.queue;
    body+=kv('Queue',esc([
      q.maxItems!==undefined?('items='+q.maxItems):'',
      q.maxBytes!==undefined?('bytes='+q.maxBytes):'',
      q.overflow?('overflow='+q.overflow):'',
      q.blockTimeoutMs!==undefined?('block='+q.blockTimeoutMs+'ms'):''
    ].filter(Boolean).join(' ')));
  }
  if(config.batch){
    let b=config.batch;
    body+=kv('Batch',esc([
      b.maxItems!==undefined?('items='+b.maxItems):'',
      b.maxBytes!==undefined?('bytes='+b.maxBytes):'',
      b.flushIntervalMs!==undefined?('flush='+b.flushIntervalMs+'ms'):''
    ].filter(Boolean).join(' ')));
  }
  if(config.retry){
    let r=config.retry;
    body+=kv('Retry',esc([
      r.maxAttempts!==undefined?('attempts='+r.maxAttempts):'',
      r.initialDelayMs!==undefined?('initial='+r.initialDelayMs+'ms'):'',
      r.maxDelayMs!==undefined?('max='+r.maxDelayMs+'ms'):'',
      r.statusCodes&&r.statusCodes.length?('codes='+r.statusCodes.join(',')):''
    ].filter(Boolean).join(' ')));
  }
  if(config.spillover){
    let s=config.spillover;
    body+=kv('Spillover',esc([
      s.enabled===false?'disabled':'enabled',
      s.path?('path='+s.path):'',
      s.maxItems!==undefined?('items='+s.maxItems):'',
      s.maxBytes!==undefined?('bytes='+s.maxBytes):'',
      s.purgeOnStartup?'purge-on-startup':''
    ].filter(Boolean).join(' ')));
  }
  body+='</div>';
  return body;
}
function renderReusableOutputForm(cfg){
  let kind=showReuseForm.kind;
  let transport=reuseTransport(kind);
  let transportLabel=reuseTransportLabel(transport);
  let isDefaults=kind.indexOf('remote-')===0;
  let templates=cfg.templates&&cfg.templates.outputs&&cfg.templates.outputs[transport]?cfg.templates.outputs[transport]:{};
  let current=isDefaults
    ? (transport==='sinks'
      ? (cfg.remoteDefaults&&cfg.remoteDefaults.sinks&&showReuseForm.name&&cfg.remoteDefaults.sinks[showReuseForm.name]?cfg.remoteDefaults.sinks[showReuseForm.name]:{})
      : (cfg.remoteDefaults&&cfg.remoteDefaults[transport]?cfg.remoteDefaults[transport]:{}))
    : (showReuseForm.name&&templates[showReuseForm.name]?templates[showReuseForm.name]:{});
  if(transport==='sinks'&&!current.type)current.type=sinkReusableCurrentType(kind,current);
  let isEdit=!isDefaults&&!!showReuseForm.name;
  let label=transportLabel+(isDefaults?' Remote Defaults':' Output Template');
  let body='<p style="color:var(--text-secondary);font-size:13px;margin-bottom:14px">'+esc(
    transport==='sinks'
      ? (isDefaults
        ? 'Define sink-type defaults once, then let every concrete sink output of that type inherit the shared partner profile, nested sink config, and routing unless it overrides them.'
        : 'Create a reusable sink blueprint. Concrete outputs can reference it in the setup wizard and Outputs page, then override only the fields that differ.')
      : (isDefaults
        ? 'Define shared transport, auth, TLS, and routing defaults that every '+transport.toUpperCase()+' destination inherits unless it overrides them.'
        : 'Create a reusable '+transport.toUpperCase()+' destination blueprint. Concrete outputs can reference it in the setup wizard and Outputs page, then override only the fields that differ.')
  )+'</p>';
  if(!isDefaults){
    body+=fg('ru-name','Template Name',fInput('ru-name','text',showReuseForm.name||'','placeholder="e.g. prod-collector"'+(isEdit?' readonly':'')),'Stable identifier used by concrete destinations');
  }
  if(transport==='sinks'){
    body+=sinkConfigBody('ru',current,{allowBlank:false});
  }else{
    body+=fg('ru-url','Endpoint URL',fInput('ru-url','url',current.url||'','placeholder="'+(transport==='http'?'https://logs.example.com/ingest':'https://otel-collector.internal:4318/v1/logs')+'"'),'Optional shared endpoint URL');
  }
  if(transport==='http'){
    body+=fg('ru-profile','Partner Profile',fSel('ru-profile',[
      {v:'',l:'Not set'},
      {v:'generic',l:'Generic HTTP'},
      {v:'datadog',l:'Datadog'},
      {v:'splunk-hec',l:'Splunk HEC'},
      {v:'elastic',l:'Elastic'},
      {v:'loki',l:'Loki'}
    ],current.profile||''),'Optional shared vendor profile');
    body+='<div class="fg-row">';
    body+=fg('ru-format','Payload Format',fSel('ru-format',[
      {v:'',l:'Not set'},
      {v:'json',l:'JSON'},
      {v:'json-array',l:'JSON Array'},
      {v:'ndjson',l:'NDJSON'}
    ],current.format||''),'Shared HTTP payload format');
    body+=fg('ru-compression','Compression',fSel('ru-compression',[
      {v:'',l:'Not set'},
      {v:'none',l:'None'},
      {v:'gzip',l:'Gzip'}
    ],current.compression||''),'Shared transport compression');
    body+='</div>';
    body+=fg('ru-timeout','Timeout (ms)',fInput('ru-timeout','number',current.timeoutMs!==undefined?String(current.timeoutMs):'','min="0" step="100"'),'Shared request timeout');
    body+=fg('ru-headers','Headers',fInput('ru-headers','text',current.headers?Object.keys(current.headers).map(function(key){return key+'='+current.headers[key];}).join(', '):'','placeholder="x-org-id=platform, x-env=prod"'),'Comma-separated header=value pairs');
    let vendorConfig=current.profile==='datadog'&&current.datadog?current.datadog:current.profileConfig;
    body+=fg('ru-vendor-json','Partner-Specific JSON',fArea('ru-vendor-json',vendorConfig?JSON.stringify(vendorConfig,null,2):'',5),'Advanced fallback. For Datadog this writes the datadog block; for other profiles it writes profileConfig.');
  }else{
    body+='<div class="fg-row">';
    body+=fg('ru-protocol','OTLP Protocol',fSel('ru-protocol',[
      {v:'',l:'Not set'},
      {v:'http/json',l:'OTLP/HTTP JSON'}
    ],current.protocol||''),'Shared OTLP transport protocol');
    body+=fg('ru-compression','Compression',fSel('ru-compression',[
      {v:'',l:'Not set'},
      {v:'none',l:'None'},
      {v:'gzip',l:'Gzip'}
    ],current.compression||''),'Shared transport compression');
    body+='</div>';
    body+=fg('ru-timeout','Timeout (ms)',fInput('ru-timeout','number',current.timeoutMs!==undefined?String(current.timeoutMs):'','min="0" step="100"'),'Shared request timeout');
    body+=fg('ru-headers','Headers',fInput('ru-headers','text',current.headers?Object.keys(current.headers).map(function(key){return key+'='+current.headers[key];}).join(', '):'','placeholder="x-tenant=platform"'),'Comma-separated header=value pairs');
    body+=fg('ru-resource-attrs','Resource Attributes',fInput('ru-resource-attrs','text',current.resourceAttributes?Object.keys(current.resourceAttributes).map(function(key){return key+'='+current.resourceAttributes[key];}).join(', '):'','placeholder="service.name=plugcore, deployment.environment=prod"'),'Comma-separated key=value pairs');
    body+='<div class="fg-row">';
    body+=fg('ru-scope-name','Scope Name',fInput('ru-scope-name','text',current.scopeName||'','placeholder="plugcore.logging"'),'Optional shared instrumentation scope name');
    body+=fg('ru-scope-version','Scope Version',fInput('ru-scope-version','text',current.scopeVersion||'','placeholder="1.0.0"'),'Optional shared instrumentation scope version');
    body+='</div>';
  }
  if(transport!=='sinks'){
    body+=renderAuthSection('ru',current.auth);
    body+=renderTlsSection('ru',current.tls);
    body+=renderRoutingSection('ru',current.routing);
  }
  body+='<div class="form-actions"><button class="btn btn-primary" id="ru-preview">Preview Changes</button><button class="btn" id="ru-cancel">Cancel</button></div>';
  return card(label,body);
}
function renderDeliveryTemplateForm(cfg){
  let current=cfg.templates&&cfg.templates.delivery&&showReuseForm.name&&cfg.templates.delivery[showReuseForm.name]
    ? cfg.templates.delivery[showReuseForm.name]
    : {};
  let isEdit=!!showReuseForm.name;
  let body='<p style="color:var(--text-secondary);font-size:13px;margin-bottom:14px">Define a shared queue, batch, retry, and spillover baseline that the setup wizard can apply before concrete overrides.</p>';
  body+=fg('ru-name','Template Name',fInput('ru-name','text',showReuseForm.name||'','placeholder="e.g. buffered-standard"'+(isEdit?' readonly':'')),'Stable identifier used by delivery.template');
  body+='<h4 style="font-size:13px;font-weight:600;margin:16px 0 8px;color:var(--text-secondary)">Queue</h4>';
  body+='<div class="fg-row">';
  body+=fg('ru-queue-max-items','Max Items',fInput('ru-queue-max-items','number',current.queue&&current.queue.maxItems!==undefined?String(current.queue.maxItems):'','min="0" step="1"'),'Shared in-memory queue depth');
  body+=fg('ru-queue-max-bytes','Max Bytes',fInput('ru-queue-max-bytes','number',current.queue&&current.queue.maxBytes!==undefined?String(current.queue.maxBytes):'','min="0" step="1024"'),'Shared in-memory queue byte cap');
  body+='</div><div class="fg-row">';
  body+=fg('ru-queue-overflow','Overflow Policy',fSel('ru-queue-overflow',[
    {v:'',l:'Not set'},
    {v:'drop-oldest',l:'Drop Oldest'},
    {v:'drop-newest',l:'Drop Newest'},
    {v:'block',l:'Block'}
  ],current.queue&&current.queue.overflow?current.queue.overflow:''),'Shared queue overflow behavior');
  body+=fg('ru-queue-block-timeout','Block Timeout (ms)',fInput('ru-queue-block-timeout','number',current.queue&&current.queue.blockTimeoutMs!==undefined?String(current.queue.blockTimeoutMs):'','min="0" step="100"'),'When overflow=block, wait this long before PlugCore spills or drops the event');
  body+='</div>';
  body+='<h4 style="font-size:13px;font-weight:600;margin:16px 0 8px;color:var(--text-secondary)">Batch</h4>';
  body+='<div class="fg-row">';
  body+=fg('ru-batch-max-items','Max Items',fInput('ru-batch-max-items','number',current.batch&&current.batch.maxItems!==undefined?String(current.batch.maxItems):'','min="0" step="1"'),'Shared batch size limit');
  body+=fg('ru-batch-max-bytes','Max Bytes',fInput('ru-batch-max-bytes','number',current.batch&&current.batch.maxBytes!==undefined?String(current.batch.maxBytes):'','min="0" step="1024"'),'Shared batch byte limit');
  body+='</div><div class="fg-row">';
  body+=fg('ru-batch-flush','Flush Interval (ms)',fInput('ru-batch-flush','number',current.batch&&current.batch.flushIntervalMs!==undefined?String(current.batch.flushIntervalMs):'','min="0" step="100"'),'Maximum time before a batch flushes');
  body+='</div>';
  body+='<h4 style="font-size:13px;font-weight:600;margin:16px 0 8px;color:var(--text-secondary)">Retry</h4>';
  body+='<div class="fg-row">';
  body+=fg('ru-retry-max-attempts','Max Attempts',fInput('ru-retry-max-attempts','number',current.retry&&current.retry.maxAttempts!==undefined?String(current.retry.maxAttempts):'','min="0" step="1"'),'Shared retry attempt cap');
  body+=fg('ru-retry-initial-delay','Initial Delay (ms)',fInput('ru-retry-initial-delay','number',current.retry&&current.retry.initialDelayMs!==undefined?String(current.retry.initialDelayMs):'','min="0" step="100"'),'Shared initial retry backoff');
  body+='</div><div class="fg-row">';
  body+=fg('ru-retry-max-delay','Max Delay (ms)',fInput('ru-retry-max-delay','number',current.retry&&current.retry.maxDelayMs!==undefined?String(current.retry.maxDelayMs):'','min="0" step="100"'),'Shared maximum retry backoff');
  body+=fg('ru-retry-status-codes','Retry Status Codes',fInput('ru-retry-status-codes','text',current.retry&&current.retry.statusCodes?current.retry.statusCodes.join(', '):'','placeholder="429, 500, 503"'),'Comma-separated upstream status codes that trigger retry');
  body+='</div>';
  body+='<h4 style="font-size:13px;font-weight:600;margin:16px 0 8px;color:var(--text-secondary)">Spillover</h4>';
  body+=fToggle('ru-spill-enabled','Enable shared disk spillover defaults',!!(current.spillover&&current.spillover.enabled!==false));
  body+=fg('ru-spill-path','Spillover Path',fInput('ru-spill-path','text',current.spillover&&current.spillover.path?current.spillover.path:'','placeholder="./data/logging-spillover"'),'Optional shared spill directory');
  body+='<div class="fg-row">';
  body+=fg('ru-spill-max-items','Max Spill Items',fInput('ru-spill-max-items','number',current.spillover&&current.spillover.maxItems!==undefined?String(current.spillover.maxItems):'','min="0" step="1"'),'Shared disk spill item cap');
  body+=fg('ru-spill-max-bytes','Max Spill Bytes',fInput('ru-spill-max-bytes','number',current.spillover&&current.spillover.maxBytes!==undefined?String(current.spillover.maxBytes):'','min="0" step="1024"'),'Shared disk spill byte cap');
  body+='</div>';
  body+=fToggle('ru-spill-purge','Purge spillover on startup',!!(current.spillover&&current.spillover.purgeOnStartup));
  body+='<div class="form-actions"><button class="btn btn-primary" id="ru-preview">Preview Changes</button><button class="btn" id="ru-cancel">Cancel</button></div>';
  return card('Delivery Template',body);
}
function renderRemoteDefaultsSection(cfg){
  let defaults=cfg.remoteDefaults||{};
  let sections=[{transport:'http',label:'HTTP Defaults'},{transport:'otlp',label:'OTLP Defaults'}];
  let o='<div class="section"><h2>Shared Remote Defaults</h2><div class="grid-2">';
  sections.forEach(function(item){
    let current=defaults[item.transport];
    let posture=reusableSecretPosture('remote-'+item.transport);
    let actions='<div style="display:flex;gap:8px">'
      +'<button class="btn btn-sm reuse-open" data-kind="remote-'+item.transport+'">'+(current?'Edit':'Create')+'</button>'
      +(current?'<button class="btn btn-sm btn-danger reuse-delete" data-kind="remote-'+item.transport+'">Clear</button>':'')
      +'</div>';
    let body=current
      ? outputReusableSummaryBody(current,item.transport,'Applies To',countConfiguredOutputs(cfg,item.transport)+' concrete outputs',posture)
      : '<p style="font-size:13px;color:var(--text-secondary)">No shared '+item.label.toLowerCase()+' configured yet.</p>';
    o+=card(item.label,body,actions);
  });
  o+='</div>';
  let sinkDefaults=defaults.sinks||{};
  let sinkTypes=Object.keys(sinkDefaults).sort();
  o+='<div class="dest-section"><h4>Sink Defaults</h4>';
  o+='<div style="margin-bottom:12px"><button class="btn btn-primary btn-sm reuse-open" data-kind="remote-sink">Add Sink Defaults</button></div>';
  if(!sinkTypes.length){
    o+=empty('No sink defaults defined yet. Add buffered-http or custom sink defaults so concrete sink outputs can reuse them safely.');
  }else{
    o+='<div class="grid-2">';
    sinkTypes.forEach(function(type){
      let posture=reusableSecretPosture('remote-sink',type);
      let actions='<div style="display:flex;gap:8px">'
        +'<button class="btn btn-sm reuse-open" data-kind="remote-sink" data-name="'+esc(type)+'">Edit</button>'
        +'<button class="btn btn-sm btn-danger reuse-delete" data-kind="remote-sink" data-name="'+esc(type)+'">Delete</button>'
        +'</div>';
      o+=card(type,outputReusableSummaryBody(sinkDefaults[type],'sinks','Applies To',countConfiguredOutputs(cfg,'sinks',type)+' concrete outputs',posture),actions);
    });
    o+='</div>';
  }
  o+='</div></div>';
  return o;
}
function renderOutputTemplatesSection(cfg,transport){
  let label=reuseTransportLabel(transport);
  let templates=cfg.templates&&cfg.templates.outputs&&cfg.templates.outputs[transport]?cfg.templates.outputs[transport]:{};
  let names=Object.keys(templates).sort();
  let o='<div class="section"><h2>'+label+' Output Templates</h2>';
  o+='<div style="margin-bottom:12px"><button class="btn btn-primary btn-sm reuse-open" data-kind="template-'+transport+'">Add '+label+' Template</button></div>';
  if(!names.length)return o+empty('No '+label+' output templates defined yet.')+'</div>';
  o+='<div class="grid-2">';
  names.forEach(function(name){
    let posture=reusableSecretPosture('template-'+transport,name);
    let actions='<div style="display:flex;gap:8px">'
      +'<button class="btn btn-sm reuse-open" data-kind="template-'+transport+'" data-name="'+esc(name)+'">Edit</button>'
      +'<button class="btn btn-sm btn-danger reuse-delete" data-kind="template-'+transport+'" data-name="'+esc(name)+'">Delete</button>'
      +'</div>';
    o+=card(name,outputReusableSummaryBody(templates[name],transport,'Used By',countOutputTemplateUsage(cfg,transport,name)+' outputs',posture),actions);
  });
  o+='</div></div>';
  return o;
}
function renderDeliveryTemplatesSection(cfg){
  let templates=cfg.templates&&cfg.templates.delivery?cfg.templates.delivery:{};
  let names=Object.keys(templates).sort();
  let o='<div class="section"><h2>Delivery Templates</h2>';
  o+='<div style="margin-bottom:12px"><button class="btn btn-primary btn-sm reuse-open" data-kind="delivery-template">Add Delivery Template</button></div>';
  if(!names.length)return o+empty('No delivery templates defined yet.')+'</div>';
  o+='<div class="grid-2">';
  names.forEach(function(name){
    let actions='<div style="display:flex;gap:8px">'
      +'<button class="btn btn-sm reuse-open" data-kind="delivery-template" data-name="'+esc(name)+'">Edit</button>'
      +'<button class="btn btn-sm btn-danger reuse-delete" data-kind="delivery-template" data-name="'+esc(name)+'">Delete</button>'
      +'</div>';
    o+=card(name,deliveryTemplateSummaryBody(templates[name],countDeliveryTemplateUsage(cfg,name)),actions);
  });
  o+='</div></div>';
  return o;
}
function renderProcessingReuseNote(cfg){
  let profiles=cfg.templates&&cfg.templates.enrichmentProfiles?Object.keys(cfg.templates.enrichmentProfiles).length:0;
  let processors=cfg.templates&&cfg.templates.processors?Object.keys(cfg.templates.processors).length:0;
  let body='<p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">Destination and delivery reuse is managed here. Enrichment profiles and processor templates remain visible on the Processing page and are still available through the advanced configuration editor when you need finer-grained shaping.</p>';
  body+='<div class="kv-list">';
  body+=kv('Enrichment Profiles',String(profiles));
  body+=kv('Processor Templates',String(processors));
  body+='</div><div class="form-actions" style="margin-top:14px"><a href="#processing" class="btn btn-sm">Open Processing</a><a href="#config" class="btn btn-sm">Advanced Config Editor</a></div>';
  return card('Processing Reuse',body);
}
function renderReusableEditor(cfg){
  if(!showReuseForm)return'';
  return showReuseForm.kind==='delivery-template'
    ? '<div class="section">'+renderDeliveryTemplateForm(cfg)+'</div>'
    : '<div class="section">'+renderReusableOutputForm(cfg)+'</div>';
}
function pgReuse(){
  let cfg=curLoggingCfg();
  let o=ph('Reusable Config','Manage shared remote defaults and templates for HTTP, OTLP, sink, and delivery workflows.');
  o+='<div class="card" style="margin-bottom:20px"><div class="card-body"><p style="font-size:14px;line-height:1.6;color:var(--text-secondary)">Use reusable config to publish shared auth, TLS, routing, sink-type, and delivery settings once, then reference them from concrete outputs in the setup wizard or Outputs page. PlugCore still validates everything server-side before apply.</p></div></div>';
  let secretHealth=runtimeSecretReferenceHealth();
  o+=renderSecretSummarySection('Reusable Credential Posture',secretHealth&&secretHealth.reusable?secretHealth.reusable.summary:null,collectReusableSecretEntries());
  o+=renderReusableEditor(cfg);
  o+=renderRemoteDefaultsSection(cfg);
  o+=renderOutputTemplatesSection(cfg,'http');
  o+=renderOutputTemplatesSection(cfg,'otlp');
  o+=renderOutputTemplatesSection(cfg,'sinks');
  o+=renderDeliveryTemplatesSection(cfg);
  o+='<div class="section">'+renderProcessingReuseNote(cfg)+'</div>';
  o+='<div id="preview-target"></div>';
  return o;
}
registerHtmlReactivePage('reuse',function(){return pgReuse();},{
  afterRender:bindForms
});
`);
}
