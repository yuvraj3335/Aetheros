import { normalizeOperatorUiScript } from './utils.js';

export function getOperatorUiSetupPageScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Setup Wizard ── */
const WZ_STEPS=['Basics','Local Outputs','Remote Destination','Delivery','Privacy','Audit','Review'];
function pgSetup(){
  let o='<div class="setup-hero"><h1>Setup Wizard</h1><p>Configure PlugCore logging step by step. Preview before applying.</p></div>';
  o+='<div class="wz-steps">';
  WZ_STEPS.forEach(function(name,i){
    let cls=i===wzStep?'active':i<wzStep?'done':'';
    o+='<div class="wz-step '+cls+'">'+esc(name)+'</div>';
  });
  o+='</div>';
  o+='<div class="card"><div class="card-body">';
  o+=renderWzStep(wzStep);
  o+='</div></div>';
  o+='<div id="preview-target"></div>';
  return o;
}
function renderWzStep(step){
  let o='';
  if(step===0){
    o+='<h3 style="margin-bottom:16px">Basics</h3>';
    o+='<p style="color:var(--text-secondary);margin-bottom:16px;font-size:13px">Choose a logging preset and base configuration for your deployment.</p>';
    o+=fg('wz-preset','Preset',fSel('wz-preset',[{v:'service',l:'Service (balanced defaults)'},{v:'dev',l:'Development (verbose, pretty output)'}],wzVal('wz-preset','service')),'Controls default log level, format, and output settings');
    o+=fg('wz-level','Log Level',fSel('wz-level',[{v:'debug',l:'Debug'},{v:'info',l:'Info'},{v:'warn',l:'Warn'},{v:'error',l:'Error'}],wzVal('wz-level','info')),'Minimum level for emitted logs');
    o+=fg('wz-schema','Schema Profile',fSel('wz-schema',[{v:'plugcore',l:'PlugCore (default)'},{v:'ecs',l:'Elastic Common Schema'},{v:'otel-flat',l:'OpenTelemetry Flat'}],wzVal('wz-schema','plugcore')),'Log event field naming convention');
    o+='<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)">';
    o+='<h4 style="font-size:13px;font-weight:600;margin-bottom:8px;color:var(--text-secondary)">Response Sampling</h4>';
    o+='<p style="color:var(--text-muted);margin-bottom:12px;font-size:12px">Control what percentage of responses are logged. 1.0 = log everything, 0.0 = log nothing. Presets set sensible defaults.</p>';
    o+='<div class="fg-row">';
    o+=fg('wz-samp-success','Success Rate',fInput('wz-samp-success','number',wzVal('wz-samp-success','1.0'),'min="0" max="1" step="0.01"'),'Rate for 2xx/3xx responses (0.0–1.0)');
    o+=fg('wz-samp-error','Error Rate',fInput('wz-samp-error','number',wzVal('wz-samp-error','1.0'),'min="0" max="1" step="0.01"'),'Rate for 4xx/5xx responses (0.0–1.0)');
    o+='</div>';
    o+='<div class="fg-row">';
    o+=fg('wz-samp-slow-rate','Slow Request Rate',fInput('wz-samp-slow-rate','number',wzVal('wz-samp-slow-rate','1.0'),'min="0" max="1" step="0.01"'),'Rate for slow requests (0.0–1.0)');
    o+=fg('wz-samp-slow-ms','Slow Threshold (ms)',fInput('wz-samp-slow-ms','number',wzVal('wz-samp-slow-ms','5000'),'min="0" step="100"'),'Duration in ms above which a request is slow');
    o+='</div></div>';
  }
  else if(step===1){
    o+='<h3 style="margin-bottom:16px">Local Outputs</h3>';
    o+='<p style="color:var(--text-secondary);margin-bottom:16px;font-size:13px">Configure where logs are written locally.</p>';
    o+=fToggle('wz-stdout','Enable stdout logging',wzChk('wz-stdout',true));
    o+=fg('wz-stdout-fmt','Stdout Format',fSel('wz-stdout-fmt',[{v:'json',l:'JSON'},{v:'pretty',l:'Pretty Print'}],wzVal('wz-stdout-fmt','json')));
    o+='<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)">';
    o+=fToggle('wz-file','Enable file logging',wzChk('wz-file',false));
    o+=fg('wz-file-path','File Path',fInput('wz-file-path','text',wzVal('wz-file-path','./logs/app.log')),'Where to write log files');
    o+='<div class="fg-row">';
    o+=fg('wz-file-freq','Rotation Frequency',fSel('wz-file-freq',[{v:'daily',l:'Daily'},{v:'hourly',l:'Hourly'}],wzVal('wz-file-freq','daily')));
    o+=fg('wz-file-max','Max Files',fInput('wz-file-max','number',wzVal('wz-file-max','14')),'Number of rotated files to keep');
    o+='</div></div>';
  }
  else if(step===2){
    let wzSinkCurrent=storedSinkState('wz',wzVal,wzChk);
    let wzWorkflow=wzVal('wz-workflow','none');
    o+='<h3 style="margin-bottom:16px">Remote Destination</h3>';
    o+='<p style="color:var(--text-secondary);margin-bottom:16px;font-size:13px">Choose the partner or transport you want PlugCore to guide. The wizard keeps writing to the same server-side validated config model, but it now preselects the destination path, auth shape, and partner hints that match the backend.</p>';
    o+=renderDestinationWorkflowChooser('wz',true);
    o+='<div id="wz-http-fields">';
    o+=fg('wz-http-template','HTTP Template',fSel('wz-http-template',reusableTemplateOptions('http'),wzVal('wz-http-template','')),'Optional reusable HTTP template to apply before any overrides below');
    o+=fg('wz-http-url','HTTP Destination URL',fInput('wz-http-url','url',wzVal('wz-http-url','')),'e.g. https://http-intake.logs.datadoghq.com/api/v2/logs');
    o+=fInput('wz-http-profile','hidden',wzVal('wz-http-profile',workflowDefaultHttpProfile(wzWorkflow)));
    o+=renderHttpPartnerOnboardingFields('wz');
    o+='</div>';
    o+='<div id="wz-otlp-fields">';
    o+=fg('wz-otlp-template','OTLP Template',fSel('wz-otlp-template',reusableTemplateOptions('otlp'),wzVal('wz-otlp-template','')),'Optional reusable OTLP template to apply before any overrides below');
    o+=fg('wz-otlp-url','OTLP Collector URL',fInput('wz-otlp-url','url',wzVal('wz-otlp-url','')),'e.g. https://otel-collector.internal:4318/v1/logs');
    o+='<div class="fg-row">';
    o+=fg('wz-otlp-protocol','OTLP Protocol',fSel('wz-otlp-protocol',[{v:'',l:'Not set (runtime default or template)'},{v:'http/json',l:'OTLP/HTTP JSON'}],wzVal('wz-otlp-protocol','')),'PlugCore currently ships OTLP/HTTP JSON delivery');
    o+=fg('wz-otlp-compression','Compression',fSel('wz-otlp-compression',[{v:'',l:'Not set (runtime default or template)'},{v:'none',l:'None'},{v:'gzip',l:'Gzip'}],wzVal('wz-otlp-compression','')),'Compress OTLP batches before delivery');
    o+='</div>';
    o+=fg('wz-otlp-resource-attrs','Resource Attributes',fInput('wz-otlp-resource-attrs','text',wzVal('wz-otlp-resource-attrs',''),'placeholder="service.name=orders-api, deployment.environment=prod"'),'Comma-separated key=value pairs for OTLP resource attributes');
    o+='<div class="fg-row">';
    o+=fg('wz-otlp-scope-name','Scope Name',fInput('wz-otlp-scope-name','text',wzVal('wz-otlp-scope-name',''),'placeholder="plugcore.logging"'),'Optional OTLP instrumentation scope name');
    o+=fg('wz-otlp-scope-version','Scope Version',fInput('wz-otlp-scope-version','text',wzVal('wz-otlp-scope-version','')),'Optional OTLP instrumentation scope version');
    o+='</div></div>';
    o+='<div id="wz-sink-fields">';
    o+=fg('wz-sink-template','Sink Template',fSel('wz-sink-template',reusableTemplateOptions('sinks'),wzVal('wz-sink-template','')),'Optional reusable sink template to apply before any overrides below');
    o+='<div class="card" style="margin-bottom:12px"><div class="card-body" style="padding:14px"><p style="font-size:13px;line-height:1.6;color:var(--text-secondary)">Use sink outputs when you want PlugCore to target buffered-http or another registered sink type. Leave the sink type unset to inherit it from a sink template, or choose a type to override it directly in the wizard.</p></div></div>';
    o+=sinkConfigBody('wz',wzSinkCurrent,{allowBlank:true});
    o+='</div>';
    o+='<div id="wz-auth-fields" style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)">';
    o+='<h4 style="font-size:13px;font-weight:600;margin-bottom:8px;color:var(--text-secondary)">Authentication</h4>';
    o+=secretHint();
    o+=fg('wz-auth','Auth Type',fSel('wz-auth',[{v:'none',l:'None'},{v:'bearer',l:'Bearer Token'},{v:'basic',l:'Basic Auth'},{v:'header',l:'Custom Header'}],wzVal('wz-auth','none')),'Reference secrets via environment variables; PlugCore resolves them at runtime');
    o+='<div id="wz-auth-bearer">';
    o+=fg('wz-auth-token-env','Token Env Variable',fInput('wz-auth-token-env','text',wzVal('wz-auth-token-env',''),'placeholder="OTLP_TOKEN"'),'Environment variable containing the bearer token');
    o+='</div>';
    o+='<div id="wz-auth-basic">';
    o+='<div class="fg-row">';
    o+=fg('wz-auth-username-env','Username Env Variable',fInput('wz-auth-username-env','text',wzVal('wz-auth-username-env',''),'placeholder="LOG_USER"'),'Environment variable containing the username');
    o+=fg('wz-auth-password-env','Password Env Variable',fInput('wz-auth-password-env','text',wzVal('wz-auth-password-env',''),'placeholder="LOG_PASSWORD"'),'Environment variable containing the password');
    o+='</div></div>';
    o+='<div id="wz-auth-header-row">';
    o+=fg('wz-auth-header','Header Name',fInput('wz-auth-header','text',wzVal('wz-auth-header','authorization'),'placeholder="authorization"'),'Header to populate for custom-header auth');
    o+='</div>';
    o+='<div id="wz-auth-value-row">';
    o+=fg('wz-auth-value-env','Header Value Env Variable',fInput('wz-auth-value-env','text',wzVal('wz-auth-value-env',''),'placeholder="OTLP_TOKEN"'),'Environment variable containing the header value');
    o+='</div>';
    o+='<div id="wz-auth-scheme-row">';
    o+=fg('wz-auth-scheme','Auth Scheme (optional)',fInput('wz-auth-scheme','text',wzVal('wz-auth-scheme',''),'placeholder="Bearer"'),'Optional scheme prefix for bearer or custom-header auth');
    o+='</div></div>';
    o+='<div id="wz-routing-fields" style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)">';
    o+='<h4 style="font-size:13px;font-weight:600;margin-bottom:8px;color:var(--text-secondary)">Routing (optional)</h4>';
    o+='<div class="fg-row">';
    o+=fg('wz-route-channels','Channels',fInput('wz-route-channels','text',wzVal('wz-route-channels',''),'placeholder="http, audit"'),'Comma-separated channel selectors');
    o+=fg('wz-route-events','Events',fInput('wz-route-events','text',wzVal('wz-route-events',''),'placeholder="http.response, http.error"'),'Comma-separated event selectors');
    o+='</div>';
    o+='<div class="fg-row">';
    o+=fg('wz-route-levels','Levels',fInput('wz-route-levels','text',wzVal('wz-route-levels',''),'placeholder="warn, error"'),'Comma-separated log levels');
    o+=fg('wz-route-outcomes','Outcomes',fInput('wz-route-outcomes','text',wzVal('wz-route-outcomes',''),'placeholder="success, failure"'),'Comma-separated request outcomes');
    o+='</div></div>';
  }
  else if(step===3){
    o+='<h3 style="margin-bottom:16px">Delivery Settings</h3>';
    o+='<p style="color:var(--text-secondary);margin-bottom:16px;font-size:13px">Configure queue, batching, and spillover for remote delivery.</p>';
    o+=fg('wz-delivery-template','Delivery Template',fSel('wz-delivery-template',reusableDeliveryTemplateOptions(),wzVal('wz-delivery-template','')),'Optional reusable delivery template to apply before any overrides below');
    o+='<div class="fg-row">';
    o+=fg('wz-q-max','Queue Max Items',fInput('wz-q-max','number',wzVal('wz-q-max',''),'placeholder="5000"'),'Leave blank to keep the runtime or template default');
    o+=fg('wz-q-overflow','Queue Overflow',fSel('wz-q-overflow',[{v:'',l:'Not set (runtime default or template)'},{v:'drop-oldest',l:'Drop Oldest'},{v:'drop-newest',l:'Drop Newest'},{v:'block',l:'Block'}],wzVal('wz-q-overflow','')));
    o+='</div>';
    o+='<div class="fg-row">';
    o+=fg('wz-b-max','Batch Max Items',fInput('wz-b-max','number',wzVal('wz-b-max',''),'placeholder="100"'),'Leave blank to keep the runtime or template default');
    o+=fg('wz-b-flush','Batch Flush Interval (ms)',fInput('wz-b-flush','number',wzVal('wz-b-flush',''),'placeholder="1000"'));
    o+='</div>';
    o+='<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)">';
    o+=fToggle('wz-spill','Enable disk spillover',wzChk('wz-spill',false));
    o+=fg('wz-spill-path','Spillover Path',fInput('wz-spill-path','text',wzVal('wz-spill-path','./data/logging-spillover')),'Directory for spill files');
    o+='<div class="fg-row">';
    o+=fg('wz-spill-items','Max Spill Items',fInput('wz-spill-items','number',wzVal('wz-spill-items',''),'placeholder="100000"'));
    o+=fg('wz-spill-bytes','Max Spill Bytes',fInput('wz-spill-bytes','number',wzVal('wz-spill-bytes',''),'placeholder="500000000"'),'~500 MB default');
    o+='</div></div>';
  }
  else if(step===4){
    o+='<h3 style="margin-bottom:16px">Privacy</h3>';
    o+='<p style="color:var(--text-secondary);margin-bottom:16px;font-size:13px">Configure redaction and data masking for logged events.</p>';
    o+=fg('wz-redact-template','Reusable Redaction Profile',fSel('wz-redact-template',redactionProfileOptions('No reusable redaction profile'),wzVal('wz-redact-template','')),'Optional reusable redaction profile managed from the Processing page');
    o+=fg('wz-redact','Redaction Profile',fSel('wz-redact',[{v:'',l:'None (no automatic redaction)'},{v:'default',l:'Default'},{v:'strict',l:'Strict'}],wzVal('wz-redact','')));
    o+=fg('wz-redact-headers','Additional Headers to Redact',fInput('wz-redact-headers','text',wzVal('wz-redact-headers','')),'Comma-separated header names');
    o+=fg('wz-redact-query','Additional Query Params to Redact',fInput('wz-redact-query','text',wzVal('wz-redact-query','')),'Comma-separated param names');
    o+='<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)">';
    o+=fToggle('wz-mask','Enable data masking',wzChk('wz-mask',false));
    o+=fg('wz-mask-template','Reusable Masking Profile',fSel('wz-mask-template',maskingProfileOptions('No reusable masking profile'),wzVal('wz-mask-template','')),'Optional reusable masking profile managed from the Processing page');
    o+=fg('wz-mask-patterns','Built-in Patterns',fSel('wz-mask-patterns',[{v:'',l:'None'},{v:'email',l:'Email addresses'},{v:'phone',l:'Phone numbers'},{v:'creditCard',l:'Credit card numbers'},{v:'ssn',l:'Social security numbers'}],wzVal('wz-mask-patterns','')),'Select a pattern to mask in log data');
    o+=fg('wz-mask-fields','Fields to Mask',fInput('wz-mask-fields','text',wzVal('wz-mask-fields','')),'Comma-separated field paths (e.g. body.password, body.ssn)');
    o+='</div>';
  }
  else if(step===5){
    o+='<h3 style="margin-bottom:16px">Audit Channel</h3>';
    o+='<p style="color:var(--text-secondary);margin-bottom:16px;font-size:13px">Enable a dedicated audit channel for compliance and security logging.</p>';
    o+=fToggle('wz-audit','Enable audit channel',wzChk('wz-audit',false));
    o+=fg('wz-audit-preset','Audit Preset',fSel('wz-audit-preset',[{v:'compliance',l:'Compliance'},{v:'service',l:'Service'},{v:'high-volume',l:'High Volume'},{v:'dev',l:'Development'}],wzVal('wz-audit-preset','compliance')),'Choose a valid logging preset for the audit channel');
    o+=fToggle('wz-audit-resp','Capture response bodies',wzChk('wz-audit-resp',false));
    o+=fToggle('wz-audit-err','Capture error stack details',wzChk('wz-audit-err',true));
  }
  else if(step===6){
    o+='<h3 style="margin-bottom:16px">Review & Apply</h3>';
    o+='<p style="color:var(--text-secondary);margin-bottom:16px;font-size:13px">Review your configuration, run readiness checks, then apply or export as YAML.</p>';
    let cfg=buildWzConfig();
    let json=JSON.stringify(cfg,null,2);
    let yaml=toYaml({plugins:{logging:cfg}},0);
    o+='<div class="preview-tabs">';
    o+='<button class="preview-tab active" id="ptab-json">JSON</button>';
    o+='<button class="preview-tab" id="ptab-yaml">YAML</button>';
    o+='</div>';
    o+='<div class="preview-content" id="pview-json"><pre class="json-block"><code>'+esc(json)+'</code></pre></div>';
    o+='<div class="preview-content" id="pview-yaml" style="display:none"><pre class="json-block"><code>'+esc(yaml)+'</code></pre></div>';
    o+=fg('wz-change-summary','Change Summary',fInput('wz-change-summary','text',wzVal('wz-change-summary',''),'placeholder="Summarize what this guided setup is changing (optional)"'),'Stored with the config revision so operators can track guided changes later');
    o+='<div style="margin-top:16px">'+renderPreflightSection('wizard','wz-preflight','Delivery Readiness','Run the same preflight checks PlugCore uses for config review before you apply this guided setup.')+'</div>';
    o+='<div class="form-actions">';
    o+='<button class="btn btn-primary" id="wz-apply">Apply Configuration</button>';
    o+='<button class="btn" id="wz-export">Download YAML</button>';
    o+='<button class="btn" id="wz-back">Back</button>';
    o+='</div>';
    return o;
  }
  o+='<div class="form-actions">';
  if(step>0)o+='<button class="btn" id="wz-back">Back</button>';
  o+='<button class="btn btn-primary" id="wz-next">'+(step===5?'Review':'Next')+'</button>';
  o+='</div>';
  return o;
}

