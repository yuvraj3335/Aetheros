import { normalizeOperatorUiScript } from './utils.js';

export function getOperatorUiPartnerOnboardingScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Partner Onboarding Helpers ── */
const DESTINATION_WORKFLOWS = [
  {
    id:'none',
    name:'No Remote Destination',
    transport:'none',
    badge:'local only',
    endpoint:'',
    endpointPlaceholder:'',
    auth:'No remote auth required.',
    summary:'Keep the first run simple and write logs locally. You can add a partner destination later from Outputs without rebuilding the rest of the config.',
    hints:[
      'Great for the five-minute first-log path.',
      'Keeps stdout and file outputs visible while you validate shaping, privacy, and rules.'
    ]
  },
  {
    id:'generic-http',
    name:'Generic HTTP',
    transport:'http',
    profile:'generic',
    badge:'HTTP',
    endpoint:'https://logs.example.com/intake',
    endpointPlaceholder:'https://logs.example.com/intake',
    auth:'Bearer, basic, or custom-header auth depending on your gateway.',
    summary:'Send JSON batches to a custom HTTP intake, proxy, or webhook without partner-specific payload shaping.',
    hints:[
      'Use this when the downstream is not one of the built-in partner profiles.',
      'Select an HTTP template first if you already publish shared auth, TLS, or routing defaults.'
    ]
  },
  {
    id:'datadog',
    name:'Datadog',
    transport:'http',
    profile:'datadog',
    badge:'partner',
    endpoint:'https://http-intake.logs.datadoghq.com/api/v2/logs',
    endpointPlaceholder:'https://http-intake.logs.datadoghq.com/api/v2/logs',
    auth:'API key via the dd-api-key header.',
    summary:'Preselects Datadog payload shaping, the standard intake path, and API-key header auth so operators only need endpoint and tagging details.',
    hints:[
      'Swap the intake hostname if your Datadog site is not datadoghq.com.',
      'Use source, service, and tags to line up with Datadog log pipelines and dashboards.'
    ]
  },
  {
    id:'splunk-hec',
    name:'Splunk HEC',
    transport:'http',
    profile:'splunk-hec',
    badge:'partner',
    endpoint:'https://splunk.example.com/services/collector/event',
    endpointPlaceholder:'https://splunk.example.com/services/collector/event',
    auth:'Authorization header with the Splunk scheme.',
    summary:'Guides operators through the HEC endpoint, token auth, and the common source / sourcetype / index metadata used by Splunk HTTP Event Collector.',
    hints:[
      'Most Splunk HEC endpoints end with /services/collector/event.',
      'PlugCore wraps events in the HEC envelope automatically when this profile is selected.'
    ]
  },
  {
    id:'elastic',
    name:'Elastic',
    transport:'http',
    profile:'elastic',
    badge:'partner',
    endpoint:'https://elasticsearch.example.com/_bulk',
    endpointPlaceholder:'https://elasticsearch.example.com/_bulk',
    auth:'Typically basic auth or API-key header auth.',
    summary:'Sets up Elastic bulk ingestion with guided index, ingest-pipeline, and optional data-stream fields on top of the existing HTTP delivery model.',
    hints:[
      'Use either a concrete index name or a data stream dataset. PlugCore keeps the config shape server-side validated.',
      'Switch the auth section to a custom header if your cluster uses ApiKey auth instead of username/password.'
    ]
  },
  {
    id:'loki',
    name:'Grafana Loki',
    transport:'http',
    profile:'loki',
    badge:'partner',
    endpoint:'https://loki.example.com/loki/api/v1/push',
    endpointPlaceholder:'https://loki.example.com/loki/api/v1/push',
    auth:'Optional bearer/basic/header auth depending on your Loki gateway.',
    summary:'Preselects the Loki push API and surfaces label guidance so operators can ship logs with the right tenant and label posture without hand-editing JSON.',
    hints:[
      'Static labels use comma-separated key=value pairs. Dynamic label fields map event fields to Loki label names.',
      'Keep labels bounded and low-cardinality so query performance stays predictable.'
    ]
  },
  {
    id:'otlp-collector',
    name:'OTLP Collector',
    transport:'otlp',
    badge:'OTLP',
    endpoint:'https://otel-collector.example.com/v1/logs',
    endpointPlaceholder:'https://otel-collector.example.com/v1/logs',
    auth:'Usually no auth on an internal collector, but bearer/header auth is available when a gateway requires it.',
    summary:'Uses PlugCore’s OTLP/HTTP JSON delivery path with guided resource attributes and scope metadata for collector-based log pipelines.',
    hints:[
      'The logs endpoint usually ends with /v1/logs.',
      'Resource attributes are the quickest way to stamp service and environment metadata onto every exported log.'
    ]
  },
  {
    id:'buffered-http-sink',
    name:'Buffered HTTP Sink',
    transport:'sinks',
    badge:'sink',
    endpoint:'https://logs.example.com/intake',
    endpointPlaceholder:'https://logs.example.com/intake',
    auth:'Same shared auth model as HTTP outputs, with PlugCore-managed buffering and spillover.',
    summary:'Starts from the built-in buffered-http sink type so operators can stage fail-open buffering, retry, and spillover in front of a generic or partner-shaped HTTP backend.',
    hints:[
      'Choose a sink template if you already published a reusable buffered-http blueprint.',
      'Buffered sinks are ideal when you want PlugCore-managed durability but still need HTTP-style partner shaping.'
    ]
  }
];

