import { normalizeOperatorUiScript } from './utils.js';

export function getOperatorUiOutputsEnhancementScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Add Destination Form (outputs page) ── */
function renderAddDestForm(){
  let o='<div class="card" id="add-dest-card"><div class="card-header"><h3>Add Destination</h3></div><div class="card-body">';
  o+=fg('ad-id','Destination ID',fInput('ad-id','text','','placeholder="e.g. datadog-prod"'),'Unique identifier for this output');
  o+='<p style="color:var(--text-secondary);font-size:13px;margin-bottom:16px">Pick the destination path you want PlugCore to guide. The add flow now preselects the transport family, partner profile, auth posture, and the operator hints that match the backend you are wiring up.</p>';
  o+=renderDestinationWorkflowChooser('ad',false);
  o+='<div id="ad-http-fields">';
  o+=fg('ad-http-template','HTTP Template',fSel('ad-http-template',reusableTemplateOptions('http'),''),'Optional reusable HTTP template to apply before any overrides below');
  o+=fg('ad-http-url','HTTP URL',fInput('ad-http-url','url','','placeholder="https://..."'),'Full HTTP intake URL');
  o+=fInput('ad-profile','hidden',workflowDefaultHttpProfile(defaultWorkflowForPrefix('ad')));
  o+=renderHttpPartnerOnboardingFields('ad');
  o+='</div>';
  o+='<div id="ad-otlp-fields">';
  o+=fg('ad-otlp-template','OTLP Template',fSel('ad-otlp-template',reusableTemplateOptions('otlp'),''),'Optional reusable OTLP template to apply before any overrides below');
  o+=fg('ad-otlp-url','OTLP Collector URL',fInput('ad-otlp-url','url','','placeholder="https://otel-collector.internal:4318/v1/logs"'),'Full OTLP/HTTP logs endpoint');
  o+='<div class="fg-row">';
  o+=fg('ad-otlp-protocol','OTLP Protocol',fSel('ad-otlp-protocol',[{v:'',l:'Not set (runtime default or template)'},{v:'http/json',l:'OTLP/HTTP JSON'}],''));
  o+=fg('ad-otlp-compression','Compression',fSel('ad-otlp-compression',[{v:'',l:'Not set (runtime default or template)'},{v:'none',l:'None'},{v:'gzip',l:'Gzip'}],''));
  o+='</div>';
  o+=fg('ad-otlp-resource-attrs','Resource Attributes',fInput('ad-otlp-resource-attrs','text','','placeholder="service.name=orders-api, deployment.environment=prod"'),'Comma-separated key=value pairs');
  o+='<div class="fg-row">';
  o+=fg('ad-otlp-scope-name','Scope Name',fInput('ad-otlp-scope-name','text','','placeholder="plugcore.logging"'),'Optional OTLP instrumentation scope name');
  o+=fg('ad-otlp-scope-version','Scope Version',fInput('ad-otlp-scope-version','text',''),'Optional OTLP instrumentation scope version');
  o+='</div></div>';
  o+='<div id="ad-sink-fields">';
  o+=fg('ad-sink-template','Sink Template',fSel('ad-sink-template',reusableTemplateOptions('sinks'),''),'Optional reusable sink template to apply before any overrides below');
  o+='<div class="card" style="margin-bottom:12px"><div class="card-body" style="padding:14px"><p style="font-size:13px;line-height:1.6;color:var(--text-secondary)">Sink outputs let you target buffered-http or any registered sink type. Leave the sink type unset to inherit it from the selected sink template, or choose a type to override it directly here.</p></div></div>';
  o+=sinkConfigBody('ad',{type:'',config:{}},{allowBlank:true});
  o+='</div>';
  o+='<div id="ad-auth-fields">';
  o+=secretHint();
  o+=fg('ad-auth','Auth Type',fSel('ad-auth',[{v:'none',l:'None'},{v:'bearer',l:'Bearer Token'},{v:'basic',l:'Basic Auth'},{v:'header',l:'Custom Header'}],'none'));
  o+='<div id="ad-auth-bearer">';
  o+=fg('ad-auth-token-env','Token Env Variable',fInput('ad-auth-token-env','text','','placeholder="OTLP_TOKEN"'),'Environment variable containing the bearer token');
  o+='</div>';
  o+='<div id="ad-auth-basic"><div class="fg-row">';
  o+=fg('ad-auth-username-env','Username Env Variable',fInput('ad-auth-username-env','text','','placeholder="LOG_USER"'),'Environment variable containing the username');
  o+=fg('ad-auth-password-env','Password Env Variable',fInput('ad-auth-password-env','text','','placeholder="LOG_PASSWORD"'),'Environment variable containing the password');
  o+='</div></div>';
  o+='<div id="ad-auth-header-row">';
  o+=fg('ad-auth-header','Header Name',fInput('ad-auth-header','text','authorization','placeholder="authorization"'),'Required for custom-header auth; optional override for bearer/basic');
  o+='</div>';
  o+='<div id="ad-auth-value-row">';
  o+=fg('ad-auth-value-env','Header Value Env Variable',fInput('ad-auth-value-env','text','','placeholder="OTLP_TOKEN"'),'Environment variable containing the header value');
  o+='</div>';
  o+='<div id="ad-auth-scheme-row">';
  o+=fg('ad-auth-scheme','Auth Scheme (optional)',fInput('ad-auth-scheme','text','','placeholder="Bearer"'),'Optional scheme prefix for bearer or custom-header auth');
  o+='</div></div>';
  o+='<div id="ad-routing-fields">';
  o+='<h4 style="font-size:13px;font-weight:600;margin:16px 0 8px;color:var(--text-secondary)">Routing (optional)</h4>';
  o+='<div class="fg-row">';
  o+=fg('ad-channels','Channels',fInput('ad-channels','text','','placeholder="http, audit"'),'Comma-separated channel selectors');
  o+=fg('ad-events','Events',fInput('ad-events','text','','placeholder="http.response, http.error"'),'Comma-separated event selectors');
  o+='</div>';
  o+='<div class="fg-row">';
  o+=fg('ad-levels','Levels',fInput('ad-levels','text','','placeholder="warn, error"'),'Comma-separated log levels');
  o+=fg('ad-outcomes','Outcomes',fInput('ad-outcomes','text','','placeholder="success, failure"'),'Comma-separated outcomes');
  o+='</div></div>';
  o+='<div class="form-actions">';
  o+='<button class="btn btn-primary" id="ad-preview">Preview</button>';
  o+='<button class="btn" id="ad-cancel">Cancel</button>';
  o+='</div></div></div>';
  o+='<div id="preview-target"></div>';
  return o;
}

