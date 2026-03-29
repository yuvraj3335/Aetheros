import { normalizeOperatorUiScript } from './utils.js';

export function getOperatorUiWorkflowScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── YAML Serializer ── */
function toYaml(obj,ind){
  let pad='';for(let i=0;i<(ind||0);i++)pad+='  ';
  let lines=[];
  if(Array.isArray(obj)){
    obj.forEach(function(item){
      if(item!==null&&typeof item==='object'){
        let keys=Object.keys(item);
        if(keys.length>0){
          lines.push(pad+'- '+keys[0]+': '+yVal(item[keys[0]]));
          for(let k=1;k<keys.length;k++){
            let val=item[keys[k]];
            if(val!==null&&typeof val==='object'){lines.push(pad+'  '+keys[k]+':');lines.push(toYaml(val,(ind||0)+2));}
            else lines.push(pad+'  '+keys[k]+': '+yVal(val));
          }
        }else lines.push(pad+'- {}');
      }else lines.push(pad+'- '+yVal(item));
    });
  }else if(obj!==null&&typeof obj==='object'){
    Object.keys(obj).forEach(function(key){
      let val=obj[key];if(val===undefined)return;
      if(val!==null&&typeof val==='object'){lines.push(pad+key+':');lines.push(toYaml(val,(ind||0)+1));}
      else lines.push(pad+key+': '+yVal(val));
    });
  }
  return lines.join('\n');
}
function yVal(v){
  if(v===null||v===undefined)return'null';
  if(typeof v==='boolean')return v?'true':'false';
  if(typeof v==='number')return String(v);
  let s=String(v);
  if(!s||/[:#{},"| >&*?!%@]/.test(s)||s.indexOf("'")>=0||s.indexOf('[')>=0||s.indexOf(']')>=0||s==='true'||s==='false'||s==='null'||s.trim()!==s)
    return"'"+s.replace(/'/g,"''")+"'";
  return s;
}

/* ── Form Helpers ── */
function hasWzVal(id){return Object.prototype.hasOwnProperty.call(wzData,id);}
function wzVal(id,def){return hasWzVal(id)?String(wzData[id]):def;}
function wzChk(id,def){return hasWzVal(id)?!!wzData[id]:def;}
function gVal(id){
  let el=document.getElementById(id);
  if(el)return el.value;
  return hasWzVal(id)?String(wzData[id]):'';
}
function gChk(id){
  let el=document.getElementById(id);
  if(el)return!!el.checked;
  return hasWzVal(id)?!!wzData[id]:false;
}
function gNum(id,def){let v=Number(gVal(id));return isNaN(v)?def:v;}
function fg(id,label,input,hint){
  return'<div class="fg" id="fg-'+id+'"><label for="'+id+'">'+esc(label)+'</label>'
    +input+(hint?'<div class="hint">'+esc(hint)+'</div>':'')+'</div>';
}
function fInput(id,type,val,attrs){return'<input type="'+type+'" id="'+id+'" value="'+esc(val||'')+'"'+(attrs||'')+' />';}
function fSel(id,opts,val){let h='<select id="'+id+'">';opts.forEach(function(o){let v=typeof o==='string'?o:o.v;let l=typeof o==='string'?o:o.l;h+='<option value="'+esc(v)+'"'+(v===val?' selected':'')+'>'+esc(l)+'</option>';});return h+'</select>';}
function fToggle(id,label,checked){return'<div class="toggle-row"><label class="toggle"><input type="checkbox" id="'+id+'"'+(checked?' checked':'')+' /><span class="slider"></span></label><span class="toggle-label">'+esc(label)+'</span></div>';}
function fArea(id,val,rows){return'<textarea id="'+id+'" rows="'+(rows||3)+'">'+esc(val||'')+'</textarea>';}
function secretHint(){return'<div class="secret-hint">For security, reference secrets via environment variable names (e.g. DD_API_KEY). PlugCore resolves them at startup.</div>';}
function captureWizardInputs(){
  document.querySelectorAll('input[id^="wz-"], select[id^="wz-"], textarea[id^="wz-"]').forEach(function(el){
    wzData[el.id]=el.type==='checkbox'?!!el.checked:el.value;
  });
}
function resetWizardState(){wzData={};wzStep=0;}
function setSectionVisible(id,show){let el=document.getElementById(id);if(el)el.style.display=show?'':'none';}
function splitCsv(raw,transform){
  if(!raw)return[];
  return raw.split(',').map(function(part){
    let val=part.trim();
    if(!val)return'';
    return transform?transform(val):val;
  }).filter(Boolean);
}
function parseLooseStringPairs(raw){
  if(!raw)return undefined;
  let out={};
  raw.split(',').forEach(function(part){
    let entry=part.trim();
    if(!entry)return;
    let idx=entry.indexOf('=');
    if(idx<=0||idx===entry.length-1)return;
    let key=entry.slice(0,idx).trim();
    let value=entry.slice(idx+1).trim();
    if(!key||!value)return;
    out[key]=value;
  });
  return Object.keys(out).length?out:undefined;
}
function parseLooseJsonObject(raw){
  if(!raw)return undefined;
  try{
    let parsed=JSON.parse(raw);
    return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:undefined;
  }catch(err){
    return undefined;
  }
}
function storedSinkState(prefix,valFn,chkFn){
  let sinkType=valFn(prefix+'-sink-type','');
  let current={type:sinkType||''};
  let routing={};
  let channels=splitCsv(valFn(prefix+'-sink-route-channels',''),function(v){return v.toLowerCase();});
  let events=splitCsv(valFn(prefix+'-sink-route-events',''),function(v){return v.toLowerCase();});
  let levels=splitCsv(valFn(prefix+'-sink-route-levels',''),function(v){return v.toLowerCase();});
  let outcomes=splitCsv(valFn(prefix+'-sink-route-outcomes',''),function(v){return v.toLowerCase();});
  if(channels.length)routing.channels=channels;
  if(events.length)routing.events=events;
  if(levels.length)routing.levels=levels;
  if(outcomes.length)routing.outcomes=outcomes;
  if(Object.keys(routing).length)current.routing=routing;
  let sinkConfig={};
  let profile=valFn(prefix+'-sink-profile','');
  if(profile)current.profile=profile;
  let url=valFn(prefix+'-sink-url','');
  if(url)sinkConfig.url=url;
  let format=valFn(prefix+'-sink-format','');
  if(format)sinkConfig.format=format;
  let compression=valFn(prefix+'-sink-compression','');
  if(compression)sinkConfig.compression=compression;
  let timeoutRaw=valFn(prefix+'-sink-timeout','');
  if(timeoutRaw)sinkConfig.timeoutMs=Number(timeoutRaw);
  let rawHeaders=valFn(prefix+'-sink-headers','');
  if(rawHeaders){
    current._rawHeaders=rawHeaders;
    let parsedHeaders=parseLooseStringPairs(rawHeaders);
    if(parsedHeaders)sinkConfig.headers=parsedHeaders;
  }
  let rawProfileJson=valFn(prefix+'-sink-profile-json','');
  if(rawProfileJson){
    current._rawProfileJson=rawProfileJson;
    let parsedProfileJson=parseLooseJsonObject(rawProfileJson);
    if(parsedProfileJson)sinkConfig.profileConfig=parsedProfileJson;
  }
  let authType=valFn(prefix+'-sink-auth','none');
  if(authType&&authType!=='none'){
    let auth={type:authType};
    let header=valFn(prefix+'-sink-auth-header','');
    let scheme=valFn(prefix+'-sink-auth-scheme','');
    if(authType==='bearer'){
      let tokenEnv=valFn(prefix+'-sink-auth-token-env','');
      if(tokenEnv)auth.tokenEnv=tokenEnv;
      if(header)auth.header=header;
      if(scheme)auth.scheme=scheme;
    }else if(authType==='basic'){
      let usernameEnv=valFn(prefix+'-sink-auth-username-env','');
      let passwordEnv=valFn(prefix+'-sink-auth-password-env','');
      if(usernameEnv)auth.usernameEnv=usernameEnv;
      if(passwordEnv)auth.passwordEnv=passwordEnv;
      if(header)auth.header=header;
    }else{
      let valueEnv=valFn(prefix+'-sink-auth-value-env','');
      if(header)auth.header=header;
      if(valueEnv)auth.valueEnv=valueEnv;
      if(scheme)auth.scheme=scheme;
    }
    sinkConfig.auth=auth;
  }
  if(chkFn(prefix+'-sink-tls-enabled',false)){
    let tls={};
    if(!chkFn(prefix+'-sink-tls-verify',true))tls.verify=false;
    [
      ['server-name','serverName'],
      ['ca-env','caEnv'],
      ['ca-file','caFile'],
      ['cert-env','certEnv'],
      ['cert-file','certFile'],
      ['key-env','keyEnv'],
      ['key-file','keyFile'],
      ['passphrase-env','passphraseEnv'],
      ['passphrase-file','passphraseFile']
    ].forEach(function(entry){
      let raw=valFn(prefix+'-sink-tls-'+entry[0],'');
      if(raw)tls[entry[1]]=raw;
    });
    if(Object.keys(tls).length)sinkConfig.tls=tls;
  }
  let rawConfigJson=valFn(prefix+'-sink-config-json','');
  if(rawConfigJson){
    current._rawConfigJson=rawConfigJson;
    if(!isBufferedHttpSinkType(sinkType)){
      let parsedConfigJson=parseLooseJsonObject(rawConfigJson);
      if(parsedConfigJson)sinkConfig=parsedConfigJson;
    }
  }
  if(Object.keys(sinkConfig).length)current.config=sinkConfig;
  return current;
}
function parseScalarValue(raw){
  if(/^(true|false)$/i.test(raw))return raw.toLowerCase()==='true';
  if(/^-?\\d+(?:\\.\\d+)?$/.test(raw))return Number(raw);
  return raw;
}
function parseKvPairs(id,label){
  let raw=gVal(id).trim();
  if(!raw){clearErr(id);return undefined;}
  let out={},invalid='';
  raw.split(',').forEach(function(part){
    if(invalid)return;
    let entry=part.trim();
    if(!entry)return;
    let idx=entry.indexOf('=');
    if(idx<=0||idx===entry.length-1){invalid=entry;return;}
    let key=entry.slice(0,idx).trim();
    let value=entry.slice(idx+1).trim();
    if(!key||!value){invalid=entry;return;}
    out[key]=parseScalarValue(value);
  });
  if(invalid){
    setErr(id,label+' must use comma-separated key=value pairs');
    return null;
  }
  clearErr(id);
  return out;
}
function buildRoutingConfig(prefix){
  let channels=splitCsv(gVal(prefix+'-channels'),function(v){return v.toLowerCase();});
  let events=splitCsv(gVal(prefix+'-events'),function(v){return v.toLowerCase();});
  let levels=splitCsv(gVal(prefix+'-levels'),function(v){return v.toLowerCase();});
  let outcomes=splitCsv(gVal(prefix+'-outcomes'),function(v){return v.toLowerCase();});
  if(!channels.length&&!events.length&&!levels.length&&!outcomes.length)return undefined;
  let routing={};
  if(channels.length)routing.channels=channels;
  if(events.length)routing.events=events;
  if(levels.length)routing.levels=levels;
  if(outcomes.length)routing.outcomes=outcomes;
  return routing;
}
function buildAuthConfig(prefix){
  let type=gVal(prefix+'-auth');
  clearErr(prefix+'-auth-token-env');clearErr(prefix+'-auth-username-env');clearErr(prefix+'-auth-password-env');clearErr(prefix+'-auth-header');clearErr(prefix+'-auth-value-env');
  if(!type||type==='none')return undefined;
  let header=gVal(prefix+'-auth-header').trim();
  let scheme=gVal(prefix+'-auth-scheme').trim();
  if(type==='bearer'){
    let tokenEnv=gVal(prefix+'-auth-token-env').trim();
    if(!tokenEnv){setErr(prefix+'-auth-token-env','Token environment variable is required');return null;}
    let bearer={type:'bearer',tokenEnv:tokenEnv};
    if(header)bearer.header=header;
    if(scheme)bearer.scheme=scheme;
    return bearer;
  }
  if(type==='basic'){
    let usernameEnv=gVal(prefix+'-auth-username-env').trim();
    let passwordEnv=gVal(prefix+'-auth-password-env').trim();
    let ok=true;
    if(!usernameEnv){setErr(prefix+'-auth-username-env','Username environment variable is required');ok=false;}
    if(!passwordEnv){setErr(prefix+'-auth-password-env','Password environment variable is required');ok=false;}
    if(!ok)return null;
    let basic={type:'basic',usernameEnv:usernameEnv,passwordEnv:passwordEnv};
    if(header)basic.header=header;
    return basic;
  }
  let valueEnv=gVal(prefix+'-auth-value-env').trim();
  if(!header){setErr(prefix+'-auth-header','Header name is required');return null;}
  if(!valueEnv){setErr(prefix+'-auth-value-env','Header value environment variable is required');return null;}
  let custom={type:'header',header:header,valueEnv:valueEnv};
  if(scheme)custom.scheme=scheme;
  return custom;
}
function nextOutputId(cfg,transport){
  let outputs=cfg.outputs||{};
  let count=((outputs[transport]&&outputs[transport].length)||0)+1;
  if(transport==='otlp')return'otlp-dest-'+count;
  if(transport==='sinks')return'sink-dest-'+count;
  return'http-dest-'+count;
}
function syncDestinationWorkflowFields(){
  syncPartnerWorkflow('wz');
  let wzType=gVal('wz-dest-type')||'none';
  setSectionVisible('wz-http-fields',wzType==='http');
  setSectionVisible('wz-otlp-fields',wzType==='otlp');
  setSectionVisible('wz-sink-fields',wzType==='sinks');
  setSectionVisible('wz-auth-fields',wzType==='http'||wzType==='otlp');
  setSectionVisible('wz-routing-fields',wzType==='http'||wzType==='otlp');
  syncAuthFields('wz');
  syncSinkFields('wz');
  syncPartnerWorkflow('ad');
  let adType=gVal('ad-type')||'http';
  setSectionVisible('ad-http-fields',adType==='http');
  setSectionVisible('ad-otlp-fields',adType==='otlp');
  setSectionVisible('ad-sink-fields',adType==='sinks');
  setSectionVisible('ad-auth-fields',adType==='http'||adType==='otlp');
  setSectionVisible('ad-routing-fields',adType==='http'||adType==='otlp');
  syncAuthFields('ad');
  syncSinkFields('ad');
  syncAuthFields('ru');
  syncTlsFields('ru');
  syncSinkFields('ru');
}
function syncAuthFields(prefix){
  let type=gVal(prefix+'-auth')||'none';
  setSectionVisible(prefix+'-auth-bearer',type==='bearer');
  setSectionVisible(prefix+'-auth-basic',type==='basic');
  setSectionVisible(prefix+'-auth-header-row',type!=='none');
  setSectionVisible(prefix+'-auth-value-row',type==='header');
  setSectionVisible(prefix+'-auth-scheme-row',type==='header'||type==='bearer');
}
function syncTlsFields(prefix){
  setSectionVisible(prefix+'-tls-fields',gChk(prefix+'-tls-enabled'));
}
function syncSinkFields(prefix){
  let sinkType=gVal(prefix+'-sink-type')||'';
  setSectionVisible(prefix+'-sink-buffered-fields',isBufferedHttpSinkType(sinkType));
  setSectionVisible(prefix+'-sink-custom-fields',!!sinkType&&!isBufferedHttpSinkType(sinkType));
  syncAuthFields(prefix+'-sink');
  syncTlsFields(prefix+'-sink');
}
function hasOwnKeys(value){
  return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length>0;
}
function parseStringPairs(id,label){
  let value=parseKvPairs(id,label);
  if(value===null||value===undefined)return value;
  let out={};
  Object.keys(value).forEach(function(key){out[key]=String(value[key]);});
  return out;
}
function parseJsonObjectField(id,label){
  let raw=gVal(id).trim();
  if(!raw){clearErr(id);return undefined;}
  try{
    let parsed=JSON.parse(raw);
    if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)){
      setErr(id,label+' must be a JSON object');
      return null;
    }
    clearErr(id);
    return parsed;
  }catch(err){
    setErr(id,label+' must be valid JSON');
    return null;
  }
}
function authSummary(auth){
  if(!auth||!auth.type)return'none';
  if(auth.type==='bearer')return'Bearer'+(auth.tokenEnv?' via '+auth.tokenEnv:'');
  if(auth.type==='basic')return'Basic auth';
  return'Custom header '+(auth.header||'');
}
function tlsSummary(tls){
  if(!tls||!hasOwnKeys(tls))return'platform defaults';
  let parts=[];
  if(tls.verify===false)parts.push('verify off');
  if(tls.serverName)parts.push('sni');
  if(tls.caEnv||tls.caFile)parts.push('custom ca');
  if(tls.certEnv||tls.certFile||tls.keyEnv||tls.keyFile)parts.push('mTLS');
  return parts.length?parts.join(', '):'custom TLS';
}
function secretPostureBadge(posture){
  if(!posture)return'<span class="badge badge-muted">none</span>';
  let cls=posture.status==='healthy'?'success':'error';
  let issues=posture.issueCount||0;
  let label=posture.status==='healthy'?'healthy':issues+' issue'+(issues===1?'':'s');
  return'<span class="badge badge-'+cls+'">'+esc(label)+'</span>';
}
function secretComponentLabel(component){
  return component==='auth'?'Auth':'TLS';
}
function secretPostureBody(posture,compact){
  if(!posture)return'';
  let wrapStyle=compact?'margin-top:10px':'margin-top:12px;padding-top:12px;border-top:1px solid var(--border-light)';
  let o='<div style="'+wrapStyle+'">';
  o+='<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">'+secretPostureBadge(posture)+'<span style="font-size:12px;color:var(--text-secondary)">'+esc(posture.summary||'Credential posture available')+'</span></div>';
  if(posture.components&&posture.components.length){
    o+='<div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:4px">';
    posture.components.forEach(function(component){
      let count=component.issues&&component.issues.length?component.issues.length+' issue'+(component.issues.length===1?'':'s'):'healthy';
      o+=tag(secretComponentLabel(component.component)+': '+count,component.status==='healthy'?'success':'warning');
    });
    o+='</div>';
  }
  if(posture.remediation&&posture.remediation.length){
    o+='<div style="margin-top:8px;font-size:12px;color:var(--text-secondary)">'+esc(posture.remediation[0])+'</div>';
  }
  return o+'</div>';
}
function secretPostureCell(posture){
  if(!posture)return'<span class="badge badge-muted">none</span>';
  let o=secretPostureBadge(posture);
  if(posture.status==='degraded'&&posture.remediation&&posture.remediation.length){
    o+='<div class="text-muted" style="font-size:11px;margin-top:4px">'+esc(posture.remediation[0])+'</div>';
  }
  return o;
}
function runtimeSecretReferenceHealth(){
  return S.plugin&&S.plugin.runtime&&S.plugin.runtime.secretReferenceHealth
    ? S.plugin.runtime.secretReferenceHealth
    : null;
}
function collectDestinationSecretEntries(rt){
  let entries=[];
  if(!rt||!rt.channels)return entries;
  ['default','audit'].forEach(function(channel){
    let ch=rt.channels[channel];
    if(!ch)return;
    ((ch.http&&ch.http.destinations)||[]).forEach(function(dest){
      if(dest.secretPosture)entries.push({label:channel.toUpperCase()+' HTTP '+dest.id,posture:dest.secretPosture});
    });
    ((ch.otlp&&ch.otlp.destinations)||[]).forEach(function(dest){
      if(dest.secretPosture)entries.push({label:channel.toUpperCase()+' OTLP '+dest.id,posture:dest.secretPosture});
    });
    (ch.sinks||[]).forEach(function(sink){
      (sink.destinations||[]).forEach(function(dest){
        if(dest.secretPosture)entries.push({label:channel.toUpperCase()+' Sink '+(sink.id||'sink')+' / '+(dest.id||dest.url||'destination'),posture:dest.secretPosture});
      });
    });
  });
  return entries;
}
function collectReusableSecretEntries(){
  let health=runtimeSecretReferenceHealth();
  let reusable=health&&health.reusable?health.reusable:null;
  let entries=[];
  if(!reusable)return entries;
  if(reusable.remoteDefaults){
    if(reusable.remoteDefaults.http)entries.push({label:'HTTP remote defaults',posture:reusable.remoteDefaults.http});
    if(reusable.remoteDefaults.otlp)entries.push({label:'OTLP remote defaults',posture:reusable.remoteDefaults.otlp});
    Object.keys(reusable.remoteDefaults.sinks||{}).forEach(function(name){
      if(reusable.remoteDefaults.sinks[name])entries.push({label:'Sink defaults: '+name,posture:reusable.remoteDefaults.sinks[name]});
    });
  }
  if(reusable.templates&&reusable.templates.outputs){
    ['http','otlp','sinks'].forEach(function(transport){
      Object.keys(reusable.templates.outputs[transport]||{}).forEach(function(name){
        let posture=reusable.templates.outputs[transport][name];
        if(posture)entries.push({label:transport.toUpperCase()+' template: '+name,posture:posture});
      });
    });
  }
  return entries;
}
function renderSecretSummarySection(title,summary,entries){
  if(!summary||!summary.totalEntries)return'';
  let o='<div class="section"><h2>'+esc(title)+'</h2><div class="metric-grid">';
  o+=mc('Tracked Entries',fmtN(summary.totalEntries),'with auth/TLS secret refs',summary.status==='degraded'?'warning':'success');
  o+=mc('Degraded',fmtN(summary.degradedEntries),'need operator attention',summary.degradedEntries?'warning':'success');
  o+=mc('Issues',fmtN(summary.issueCount),'secret reference issues',summary.issueCount?'warning':'muted');
  o+='</div>';
  if(entries&&entries.length){
    o+='<div class="grid-2">';
    entries.slice(0,6).forEach(function(entry){
      o+=card(entry.label,secretPostureBody(entry.posture,false));
    });
    o+='</div>';
  }
  return o+'</div>';
}
function reusableSecretPosture(kind,name){
  let health=runtimeSecretReferenceHealth();
  let reusable=health&&health.reusable?health.reusable:null;
  if(!reusable)return null;
  if(kind==='remote-http')return reusable.remoteDefaults&&reusable.remoteDefaults.http?reusable.remoteDefaults.http:null;
  if(kind==='remote-otlp')return reusable.remoteDefaults&&reusable.remoteDefaults.otlp?reusable.remoteDefaults.otlp:null;
  if(kind==='remote-sink')return reusable.remoteDefaults&&reusable.remoteDefaults.sinks&&name?reusable.remoteDefaults.sinks[name]||null:null;
  if(kind==='template-http')return reusable.templates&&reusable.templates.outputs&&reusable.templates.outputs.http&&name?reusable.templates.outputs.http[name]||null:null;
  if(kind==='template-otlp')return reusable.templates&&reusable.templates.outputs&&reusable.templates.outputs.otlp&&name?reusable.templates.outputs.otlp[name]||null:null;
  if(kind==='template-sinks')return reusable.templates&&reusable.templates.outputs&&reusable.templates.outputs.sinks&&name?reusable.templates.outputs.sinks[name]||null:null;
  return null;
}
function configuredSinkType(cfg,output){
  if(!output)return'';
  if(output.type)return output.type;
  let templates=cfg&&cfg.templates&&cfg.templates.outputs&&cfg.templates.outputs.sinks?cfg.templates.outputs.sinks:{};
  let template=output.template&&templates[output.template]?templates[output.template]:null;
  return template&&template.type?template.type:'';
}
function sinkDefaultsForType(cfg,type){
  return cfg&&cfg.remoteDefaults&&cfg.remoteDefaults.sinks&&type&&cfg.remoteDefaults.sinks[type]
    ? cfg.remoteDefaults.sinks[type]
    : null;
}
function sinkDefaultHasUrl(cfg,type){
  let defaults=sinkDefaultsForType(cfg,type);
  let sinkConfig=defaults&&defaults.config&&typeof defaults.config==='object'&&!Array.isArray(defaults.config)?defaults.config:null;
  return !!(sinkConfig&&sinkConfig.url);
}
function countConfiguredOutputs(cfg,transport,sinkType){
  let total=0;
  [cfg,cfg&&cfg.audit].forEach(function(scope){
    let outputs=scope&&scope.outputs;
    if(!outputs||!outputs[transport]||!outputs[transport].length)return;
    if(transport!=='sinks'){total+=outputs[transport].length;return;}
    outputs.sinks.forEach(function(output){
      if(!sinkType||configuredSinkType(cfg,output)===sinkType)total++;
    });
  });
  return total;
}
function countOutputTemplateUsage(cfg,transport,name){
  let total=0;
  [cfg,cfg&&cfg.audit].forEach(function(scope){
    let outputs=scope&&scope.outputs&&scope.outputs[transport];
    if(outputs)outputs.forEach(function(output){if(output.template===name)total++;});
  });
  return total;
}
function countDeliveryTemplateUsage(cfg,name){
  let total=0;
  [cfg,cfg&&cfg.audit].forEach(function(scope){
    if(scope&&scope.delivery&&scope.delivery.template===name)total++;
  });
  return total;
}
function reusableTemplateOptions(transport){
  let cfg=curLoggingCfg();
  let templates=cfg.templates&&cfg.templates.outputs&&cfg.templates.outputs[transport]
    ? Object.keys(cfg.templates.outputs[transport]).sort()
    : [];
  return [{v:'',l:'No template'}].concat(templates.map(function(name){return{v:name,l:name};}));
}
function reusableDeliveryTemplateOptions(){
  let cfg=curLoggingCfg();
  let templates=cfg.templates&&cfg.templates.delivery?Object.keys(cfg.templates.delivery).sort():[];
  return [{v:'',l:'No template'}].concat(templates.map(function(name){return{v:name,l:name};}));
}
function cleanupReusableContainers(cfg){
  if(cfg.remoteDefaults){
    if(!cfg.remoteDefaults.http)delete cfg.remoteDefaults.http;
    if(!cfg.remoteDefaults.otlp)delete cfg.remoteDefaults.otlp;
    if(cfg.remoteDefaults.sinks&&!Object.keys(cfg.remoteDefaults.sinks).length)delete cfg.remoteDefaults.sinks;
    if(!Object.keys(cfg.remoteDefaults).length)delete cfg.remoteDefaults;
  }
  if(cfg.templates){
    if(cfg.templates.delivery&&!Object.keys(cfg.templates.delivery).length)delete cfg.templates.delivery;
    if(cfg.templates.redactionProfiles&&!Object.keys(cfg.templates.redactionProfiles).length)delete cfg.templates.redactionProfiles;
    if(cfg.templates.maskingProfiles&&!Object.keys(cfg.templates.maskingProfiles).length)delete cfg.templates.maskingProfiles;
    if(cfg.templates.outputs){
      if(cfg.templates.outputs.http&&!Object.keys(cfg.templates.outputs.http).length)delete cfg.templates.outputs.http;
      if(cfg.templates.outputs.otlp&&!Object.keys(cfg.templates.outputs.otlp).length)delete cfg.templates.outputs.otlp;
      if(cfg.templates.outputs.sinks&&!Object.keys(cfg.templates.outputs.sinks).length)delete cfg.templates.outputs.sinks;
      if(!Object.keys(cfg.templates.outputs).length)delete cfg.templates.outputs;
    }
    if(!cfg.templates.enrichmentProfiles||!Object.keys(cfg.templates.enrichmentProfiles).length)delete cfg.templates.enrichmentProfiles;
    if(!cfg.templates.processors||!Object.keys(cfg.templates.processors).length)delete cfg.templates.processors;
    if(!Object.keys(cfg.templates).length)delete cfg.templates;
  }
}
function defaultThresholdPolicy(){
  return {
    queueDepthPct:{warning:50,critical:90},
    spilloverDepthPct:{warning:1,critical:10},
    consecutiveFailures:{warning:3,critical:5},
    dropRatePct:{warning:1,critical:5,minEvents:100},
    replayLagMs:{warning:300000,critical:1800000},
    degradedDestinations:{warning:1,critical:2}
  };
}
function currentThresholdPolicy(channel){
  let policy=S.alerts&&S.alerts.policy&&S.alerts.policy.channels&&S.alerts.policy.channels[channel]
    ? S.alerts.policy.channels[channel]
    : null;
  return JSON.parse(JSON.stringify(policy||defaultThresholdPolicy()));
}
function thresholdAuditOverridesConfigured(){
  return !!(S.alerts&&S.alerts.policy&&S.alerts.policy.auditOverridesConfigured);
}
function cleanupThresholdContainers(cfg){
  if(cfg.delivery&&cfg.delivery.thresholds&&!hasOwnKeys(cfg.delivery.thresholds))delete cfg.delivery.thresholds;
  if(cfg.delivery&&!hasOwnKeys(cfg.delivery))delete cfg.delivery;
  if(cfg.audit&&cfg.audit.delivery&&cfg.audit.delivery.thresholds&&!hasOwnKeys(cfg.audit.delivery.thresholds))delete cfg.audit.delivery.thresholds;
  if(cfg.audit&&cfg.audit.delivery&&!hasOwnKeys(cfg.audit.delivery))delete cfg.audit.delivery;
  if(cfg.audit&&!hasOwnKeys(cfg.audit))delete cfg.audit;
}
function buildThresholdPolicyConfig(prefix){
  let ok=true;
  let policy={};
  function readPair(base,label,key,max){
    let warningId=prefix+'-'+base+'-warning';
    let criticalId=prefix+'-'+base+'-critical';
    let warningRaw=gVal(warningId).trim();
    let criticalRaw=gVal(criticalId).trim();
    let warning=Number(warningRaw), critical=Number(criticalRaw);
    if(!warningRaw||Number.isNaN(warning)||warning<0||(max!==undefined&&warning>max)){
      setErr(warningId,label+' warning must be '+(max!==undefined?'between 0 and '+max:'0 or greater'));
      ok=false;
    }else clearErr(warningId);
    if(!criticalRaw||Number.isNaN(critical)||critical<0||(max!==undefined&&critical>max)){
      setErr(criticalId,label+' critical must be '+(max!==undefined?'between 0 and '+max:'0 or greater'));
      ok=false;
    }else clearErr(criticalId);
    if(!Number.isNaN(warning)&&!Number.isNaN(critical)&&critical<warning){
      setErr(criticalId,label+' critical must be greater than or equal to warning');
      ok=false;
    }else if(criticalRaw&&!Number.isNaN(critical)&&(max===undefined||critical<=max)&&critical>=0)clearErr(criticalId);
    policy[key]={warning:warning,critical:critical};
  }
  readPair('queue-depth','Queue depth %','queueDepthPct',100);
  readPair('spillover-depth','Spillover depth %','spilloverDepthPct',100);
  readPair('consecutive-failures','Consecutive failures','consecutiveFailures');
  readPair('drop-rate','Drop rate %','dropRatePct',100);
  let minEventsId=prefix+'-drop-rate-min-events';
  let minEventsRaw=gVal(minEventsId).trim();
  let minEvents=Number(minEventsRaw);
  if(!minEventsRaw||Number.isNaN(minEvents)||minEvents<1){
    setErr(minEventsId,'Drop-rate minimum events must be 1 or greater');
    ok=false;
  }else{
    clearErr(minEventsId);
    policy.dropRatePct.minEvents=Math.round(minEvents);
  }
  readPair('replay-lag-minutes','Replay lag minutes','replayLagMs');
  if(policy.replayLagMs){
    policy.replayLagMs.warning=Math.round(policy.replayLagMs.warning*60000);
    policy.replayLagMs.critical=Math.round(policy.replayLagMs.critical*60000);
  }
  readPair('degraded-destinations','Degraded destinations','degradedDestinations');
  return ok?policy:null;
}
function renderAuthSection(prefix,auth){
  auth=auth||{};
  let type=auth.type||'none';
  return'<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)"><h4 style="font-size:13px;font-weight:600;margin-bottom:8px;color:var(--text-secondary)">Authentication</h4>'
    +secretHint()
    +fg(prefix+'-auth','Auth Type',fSel(prefix+'-auth',[{v:'none',l:'Not set'},{v:'bearer',l:'Bearer Token'},{v:'basic',l:'Basic Auth'},{v:'header',l:'Custom Header'}],type),'Reference secrets via environment variables or file paths')
    +'<div id="'+prefix+'-auth-bearer">'+fg(prefix+'-auth-token-env','Token Env Variable',fInput(prefix+'-auth-token-env','text',auth.tokenEnv||'','placeholder="LOG_TOKEN"'),'Environment variable containing the bearer token')+'</div>'
    +'<div id="'+prefix+'-auth-basic"><div class="fg-row">'
      +fg(prefix+'-auth-username-env','Username Env Variable',fInput(prefix+'-auth-username-env','text',auth.usernameEnv||'','placeholder="LOG_USER"'),'Environment variable containing the username')
      +fg(prefix+'-auth-password-env','Password Env Variable',fInput(prefix+'-auth-password-env','text',auth.passwordEnv||'','placeholder="LOG_PASSWORD"'),'Environment variable containing the password')
    +'</div></div>'
    +'<div id="'+prefix+'-auth-header-row">'+fg(prefix+'-auth-header','Header Name',fInput(prefix+'-auth-header','text',auth.header||'authorization','placeholder="authorization"'),'Required for custom-header auth; optional override for bearer/basic')+'</div>'
    +'<div id="'+prefix+'-auth-value-row">'+fg(prefix+'-auth-value-env','Header Value Env Variable',fInput(prefix+'-auth-value-env','text',auth.valueEnv||'','placeholder="LOG_HEADER_VALUE"'),'Environment variable containing the header value')+'</div>'
    +'<div id="'+prefix+'-auth-scheme-row">'+fg(prefix+'-auth-scheme','Auth Scheme (optional)',fInput(prefix+'-auth-scheme','text',auth.scheme||'','placeholder="Bearer"'),'Optional scheme prefix for bearer or custom-header auth')+'</div>'
    +'</div>';
}
function renderTlsSection(prefix,tls){
  tls=tls||{};
  let enabled=hasOwnKeys(tls);
  return'<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)"><h4 style="font-size:13px;font-weight:600;margin-bottom:8px;color:var(--text-secondary)">Transport Security</h4>'
    +fToggle(prefix+'-tls-enabled','Customize TLS / mTLS defaults',enabled)
    +'<div id="'+prefix+'-tls-fields">'
    +fToggle(prefix+'-tls-verify','Verify server certificates',tls.verify!==false)
    +fg(prefix+'-tls-server-name','Server Name Override',fInput(prefix+'-tls-server-name','text',tls.serverName||'','placeholder="collector.internal"'),'Override the SNI / certificate host name when required')
    +'<div class="fg-row">'
      +fg(prefix+'-tls-ca-env','CA Bundle Env Variable',fInput(prefix+'-tls-ca-env','text',tls.caEnv||'','placeholder="LOG_CA_PEM"'),'Environment variable with the custom CA bundle PEM')
      +fg(prefix+'-tls-ca-file','CA Bundle File',fInput(prefix+'-tls-ca-file','text',tls.caFile||'','placeholder="/etc/ssl/private/log-ca.pem"'),'Path to a custom CA bundle PEM file')
    +'</div>'
    +'<div class="fg-row">'
      +fg(prefix+'-tls-cert-env','Client Cert Env Variable',fInput(prefix+'-tls-cert-env','text',tls.certEnv||'','placeholder="LOG_CLIENT_CERT"'),'Environment variable with the client certificate PEM')
      +fg(prefix+'-tls-cert-file','Client Cert File',fInput(prefix+'-tls-cert-file','text',tls.certFile||'','placeholder="/etc/ssl/private/client.crt"'),'Path to a client certificate PEM file')
    +'</div>'
    +'<div class="fg-row">'
      +fg(prefix+'-tls-key-env','Client Key Env Variable',fInput(prefix+'-tls-key-env','text',tls.keyEnv||'','placeholder="LOG_CLIENT_KEY"'),'Environment variable with the client key PEM')
      +fg(prefix+'-tls-key-file','Client Key File',fInput(prefix+'-tls-key-file','text',tls.keyFile||'','placeholder="/etc/ssl/private/client.key"'),'Path to a client key PEM file')
    +'</div>'
    +'<div class="fg-row">'
      +fg(prefix+'-tls-passphrase-env','Key Passphrase Env Variable',fInput(prefix+'-tls-passphrase-env','text',tls.passphraseEnv||'','placeholder="LOG_CLIENT_KEY_PASSPHRASE"'),'Environment variable with the client-key passphrase')
      +fg(prefix+'-tls-passphrase-file','Key Passphrase File',fInput(prefix+'-tls-passphrase-file','text',tls.passphraseFile||'','placeholder="/run/secrets/log-passphrase"'),'Path to a file containing the client-key passphrase')
    +'</div></div></div>';
}
function renderRoutingSection(prefix,routing){
  routing=routing||{};
  return'<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)"><h4 style="font-size:13px;font-weight:600;margin-bottom:8px;color:var(--text-secondary)">Routing (optional)</h4>'
    +'<div class="fg-row">'
      +fg(prefix+'-route-channels','Channels',fInput(prefix+'-route-channels','text',(routing.channels||[]).join(', '),'placeholder="http, audit"'),'Comma-separated channel selectors')
      +fg(prefix+'-route-events','Events',fInput(prefix+'-route-events','text',(routing.events||[]).join(', '),'placeholder="http.response, http.error"'),'Comma-separated event selectors')
    +'</div>'
    +'<div class="fg-row">'
      +fg(prefix+'-route-levels','Levels',fInput(prefix+'-route-levels','text',(routing.levels||[]).join(', '),'placeholder="warn, error"'),'Comma-separated log levels')
      +fg(prefix+'-route-outcomes','Outcomes',fInput(prefix+'-route-outcomes','text',(routing.outcomes||[]).join(', '),'placeholder="success, failure"'),'Comma-separated request outcomes')
    +'</div></div>';
}
function buildTlsConfig(prefix){
  if(!gChk(prefix+'-tls-enabled'))return undefined;
  let tls={};
  if(!gChk(prefix+'-tls-verify'))tls.verify=false;
  ['server-name','ca-env','ca-file','cert-env','cert-file','key-env','key-file','passphrase-env','passphrase-file'].forEach(function(field){
    let raw=gVal(prefix+'-tls-'+field).trim();
    if(!raw)return;
    let key=field.replace(/-([a-z])/g,function(_,ch){return ch.toUpperCase();});
    tls[key]=raw;
  });
  return Object.keys(tls).length?tls:undefined;
}
function buildSinkReusableConfig(prefix){
  let type=gVal(prefix+'-sink-type').trim();
  if(!type){
    clearErr(prefix+'-sink-type');
    return {};
  }
  clearErr(prefix+'-sink-type');
  let config={type:type};
  let routing=buildRoutingConfig(prefix+'-sink-route');
  if(routing)config.routing=routing;
  let profile=gVal(prefix+'-sink-profile').trim();
  if(profile)config.profile=profile;
  if(isBufferedHttpSinkType(type)){
    let headers=parseStringPairs(prefix+'-sink-headers','Headers');
    if(headers===null)return null;
    let auth=buildAuthConfig(prefix+'-sink');
    if(auth===null)return null;
    let tls=buildTlsConfig(prefix+'-sink');
    let sinkConfig={};
    let url=gVal(prefix+'-sink-url').trim();
    if(url)sinkConfig.url=url;
    let format=gVal(prefix+'-sink-format');
    if(format)sinkConfig.format=format;
    let compression=gVal(prefix+'-sink-compression');
    if(compression)sinkConfig.compression=compression;
    let timeoutRaw=gVal(prefix+'-sink-timeout').trim();
    if(timeoutRaw)sinkConfig.timeoutMs=gNum(prefix+'-sink-timeout',0);
    if(headers&&headers!==undefined)sinkConfig.headers=headers;
    if(auth)sinkConfig.auth=auth;
    if(tls)sinkConfig.tls=tls;
    let profileJson=parseJsonObjectField(prefix+'-sink-profile-json','Partner-specific JSON');
    if(profileJson===null)return null;
    if(profileJson)sinkConfig.profileConfig=profileJson;
    if(hasOwnKeys(sinkConfig))config.config=sinkConfig;
  }else{
    let customConfig=parseJsonObjectField(prefix+'-sink-config-json','Custom sink config JSON');
    if(customConfig===null)return null;
    if(customConfig)config.config=customConfig;
  }
  return config;
}
function buildReusableOutputConfig(prefix,transport){
  if(transport==='sinks'){
    return buildSinkReusableConfig(prefix);
  }
  let headers=parseStringPairs(prefix+'-headers','Headers');
  if(headers===null)return null;
  let auth=buildAuthConfig(prefix);
  if(auth===null)return null;
  let tls=buildTlsConfig(prefix);
  let routing=buildRoutingConfig(prefix+'-route');
  let timeoutRaw=gVal(prefix+'-timeout').trim();
  let config={};
  let url=gVal(prefix+'-url').trim();
  if(url)config.url=url;
  if(timeoutRaw)config.timeoutMs=gNum(prefix+'-timeout',0);
  let compression=gVal(prefix+'-compression');
  if(compression)config.compression=compression;
  if(headers&&headers!==undefined)config.headers=headers;
  if(auth)config.auth=auth;
  if(tls)config.tls=tls;
  if(routing)config.routing=routing;
  if(transport==='http'){
    let profile=gVal(prefix+'-profile');
    let format=gVal(prefix+'-format');
    let partnerJson=parseJsonObjectField(prefix+'-vendor-json','Partner-specific JSON');
    if(partnerJson===null)return null;
    if(profile)config.profile=profile;
    if(format)config.format=format;
    if(partnerJson){
      if(profile==='datadog')config.datadog=partnerJson;
      else config.profileConfig=partnerJson;
    }
  }else{
    let protocol=gVal(prefix+'-protocol');
    if(protocol)config.protocol=protocol;
    let attrs=parseKvPairs(prefix+'-resource-attrs','Resource attributes');
    if(attrs===null)return null;
    if(attrs&&attrs!==undefined)config.resourceAttributes=attrs;
    let scopeName=gVal(prefix+'-scope-name').trim();
    let scopeVersion=gVal(prefix+'-scope-version').trim();
    if(scopeName)config.scopeName=scopeName;
    if(scopeVersion)config.scopeVersion=scopeVersion;
  }
  return config;
}
function buildDeliveryTemplateConfig(prefix){
  let config={};
  let queue={},batch={},retry={},spillover={};
  let queueMaxItems=gVal(prefix+'-queue-max-items').trim();
  let queueMaxBytes=gVal(prefix+'-queue-max-bytes').trim();
  let queueOverflow=gVal(prefix+'-queue-overflow');
  let queueBlock=gVal(prefix+'-queue-block-timeout').trim();
  if(queueMaxItems)queue.maxItems=gNum(prefix+'-queue-max-items',0);
  if(queueMaxBytes)queue.maxBytes=gNum(prefix+'-queue-max-bytes',0);
  if(queueOverflow)queue.overflow=queueOverflow;
  if(queueBlock)queue.blockTimeoutMs=gNum(prefix+'-queue-block-timeout',0);
  if(Object.keys(queue).length)config.queue=queue;
  let batchMaxItems=gVal(prefix+'-batch-max-items').trim();
  let batchMaxBytes=gVal(prefix+'-batch-max-bytes').trim();
  let batchFlush=gVal(prefix+'-batch-flush').trim();
  if(batchMaxItems)batch.maxItems=gNum(prefix+'-batch-max-items',0);
  if(batchMaxBytes)batch.maxBytes=gNum(prefix+'-batch-max-bytes',0);
  if(batchFlush)batch.flushIntervalMs=gNum(prefix+'-batch-flush',0);
  if(Object.keys(batch).length)config.batch=batch;
  let retryMaxAttempts=gVal(prefix+'-retry-max-attempts').trim();
  let retryInitialDelay=gVal(prefix+'-retry-initial-delay').trim();
  let retryMaxDelay=gVal(prefix+'-retry-max-delay').trim();
  let retryStatusCodes=splitCsv(gVal(prefix+'-retry-status-codes').trim(),function(v){return Number(v);}).filter(function(v){return !isNaN(v);});
  if(retryMaxAttempts)retry.maxAttempts=gNum(prefix+'-retry-max-attempts',0);
  if(retryInitialDelay)retry.initialDelayMs=gNum(prefix+'-retry-initial-delay',0);
  if(retryMaxDelay)retry.maxDelayMs=gNum(prefix+'-retry-max-delay',0);
  if(retryStatusCodes.length)retry.statusCodes=retryStatusCodes;
  if(Object.keys(retry).length)config.retry=retry;
  if(gChk(prefix+'-spill-enabled')){
    spillover.enabled=true;
    let spillPath=gVal(prefix+'-spill-path').trim();
    let spillMaxItems=gVal(prefix+'-spill-max-items').trim();
    let spillMaxBytes=gVal(prefix+'-spill-max-bytes').trim();
    if(spillPath)spillover.path=spillPath;
    if(spillMaxItems)spillover.maxItems=gNum(prefix+'-spill-max-items',0);
    if(spillMaxBytes)spillover.maxBytes=gNum(prefix+'-spill-max-bytes',0);
    if(gChk(prefix+'-spill-purge'))spillover.purgeOnStartup=true;
    config.spillover=spillover;
  }
  return config;
}

/* ── Config Merge ── */
function deepMerge(target,src){
  let out={};Object.keys(target).forEach(function(k){out[k]=target[k];});
  Object.keys(src).forEach(function(k){
    if(src[k]!==null&&typeof src[k]==='object'&&!Array.isArray(src[k])&&target[k]&&typeof target[k]==='object'&&!Array.isArray(target[k]))
      out[k]=deepMerge(target[k],src[k]);
    else out[k]=src[k];
  });
  return out;
}
function curLoggingCfg(){return(S.plugin&&S.plugin.config)?JSON.parse(JSON.stringify(S.plugin.config)):{};}

function ruleDeliverySummaryTags(summary){
  if(!summary||!summary.hasOverrides||!summary.outputs||!summary.outputs.length){
    return '<span class="text-muted">inherits base outputs</span>';
  }
  return summary.outputs.map(function(output){
    let label=(output.channel==='audit'?'AUDIT ':'DEFAULT ')+(output.transport||'').toUpperCase()+' ';
    label+=output.source==='template'
      ? ('template:'+output.displayName)
      : (output.displayName||output.destinationId||'-');
    return tag(label,output.source==='template'?'info':'');
  }).join(' ');
}

function ruleRoutingDraftValue(routing,key){
  return routing&&routing[key]&&routing[key].length?routing[key].join(', '):'';
}

function normalizeRuleTargetDrafts(rule){
  let outputs=rule&&rule.delivery&&rule.delivery.outputs?rule.delivery.outputs:[];
  return outputs.map(function(target){
    return {
      channel: target.channel||'default',
      transport: target.transport||'http',
      source: target.template?'template':'destination',
      destinationId: target.destinationId||'',
      template: target.template||'',
      routingChannels: ruleRoutingDraftValue(target.routing,'channels'),
      routingEvents: ruleRoutingDraftValue(target.routing,'events'),
      routingLevels: ruleRoutingDraftValue(target.routing,'levels'),
      routingOutcomes: ruleRoutingDraftValue(target.routing,'outcomes'),
    };
  });
}

function ruleConfiguredDestinationOptions(channel,transport){
  let cfg=curLoggingCfg();
  let scope=channel==='audit'&&cfg.audit?cfg.audit:cfg;
  let outputs=scope&&scope.outputs&&scope.outputs[transport]?scope.outputs[transport]:[];
  let labelPrefix=transport==='sinks'?'sink':transport;
  return [{v:'',l:'Choose '+labelPrefix+' destination'}].concat(outputs.map(function(output){
    let label=output.id||'(unnamed)';
    if(output.template)label+=' (template:'+output.template+')';
    else if(output.profile)label+=' ('+output.profile+')';
    else if(output.type)label+=' ('+output.type+')';
    return {v:output.id||'',l:label};
  }).filter(function(option){return !!option.v;}));
}

function ruleTemplateOptions(channel,transport){
  let cfg=curLoggingCfg();
  let scope=channel==='audit'&&cfg.audit?cfg.audit:cfg;
  let templates=scope&&scope.templates&&scope.templates.outputs&&scope.templates.outputs[transport]
    ? Object.keys(scope.templates.outputs[transport]).sort()
    : [];
  return [{v:'',l:'Choose reusable template'}].concat(templates.map(function(name){return{v:name,l:name};}));
}

function captureRuleTargetDraftsFromDom(){
  let cards=document.querySelectorAll('.rule-target-card');
  if(!cards.length)return ruleFormTargets;
  ruleFormTargets=Array.from(cards).map(function(card){
    let index=card.getAttribute('data-index');
    let get=function(field){
      let el=document.getElementById('rule-target-'+field+'-'+index);
      return el?el.value:'';
    };
    return {
      channel:get('channel')||'default',
      transport:get('transport')||'http',
      source:get('source')||'destination',
      destinationId:get('destination'),
      template:get('template'),
      routingChannels:get('routing-channels'),
      routingEvents:get('routing-events'),
      routingLevels:get('routing-levels'),
      routingOutcomes:get('routing-outcomes'),
    };
  });
  return ruleFormTargets;
}

function buildRuleDeliveryPayload(){
  captureRuleTargetDraftsFromDom();
  let outputs=[];
  for(let i=0;i<ruleFormTargets.length;i++){
    let target=ruleFormTargets[i];
    let baseId='rule-target-'+(target.source==='template'?'template':'destination')+'-'+i;
    if(target.source==='template'){
      if(!target.template){setErr(baseId,'Template is required');return null;}
      clearErr(baseId);
    }else{
      if(!target.destinationId){setErr(baseId,'Destination is required');return null;}
      clearErr(baseId);
    }
    let item={
      channel:target.channel||'default',
      transport:target.transport||'http',
    };
    if(target.source==='template')item.template=target.template;
    else item.destinationId=target.destinationId;
    let routing={};
    let channels=splitCsv(target.routingChannels,function(v){return v.toLowerCase();});
    let events=splitCsv(target.routingEvents,function(v){return v.toLowerCase();});
    let levels=splitCsv(target.routingLevels,function(v){return v.toLowerCase();});
    let outcomes=splitCsv(target.routingOutcomes,function(v){return v.toLowerCase();});
    if(channels.length)routing.channels=channels;
    if(events.length)routing.events=events;
    if(levels.length)routing.levels=levels;
    if(outcomes.length)routing.outcomes=outcomes;
    if(Object.keys(routing).length)item.routing=routing;
    outputs.push(item);
  }
  return outputs.length?{outputs:outputs}:undefined;
}

function renderRuleTargetEditor(){
  let targets=ruleFormTargets||[];
  let o='<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light)">';
  o+='<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px"><h4 style="font-size:13px;font-weight:600;color:var(--text-secondary)">Guided Delivery Intent</h4><button class="btn btn-sm btn-primary" id="rule-target-add">Add Target</button></div>';
  o+='<div class="card" style="margin-bottom:12px"><div class="card-body" style="padding:14px"><p style="font-size:13px;line-height:1.6;color:var(--text-secondary)">Attach matching traffic to specific configured destinations or reusable output templates without raw JSON. When you add targets for a transport, PlugCore restricts matching traffic for that transport to the selected targets on that channel. Unspecified transports keep inheriting the base policy.</p></div></div>';
  if(!targets.length){
    o+=empty('No rule-specific delivery targets yet. Matching traffic will inherit base outputs until you add one.');
  }else{
    targets.forEach(function(target,index){
      let channel=target.channel||'default';
      let transport=target.transport||'http';
      let source=target.source||'destination';
      o+='<div class="card rule-target-card" data-index="'+index+'" style="margin-bottom:12px"><div class="card-header"><h3>Target '+(index+1)+'</h3><button class="btn btn-sm btn-danger rule-target-remove" data-index="'+index+'">Remove</button></div><div class="card-body">';
      o+='<div class="fg-row">';
      o+=fg('rule-target-channel-'+index,'Log Channel',fSel('rule-target-channel-'+index,[{v:'default',l:'Default / HTTP logs'},{v:'audit',l:'Audit logs'}],channel),'Which PlugCore log channel should use this target');
      o+=fg('rule-target-transport-'+index,'Transport',fSel('rule-target-transport-'+index,[{v:'http',l:'HTTP'},{v:'otlp',l:'OTLP'},{v:'sinks',l:'Sink'}],transport),'Choose the remote output family to target');
      o+='</div>';
      o+='<div class="fg-row">';
      o+=fg('rule-target-source-'+index,'Source Type',fSel('rule-target-source-'+index,[{v:'destination',l:'Configured destination'},{v:'template',l:'Reusable template'}],source),'Select an existing destination or a reusable template');
      if(source==='template'){
        o+=fg('rule-target-template-'+index,'Reusable Template',fSel('rule-target-template-'+index,ruleTemplateOptions(channel,transport),target.template||''),'Templates are materialized only for matching rule traffic');
      }else{
        o+=fg('rule-target-destination-'+index,'Configured Destination',fSel('rule-target-destination-'+index,ruleConfiguredDestinationOptions(channel,transport),target.destinationId||''),'Choose one of the currently configured outputs for this channel/transport');
      }
      o+='</div>';
      o+='<div class="fg-row">';
      o+=fg('rule-target-routing-channels-'+index,'Route Channels',fInput('rule-target-routing-channels-'+index,'text',target.routingChannels||'','placeholder="http, audit"'),'Optional canonical log-channel filter');
      o+=fg('rule-target-routing-events-'+index,'Route Events',fInput('rule-target-routing-events-'+index,'text',target.routingEvents||'','placeholder="http.response, http.error"'),'Optional event-type filter');
      o+='</div>';
      o+='<div class="fg-row">';
      o+=fg('rule-target-routing-levels-'+index,'Route Levels',fInput('rule-target-routing-levels-'+index,'text',target.routingLevels||'','placeholder="warn, error"'),'Optional level filter');
      o+=fg('rule-target-routing-outcomes-'+index,'Route Outcomes',fInput('rule-target-routing-outcomes-'+index,'text',target.routingOutcomes||'','placeholder="success, failure"'),'Optional outcome filter');
      o+='</div>';
      o+='</div></div>';
    });
  }
  o+='</div>';
  return o;
}

function renderRuleTestPanel(result,title,closeId){
  let summaryByKey={};
  if(result&&result.deliverySummary&&result.deliverySummary.outputs){
    result.deliverySummary.outputs.forEach(function(output){summaryByKey[output.key]=output;});
  }
  let o='<div class="card" style="margin-top:16px"><div class="card-header"><h3>'+esc(title||'Rule Preview')+'</h3><button class="btn btn-sm" id="'+esc(closeId||'close-test-panel')+'" style="margin-left:auto">Close</button></div><div class="card-body">';
  o+='<p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">Tested against <strong>'+(result&&result.totalTested!==undefined?result.totalTested:0)+'</strong> recent inspector events. <strong>'+(result&&result.matchedEvents?result.matchedEvents.length:0)+'</strong> matched.</p>';
  o+='<div style="margin-bottom:12px"><strong style="font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--text-muted)">Resolved Delivery</strong><div style="margin-top:6px">'+ruleDeliverySummaryTags(result?result.deliverySummary:null)+'</div></div>';
  if(result&&result.outputMatches&&result.outputMatches.length){
    o+='<div class="table-wrap" style="margin-bottom:16px"><table class="tbl"><thead><tr><th>Target</th><th>Channel</th><th>Transport</th><th>Routing</th><th>Matches</th></tr></thead><tbody>';
    result.outputMatches.forEach(function(output){
      let resolved=summaryByKey[output.key]||null;
      let name=output.displayName||output.destinationId||output.template||'-';
      let meta=output.template?tag('template:'+output.template,'info'):(output.destinationId?tag(output.destinationId):'');
      o+='<tr><td><div style="font-weight:600">'+esc(name)+'</div><div style="margin-top:4px">'+meta+'</div></td><td>'+tag(output.channel==='audit'?'Audit':'Default',output.channel==='audit'?'warning':'info')+'</td><td>'+tag((output.transport||'-').toUpperCase())+'</td><td>'+routeTags(resolved?resolved.routing:null)+'</td><td>'+tag(String(output.matchCount||0),(output.matchCount||0)>0?'info':'')+'</td></tr>';
    });
    o+='</tbody></table></div>';
  }
  if(result&&result.matchedEvents&&result.matchedEvents.length){
    o+='<div class="table-wrap"><table class="tbl"><thead><tr><th>Type</th><th>Method</th><th>Path</th><th>Status</th><th>Matched Outputs</th></tr></thead><tbody>';
    result.matchedEvents.slice(0,50).forEach(function(evt){
      let tp=evt.eventType||evt['event.type']||evt.type||'-';
      let mt=evt.method||evt['http.method']||evt['http.request.method']||'-';
      let pt=evt.path||evt['url.path']||evt['http.target']||'-';
      let st=evt.statusCode||evt['http.status_code']||evt['http.response.status_code']||'-';
      let matched=evt.matchedOutputs&&evt.matchedOutputs.length
        ? evt.matchedOutputs.map(function(output){
          return tag(output.displayName||output.destinationId||output.template||'-',output.template?'info':'');
        }).join(' ')
        : '<span class="text-muted">none</span>';
      o+='<tr><td>'+tag(tp)+'</td><td><span class="mono">'+esc(mt)+'</span></td><td class="mono" style="font-size:11px">'+esc(pt)+'</td><td>'+esc(st)+'</td><td>'+matched+'</td></tr>';
    });
    o+='</tbody></table></div>';
    if(result.matchedEvents.length>50)o+='<p style="font-size:12px;color:var(--text-secondary);">Showing first 50 of '+result.matchedEvents.length+' matches.</p>';
  }else{
    o+=empty('No recent events matched this rule pattern.');
  }
  o+='</div></div>';
  return o;
}

function renderRulePreviewPanel(){
  if(rulePreviewLoading){
    return card('Rule Preview','<p class="text-muted">Testing current draft against recent inspector events...</p>');
  }
  if(rulePreviewResult){
    return renderRuleTestPanel(rulePreviewResult,'Draft Rule Preview','close-rule-preview-panel');
  }
  return '';
}

function clearRulePreviewState(){
  rulePreviewLoading=false;
  rulePreviewResult=null;
  let panel=document.getElementById('rule-preview-panel');
  if(panel)panel.innerHTML='';
}

function invalidateRulePreview(){
  if(!rulePreviewLoading&&!rulePreviewResult)return;
  clearRulePreviewState();
}

/* ── Preflight ── */
function preflightCtx(name){
  if(!preflightState[name])preflightState[name]={loading:false,result:null};
  return preflightState[name];
}
function resetPreflightCtx(name){
  let ctx=preflightCtx(name);
  ctx.loading=false;
  ctx.result=null;
}
function preflightStatusTag(status){
  let cls=status==='pass'?'success':status==='fail'?'error':status==='warn'?'warning':'';
  let label=status==='pass'?'passed':status==='fail'?'failed':status==='warn'?'warning':'skipped';
  return tag(label,cls);
}
function preflightCategoryTitle(name){
  if(name==='validation')return'Config Validation';
  if(name==='reusable')return'Reusable Config';
  if(name==='secrets')return'Credential Readiness';
  if(name==='spillover')return'Spillover Readiness';
  return'Destination Connectivity';
}
function renderPreflightChecks(checks){
  let o='';
  checks.forEach(function(check){
    o+='<div style="padding:12px 0;border-top:1px solid var(--border-light)">';
    o+='<div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap">';
    o+='<div><div style="font-weight:600">'+esc(check.label||'Check')+'</div><div class="text-muted" style="font-size:12px;margin-top:4px">'+esc(check.summary||'')+'</div></div>';
    o+='<div>'+preflightStatusTag(check.status)+'</div>';
    o+='</div>';
    if(check.details&&check.details.length){
      o+='<ul style="margin:10px 0 0 18px;color:var(--text-secondary);font-size:12px;line-height:1.5">';
      check.details.forEach(function(detail){o+='<li>'+esc(detail)+'</li>';});
      o+='</ul>';
    }
    if(check.remediation&&check.remediation.length){
      o+='<div style="margin-top:10px;font-size:12px;color:var(--text-secondary)"><strong style="color:var(--text-primary)">Next step:</strong> '+esc(check.remediation[0])+'</div>';
    }
    o+='</div>';
  });
  return o;
}
function renderPreflightResult(result){
  if(!result)return'';
  let o='<div style="margin-top:16px">';
  o+='<div class="metric-grid">';
  o+=mc('Readiness',result.ok?tag('ready','success'):tag('issues','error'),'Scope: '+esc(result.scope||'live'));
  o+=mc('Passed',fmtN(result.summary&&result.summary.passed!==undefined?result.summary.passed:0),'checks','success');
  o+=mc('Failed',fmtN(result.summary&&result.summary.failed!==undefined?result.summary.failed:0),'checks',result.summary&&result.summary.failed?'error':'muted');
  o+=mc('Warnings',fmtN(result.summary&&result.summary.warnings!==undefined?result.summary.warnings:0),'checks',result.summary&&result.summary.warnings?'warning':'muted');
  o+=mc('Checked',fmtTime(result.checkedAt),result.summary&&result.summary.connectivityChecksSkipped?String(result.summary.connectivityChecksSkipped)+' connectivity checks skipped by limit':'all requested checks completed');
  o+='</div>';
  ['validation','reusable','secrets','spillover','connectivity'].forEach(function(name){
    let category=result.categories?result.categories[name]:null;
    if(!category||!category.checks||!category.checks.length)return;
    let body='<div style="display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:4px">';
    body+='<div class="text-muted" style="font-size:12px">'+esc(category.summary||'')+'</div><div>'+preflightStatusTag(category.status)+'</div></div>';
    body+=renderPreflightChecks(category.checks);
    o+=card(preflightCategoryTitle(name),body);
  });
  o+='</div>';
  return o;
}
function renderPreflightSection(name,buttonId,title,description){
  let ctx=preflightCtx(name);
  let body='<p style="font-size:13px;line-height:1.6;color:var(--text-secondary);margin-bottom:14px">'+esc(description)+'</p>';
  body+='<div class="form-actions" style="margin-bottom:0">';
  body+='<button class="btn btn-primary btn-sm" id="'+buttonId+'"'+(ctx.loading?' disabled':'')+'>'+(ctx.loading?'Running Checks...':'Run Preflight Checks')+'</button>';
  body+='</div>';
  if(ctx.result)body+=renderPreflightResult(ctx.result);
  else if(ctx.loading)body+='<div style="margin-top:14px">'+empty('Running delivery readiness checks...')+'</div>';
  else body+='<div style="margin-top:14px">'+empty('Run preflight to verify reusable config, secret references, spillover, and remote destination connectivity before you apply.')+'</div>';
  return card(title,body);
}

/* ── Preview & Apply ── */
function showPreviewPanel(cfg,preservePreflight){
  formActive=true;
  privacyDraftConfig=JSON.parse(JSON.stringify(cfg));
  if(!preservePreflight)resetPreflightCtx('preview');
  let pluginCfg={plugins:{logging:cfg}};
  let json=JSON.stringify(pluginCfg,null,2);
  let yaml=toYaml(pluginCfg,0);
  let o='<div class="preview-panel" id="preview-box">';
  o+='<h3 style="margin-bottom:12px;font-size:15px;font-weight:700">Preview Configuration</h3>';
  o+='<div class="preview-tabs">';
  o+='<button class="preview-tab active" id="ptab-json">JSON</button>';
  o+='<button class="preview-tab" id="ptab-yaml">YAML</button>';
  o+='</div>';
  o+='<div class="preview-content" id="pview-json"><pre class="json-block"><code>'+esc(json)+'</code></pre></div>';
  o+='<div class="preview-content" id="pview-yaml" style="display:none"><pre class="json-block"><code>'+esc(yaml)+'</code></pre></div>';
  o+='<div style="margin-top:16px">'+fg('cfg-preview-summary','Change Summary',fInput('cfg-preview-summary','text',configChangeSummary,'placeholder="Summarize what this config change does (optional)"'),'Stored with the config revision so operators can understand why this change was applied')+'</div>';
  o+='<div style="margin-top:16px">'+renderPreflightSection('preview','btn-preview-preflight','Delivery Readiness','Run the real preflight checks against this draft before you apply it. PlugCore verifies reusable config, secret posture, spillover paths, and bounded destination connectivity diagnostics.')+'</div>';
  o+='<div class="form-actions">';
  o+='<button class="btn btn-primary" id="btn-apply">Apply Configuration</button>';
  o+='<button class="btn" id="btn-export">Download YAML</button>';
  o+='<button class="btn" id="btn-cancel-preview">Cancel</button>';
  o+='</div></div>';
  let target=document.getElementById('preview-target');
  if(target)target.innerHTML=o;
  let tjson=document.getElementById('ptab-json'),tyaml=document.getElementById('ptab-yaml');
  let vjson=document.getElementById('pview-json'),vyaml=document.getElementById('pview-yaml');
  if(tjson)tjson.addEventListener('click',function(){tjson.classList.add('active');tyaml.classList.remove('active');vjson.style.display='';vyaml.style.display='none';});
  if(tyaml)tyaml.addEventListener('click',function(){tyaml.classList.add('active');tjson.classList.remove('active');vjson.style.display='none';vyaml.style.display='';});
  let previewSummary=document.getElementById('cfg-preview-summary');
  if(previewSummary)previewSummary.addEventListener('input',function(){configChangeSummary=previewSummary.value;});
  let btnPreflight=document.getElementById('btn-preview-preflight');
  if(btnPreflight)btnPreflight.addEventListener('click',function(){
    preflightCtx('preview').loading=true;
    preflightCtx('preview').result=null;
    showPreviewPanel(cfg,true);
    runLoggingPreflight(cfg)
    .then(function(res){
      preflightCtx('preview').loading=false;
      if(res.ok&&res.body){
        preflightCtx('preview').result=res.body;
        showPreviewPanel(cfg,true);
        return;
      }
      showPreviewPanel(cfg,true);
      showToast('Preflight error: '+((res.body&&res.body.error)||'failed'));
    })
    .catch(function(err){
      preflightCtx('preview').loading=false;
      showPreviewPanel(cfg,true);
      showToast('Preflight error: '+err.message);
    });
  });
  let btnApply=document.getElementById('btn-apply');
  if(btnApply)btnApply.addEventListener('click',function(){
    let summary=gVal('cfg-preview-summary').trim();
    configChangeSummary=summary;
    btnApply.disabled=true;btnApply.textContent='Applying...';
    applyOperatorConfig(cfg,summary)
    .then(function(res){
      if(res.ok){showToast('Configuration applied successfully');resetPreflightCtx('preview');formActive=false;showAddDest=false;showReuseForm=null;showEpForm=null;showPtForm=null;showRpForm=null;showMpForm=null;
        showCfgEdit=false;configChangeSummary='';privacyDraftConfig=null;resetConfigHistoryDiff();
        return loadAll().then(function(){navigate();});}
      else{showToast('Validation error: '+(res.body.error||'unknown'));btnApply.disabled=false;btnApply.textContent='Apply Configuration';}
    })
    .catch(function(err){showToast('Error: '+err.message);btnApply.disabled=false;btnApply.textContent='Apply Configuration';});
  });
  let btnExport=document.getElementById('btn-export');
  if(btnExport)btnExport.addEventListener('click',function(){
    let blob=new Blob([yaml],{type:'text/yaml'});
    let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='plugcore-config.yaml';a.click();URL.revokeObjectURL(a.href);
  });
  let btnCancel=document.getElementById('btn-cancel-preview');
  if(btnCancel)btnCancel.addEventListener('click',function(){privacyDraftConfig=null;resetPreflightCtx('preview');if(target)target.innerHTML='';formActive=true;});
}

/* ── Validation ── */
function vRequired(id,label){let v=gVal(id).trim();if(!v){setErr(id,label+' is required');return false;}clearErr(id);return true;}
function vUrl(id,label){let v=gVal(id).trim();if(!v)return true;if(!/^https?:\/\//.test(v)){setErr(id,label+' must start with http:// or https://');return false;}clearErr(id);return true;}
function setErr(id,msg){let fg=document.getElementById('fg-'+id);if(fg){fg.classList.add('has-error');let ex=fg.querySelector('.ferr');if(!ex){let d=document.createElement('div');d.className='ferr';d.textContent=msg;fg.appendChild(d);}else ex.textContent=msg;}}
function clearErr(id){let fg=document.getElementById('fg-'+id);if(fg){fg.classList.remove('has-error');let ex=fg.querySelector('.ferr');if(ex)ex.remove();}}
function clearAllErr(){document.querySelectorAll('.fg.has-error').forEach(function(el){el.classList.remove('has-error');let ex=el.querySelector('.ferr');if(ex)ex.remove();});}
`);
}