function workflowCatalog(includeNone){
  return includeNone
    ? DESTINATION_WORKFLOWS
    : DESTINATION_WORKFLOWS.filter(function(def){return def.id!=='none';});
}

function workflowById(id){
  return DESTINATION_WORKFLOWS.find(function(def){return def.id===id;})||DESTINATION_WORKFLOWS[0];
}

function defaultWorkflowForPrefix(prefix){
  return prefix==='wz'?'none':'generic-http';
}

function currentDestinationWorkflow(prefix){
  let raw=gVal(prefix+'-workflow');
  if(!raw)return defaultWorkflowForPrefix(prefix);
  return workflowById(raw).id;
}

function destinationTransportForWorkflow(workflow){
  return workflowById(workflow).transport;
}

function workflowTransportFieldId(prefix){
  return prefix==='wz'?'wz-dest-type':'ad-type';
}

function managedFieldValue(prefix,suffix,fallback){
  let id=prefix+'-'+suffix;
  return prefix==='wz'?wzVal(id,fallback||''):(fallback||'');
}

function managedFieldChecked(prefix,suffix,fallback){
  let id=prefix+'-'+suffix;
  return prefix==='wz'?wzChk(id,!!fallback):!!fallback;
}

function workflowDefaultHttpProfile(workflow){
  let def=workflowById(workflow);
  return def.transport==='http'&&def.profile?def.profile:'';
}

function workflowEndpointPlaceholders(){
  return DESTINATION_WORKFLOWS.map(function(def){return def.endpointPlaceholder;}).filter(Boolean);
}

function shouldAutofillManagedValue(current,managedDefaults){
  return !current||managedDefaults.indexOf(current)>=0;
}

function setManagedValue(id,value){
  let el=document.getElementById(id);
  if(el)el.value=value;
  if(id.indexOf('wz-')===0)wzData[id]=value;
}

function setManagedChecked(id,checked){
  let el=document.getElementById(id);
  if(el)el.checked=checked;
  if(id.indexOf('wz-')===0)wzData[id]=!!checked;
}

function applyManagedAuthDefaults(prefix,defaults){
  setManagedValue(prefix+'-auth',defaults.type||'none');
  if(shouldAutofillManagedValue(gVal(prefix+'-auth-header').trim(),['authorization','dd-api-key']))setManagedValue(prefix+'-auth-header',defaults.header||'authorization');
  if(shouldAutofillManagedValue(gVal(prefix+'-auth-scheme').trim(),['','Bearer','Splunk']))setManagedValue(prefix+'-auth-scheme',defaults.scheme||'');
  if(defaults.type==='bearer'){
    if(shouldAutofillManagedValue(gVal(prefix+'-auth-token-env').trim(),['','OTLP_TOKEN','LOKI_TOKEN']))setManagedValue(prefix+'-auth-token-env',defaults.tokenEnv||'');
  }else if(defaults.type==='basic'){
    if(shouldAutofillManagedValue(gVal(prefix+'-auth-username-env').trim(),['','ELASTIC_USERNAME','LOG_USER']))setManagedValue(prefix+'-auth-username-env',defaults.usernameEnv||'');
    if(shouldAutofillManagedValue(gVal(prefix+'-auth-password-env').trim(),['','ELASTIC_PASSWORD','LOG_PASSWORD']))setManagedValue(prefix+'-auth-password-env',defaults.passwordEnv||'');
  }else if(defaults.type==='header'){
    if(shouldAutofillManagedValue(gVal(prefix+'-auth-value-env').trim(),['','DD_API_KEY','SPLUNK_HEC_TOKEN']))setManagedValue(prefix+'-auth-value-env',defaults.valueEnv||'');
  }
}