/* ── Config Edit Form ── */
function renderConfigEditForm(){
  let cfg=curLoggingCfg();
  let o='<div class="card" id="cfg-edit-card"><div class="card-header"><h3>Edit Logging Configuration</h3></div><div class="card-body">';
  o+='<p style="color:var(--text-secondary);font-size:13px;margin-bottom:14px">Edit the full logging plugin configuration as JSON. Changes are validated before applying.</p>';
  o+=fg('cfg-json','Configuration JSON',fArea('cfg-json',JSON.stringify(cfg,null,2),16));
  o+=fg('cfg-change-summary','Change Summary',fInput('cfg-change-summary','text',configChangeSummary,'placeholder="Summarize what changed (optional)"'),'Stored with the config revision for audit context');
  o+='<div style="margin-top:16px">'+renderPreflightSection('edit','cfg-preflight','Delivery Readiness','Run preflight against the JSON draft to catch reusable-config, credential, spillover, and connectivity issues before you apply the full config.')+'</div>';
  o+='<div class="form-actions">';
  o+='<button class="btn btn-primary" id="cfg-apply">Validate & Apply</button>';
  o+='<button class="btn" id="cfg-export-yaml">Export YAML</button>';
  o+='<button class="btn" id="cfg-cancel">Cancel</button>';
  o+='</div></div></div>';
  return o;
}

