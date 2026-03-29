import { normalizeOperatorUiScript } from './utils.js';

export function getOperatorUiBindingScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Form Binding ── */
function bindForms(){
  document.querySelectorAll('[data-action]').forEach(function(b){b.addEventListener('click',handleAction);});
  let simSource=document.getElementById('sim-source-type');
  if(simSource)simSource.addEventListener('change',function(){
    simSourceType=simSource.value||'recent';
    navigate();
  });
  let simRecent=document.getElementById('sim-recent-select');
  if(simRecent)simRecent.addEventListener('change',function(){simSelectedSeq=simRecent.value;});
  let simRefresh=document.getElementById('sim-refresh-events');
  if(simRefresh)simRefresh.addEventListener('click',function(){simRefreshRecentEvents(true);});
  let simTarget=document.getElementById('sim-target-select');
  if(simTarget)simTarget.addEventListener('change',function(){simSelectedTarget=simTarget.value||'';});
  let simOverrideToggle=document.getElementById('sim-use-override');
  if(simOverrideToggle)simOverrideToggle.addEventListener('change',function(){
    simUseOverride=!!simOverrideToggle.checked;
    if(simUseOverride&&!simOverrideText.trim())simOverrideText=JSON.stringify(curLoggingCfg(),null,2);
    navigate();
  });
  let simOverrideJson=document.getElementById('sim-override-json');
  if(simOverrideJson)simOverrideJson.addEventListener('input',function(){simOverrideText=simOverrideJson.value;});
  let simLoadCfg=document.getElementById('sim-load-current-config');
  if(simLoadCfg)simLoadCfg.addEventListener('click',function(){
    simOverrideText=JSON.stringify(curLoggingCfg(),null,2);
    navigate();
  });
  let simRunBtn=document.getElementById('sim-run');
  if(simRunBtn)simRunBtn.addEventListener('click',simRun);
  let simResetBtn=document.getElementById('sim-reset');
  if(simResetBtn)simResetBtn.addEventListener('click',function(){
    simResult=null;
    simSelectedTarget='';
    simUseOverride=false;
    simOverrideText='';
    simSourceType='recent';
    simSample={
      eventType:'http.response',
      channel:'http',
      method:'POST',
      path:'/orders',
      statusCode:'200',
      requestBody:'{\n  "customerId": "cust-123",\n  "orderId": "ord-42"\n}',
      responseBody:'{\n  "ok": true,\n  "orderId": "ord-42"\n}',
      requestHeaders:'{\n  "content-type": "application/json",\n  "x-tenant-id": "acme"\n}',
      responseHeaders:'{\n  "content-type": "application/json"\n}',
      state:'{\n  "_log.tenant": "acme"\n}',
    };
    navigate();
  });
  ['sim-sample-event-type','sim-sample-channel','sim-sample-method','sim-sample-path','sim-sample-status','sim-sample-request-body','sim-sample-response-body','sim-sample-request-headers','sim-sample-response-headers','sim-sample-state'].forEach(function(id){
    let el=document.getElementById(id);
    if(!el)return;
    let ev=(el.tagName==='SELECT')?'change':'input';
    el.addEventListener(ev,function(){
      if(id==='sim-sample-event-type'){simSample.eventType=el.value;navigate();return;}
      if(id==='sim-sample-channel'){simSample.channel=el.value;return;}
      if(id==='sim-sample-method'){simSample.method=el.value;return;}
      if(id==='sim-sample-path'){simSample.path=el.value;return;}
      if(id==='sim-sample-status'){simSample.statusCode=el.value;return;}
      if(id==='sim-sample-request-body'){simSample.requestBody=el.value;return;}
      if(id==='sim-sample-response-body'){simSample.responseBody=el.value;return;}
      if(id==='sim-sample-request-headers'){simSample.requestHeaders=el.value;return;}
      if(id==='sim-sample-response-headers'){simSample.responseHeaders=el.value;return;}
      if(id==='sim-sample-state'){simSample.state=el.value;}
    });
  });
  document.querySelectorAll('.reuse-open').forEach(function(btn){
    btn.addEventListener('click',function(){
      showReuseForm={kind:btn.getAttribute('data-kind'),name:btn.getAttribute('data-name')||''};
      formActive=true;
      if(location.hash!=='#reuse')location.hash='reuse';
      else navigate();
    });
  });
  document.querySelectorAll('.reuse-delete').forEach(function(btn){
    btn.addEventListener('click',function(){
      let kind=btn.getAttribute('data-kind');
      let name=btn.getAttribute('data-name')||'';
      let label=name||(kind==='remote-http'?'HTTP defaults':kind==='remote-otlp'?'OTLP defaults':'Sink defaults');
      if(!confirm('Preview deletion for "'+label+'"?'))return;
      let cfg=curLoggingCfg();
      if(kind==='remote-http'&&cfg.remoteDefaults)delete cfg.remoteDefaults.http;
      if(kind==='remote-otlp'&&cfg.remoteDefaults)delete cfg.remoteDefaults.otlp;
      if(kind==='remote-sink'&&cfg.remoteDefaults&&cfg.remoteDefaults.sinks)delete cfg.remoteDefaults.sinks[name];
      if(kind==='template-http'&&cfg.templates&&cfg.templates.outputs&&cfg.templates.outputs.http)delete cfg.templates.outputs.http[name];
      if(kind==='template-otlp'&&cfg.templates&&cfg.templates.outputs&&cfg.templates.outputs.otlp)delete cfg.templates.outputs.otlp[name];
      if(kind==='template-sinks'&&cfg.templates&&cfg.templates.outputs&&cfg.templates.outputs.sinks)delete cfg.templates.outputs.sinks[name];
      if(kind==='delivery-template'&&cfg.templates&&cfg.templates.delivery)delete cfg.templates.delivery[name];
      cleanupReusableContainers(cfg);
      formActive=true;
      showPreviewPanel(cfg);
    });
  });
  let ruCancel=document.getElementById('ru-cancel');
  if(ruCancel)ruCancel.addEventListener('click',function(){showReuseForm=null;formActive=false;navigate();});
  let ruPreview=document.getElementById('ru-preview');
  if(ruPreview)ruPreview.addEventListener('click',function(){
    clearAllErr();
    if(!showReuseForm)return;
    let cfg=curLoggingCfg();
    let kind=showReuseForm.kind;
    if(kind==='delivery-template'){
      if(!vRequired('ru-name','Template Name'))return;
      let deliveryTemplateName=gVal('ru-name').trim();
      let deliveryTemplateConfig=buildDeliveryTemplateConfig('ru');
      if(!hasOwnKeys(deliveryTemplateConfig)){showToast('Add at least one shared delivery field before previewing');return;}
      if(!cfg.templates)cfg.templates={};
      if(!cfg.templates.delivery)cfg.templates.delivery={};
      cfg.templates.delivery[deliveryTemplateName]=deliveryTemplateConfig;
    }else{
      let transport=reuseTransport(kind);
      if(kind==='remote-sink'&&!vRequired('ru-sink-type','Sink Type'))return;
      let reusableConfig=buildReusableOutputConfig('ru',transport);
      if(reusableConfig===null)return;
      if(!hasOwnKeys(reusableConfig)){showToast('Add at least one shared field before previewing');return;}
      if(kind.indexOf('remote-')===0){
        if(!cfg.remoteDefaults)cfg.remoteDefaults={};
        if(transport==='sinks'){
          if(!cfg.remoteDefaults.sinks)cfg.remoteDefaults.sinks={};
          if(showReuseForm.name&&showReuseForm.name!==reusableConfig.type)delete cfg.remoteDefaults.sinks[showReuseForm.name];
          cfg.remoteDefaults.sinks[reusableConfig.type]=reusableConfig;
        }else{
          cfg.remoteDefaults[transport]=reusableConfig;
        }
      }else{
        if(!vRequired('ru-name','Template Name'))return;
        let templateName=gVal('ru-name').trim();
        if(!cfg.templates)cfg.templates={};
        if(!cfg.templates.outputs)cfg.templates.outputs={};
        if(!cfg.templates.outputs[transport])cfg.templates.outputs[transport]={};
        cfg.templates.outputs[transport][templateName]=reusableConfig;
      }
    }
    cleanupReusableContainers(cfg);
    showPreviewPanel(cfg);
  });
  let addDest=document.getElementById('btn-add-dest');
  if(addDest)addDest.addEventListener('click',function(){showAddDest=true;formActive=true;navigate();});
  let adCancel=document.getElementById('ad-cancel');
  if(adCancel)adCancel.addEventListener('click',function(){showAddDest=false;formActive=false;navigate();});
  let adPreview=document.getElementById('ad-preview');
  if(adPreview)adPreview.addEventListener('click',function(){
    clearAllErr();
    let transport=gVal('ad-type')||'http';
    let ok=vRequired('ad-id','Destination ID');
    let cfg=curLoggingCfg();
    let sinkConfig;
    if(transport==='http'){
      let httpUrl=gVal('ad-http-url').trim();
      let httpTemplate=gVal('ad-http-template').trim();
      if(!httpUrl&&!httpTemplate){setErr('ad-http-url','HTTP URL is required when no template is selected');ok=false;}
      else if(httpUrl)ok=vUrl('ad-http-url','HTTP URL')&&ok;
      else clearErr('ad-http-url');
    }
    if(transport==='otlp'){
      let otlpUrl=gVal('ad-otlp-url').trim();
      let otlpTemplate=gVal('ad-otlp-template').trim();
      if(!otlpUrl&&!otlpTemplate){setErr('ad-otlp-url','OTLP URL is required when no template is selected');ok=false;}
      else if(otlpUrl)ok=vUrl('ad-otlp-url','OTLP URL')&&ok;
      else clearErr('ad-otlp-url');
    }
    if(transport==='sinks'){
      let sinkTemplate=gVal('ad-sink-template').trim();
      sinkConfig=buildSinkReusableConfig('ad');
      if(sinkConfig===null)ok=false;
      let sinkType=sinkConfig&&sinkConfig.type?sinkConfig.type:configuredSinkType(cfg,{template:sinkTemplate});
      if(!sinkTemplate&&!sinkType){setErr('ad-sink-type','Choose a sink type or sink template');ok=false;}
      else clearErr('ad-sink-type');
      let sinkUrl=gVal('ad-sink-url').trim();
      if(sinkType&&isBufferedHttpSinkType(sinkType)){
        if(sinkUrl)ok=vUrl('ad-sink-url','Sink URL')&&ok;
        else if(!sinkTemplate&&!sinkDefaultHasUrl(cfg,sinkType)){setErr('ad-sink-url','Buffered-http sink URL is required when no template or sink defaults provide it');ok=false;}
        else clearErr('ad-sink-url');
      }
    }
    let auth=transport!=='sinks'?buildAuthConfig('ad'):undefined;
    if(transport!=='sinks'&&auth===null)ok=false;
    let resourceAttrs=transport==='otlp'?parseKvPairs('ad-otlp-resource-attrs','Resource attributes'):undefined;
    if(resourceAttrs===null)ok=false;
    if(!validatePartnerWorkflowFields('ad'))ok=false;
    if(!ok)return;
    if(!cfg.outputs)cfg.outputs={};
    let dest;
    if(transport==='otlp'){
      if(!cfg.outputs.otlp)cfg.outputs.otlp=[];
      dest={id:gVal('ad-id').trim()};
      let adOtlpTemplate=gVal('ad-otlp-template').trim();
      let adOtlpUrl=gVal('ad-otlp-url').trim();
      let adOtlpProtocol=gVal('ad-otlp-protocol').trim();
      let adOtlpCompression=gVal('ad-otlp-compression').trim();
      if(adOtlpTemplate)dest.template=adOtlpTemplate;
      if(adOtlpUrl)dest.url=adOtlpUrl;
      if(adOtlpProtocol)dest.protocol=adOtlpProtocol;
      if(adOtlpCompression)dest.compression=adOtlpCompression;
      if(resourceAttrs&&resourceAttrs!==null)dest.resourceAttributes=resourceAttrs;
      let scopeName=gVal('ad-otlp-scope-name').trim();
      let scopeVersion=gVal('ad-otlp-scope-version').trim();
      if(scopeName)dest.scopeName=scopeName;
      if(scopeVersion)dest.scopeVersion=scopeVersion;
      cfg.outputs.otlp.push(dest);
    } else if(transport==='sinks'){
      if(!cfg.outputs.sinks)cfg.outputs.sinks=[];
      dest={id:gVal('ad-id').trim()};
      let adSinkTemplate=gVal('ad-sink-template').trim();
      if(adSinkTemplate)dest.template=adSinkTemplate;
      if(sinkConfig&&sinkConfig.type)dest.type=sinkConfig.type;
      if(sinkConfig&&sinkConfig.profile)dest.profile=sinkConfig.profile;
      if(sinkConfig&&sinkConfig.routing)dest.routing=sinkConfig.routing;
      if(sinkConfig&&sinkConfig.config)dest.config=sinkConfig.config;
      cfg.outputs.sinks.push(dest);
    } else {
      if(!cfg.outputs.http)cfg.outputs.http=[];
      dest={id:gVal('ad-id').trim()};
      let adHttpTemplate=gVal('ad-http-template').trim();
      let adHttpUrl=gVal('ad-http-url').trim();
      if(adHttpTemplate)dest.template=adHttpTemplate;
      if(adHttpUrl)dest.url=adHttpUrl;
      let prof=gVal('ad-profile');if(prof)dest.profile=prof;
      dest=applyPartnerWorkflowHttpConfig('ad',dest);
      if(dest===null)return;
      cfg.outputs.http.push(dest);
    }
    if(auth)dest.auth=auth;
    if(transport!=='sinks'){
      let routing=buildRoutingConfig('ad');
      if(routing)dest.routing=routing;
    }
    showPreviewPanel(cfg);
  });
  let editCfg=document.getElementById('btn-edit-cfg');
  if(editCfg)editCfg.addEventListener('click',function(){resetPreflightCtx('edit');showCfgEdit=true;formActive=true;navigate();});
  let cfgCancel=document.getElementById('cfg-cancel');
  if(cfgCancel)cfgCancel.addEventListener('click',function(){resetPreflightCtx('edit');showCfgEdit=false;formActive=false;navigate();});
  let livePreflightRun=document.getElementById('live-preflight-run');
  if(livePreflightRun)livePreflightRun.addEventListener('click',function(){
    preflightCtx('live').loading=true;
    preflightCtx('live').result=null;
    navigate();
    runLoggingPreflight()
    .then(function(res){
      preflightCtx('live').loading=false;
      if(res.ok&&res.body){
        preflightCtx('live').result=res.body;
        navigate();
        return;
      }
      navigate();
      showToast('Preflight error: '+((res.body&&res.body.error)||'failed'));
    })
    .catch(function(err){
      preflightCtx('live').loading=false;
      navigate();
      showToast('Preflight error: '+err.message);
    });
  });
  let cfgPreflight=document.getElementById('cfg-preflight');
  if(cfgPreflight)cfgPreflight.addEventListener('click',function(){
    try{
      let cfg=JSON.parse(gVal('cfg-json'));
      clearErr('cfg-json');
      preflightCtx('edit').loading=true;
      preflightCtx('edit').result=null;
      navigate();
      runLoggingPreflight(cfg)
      .then(function(res){
        preflightCtx('edit').loading=false;
        if(res.ok&&res.body){
          preflightCtx('edit').result=res.body;
          navigate();
          return;
        }
        navigate();
        showToast('Preflight error: '+((res.body&&res.body.error)||'failed'));
      })
      .catch(function(err){
        preflightCtx('edit').loading=false;
        navigate();
        showToast('Preflight error: '+err.message);
      });
    }catch(e){setErr('cfg-json','Invalid JSON: '+e.message);}
  });
  let cfgApply=document.getElementById('cfg-apply');
  if(cfgApply)cfgApply.addEventListener('click',function(){
    try{let cfg=JSON.parse(gVal('cfg-json'));
      clearErr('cfg-json');
      configChangeSummary=gVal('cfg-change-summary').trim();
      cfgApply.disabled=true;cfgApply.textContent='Applying...';
      applyOperatorConfig(cfg,configChangeSummary)
      .then(function(res){
        if(res.ok){showToast('Configuration applied');resetPreflightCtx('edit');showCfgEdit=false;formActive=false;configChangeSummary='';privacyDraftConfig=null;resetConfigHistoryDiff();return loadAll().then(function(){navigate();});}
        else{showToast('Validation error: '+(res.body.error||'unknown'));cfgApply.disabled=false;cfgApply.textContent='Validate & Apply';}
      }).catch(function(err){showToast('Error: '+err.message);cfgApply.disabled=false;cfgApply.textContent='Validate & Apply';});
    }catch(e){setErr('cfg-json','Invalid JSON: '+e.message);}
  });
  let cfgChangeSummaryInput=document.getElementById('cfg-change-summary');
  if(cfgChangeSummaryInput)cfgChangeSummaryInput.addEventListener('input',function(){configChangeSummary=cfgChangeSummaryInput.value;});
  let cfgExportYaml=document.getElementById('cfg-export-yaml');
  if(cfgExportYaml)cfgExportYaml.addEventListener('click',function(){
    try{let cfg=JSON.parse(gVal('cfg-json'));
      let yaml=toYaml({plugins:{logging:cfg}},0);
      let blob=new Blob([yaml],{type:'text/yaml'});
      let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='plugcore-logging.yaml';a.click();URL.revokeObjectURL(a.href);
    }catch(e){setErr('cfg-json','Invalid JSON: '+e.message);}
  });
  let thresholdAuditToggle=document.getElementById('metrics-threshold-audit-enabled');
  if(thresholdAuditToggle)thresholdAuditToggle.addEventListener('change',function(){
    formActive=true;
    let fields=document.getElementById('metrics-threshold-audit-fields');
    if(fields)fields.style.display=thresholdAuditToggle.checked?'':'none';
  });
  document.querySelectorAll('[data-threshold-field="true"]').forEach(function(input){
    let ev=input.tagName==='SELECT'?'change':'input';
    input.addEventListener(ev,function(){formActive=true;});
  });
  let thresholdPreview=document.getElementById('metrics-threshold-preview');
  if(thresholdPreview)thresholdPreview.addEventListener('click',function(){
    clearAllErr();
    let defaultPolicy=buildThresholdPolicyConfig('metrics-threshold-default');
    if(defaultPolicy===null)return;
    let cfg=curLoggingCfg();
    if(!cfg.delivery)cfg.delivery={};
    cfg.delivery.thresholds=defaultPolicy;
    if(gChk('metrics-threshold-audit-enabled')){
      let auditPolicy=buildThresholdPolicyConfig('metrics-threshold-audit');
      if(auditPolicy===null)return;
      if(!cfg.audit)cfg.audit={};
      if(!cfg.audit.delivery)cfg.audit.delivery={};
      cfg.audit.delivery.thresholds=auditPolicy;
    }else if(cfg.audit&&cfg.audit.delivery&&cfg.audit.delivery.thresholds){
      delete cfg.audit.delivery.thresholds;
    }
    cleanupThresholdContainers(cfg);
    if(!configChangeSummary)configChangeSummary='Updated delivery threshold policies';
    showPreviewPanel(cfg);
  });
  let thresholdReset=document.getElementById('metrics-threshold-reset');
  if(thresholdReset)thresholdReset.addEventListener('click',function(){
    formActive=false;
    navigate();
  });
  let exportCfg=document.getElementById('btn-export-cfg');
  if(exportCfg)exportCfg.addEventListener('click',function(){
    let cfg=curLoggingCfg();
    let yaml=toYaml({plugins:{logging:cfg}},0);
    let blob=new Blob([yaml],{type:'text/yaml'});
    let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='plugcore-logging.yaml';a.click();URL.revokeObjectURL(a.href);
  });
  function resetRuleFormState(){
    ruleFormTargets=[];
    rulePreviewLoading=false;
    rulePreviewResult=null;
  }
  function closeRuleForm(){
    showAddRule=false;
    showEditRule=null;
    resetRuleFormState();
    formActive=false;
    navigate();
  }
  function renderRuleEditorSection(){
    let editor=document.getElementById('rule-target-editor');
    if(editor)editor.innerHTML=renderRuleTargetEditor();
  }
  function renderCurrentRulePreview(){
    let panel=document.getElementById('rule-preview-panel');
    if(panel)panel.innerHTML=renderRulePreviewPanel();
  }
  let addRule=document.getElementById('btn-add-rule');
  if(addRule)addRule.addEventListener('click',function(){
    showEditRule=null;
    showAddRule=true;
    resetRuleFormState();
    formActive=true;
    navigate();
  });
  let ruleCancel=document.getElementById('rule-cancel');
  if(ruleCancel)ruleCancel.addEventListener('click',function(){closeRuleForm();});
  let ruleFormCard=document.getElementById('rule-form-card');
  if(ruleFormCard){
    ruleFormCard.addEventListener('click',function(event){
      let target=event.target;
      if(!target||!target.closest)return;
      let addBtn=target.closest('#rule-target-add');
      if(addBtn){
        event.preventDefault();
        captureRuleTargetDraftsFromDom();
        ruleFormTargets.push({
          channel:'default',
          transport:'http',
          source:'destination',
          destinationId:'',
          template:'',
          routingChannels:'',
          routingEvents:'',
          routingLevels:'',
          routingOutcomes:'',
        });
        invalidateRulePreview();
        renderRuleEditorSection();
        return;
      }
      let removeBtn=target.closest('.rule-target-remove');
      if(removeBtn){
        event.preventDefault();
        captureRuleTargetDraftsFromDom();
        let removeIndex=Number(removeBtn.getAttribute('data-index'));
        if(!isNaN(removeIndex))ruleFormTargets.splice(removeIndex,1);
        invalidateRulePreview();
        renderRuleEditorSection();
        return;
      }
      if(target.closest('#close-rule-preview-panel')){
        event.preventDefault();
        clearRulePreviewState();
      }
    });
    ruleFormCard.addEventListener('change',function(event){
      let target=event.target;
      if(!target||!target.id)return;
      if(target.id.indexOf('rule-target-')===0){
        captureRuleTargetDraftsFromDom();
        let match=target.id.match(/^rule-target-(channel|transport|source)-(\\d+)$/);
        if(match){
          let index=Number(match[2]);
          let draft=ruleFormTargets[index];
          if(draft){
            if(match[1]==='channel')draft.channel=target.value||'default';
            if(match[1]==='transport')draft.transport=target.value||'http';
            if(match[1]==='source')draft.source=target.value||'destination';
            draft.destinationId='';
            draft.template='';
          }
          invalidateRulePreview();
          renderRuleEditorSection();
          return;
        }
      }
      if(target.id!=='rule-edit-id')invalidateRulePreview();
    });
    ruleFormCard.addEventListener('input',function(event){
      let target=event.target;
      if(target&&target.id&&target.id!=='rule-edit-id')invalidateRulePreview();
    });
  }

  function buildRulePayload(){
    let rule={plugin:'logging',match:{}};
    rule.enabled=gVal('rule-enabled')!=='false';
    let path=gVal('rule-path').trim();
    if(path){let paths=path.split(',').map(function(s){return s.trim();}).filter(Boolean);rule.match.path=paths.length===1?paths[0]:paths;}
    let method=gVal('rule-method').trim();if(method)rule.match.methods=method.split(',').map(function(s){return s.trim().toUpperCase();}).filter(Boolean);
    let ip=gVal('rule-clientip').trim();if(ip){let ips=ip.split(',').map(function(s){return s.trim();}).filter(Boolean);rule.match.clientIp=ips.length===1?ips[0]:ips;}
    let hdr=gVal('rule-headers').trim();
    if(hdr){
      try{
        let parsedHeaders=JSON.parse(hdr);
        if(!parsedHeaders||typeof parsedHeaders!=='object'||Array.isArray(parsedHeaders)){
          setErr('rule-headers','Headers must be a JSON object');
          return null;
        }
        clearErr('rule-headers');
        rule.match.headers=parsedHeaders;
      }catch(e){setErr('rule-headers','Invalid JSON');return null;}
    }
    rule.config={};
    let lvl=gVal('rule-level');if(lvl)rule.config.level=lvl;
    try{
      let extra=JSON.parse(gVal('rule-config')||'{}');
      if(!extra||typeof extra!=='object'||Array.isArray(extra)){
        setErr('rule-config','Additional config must be a JSON object');
        return null;
      }
      clearErr('rule-config');
      Object.keys(extra).forEach(function(k){rule.config[k]=extra[k];});
    }
    catch(e){setErr('rule-config','Invalid JSON');return null;}
    let delivery=buildRuleDeliveryPayload();
    if(delivery===null)return null;
    if(delivery)rule.delivery=delivery;
    if(!Object.keys(rule.config).length)delete rule.config;
    return rule;
  }

  let rulePreview=document.getElementById('rule-preview');
  if(rulePreview)rulePreview.addEventListener('click',function(){
    clearAllErr();
    let rule=buildRulePayload();if(!rule)return;
    let draftId=gVal('rule-id').trim();
    if(draftId)rule.id=draftId;
    rulePreviewLoading=true;
    rulePreviewResult=null;
    renderCurrentRulePreview();
    rulePreview.disabled=true;rulePreview.textContent='Testing...';
    fetch('/rules/test',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(rule)})
    .then(function(r){return r.json().then(function(body){return{ok:r.ok,body:body};});})
    .then(function(res){
      rulePreviewLoading=false;
      if(res.ok){
        rulePreviewResult=res.body;
        renderCurrentRulePreview();
      }else{
        rulePreviewResult=null;
        renderCurrentRulePreview();
        showToast('Preview error: '+(res.body.error||'failed'));
      }
    }).catch(function(err){
      rulePreviewLoading=false;
      rulePreviewResult=null;
      renderCurrentRulePreview();
      showToast('Preview error: '+err.message);
    }).finally(function(){
      rulePreview.disabled=false;rulePreview.textContent='Preview Matches & Outputs';
    });
  });

  let ruleSave=document.getElementById('rule-save');
  if(ruleSave)ruleSave.addEventListener('click',function(){
    clearAllErr();
    let ok=vRequired('rule-id','Rule ID');if(!ok)return;
    let rule=buildRulePayload();if(!rule)return;
    rule.id=gVal('rule-id').trim();
    ruleSave.disabled=true;ruleSave.textContent='Saving...';
    fetch('/rules',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(rule)})
    .then(function(r){return r.json().then(function(body){return{ok:r.ok,body:body};});})
    .then(function(res){
      if(res.ok){showToast('Rule created');resetRuleFormState();showAddRule=false;formActive=false;return loadAll().then(function(){navigate();});}
      else{showToast('Error: '+(res.body.error||'failed'));ruleSave.disabled=false;ruleSave.textContent='Save Rule';}
    }).catch(function(err){showToast('Error: '+err.message);ruleSave.disabled=false;ruleSave.textContent='Save Rule';});
  });

  let ruleUpdate=document.getElementById('rule-update');
  if(ruleUpdate)ruleUpdate.addEventListener('click',function(){
    clearAllErr();
    let rule=buildRulePayload();if(!rule)return;
    let id=gVal('rule-edit-id')||gVal('rule-id');
    ruleUpdate.disabled=true;ruleUpdate.textContent='Updating...';
    fetch('/rules/'+encodeURIComponent(id),{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(rule)})
    .then(function(r){return r.json().then(function(body){return{ok:r.ok,body:body};});})
    .then(function(res){
      if(res.ok){showToast('Rule updated');resetRuleFormState();showEditRule=null;formActive=false;return loadAll().then(function(){navigate();});}
      else{showToast('Error: '+(res.body.error||'failed'));ruleUpdate.disabled=false;ruleUpdate.textContent='Update Rule';}
    }).catch(function(err){showToast('Error: '+err.message);ruleUpdate.disabled=false;ruleUpdate.textContent='Update Rule';});
  });
  let ruleEditCancel=document.getElementById('rule-edit-cancel');
  if(ruleEditCancel)ruleEditCancel.addEventListener('click',function(){closeRuleForm();});

  document.querySelectorAll('.rule-edit').forEach(function(btn){
    btn.addEventListener('click',function(){
      let id=btn.getAttribute('data-id');
      let rule=(S.rules||[]).find(function(r){return r.id===id;});
      if(rule){
        showAddRule=false;
        showEditRule=rule;
        ruleFormTargets=normalizeRuleTargetDrafts(rule);
        rulePreviewLoading=false;
        rulePreviewResult=null;
        formActive=true;
        navigate();
      }
    });
  });

  document.querySelectorAll('.rule-delete').forEach(function(btn){
    btn.addEventListener('click',function(){
      let id=btn.getAttribute('data-id');
      if(!confirm('Delete rule "'+id+'"? This cannot be undone.'))return;
      btn.disabled=true;btn.textContent='Deleting...';
      fetch('/rules/'+encodeURIComponent(id),{method:'DELETE'})
      .then(function(r){return r.json().then(function(body){return{ok:r.ok,body:body};});})
      .then(function(res){
        if(res.ok){showToast('Rule deleted');return loadAll().then(function(){navigate();});}
        else{showToast('Error: '+(res.body.error||'failed'));btn.disabled=false;btn.textContent='Delete';}
      }).catch(function(err){showToast('Error: '+err.message);btn.disabled=false;btn.textContent='Delete';});
    });
  });

  document.querySelectorAll('.rule-toggle').forEach(function(btn){
    btn.addEventListener('click',function(){
      let id=btn.getAttribute('data-id');
      let isEnabled=btn.getAttribute('data-enabled')==='true';
      btn.disabled=true;btn.textContent='...';
      fetch('/rules/'+encodeURIComponent(id),{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({enabled:!isEnabled})})
      .then(function(r){return r.json().then(function(body){return{ok:r.ok,body:body};});})
      .then(function(res){
        if(res.ok){showToast(isEnabled?'Rule disabled':'Rule enabled');return loadAll().then(function(){navigate();});}
        else{showToast('Error: '+(res.body.error||'failed'));btn.disabled=false;btn.textContent=isEnabled?'Disable':'Enable';}
      }).catch(function(err){showToast('Error: '+err.message);btn.disabled=false;btn.textContent=isEnabled?'Disable':'Enable';});
    });
  });

  document.querySelectorAll('.rule-test').forEach(function(btn){
    btn.addEventListener('click',function(){
      let id=btn.getAttribute('data-id');
      let rule=(S.rules||[]).find(function(r){return r.id===id;});
      if(!rule)return;
      btn.disabled=true;btn.textContent='Testing...';
      fetch('/rules/test',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
        id:rule.id,
        match:rule.match,
        config:rule.config,
        delivery:rule.delivery,
        enabled:rule.enabled!==false,
      })})
      .then(function(r){return r.json().then(function(body){return{ok:r.ok,body:body};});})
      .then(function(res){
        btn.disabled=false;btn.textContent='Test';
        let panel=document.getElementById('rule-test-panel');
        if(!panel)return;
        if(!res.ok){
          panel.innerHTML='';
          showToast('Test error: '+(res.body.error||'failed'));
          return;
        }
        panel.innerHTML=renderRuleTestPanel(res.body,'Test Results for "'+id+'"','close-saved-rule-test-panel');
        let closeBtn=document.getElementById('close-saved-rule-test-panel');
        if(closeBtn)closeBtn.addEventListener('click',function(){panel.innerHTML='';});
      }).catch(function(err){btn.disabled=false;btn.textContent='Test';showToast('Test error: '+err.message);});
    });
  });
  document.querySelectorAll('.cfg-history-diff').forEach(function(btn){
    btn.addEventListener('click',function(){
      let fromId=btn.getAttribute('data-from');
      let toId=btn.getAttribute('data-to');
      if(!fromId||!toId)return;
      openConfigHistoryDiff(fromId,toId,btn.getAttribute('data-mode')||'compare',btn.getAttribute('data-revision-id'));
    });
  });
  document.querySelectorAll('.cfg-history-view').forEach(function(btn){
    btn.addEventListener('click',function(){
      let revisionId=btn.getAttribute('data-revision-id');
      if(!revisionId)return;
      openConfigHistoryRevision(revisionId);
    });
  });
  bindConfigHistoryPanel();
  document.querySelectorAll('input[id^="wz-"], select[id^="wz-"], textarea[id^="wz-"]').forEach(function(el){
    let eventName=(el.tagName==='SELECT'||el.type==='checkbox')?'change':'input';
    el.addEventListener(eventName,function(){captureWizardInputs();});
  });
  document.querySelectorAll('[data-workflow-pick="true"]').forEach(function(btn){
    btn.addEventListener('click',function(){
      let prefix=btn.getAttribute('data-workflow-prefix');
      let workflow=btn.getAttribute('data-workflow');
      if(!prefix||!workflow)return;
      applyDestinationWorkflowDefaults(prefix,workflow);
    });
  });
  ['wz-auth','wz-sink-type','wz-sink-auth','wz-sink-tls-enabled','ad-auth','ad-sink-type','ad-sink-auth','ad-sink-tls-enabled','ru-auth','ru-tls-enabled','ru-sink-type','ru-sink-auth','ru-sink-tls-enabled'].forEach(function(id){
    let el=document.getElementById(id);
    if(el)el.addEventListener('change',function(){
      if(id.indexOf('wz-')===0)captureWizardInputs();
      syncDestinationWorkflowFields();
    });
  });
  syncDestinationWorkflowFields();
  /* ── Processing form bindings ── */
  document.querySelectorAll('.ep-open').forEach(function(btn){
    btn.addEventListener('click',function(){
      showEpForm={name:btn.getAttribute('data-name')||''};
      formActive=true;navigate();
    });
  });
  document.querySelectorAll('.ep-delete').forEach(function(btn){
    btn.addEventListener('click',function(){
      let name=btn.getAttribute('data-name')||'';
      if(!confirm('Preview deletion of enrichment profile "'+name+'"?'))return;
      let cfg=curLoggingCfg();
      if(cfg.templates&&cfg.templates.enrichmentProfiles)delete cfg.templates.enrichmentProfiles[name];
      if(cfg.enrichment&&cfg.enrichment.profiles){
        let idx=cfg.enrichment.profiles.indexOf(name);if(idx>=0)cfg.enrichment.profiles.splice(idx,1);
        if(!cfg.enrichment.profiles.length)delete cfg.enrichment.profiles;
        if(!Object.keys(cfg.enrichment).length)delete cfg.enrichment;
      }
      if(cfg.audit&&cfg.audit.enrichment&&cfg.audit.enrichment.profiles){
        let aidx=cfg.audit.enrichment.profiles.indexOf(name);if(aidx>=0)cfg.audit.enrichment.profiles.splice(aidx,1);
        if(!cfg.audit.enrichment.profiles.length)delete cfg.audit.enrichment.profiles;
        if(cfg.audit.enrichment&&!Object.keys(cfg.audit.enrichment).length)delete cfg.audit.enrichment;
      }
      cleanupReusableContainers(cfg);
      formActive=true;showPreviewPanel(cfg);
    });
  });
  let epCancel=document.getElementById('ep-cancel');
  if(epCancel)epCancel.addEventListener('click',function(){showEpForm=null;formActive=false;navigate();});
  let epPreview=document.getElementById('ep-preview');
  if(epPreview)epPreview.addEventListener('click',function(){
    clearAllErr();
    if(!vRequired('ep-name','Profile Name'))return;
    let name=gVal('ep-name').trim();
    let staticStr=gVal('ep-static').trim();
    let staticFields={};
    if(staticStr){
      staticStr.split(',').forEach(function(pair){
        let idx=pair.indexOf('=');
        if(idx>0){let k=pair.slice(0,idx).trim();let v=pair.slice(idx+1).trim();if(k)staticFields[k]=isNaN(Number(v))?v:Number(v);}
      });
    }
    let procsRaw=gVal('ep-procs').trim();
    let processors;
    try{processors=JSON.parse(procsRaw||'[]');
      if(!Array.isArray(processors)){setErr('ep-procs','Processors must be a JSON array');return;}
    }catch(e){setErr('ep-procs','Invalid JSON: '+e.message);return;}
    let profile={};
    if(Object.keys(staticFields).length)profile.staticFields=staticFields;
    if(processors.length)profile.processors=processors;
    let cfg=curLoggingCfg();
    if(!cfg.templates)cfg.templates={};
    if(!cfg.templates.enrichmentProfiles)cfg.templates.enrichmentProfiles={};
    cfg.templates.enrichmentProfiles[name]=profile;
    if(!cfg.enrichment)cfg.enrichment={};
    if(!cfg.enrichment.profiles)cfg.enrichment.profiles=[];
    let assignDef=gChk('ep-assign-default');
    let defIdx=cfg.enrichment.profiles.indexOf(name);
    if(assignDef&&defIdx<0)cfg.enrichment.profiles.push(name);
    else if(!assignDef&&defIdx>=0)cfg.enrichment.profiles.splice(defIdx,1);
    let assignAud=gChk('ep-assign-audit');
    if(assignAud){
      if(!cfg.audit)cfg.audit={};if(!cfg.audit.enrichment)cfg.audit.enrichment={};if(!cfg.audit.enrichment.profiles)cfg.audit.enrichment.profiles=[];
      let audIdx=cfg.audit.enrichment.profiles.indexOf(name);
      if(audIdx<0)cfg.audit.enrichment.profiles.push(name);
    }else if(cfg.audit&&cfg.audit.enrichment&&cfg.audit.enrichment.profiles){
      let audIdx2=cfg.audit.enrichment.profiles.indexOf(name);
      if(audIdx2>=0)cfg.audit.enrichment.profiles.splice(audIdx2,1);
      if(!cfg.audit.enrichment.profiles.length)delete cfg.audit.enrichment.profiles;
      if(cfg.audit.enrichment&&!Object.keys(cfg.audit.enrichment).length)delete cfg.audit.enrichment;
    }
    if(!cfg.enrichment.profiles.length)delete cfg.enrichment.profiles;
    if(cfg.enrichment&&!Object.keys(cfg.enrichment).length)delete cfg.enrichment;
    cleanupReusableContainers(cfg);
    showPreviewPanel(cfg);
  });
  document.querySelectorAll('.pt-open').forEach(function(btn){
    btn.addEventListener('click',function(){
      showPtForm={name:btn.getAttribute('data-name')||''};
      formActive=true;navigate();
    });
  });
  document.querySelectorAll('.pt-delete').forEach(function(btn){
    btn.addEventListener('click',function(){
      let name=btn.getAttribute('data-name')||'';
      if(!confirm('Preview deletion of processor template "'+name+'"?'))return;
      let cfg=curLoggingCfg();
      if(cfg.templates&&cfg.templates.processors)delete cfg.templates.processors[name];
      cleanupReusableContainers(cfg);
      formActive=true;showPreviewPanel(cfg);
    });
  });
  let ptCancel=document.getElementById('pt-cancel');
  if(ptCancel)ptCancel.addEventListener('click',function(){showPtForm=null;formActive=false;navigate();});
  let ptPreview=document.getElementById('pt-preview');
  if(ptPreview)ptPreview.addEventListener('click',function(){
    clearAllErr();
    if(!vRequired('pt-name','Template Name'))return;
    let name=gVal('pt-name').trim();
    let procsRaw=gVal('pt-procs').trim();
    let processors;
    try{processors=JSON.parse(procsRaw||'[]');
      if(!Array.isArray(processors)){setErr('pt-procs','Processors must be a JSON array');return;}
    }catch(e){setErr('pt-procs','Invalid JSON: '+e.message);return;}
    if(!processors.length){setErr('pt-procs','Add at least one processor to the chain');return;}
    let cfg=curLoggingCfg();
    if(!cfg.templates)cfg.templates={};
    if(!cfg.templates.processors)cfg.templates.processors={};
    cfg.templates.processors[name]=processors;
    cleanupReusableContainers(cfg);
    showPreviewPanel(cfg);
  });
  document.querySelectorAll('.rp-open').forEach(function(btn){
    btn.addEventListener('click',function(){
      showRpForm={name:btn.getAttribute('data-name')||''};
      formActive=true;navigate();
    });
  });
  document.querySelectorAll('.rp-delete').forEach(function(btn){
    btn.addEventListener('click',function(){
      let name=btn.getAttribute('data-name')||'';
      if(!confirm('Preview deletion of redaction profile "'+name+'"?'))return;
      let cfg=privacyWorkingCfg();
      if(cfg.templates&&cfg.templates.redactionProfiles)delete cfg.templates.redactionProfiles[name];
      if(cfg.redaction&&cfg.redaction.template===name)delete cfg.redaction.template;
      if(cfg.audit&&cfg.audit.redaction&&cfg.audit.redaction.template===name)delete cfg.audit.redaction.template;
      cleanupPrivacyAssignments(cfg);
      cleanupReusableContainers(cfg);
      formActive=true;showPreviewPanel(cfg);
    });
  });
  let rpCancel=document.getElementById('rp-cancel');
  if(rpCancel)rpCancel.addEventListener('click',function(){showRpForm=null;formActive=false;privacyDraftConfig=null;navigate();});
  let rpPreview=document.getElementById('rp-preview');
  if(rpPreview)rpPreview.addEventListener('click',function(){
    clearAllErr();
    if(!vRequired('rp-name','Profile Name'))return;
    let name=gVal('rp-name').trim();
    let profile={};
    let baseProfile=gVal('rp-base-profile').trim();
    let headers=splitCsv(gVal('rp-headers').trim(),function(v){return v.toLowerCase();});
    let queryParams=splitCsv(gVal('rp-query').trim());
    let bodyFields=splitCsv(gVal('rp-body').trim());
    if(baseProfile)profile.baseProfile=baseProfile;
    if(headers.length)profile.headers=headers;
    if(queryParams.length)profile.queryParams=queryParams;
    if(bodyFields.length)profile.bodyFields=bodyFields;
    let cfg=privacyWorkingCfg();
    if(!cfg.templates)cfg.templates={};
    if(!cfg.templates.redactionProfiles)cfg.templates.redactionProfiles={};
    cfg.templates.redactionProfiles[name]=profile;
    if(gChk('rp-assign-default')){
      if(!cfg.redaction)cfg.redaction={};
      cfg.redaction.template=name;
    }else if(cfg.redaction&&cfg.redaction.template===name){
      delete cfg.redaction.template;
    }
    if(gChk('rp-assign-audit')){
      if(!cfg.audit)cfg.audit={};
      if(!cfg.audit.redaction)cfg.audit.redaction={};
      cfg.audit.redaction.template=name;
    }else if(cfg.audit&&cfg.audit.redaction&&cfg.audit.redaction.template===name){
      delete cfg.audit.redaction.template;
    }
    cleanupPrivacyAssignments(cfg);
    cleanupReusableContainers(cfg);
    showPreviewPanel(cfg);
  });
  document.querySelectorAll('.mp-open').forEach(function(btn){
    btn.addEventListener('click',function(){
      showMpForm={name:btn.getAttribute('data-name')||''};
      formActive=true;navigate();
    });
  });
  document.querySelectorAll('.mp-delete').forEach(function(btn){
    btn.addEventListener('click',function(){
      let name=btn.getAttribute('data-name')||'';
      if(!confirm('Preview deletion of masking profile "'+name+'"?'))return;
      let cfg=privacyWorkingCfg();
      if(cfg.templates&&cfg.templates.maskingProfiles)delete cfg.templates.maskingProfiles[name];
      if(cfg.redaction&&cfg.redaction.masking&&cfg.redaction.masking.template===name)delete cfg.redaction.masking.template;
      if(cfg.audit&&cfg.audit.redaction&&cfg.audit.redaction.masking&&cfg.audit.redaction.masking.template===name)delete cfg.audit.redaction.masking.template;
      cleanupPrivacyAssignments(cfg);
      cleanupReusableContainers(cfg);
      formActive=true;showPreviewPanel(cfg);
    });
  });
  let mpCancel=document.getElementById('mp-cancel');
  if(mpCancel)mpCancel.addEventListener('click',function(){showMpForm=null;formActive=false;privacyDraftConfig=null;navigate();});
  let mpPreview=document.getElementById('mp-preview');
  if(mpPreview)mpPreview.addEventListener('click',function(){
    clearAllErr();
    if(!vRequired('mp-name','Profile Name'))return;
    let name=gVal('mp-name').trim();
    let profile={enabled:gChk('mp-enabled')};
    let full=splitCsv(gVal('mp-full-patterns').trim());
    let partial=splitCsv(gVal('mp-partial-patterns').trim());
    let builtins=[];
    full.forEach(function(entry){builtins.push(entry);});
    partial.forEach(function(entry){builtins.push({name:entry,mode:'partial'});});
    if(builtins.length)profile.builtinPatterns=builtins;
    let maskFields=splitCsv(gVal('mp-mask-fields').trim());
    if(maskFields.length)profile.maskFields=maskFields;
    let replacement=gVal('mp-replacement').trim();
    if(replacement)profile.replacement=replacement;
    let customText=gVal('mp-custom-patterns').trim();
    if(customText){
      try{
        let customPatterns=JSON.parse(customText||'[]');
        if(!Array.isArray(customPatterns)){setErr('mp-custom-patterns','Custom patterns must be a JSON array');return;}
        if(customPatterns.length)profile.customPatterns=customPatterns;
      }catch(e){setErr('mp-custom-patterns','Invalid JSON: '+e.message);return;}
    }
    let cfg=privacyWorkingCfg();
    if(!cfg.templates)cfg.templates={};
    if(!cfg.templates.maskingProfiles)cfg.templates.maskingProfiles={};
    cfg.templates.maskingProfiles[name]=profile;
    if(gChk('mp-assign-default')){
      if(!cfg.redaction)cfg.redaction={};
      if(!cfg.redaction.masking)cfg.redaction.masking={};
      cfg.redaction.masking.template=name;
    }else if(cfg.redaction&&cfg.redaction.masking&&cfg.redaction.masking.template===name){
      delete cfg.redaction.masking.template;
    }
    if(gChk('mp-assign-audit')){
      if(!cfg.audit)cfg.audit={};
      if(!cfg.audit.redaction)cfg.audit.redaction={};
      if(!cfg.audit.redaction.masking)cfg.audit.redaction.masking={};
      cfg.audit.redaction.masking.template=name;
    }else if(cfg.audit&&cfg.audit.redaction&&cfg.audit.redaction.masking&&cfg.audit.redaction.masking.template===name){
      delete cfg.audit.redaction.masking.template;
    }
    cleanupPrivacyAssignments(cfg);
    cleanupReusableContainers(cfg);
    showPreviewPanel(cfg);
  });
  ['ep','pt'].forEach(function(prefix){
    let qaType=document.getElementById(prefix+'-qa-type');
    if(qaType)qaType.addEventListener('change',function(){syncProcFormFields();});
    let qaAdd=document.getElementById(prefix+'-qa-add');
    if(qaAdd)qaAdd.addEventListener('click',function(){
      let entry=buildQuickAddEntry(prefix);
      if(!entry)return;
      let ta=document.getElementById(prefix+'-procs');
      if(!ta)return;
      let existing;
      try{existing=JSON.parse(ta.value||'[]');}catch(e){existing=[];}
      if(!Array.isArray(existing))existing=[];
      existing.push(entry);
      ta.value=JSON.stringify(existing,null,2);
      showToast('Processor entry added to chain');
    });
  });
  syncProcFormFields();
  let privacySourceType=document.getElementById('privacy-source-type');
  if(privacySourceType)privacySourceType.addEventListener('change',function(){privacyPreviewSourceType=privacySourceType.value||'sample';navigate();});
  let privacyRecentSelect=document.getElementById('privacy-recent-select');
  if(privacyRecentSelect)privacyRecentSelect.addEventListener('change',function(){privacyPreviewSelectedSeq=privacyRecentSelect.value||'';});
  let privacyRefresh=document.getElementById('privacy-refresh-events');
  if(privacyRefresh)privacyRefresh.addEventListener('click',function(){simRefreshRecentEvents(true);});
  let privacyRun=document.getElementById('privacy-preview-run');
  if(privacyRun)privacyRun.addEventListener('click',function(){privacyRunPreview();});
  ['privacy-sample-event-type','privacy-sample-channel'].forEach(function(id){
    let el=document.getElementById(id);
    if(el)el.addEventListener('change',function(){
      if(id==='privacy-sample-event-type')privacyPreviewSample.eventType=el.value;
      else privacyPreviewSample.channel=el.value;
      navigate();
    });
  });
  ['privacy-sample-method','privacy-sample-path','privacy-sample-status','privacy-sample-request-headers','privacy-sample-request-body','privacy-sample-response-headers','privacy-sample-response-body','privacy-sample-state'].forEach(function(id){
    let el=document.getElementById(id);
    if(el)el.addEventListener('input',function(){
      if(id==='privacy-sample-method')privacyPreviewSample.method=el.value;
      else if(id==='privacy-sample-path')privacyPreviewSample.path=el.value;
      else if(id==='privacy-sample-status')privacyPreviewSample.statusCode=el.value;
      else if(id==='privacy-sample-request-headers')privacyPreviewSample.requestHeaders=el.value;
      else if(id==='privacy-sample-request-body')privacyPreviewSample.requestBody=el.value;
      else if(id==='privacy-sample-response-headers')privacyPreviewSample.responseHeaders=el.value;
      else if(id==='privacy-sample-response-body')privacyPreviewSample.responseBody=el.value;
      else if(id==='privacy-sample-state')privacyPreviewSample.state=el.value;
    });
  });
  let wzNext=document.getElementById('wz-next');
  if(wzNext)wzNext.addEventListener('click',function(){
    clearAllErr();
    captureWizardInputs();
    if(wzStep===2){
      let type=gVal('wz-dest-type')||'none';
      let ok=true;
      if(type==='http'){
        let httpUrl=gVal('wz-http-url').trim();
        let httpTemplate=gVal('wz-http-template').trim();
        if(!httpUrl&&!httpTemplate){setErr('wz-http-url','HTTP URL is required when no template is selected');ok=false;}
        else if(httpUrl)ok=vUrl('wz-http-url','HTTP URL')&&ok;
        else clearErr('wz-http-url');
      }
      if(type==='otlp'){
        let otlpUrl=gVal('wz-otlp-url').trim();
        let otlpTemplate=gVal('wz-otlp-template').trim();
        if(!otlpUrl&&!otlpTemplate){setErr('wz-otlp-url','OTLP URL is required when no template is selected');ok=false;}
        else if(otlpUrl)ok=vUrl('wz-otlp-url','OTLP URL')&&ok;
        else clearErr('wz-otlp-url');
      }
      if(type==='sinks'){
        let cfg=curLoggingCfg();
        let sinkTemplate=gVal('wz-sink-template').trim();
        let sinkConfig=buildSinkReusableConfig('wz');
        if(sinkConfig===null)ok=false;
        let sinkType=sinkConfig&&sinkConfig.type?sinkConfig.type:configuredSinkType(cfg,{template:sinkTemplate});
        if(!sinkTemplate&&!sinkType){setErr('wz-sink-type','Choose a sink type or sink template');ok=false;}
        else clearErr('wz-sink-type');
        let sinkUrl=gVal('wz-sink-url').trim();
        if(sinkType&&isBufferedHttpSinkType(sinkType)){
          if(sinkUrl)ok=vUrl('wz-sink-url','Sink URL')&&ok;
          else if(!sinkTemplate&&!sinkDefaultHasUrl(cfg,sinkType)){setErr('wz-sink-url','Buffered-http sink URL is required when no template or sink defaults provide it');ok=false;}
          else clearErr('wz-sink-url');
        }
      }
      let auth=(type==='http'||type==='otlp')?buildAuthConfig('wz'):undefined;
      if((type==='http'||type==='otlp')&&auth===null)ok=false;
      let attrs=type==='otlp'?parseKvPairs('wz-otlp-resource-attrs','Resource attributes'):undefined;
      if(attrs===null)ok=false;
      if(!validatePartnerWorkflowFields('wz'))ok=false;
      if(!ok)return;
    }
    resetPreflightCtx('wizard');
    wzStep++;formActive=true;navigate();
  });
  let wzBack=document.getElementById('wz-back');
  if(wzBack)wzBack.addEventListener('click',function(){captureWizardInputs();resetPreflightCtx('wizard');if(wzStep>0)wzStep--;navigate();});
  let wzPreflight=document.getElementById('wz-preflight');
  if(wzPreflight)wzPreflight.addEventListener('click',function(){
    captureWizardInputs();
    let cfg=buildWzConfig();
    preflightCtx('wizard').loading=true;
    preflightCtx('wizard').result=null;
    navigate();
    runLoggingPreflight(cfg)
    .then(function(res){
      preflightCtx('wizard').loading=false;
      if(res.ok&&res.body){
        preflightCtx('wizard').result=res.body;
        navigate();
        return;
      }
      navigate();
      showToast('Preflight error: '+((res.body&&res.body.error)||'failed'));
    })
    .catch(function(err){
      preflightCtx('wizard').loading=false;
      navigate();
      showToast('Preflight error: '+err.message);
    });
  });
  let wzApply=document.getElementById('wz-apply');
  if(wzApply)wzApply.addEventListener('click',function(){
    captureWizardInputs();
    let cfg=buildWzConfig();
    wzApply.disabled=true;wzApply.textContent='Applying...';
    applyOperatorConfig(cfg,gVal('wz-change-summary').trim())
    .then(function(res){
      if(res.ok){showToast('Configuration applied successfully');resetPreflightCtx('wizard');formActive=false;configChangeSummary='';privacyDraftConfig=null;resetConfigHistoryDiff();resetWizardState();return loadAll().then(function(){location.hash='dashboard';navigate();});}
      else{showToast('Validation error: '+(res.body.error||'unknown'));wzApply.disabled=false;wzApply.textContent='Apply Configuration';}
    }).catch(function(err){showToast('Error: '+err.message);wzApply.disabled=false;wzApply.textContent='Apply Configuration';});
  });
  let wzExport=document.getElementById('wz-export');
  if(wzExport)wzExport.addEventListener('click',function(){
    captureWizardInputs();
    let cfg=buildWzConfig();
    let yaml=toYaml({plugins:{logging:cfg}},0);
    let blob=new Blob([yaml],{type:'text/yaml'});
    let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='plugcore-config.yaml';a.click();URL.revokeObjectURL(a.href);
  });
  let tjson=document.getElementById('ptab-json'),tyaml=document.getElementById('ptab-yaml');
  let vjson=document.getElementById('pview-json'),vyaml=document.getElementById('pview-yaml');
  if(tjson&&tyaml&&vjson&&vyaml){
    tjson.addEventListener('click',function(){tjson.classList.add('active');tyaml.classList.remove('active');vjson.style.display='';vyaml.style.display='none';});
    tyaml.addEventListener('click',function(){tyaml.classList.add('active');tjson.classList.remove('active');vjson.style.display='none';vyaml.style.display='';});
  }
}
`);
}