function renderDestinationWorkflowChooser(prefix,includeNone){
  let workflow=currentDestinationWorkflow(prefix);
  let transport=destinationTransportForWorkflow(workflow);
  let o=fInput(prefix+'-workflow','hidden',workflow);
  o+=fInput(workflowTransportFieldId(prefix),'hidden',transport);
  o+='<div style="margin-bottom:18px"><h4 style="font-size:13px;font-weight:600;margin-bottom:8px;color:var(--text-secondary)">Choose a destination path</h4><p style="color:var(--text-secondary);font-size:13px;line-height:1.6">Pick the partner or transport you want PlugCore to guide. The wizard will prefill the transport, partner profile, auth shape, and operator hints that match this backend.</p></div>';
  o+='<div class="workflow-grid">';
  workflowCatalog(includeNone).forEach(function(def){
    let cls='workflow-card'+(workflow===def.id?' active':'');
    o+='<button type="button" class="'+cls+'" data-workflow-pick="true" data-workflow-prefix="'+esc(prefix)+'" data-workflow="'+esc(def.id)+'">';
    o+='<div class="workflow-card-head"><h4>'+esc(def.name)+'</h4>'+tag(def.badge,'info')+'</div>';
    o+='<p>'+esc(def.summary)+'</p>';
    if(def.endpoint)o+='<div class="workflow-card-meta mono">'+esc(def.endpoint)+'</div>';
    o+='</button>';
  });
  o+='</div>';
  o+='<div id="'+prefix+'-workflow-guide">'+renderDestinationWorkflowGuide(prefix,workflow)+'</div>';
  return o;
}

function renderDestinationWorkflowGuide(prefix,workflow){
  let def=workflowById(workflow);
  let o='<div class="card workflow-guide-card"><div class="card-body">';
  o+='<div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap">';
  o+='<div><h4 style="font-size:15px;font-weight:700;margin-bottom:6px">'+esc(def.name)+'</h4><p style="color:var(--text-secondary);font-size:13px;line-height:1.6">'+esc(def.summary)+'</p></div>';
  o+='<div>'+tag(def.transport==='none'?'local':'transport: '+def.transport,'info')+'</div>';
  o+='</div>';
  if(def.endpoint){
    o+='<div class="grid-2" style="margin-top:14px">';
    o+=card('Endpoint Guidance','<div class="kv-list">'+kv('Recommended path','<code class="mono">'+esc(def.endpoint)+'</code>')+kv('Auth','<span>'+esc(def.auth)+'</span>')+'</div>');
    o+=card('Operator Hints','<ul class="workflow-hints">'+def.hints.map(function(hint){return'<li>'+esc(hint)+'</li>';}).join('')+'</ul>');
    o+='</div>';
  }else{
    o+='<div style="margin-top:12px" class="text-muted">'+esc(def.auth)+'</div>';
  }
  return o+'</div></div>';
}