/* ── Add / Edit Rule Form ── */
function renderRuleForm(mode,rule){
  let isEdit=mode==='edit';
  let title=isEdit?'Edit Rule':'Add Logging Rule';
  let saveId=isEdit?'rule-update':'rule-save';
  let saveLabel=isEdit?'Update Rule':'Save Rule';
  let cancelId=isEdit?'rule-edit-cancel':'rule-cancel';
  let r=rule||{id:'',match:{},config:{},enabled:true};
  let pathVal=r.match?(Array.isArray(r.match.path)?r.match.path.join(', '):r.match.path||''):'';
  let methodVal=r.match&&r.match.methods?r.match.methods.join(', '):'';
  let clientIpVal=r.match&&r.match.clientIp?(Array.isArray(r.match.clientIp)?r.match.clientIp.join(', '):r.match.clientIp):'';
  let headerVal=r.match&&r.match.headers?JSON.stringify(r.match.headers):'';
  let cfgObj=r.config||{};
  let lvl=cfgObj.level||'';
  let cfgExtra={};Object.keys(cfgObj).forEach(function(k){if(k!=='level')cfgExtra[k]=cfgObj[k];});
  let cfgStr=Object.keys(cfgExtra).length?JSON.stringify(cfgExtra,null,2):'{}';
  if(r.delivery&&r.delivery.outputs&&r.delivery.outputs.length&&!ruleFormTargets.length){
    ruleFormTargets=normalizeRuleTargetDrafts(r);
  }

  let o='<div class="card" id="rule-form-card"><div class="card-header"><h3>'+esc(title)+'</h3></div><div class="card-body">';
  o+='<p style="color:var(--text-secondary);font-size:13px;margin-bottom:14px">Rules apply logging overrides to matching requests (e.g. change level, enable capture, and route matching traffic to specific delivery outputs).</p>';
  if(isEdit) o+='<input type="hidden" id="rule-edit-id" value="'+esc(r.id)+'" />';
  o+='<div class="fg-row">';
  o+=fg('rule-id','Rule ID',fInput('rule-id','text',r.id||'','placeholder="e.g. debug-api"'+(isEdit?' readonly':'')));
  o+=fg('rule-enabled','Enabled',fSel('rule-enabled',[{v:'true',l:'Enabled'},{v:'false',l:'Disabled'}],r.enabled===false?'false':'true'));
  o+='</div>';
  o+='<h4 style="font-size:13px;font-weight:600;margin:16px 0 8px;color:var(--text-secondary)">Match Conditions</h4>';
  o+='<div class="fg-row">';
  o+=fg('rule-path','Path Pattern',fInput('rule-path','text',pathVal,'placeholder="/api/*"'),'Glob-style path match. Comma-separate for multiple.');
  o+=fg('rule-method','Method',fInput('rule-method','text',methodVal,'placeholder="GET, POST"'),'Comma-separated HTTP methods');
  o+='</div>';
  o+='<div class="fg-row">';
  o+=fg('rule-clientip','Client IP / CIDR',fInput('rule-clientip','text',clientIpVal,'placeholder="10.0.0.0/8"'),'Optional IP/CIDR filter');
  o+=fg('rule-headers','Headers (JSON)',fInput('rule-headers','text',headerVal,'placeholder="e.g. {x-env: staging}"'),'Optional header match, JSON object');
  o+='</div>';
  o+='<h4 style="font-size:13px;font-weight:600;margin:16px 0 8px;color:var(--text-secondary)">Override Config</h4>';
  o+=fg('rule-level','Override Level',fSel('rule-level',[{v:'',l:'No override'},{v:'debug',l:'Debug'},{v:'info',l:'Info'},{v:'warn',l:'Warn'},{v:'error',l:'Error'}],lvl));
  o+=fg('rule-config','Additional Config (JSON)',fArea('rule-config',cfgStr,4),'Optional JSON override for this rule');
  o+='<div id="rule-target-editor">'+renderRuleTargetEditor()+'</div>';
  o+='<div class="form-actions">';
  o+='<button class="btn btn-sm" id="rule-preview">Preview Matches & Outputs</button>';
  o+='<button class="btn btn-primary" id="'+saveId+'">'+esc(saveLabel)+'</button>';
  o+='<button class="btn" id="'+cancelId+'">Cancel</button>';
  o+='</div>';
  o+='<div id="rule-preview-panel">'+renderRulePreviewPanel()+'</div>';
  o+='</div></div>';
  return o;
}
function renderAddRuleForm(){return renderRuleForm('add');}
function renderEditRuleForm(rule){return renderRuleForm('edit',rule);}

/* ── Reactive Outputs / Reuse State ── */
let showAddDest=false, showReuseForm=null;
`);
}