function buildWzConfig(){
  captureWizardInputs();
  let cfg=curLoggingCfg();
  let preset=gVal('wz-preset')||'service';
  let level=gVal('wz-level')||'info';
  let schema=gVal('wz-schema')||'plugcore';
  cfg.preset=preset;cfg.level=level;cfg.schemaProfile=schema;
  let sampSuccess=parseFloat(gVal('wz-samp-success'));
  let sampError=parseFloat(gVal('wz-samp-error'));
  let sampSlowRate=parseFloat(gVal('wz-samp-slow-rate'));
  let sampSlowMs=gNum('wz-samp-slow-ms',5000);
  if(!isNaN(sampSuccess)||!isNaN(sampError)||!isNaN(sampSlowRate)){
    cfg.sampling={};
    if(!isNaN(sampSuccess))cfg.sampling.successRate=sampSuccess;
    if(!isNaN(sampError))cfg.sampling.errorRate=sampError;
    if(!isNaN(sampSlowRate)||sampSlowMs!==5000){
      cfg.sampling.slowRequests={};
      if(!isNaN(sampSlowRate))cfg.sampling.slowRequests.rate=sampSlowRate;
      if(sampSlowMs!==5000)cfg.sampling.slowRequests.thresholdMs=sampSlowMs;
    }
  }
  if(!cfg.outputs)cfg.outputs={};
  cfg.outputs.stdout={enabled:gChk('wz-stdout'),format:gVal('wz-stdout-fmt')||'json'};
  if(gChk('wz-file')){
    cfg.outputs.file={enabled:true,path:gVal('wz-file-path')||'./logs/app.log',frequency:gVal('wz-file-freq')||'daily',maxFiles:gNum('wz-file-max',14)};
  }
  let destType=gVal('wz-dest-type')||'none';
  let auth=buildAuthConfig('wz');
  let routing=buildRoutingConfig('wz-route');
  if(destType==='http'){
    let httpUrl=gVal('wz-http-url').trim();
    let httpTemplate=gVal('wz-http-template').trim();
    if(httpUrl||httpTemplate){
      let httpDest={id:nextOutputId(cfg,'http')};
      if(httpTemplate)httpDest.template=httpTemplate;
      if(httpUrl)httpDest.url=httpUrl;
      let profile=gVal('wz-http-profile');
      if(profile)httpDest.profile=profile;
      if(auth)httpDest.auth=auth;
      if(routing)httpDest.routing=routing;
      httpDest=applyPartnerWorkflowHttpConfig('wz',httpDest);
      if(httpDest===null)return cfg;
      if(!cfg.outputs.http)cfg.outputs.http=[];
      cfg.outputs.http.push(httpDest);
    }
  }
  if(destType==='otlp'){
    let otlpUrl=gVal('wz-otlp-url').trim();
    let otlpTemplate=gVal('wz-otlp-template').trim();
    if(otlpUrl||otlpTemplate){
      let otlpDest={id:nextOutputId(cfg,'otlp')};
      if(otlpTemplate)otlpDest.template=otlpTemplate;
      if(otlpUrl)otlpDest.url=otlpUrl;
      let otlpProtocol=gVal('wz-otlp-protocol').trim();
      let otlpCompression=gVal('wz-otlp-compression').trim();
      if(otlpProtocol)otlpDest.protocol=otlpProtocol;
      if(otlpCompression)otlpDest.compression=otlpCompression;
      let resourceAttrs=parseKvPairs('wz-otlp-resource-attrs','Resource attributes');
      if(auth)otlpDest.auth=auth;
      if(routing)otlpDest.routing=routing;
      if(resourceAttrs&&resourceAttrs!==null)otlpDest.resourceAttributes=resourceAttrs;
      let scopeName=gVal('wz-otlp-scope-name').trim();
      let scopeVersion=gVal('wz-otlp-scope-version').trim();
      if(scopeName)otlpDest.scopeName=scopeName;
      if(scopeVersion)otlpDest.scopeVersion=scopeVersion;
      if(!cfg.outputs.otlp)cfg.outputs.otlp=[];
      cfg.outputs.otlp.push(otlpDest);
    }
  }
  if(destType==='sinks'){
    let sinkTemplate=gVal('wz-sink-template').trim();
    let sinkOutputConfig=buildSinkReusableConfig('wz');
    if(sinkOutputConfig===null)return cfg;
    if(sinkTemplate||hasOwnKeys(sinkOutputConfig)){
      let sinkDest={id:nextOutputId(cfg,'sinks')};
      if(sinkTemplate)sinkDest.template=sinkTemplate;
      if(sinkOutputConfig.type)sinkDest.type=sinkOutputConfig.type;
      if(sinkOutputConfig.profile)sinkDest.profile=sinkOutputConfig.profile;
      if(sinkOutputConfig.routing)sinkDest.routing=sinkOutputConfig.routing;
      if(sinkOutputConfig.config)sinkDest.config=sinkOutputConfig.config;
      if(!cfg.outputs.sinks)cfg.outputs.sinks=[];
      cfg.outputs.sinks.push(sinkDest);
    }
  }
  let deliveryTemplate=gVal('wz-delivery-template').trim();
  let queueMax=gVal('wz-q-max').trim();
  let queueOverflow=gVal('wz-q-overflow').trim();
  let batchMax=gVal('wz-b-max').trim();
  let batchFlush=gVal('wz-b-flush').trim();
  let spillItems=gVal('wz-spill-items').trim();
  let spillBytes=gVal('wz-spill-bytes').trim();
  if(destType!=='none'||hasExistingOutputs(cfg)||deliveryTemplate||queueMax||queueOverflow||batchMax||batchFlush||gChk('wz-spill')){
    if(!cfg.delivery)cfg.delivery={};
    if(deliveryTemplate)cfg.delivery.template=deliveryTemplate;
    if(queueMax||queueOverflow){
      cfg.delivery.queue={};
      if(queueMax)cfg.delivery.queue.maxItems=gNum('wz-q-max',0);
      if(queueOverflow)cfg.delivery.queue.overflow=queueOverflow;
    }
    if(batchMax||batchFlush){
      cfg.delivery.batch={};
      if(batchMax)cfg.delivery.batch.maxItems=gNum('wz-b-max',0);
      if(batchFlush)cfg.delivery.batch.flushIntervalMs=gNum('wz-b-flush',0);
    }
    if(gChk('wz-spill')){
      cfg.delivery.spillover={enabled:true,path:gVal('wz-spill-path')||'./data/logging-spillover'};
      if(spillItems)cfg.delivery.spillover.maxItems=gNum('wz-spill-items',0);
      if(spillBytes)cfg.delivery.spillover.maxBytes=gNum('wz-spill-bytes',0);
    }
  }
  let redactProfile=gVal('wz-redact');
  let redactTemplate=gVal('wz-redact-template');
  let redactHeaders=gVal('wz-redact-headers').trim();
  let redactQuery=gVal('wz-redact-query').trim();
  if(redactProfile||redactTemplate||redactHeaders||redactQuery){
    if(!cfg.redaction)cfg.redaction={};
    if(redactTemplate)cfg.redaction.template=redactTemplate;
    if(redactProfile)cfg.redaction.profile=redactProfile;
    if(redactHeaders)cfg.redaction.headers=splitCsv(redactHeaders,function(v){return v.toLowerCase();});
    if(redactQuery)cfg.redaction.queryParams=splitCsv(redactQuery);
  }
  if(gChk('wz-mask')||gVal('wz-mask-template').trim()){
    if(!cfg.redaction)cfg.redaction={};
    if(!cfg.redaction.masking)cfg.redaction.masking={};
    cfg.redaction.masking.enabled=true;
    let maskTemplate=gVal('wz-mask-template').trim();
    if(maskTemplate)cfg.redaction.masking.template=maskTemplate;
    let pat=gVal('wz-mask-patterns');
    if(pat)cfg.redaction.masking.builtinPatterns=[pat];
    let mf=gVal('wz-mask-fields').trim();
    if(mf)cfg.redaction.masking.maskFields=splitCsv(mf);
  }
  if(gChk('wz-audit')){
    if(!cfg.audit)cfg.audit={};
    cfg.audit.enabled=true;
    cfg.audit.preset=gVal('wz-audit-preset')||'compliance';
    let ac=cfg.audit.capture||{};
    ac.response={body:gChk('wz-audit-resp')};
    ac.error={includeStack:gChk('wz-audit-err')};
    cfg.audit.capture=ac;
  }
  return cfg;
}
function hasExistingOutputs(cfg){
  if(cfg.outputs){
    if(cfg.outputs.http&&cfg.outputs.http.length)return true;
    if(cfg.outputs.otlp&&cfg.outputs.otlp.length)return true;
    if(cfg.outputs.sinks&&cfg.outputs.sinks.length)return true;
  }
  return false;
}
registerHtmlReactivePage('setup',function(){return pgSetup();},{
  afterRender:bindForms
});
`);
}