function renderHttpPartnerOnboardingFields(prefix){
  let workflow=currentDestinationWorkflow(prefix);
  let o='';
  o+='<div id="'+prefix+'-partner-http-datadog"'+(workflow==='datadog'?'':' style="display:none"')+'>';
  o+='<div class="card" style="margin-top:16px"><div class="card-header"><h3>Datadog Options</h3></div><div class="card-body">';
  o+='<div class="fg-row">';
  o+=fg(prefix+'-datadog-source','Source',fInput(prefix+'-datadog-source','text',managedFieldValue(prefix,'datadog-source','plugcore'),'placeholder="plugcore"'),'Datadog source tag for these logs');
  o+=fg(prefix+'-datadog-service','Service',fInput(prefix+'-datadog-service','text',managedFieldValue(prefix,'datadog-service',''),'placeholder="orders-api"'),'Optional unified service tag override');
  o+='</div>';
  o+=fg(prefix+'-datadog-tags','Tags',fInput(prefix+'-datadog-tags','text',managedFieldValue(prefix,'datadog-tags',''),'placeholder="env:prod,team:payments"'),'Comma-separated Datadog tags');
  o+='</div></div></div>';
  o+='<div id="'+prefix+'-partner-http-splunk"'+(workflow==='splunk-hec'?'':' style="display:none"')+'>';
  o+='<div class="card" style="margin-top:16px"><div class="card-header"><h3>Splunk HEC Metadata</h3></div><div class="card-body">';
  o+='<div class="fg-row">';
  o+=fg(prefix+'-splunk-source','Source',fInput(prefix+'-splunk-source','text',managedFieldValue(prefix,'splunk-source','plugcore'),'placeholder="plugcore"'),'Optional source override for HEC events');
  o+=fg(prefix+'-splunk-sourcetype','Sourcetype',fInput(prefix+'-splunk-sourcetype','text',managedFieldValue(prefix,'splunk-sourcetype','_json'),'placeholder="_json"'),'Defaults to _json for shaped PlugCore events');
  o+='</div>';
  o+=fg(prefix+'-splunk-index','Index',fInput(prefix+'-splunk-index','text',managedFieldValue(prefix,'splunk-index',''),'placeholder="main"'),'Optional Splunk index override');
  o+='</div></div></div>';
  o+='<div id="'+prefix+'-partner-http-elastic"'+(workflow==='elastic'?'':' style="display:none"')+'>';
  o+='<div class="card" style="margin-top:16px"><div class="card-header"><h3>Elastic Bulk Routing</h3></div><div class="card-body">';
  o+='<div class="fg-row">';
  o+=fg(prefix+'-elastic-index','Index',fInput(prefix+'-elastic-index','text',managedFieldValue(prefix,'elastic-index',''),'placeholder="plugcore-logs"'),'Leave blank to use the default PlugCore index or a data stream below');
  o+=fg(prefix+'-elastic-pipeline','Ingest Pipeline',fInput(prefix+'-elastic-pipeline','text',managedFieldValue(prefix,'elastic-pipeline',''),'placeholder="logs-default-pipeline"'),'Optional ingest pipeline name');
  o+='</div>';
  o+='<div class="fg-row">';
  o+=fg(prefix+'-elastic-ds-type','Data Stream Type',fSel(prefix+'-elastic-ds-type',[{v:'',l:'No data stream'},{v:'logs',l:'logs'}],managedFieldValue(prefix,'elastic-ds-type','')),'Select this when the destination should route into an Elastic data stream');
  o+=fg(prefix+'-elastic-ds-dataset','Dataset',fInput(prefix+'-elastic-ds-dataset','text',managedFieldValue(prefix,'elastic-ds-dataset',''),'placeholder="plugcore.http"'),'Required when using an Elastic data stream');
  o+='</div>';
  o+=fg(prefix+'-elastic-ds-namespace','Namespace',fInput(prefix+'-elastic-ds-namespace','text',managedFieldValue(prefix,'elastic-ds-namespace',''),'placeholder="prod"'),'Optional data stream namespace; defaults to "default"');
  o+='</div></div></div>';
  o+='<div id="'+prefix+'-partner-http-loki"'+(workflow==='loki'?'':' style="display:none"')+'>';
  o+='<div class="card" style="margin-top:16px"><div class="card-header"><h3>Loki Labels</h3></div><div class="card-body">';
  o+=fg(prefix+'-loki-tenant-id','Tenant ID',fInput(prefix+'-loki-tenant-id','text',managedFieldValue(prefix,'loki-tenant-id',''),'placeholder="team-a"'),'Optional x-scope-orgid / tenant value');
  o+='<div class="fg-row">';
  o+=fg(prefix+'-loki-line-format','Line Format',fSel(prefix+'-loki-line-format',[{v:'json',l:'JSON'},{v:'message',l:'Message field'}],managedFieldValue(prefix,'loki-line-format','json')),'Choose whether Loki stores the full JSON document or only the message field');
  o+=fg(prefix+'-loki-labels','Static Labels',fInput(prefix+'-loki-labels','text',managedFieldValue(prefix,'loki-labels',''),'placeholder="env=prod,team=payments"'),'Comma-separated key=value labels applied to every stream');
  o+='</div>';
  o+=fToggle(prefix+'-loki-default-labels','Include PlugCore default labels (service, environment, channel, event, level)',managedFieldChecked(prefix,'loki-default-labels',true));
  o+=fg(prefix+'-loki-label-fields','Dynamic Label Fields',fInput(prefix+'-loki-label-fields','text',managedFieldValue(prefix,'loki-label-fields',''),'placeholder="route=request.route,tenant=_log.tenant"'),'Map event fields to Loki label names using sourceField=labelName');
  o+='</div></div></div>';
  return o;
}

function applyDestinationWorkflowDefaults(prefix,workflow){
  let def=workflowById(workflow);
  setManagedValue(prefix+'-workflow',def.id);
  setManagedValue(workflowTransportFieldId(prefix),def.transport);
  if(def.transport==='http'){
    setManagedValue(prefix+'-http-profile',workflowDefaultHttpProfile(def.id));
    if(shouldAutofillManagedValue(gVal(prefix+'-http-url').trim(),workflowEndpointPlaceholders()))setManagedValue(prefix+'-http-url',def.endpointPlaceholder||'');
    if(def.id==='datadog'){
      applyManagedAuthDefaults(prefix,{type:'header',header:'dd-api-key',valueEnv:'DD_API_KEY',scheme:''});
      if(!gVal(prefix+'-datadog-source').trim())setManagedValue(prefix+'-datadog-source','plugcore');
    }else if(def.id==='splunk-hec'){
      applyManagedAuthDefaults(prefix,{type:'header',header:'authorization',valueEnv:'SPLUNK_HEC_TOKEN',scheme:'Splunk'});
      if(!gVal(prefix+'-splunk-source').trim())setManagedValue(prefix+'-splunk-source','plugcore');
      if(!gVal(prefix+'-splunk-sourcetype').trim())setManagedValue(prefix+'-splunk-sourcetype','_json');
    }else if(def.id==='elastic'){
      applyManagedAuthDefaults(prefix,{type:'basic',header:'authorization',usernameEnv:'ELASTIC_USERNAME',passwordEnv:'ELASTIC_PASSWORD',scheme:''});
    }else if(def.id==='loki'){
      setManagedValue(prefix+'-auth','none');
      if(!gVal(prefix+'-loki-line-format').trim())setManagedValue(prefix+'-loki-line-format','json');
      if(gVal(prefix+'-loki-default-labels')==='')setManagedChecked(prefix+'-loki-default-labels',true);
    }else{
      setManagedValue(prefix+'-auth','none');
    }
  }else if(def.transport==='otlp'){
    if(shouldAutofillManagedValue(gVal(prefix+'-otlp-url').trim(),workflowEndpointPlaceholders()))setManagedValue(prefix+'-otlp-url',def.endpointPlaceholder||'');
    if(shouldAutofillManagedValue(gVal(prefix+'-otlp-protocol').trim(),['','http/json']))setManagedValue(prefix+'-otlp-protocol','http/json');
    if(!gVal(prefix+'-otlp-scope-name').trim())setManagedValue(prefix+'-otlp-scope-name','plugcore.logging');
    setManagedValue(prefix+'-auth','none');
  }else if(def.transport==='sinks'){
    setManagedValue(prefix+'-sink-type','buffered-http');
    if(shouldAutofillManagedValue(gVal(prefix+'-sink-url').trim(),workflowEndpointPlaceholders()))setManagedValue(prefix+'-sink-url',def.endpointPlaceholder||'');
    if(shouldAutofillManagedValue(gVal(prefix+'-sink-profile').trim(),['','generic']))setManagedValue(prefix+'-sink-profile','generic');
  }
  syncDestinationWorkflowFields();
  if(prefix==='wz')captureWizardInputs();
}

function syncWorkflowCardSelection(prefix,workflow){
  document.querySelectorAll('[data-workflow-prefix="'+prefix+'"]').forEach(function(btn){
    btn.classList.toggle('active',(btn.getAttribute('data-workflow')||'')===workflow);
  });
}

function syncPartnerWorkflow(prefix){
  let workflow=currentDestinationWorkflow(prefix);
  let transport=destinationTransportForWorkflow(workflow);
  setManagedValue(workflowTransportFieldId(prefix),transport);
  let httpProfileId=prefix+'-http-profile';
  let httpProfileEl=document.getElementById(httpProfileId);
  if(httpProfileEl&&transport==='http'&&!httpProfileEl.value){
    setManagedValue(httpProfileId,workflowDefaultHttpProfile(workflow));
  }
  let guide=document.getElementById(prefix+'-workflow-guide');
  if(guide)guide.innerHTML=renderDestinationWorkflowGuide(prefix,workflow);
  syncWorkflowCardSelection(prefix,workflow);
  setSectionVisible(prefix+'-partner-http-datadog',workflow==='datadog');
  setSectionVisible(prefix+'-partner-http-splunk',workflow==='splunk-hec');
  setSectionVisible(prefix+'-partner-http-elastic',workflow==='elastic');
  setSectionVisible(prefix+'-partner-http-loki',workflow==='loki');
  let httpUrl=document.getElementById(prefix+'-http-url');
  if(httpUrl){
    let httpDef=workflowById(workflow);
    httpUrl.placeholder=httpDef.transport==='http'&&httpDef.endpointPlaceholder?httpDef.endpointPlaceholder:'https://logs.example.com/intake';
  }
  let otlpUrl=document.getElementById(prefix+'-otlp-url');
  if(otlpUrl)otlpUrl.placeholder='https://otel-collector.example.com/v1/logs';
  let sinkUrl=document.getElementById(prefix+'-sink-url');
  if(sinkUrl)sinkUrl.placeholder='https://logs.example.com/intake';
}

function validatePartnerWorkflowFields(prefix){
  let workflow=currentDestinationWorkflow(prefix);
  if(workflow==='loki'){
    if(parseKvPairs(prefix+'-loki-labels','Static labels')===null)return false;
    if(parseStringPairs(prefix+'-loki-label-fields','Dynamic label fields')===null)return false;
  }
  if(workflow==='elastic'){
    let dataset=gVal(prefix+'-elastic-ds-dataset').trim();
    let dsType=gVal(prefix+'-elastic-ds-type').trim();
    if(dsType&&!dataset){
      setErr(prefix+'-elastic-ds-dataset','Dataset is required when using an Elastic data stream');
      return false;
    }
    clearErr(prefix+'-elastic-ds-dataset');
  }
  return true;
}

function applyPartnerWorkflowHttpConfig(prefix,dest){
  let workflow=currentDestinationWorkflow(prefix);
  if(destinationTransportForWorkflow(workflow)!=='http')return dest;
  if(workflow==='datadog'){
    let datadog={};
    let source=gVal(prefix+'-datadog-source').trim();
    let service=gVal(prefix+'-datadog-service').trim();
    let tags=splitCsv(gVal(prefix+'-datadog-tags').trim());
    if(source)datadog.source=source;
    if(service)datadog.service=service;
    if(tags.length)datadog.tags=tags;
    if(hasOwnKeys(datadog))dest.datadog=datadog;
    return dest;
  }
  if(workflow==='splunk-hec'){
    let profileConfig={};
    let source=gVal(prefix+'-splunk-source').trim();
    let sourcetype=gVal(prefix+'-splunk-sourcetype').trim();
    let index=gVal(prefix+'-splunk-index').trim();
    if(source)profileConfig.source=source;
    if(sourcetype)profileConfig.sourcetype=sourcetype;
    if(index)profileConfig.index=index;
    if(hasOwnKeys(profileConfig))dest.profileConfig=profileConfig;
    return dest;
  }
  if(workflow==='elastic'){
    let profileConfig={};
    let index=gVal(prefix+'-elastic-index').trim();
    let pipeline=gVal(prefix+'-elastic-pipeline').trim();
    let dsType=gVal(prefix+'-elastic-ds-type').trim();
    let dataset=gVal(prefix+'-elastic-ds-dataset').trim();
    let namespace=gVal(prefix+'-elastic-ds-namespace').trim();
    if(index)profileConfig.index=index;
    if(pipeline)profileConfig.pipeline=pipeline;
    if(dsType||dataset||namespace){
      let dataStream={};
      if(dsType)dataStream.type=dsType;
      if(dataset)dataStream.dataset=dataset;
      if(namespace)dataStream.namespace=namespace;
      if(hasOwnKeys(dataStream))profileConfig.dataStream=dataStream;
    }
    if(hasOwnKeys(profileConfig))dest.profileConfig=profileConfig;
    return dest;
  }
  if(workflow==='loki'){
    let profileConfig={};
    let tenantId=gVal(prefix+'-loki-tenant-id').trim();
    let lineFormat=gVal(prefix+'-loki-line-format').trim();
    let labels=parseKvPairs(prefix+'-loki-labels','Static labels');
    if(labels===null)return null;
    let labelFields=parseStringPairs(prefix+'-loki-label-fields','Dynamic label fields');
    if(labelFields===null)return null;
    if(tenantId)profileConfig.tenantId=tenantId;
    if(lineFormat)profileConfig.lineFormat=lineFormat;
    if(!gChk(prefix+'-loki-default-labels'))profileConfig.includeDefaultLabels=false;
    if(labels&&labels!==undefined)profileConfig.labels=labels;
    if(labelFields&&labelFields!==undefined)profileConfig.labelFields=labelFields;
    if(hasOwnKeys(profileConfig))dest.profileConfig=profileConfig;
    return dest;
  }
  return dest;
}
`);
}
