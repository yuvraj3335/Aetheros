import type {
  ApiErrorResponse,
  ConfigSnapshotResponse,
  OperatorUiBootstrapResponseMap,
  OperatorUiSseEventMap,
} from '../../../shared/api-types.js';
import { normalizeOperatorUiScript } from './utils.js';

export interface OperatorUiJsonRequestResponse<TBody> {
  ok: boolean;
  status: number;
  body: TBody | ApiErrorResponse | null;
}

export const OPERATOR_UI_BOOTSTRAP_ENDPOINTS = {
  health: '/health',
  plugin: '/plugins/logging',
  config: '/config',
  rules: '/rules',
  caps: '/capabilities',
  metricsJson: '/metrics/json',
  alerts: '/metrics/alerts',
  configHistory: '/plugins/logging/config/history',
} satisfies Record<keyof OperatorUiBootstrapResponseMap, string>;

type OperatorUiContractSmokeCheck = {
  healthStatus: OperatorUiBootstrapResponseMap['health']['status'];
  pluginHealth: NonNullable<OperatorUiBootstrapResponseMap['plugin']['runtime']>['deliveryHealth']['overallHealth'];
  configProxyTarget: Extract<OperatorUiBootstrapResponseMap['config'], ConfigSnapshotResponse>['proxy']['target'];
  ruleOutputName: OperatorUiBootstrapResponseMap['rules'][number]['deliverySummary']['outputs'][number]['displayName'];
  capabilityTagline: OperatorUiBootstrapResponseMap['caps']['product']['tagline'];
  metricsOverallHealth: OperatorUiBootstrapResponseMap['metricsJson']['overallHealth'];
  alertStatus: OperatorUiBootstrapResponseMap['alerts']['summary']['status'];
  historyRevisionCount: OperatorUiBootstrapResponseMap['configHistory']['revisions'][number]['diffSummary']['total'];
};

const OPERATOR_UI_CONTRACT_SMOKE_TEST: OperatorUiContractSmokeCheck | null = null;
void OPERATOR_UI_CONTRACT_SMOKE_TEST;

type OperatorUiRealtimeContractSmokeCheck = {
  readyRetryMs: OperatorUiSseEventMap['ready']['retryMs'];
  deliveryHealth: OperatorUiSseEventMap['delivery-health']['plugin']['runtime']['deliveryHealth']['overallHealth'];
  eventSnapshot: OperatorUiSseEventMap['events']['snapshot'];
  ruleStatsCount: OperatorUiSseEventMap['rules-stats']['rules'][number]['stats']['totalMatches'];
};

const OPERATOR_UI_REALTIME_CONTRACT_SMOKE_TEST: OperatorUiRealtimeContractSmokeCheck | null = null;
void OPERATOR_UI_REALTIME_CONTRACT_SMOKE_TEST;

const OPERATOR_UI_BOOTSTRAP_REQUESTS = [
  OPERATOR_UI_BOOTSTRAP_ENDPOINTS.health,
  OPERATOR_UI_BOOTSTRAP_ENDPOINTS.plugin,
  OPERATOR_UI_BOOTSTRAP_ENDPOINTS.config,
  OPERATOR_UI_BOOTSTRAP_ENDPOINTS.rules,
  OPERATOR_UI_BOOTSTRAP_ENDPOINTS.caps,
  OPERATOR_UI_BOOTSTRAP_ENDPOINTS.metricsJson,
  OPERATOR_UI_BOOTSTRAP_ENDPOINTS.alerts,
  OPERATOR_UI_BOOTSTRAP_ENDPOINTS.configHistory,
] as const;

export function getOperatorUiApiScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── API ── */
let realtimeSource=null;
let realtimeConnected=false;
let realtimeRetryId=null;
let realtimeConnectTimer=null;
let realtimeRetryMs=1500;
let realtimeFallbackPollMs=15000;
let slowPollId=null;
let fallbackPollId=null;
let capsEtag='';
let configHistoryEtag='';

function apiJson(path,options){
  return fetch(path,options).then(function(r){
    let etag=r.headers.get('etag')||'';
    if(r.status===304){
      return{ok:true,status:r.status,etag:etag,notModified:true,body:null};
    }
    return r.json().catch(function(){return null;}).then(function(payload){
      return{ok:r.ok,status:r.status,etag:etag,notModified:false,body:payload};
    });
  }).catch(function(){
    return{ok:false,status:0,etag:'',notModified:false,body:null};
  });
}
function api(path){
  return apiJson(path).then(function(r){
    if(!r.ok)throw new Error(String(r.status));
    return r.body;
  }).catch(function(){return null;});
}
function jsonRequest(path,method,body){
  return apiJson(path,{
    method:method||'GET',
    headers:body!==undefined?{'content-type':'application/json'}:undefined,
    body:body!==undefined?JSON.stringify(body):undefined
  }).then(function(r){
    return{ok:r.ok,status:r.status,body:r.body};
  });
}
function conditionalApi(path,etag){
  let headers={};
  if(etag)headers['if-none-match']=etag;
  return apiJson(path,{headers:headers});
}
function applyOperatorConfig(cfg,changeSummary){
  return jsonRequest('/plugins/logging/config/history/apply','POST',{
    config:cfg,
    actor:'operator-ui',
    changeSummary:changeSummary&&changeSummary.trim()?changeSummary.trim():undefined,
  });
}
function rollbackOperatorConfig(revisionId,changeSummary){
  return jsonRequest('/plugins/logging/config/history/'+encodeURIComponent(revisionId)+'/rollback','POST',{
    actor:'operator-ui',
    changeSummary:changeSummary&&changeSummary.trim()?changeSummary.trim():undefined,
  });
}
function runLoggingPreflight(config){
  let body={includeConnectivity:true};
  if(config!==undefined)body.config=config;
  return jsonRequest('/plugins/logging/preflight','POST',body);
}

function applyBootstrapResponses(r,overwriteMissing){
  let next={};
  if((overwriteMissing||r[0].ok)&&r[0].body!==null)next.health=r[0].body;
  else if(overwriteMissing)next.health=null;
  if((overwriteMissing||r[1].ok)&&r[1].body!==null)next.plugin=r[1].body;
  else if(overwriteMissing)next.plugin=null;
  if((overwriteMissing||r[2].ok)&&r[2].body!==null)next.config=r[2].body;
  else if(overwriteMissing)next.config=null;
  if((overwriteMissing||r[3].ok)&&r[3].body!==null)next.rules=r[3].body;
  else if(overwriteMissing)next.rules=null;
  if((overwriteMissing||r[4].ok)&&r[4].body!==null){next.caps=r[4].body;if(r[4].etag)capsEtag=r[4].etag;}
  else if(overwriteMissing)next.caps=null;
  if((overwriteMissing||r[5].ok)&&r[5].body!==null)next.metricsJson=r[5].body;
  else if(overwriteMissing)next.metricsJson=null;
  if((overwriteMissing||r[6].ok)&&r[6].body!==null)next.alerts=r[6].body;
  else if(overwriteMissing)next.alerts=null;
  if((overwriteMissing||r[7].ok)&&r[7].body!==null){next.configHistory=r[7].body;if(r[7].etag)configHistoryEtag=r[7].etag;}
  else if(overwriteMissing)next.configHistory=null;
  setUiState(next);
}

function currentPage(){return location.hash.slice(1)||'dashboard';}
function updateTopbarStatus(){
  let st=document.getElementById('topbar-status');
  let state=getUiState();
  if(st&&state.health)st.textContent='Up '+fmtUp(state.health.uptime);
}

function rerenderRealtimeSlice(kind){
  updateTopbarStatus();
  if(formActive)return;
  let page=currentPage();
  if(kind==='events'){
    if(page==='events'&&typeof evtRefreshView==='function')evtRefreshView();
    else if(page==='dashboard')rerenderReactivePage('dashboard');
    return;
  }
  rerenderReactivePage(page);
}

function mergeRecentTransitions(transitions){
  if(!transitions||!transitions.length)return;
  setUiState(function(state){
    if(!state.metricsJson)return;
    let merged=[], seen={};
    ((state.metricsJson.recentTransitions||[]).concat(transitions)).forEach(function(t){
      let key=[t.timestamp,t.channel,t.transport,t.destinationId,t.from,t.to].join('|');
      if(seen[key])return;
      seen[key]=true;
      merged.push(t);
    });
    merged.sort(function(a,b){return a.timestamp.localeCompare(b.timestamp);});
    if(merged.length>200)merged=merged.slice(merged.length-200);
    return{
      metricsJson:Object.assign({},state.metricsJson,{recentTransitions:merged}),
    };
  });
}

function applyRealtimeHealth(payload){
  if(!payload||!payload.health)return;
  setUiState({health:payload.health});
  rerenderRealtimeSlice('health');
}

function applyRealtimeDeliveryHealth(payload){
  if(!payload||!payload.plugin||!payload.plugin.runtime)return;
  setUiState(function(state){
    let currentPlugin=state.plugin||{};
    let currentRuntime=currentPlugin.runtime||{};
    return{
      plugin:Object.assign({},currentPlugin,{
        enabled:payload.plugin.enabled,
        runtime:Object.assign({},currentRuntime,{
          deliveryHealth:payload.plugin.runtime.deliveryHealth,
          channels:payload.plugin.runtime.channels,
          spilloverOperations:payload.plugin.runtime.spilloverOperations,
          inspector:payload.plugin.runtime.inspector,
        }),
      }),
    };
  });
  rerenderRealtimeSlice('delivery');
}

function applyRealtimeMetrics(payload){
  if(!payload)return;
  setUiState(function(){
    let next={};
    if(payload.metrics)next.metricsJson=payload.metrics;
    if(payload.alerts)next.alerts=payload.alerts;
    return next;
  });
  rerenderRealtimeSlice('metrics');
}

function applyRealtimeRuleStats(payload){
  if(!payload||!payload.rules)return;
  setUiState({rules:payload.rules});
  rerenderRealtimeSlice('rules');
}

function applyRealtimeHealthTransitions(payload){
  if(!payload||!payload.transitions)return;
  mergeRecentTransitions(payload.transitions);
  rerenderRealtimeSlice('transitions');
}

function applyRealtimeEvents(payload){
  if(!payload||typeof evtApplyRealtimeEvents!=='function')return;
  evtApplyRealtimeEvents(payload);
}

function parseRealtimePayload(evt){
  try{return JSON.parse(evt.data);}catch{return null;}
}

function stopSlowDataPolling(){
  if(slowPollId){clearInterval(slowPollId);slowPollId=null;}
}

function startSlowDataPolling(){
  if(slowPollId)return;
  slowPollId=setInterval(function(){
    if(formActive)return;
    refreshSlowData();
  },realtimeFallbackPollMs);
}

function stopFallbackPolling(){
  if(fallbackPollId){clearInterval(fallbackPollId);fallbackPollId=null;}
}

function startFallbackPolling(){
  if(fallbackPollId)return;
  fallbackPollId=setInterval(function(){
    if(formActive)return;
    refresh();
  },realtimeFallbackPollMs);
}

function clearRealtimeTimers(){
  if(realtimeRetryId){clearTimeout(realtimeRetryId);realtimeRetryId=null;}
  if(realtimeConnectTimer){clearTimeout(realtimeConnectTimer);realtimeConnectTimer=null;}
}

function stopRealtimeSource(){
  if(realtimeSource){
    realtimeSource.close();
    realtimeSource=null;
  }
  clearRealtimeTimers();
  realtimeConnected=false;
}

function disableFallbackPolling(){
  stopFallbackPolling();
  startSlowDataPolling();
  if(typeof evtStopAutoRefresh==='function')evtStopAutoRefresh();
}

function enableFallbackPolling(){
  stopSlowDataPolling();
  startFallbackPolling();
  if(currentPage()==='events'&&!getUiState().eventsPage.paused&&typeof evtAutoRefresh==='function')evtAutoRefresh();
}

function scheduleRealtimeReconnect(){
  if(realtimeRetryId)return;
  realtimeRetryId=setTimeout(function(){
    realtimeRetryId=null;
    startRealtimeUpdates();
  },realtimeRetryMs);
}

function handleRealtimeFailure(){
  stopRealtimeSource();
  enableFallbackPolling();
  scheduleRealtimeReconnect();
}

function startRealtimeUpdates(){
  if(typeof EventSource!=='function'){
    enableFallbackPolling();
    return;
  }

  stopRealtimeSource();
  let source=new EventSource('/sse');
  realtimeSource=source;
  realtimeConnectTimer=setTimeout(function(){
    if(realtimeSource===source&&!realtimeConnected)handleRealtimeFailure();
  },5000);

  source.onopen=function(){
    realtimeConnected=true;
    if(realtimeConnectTimer){clearTimeout(realtimeConnectTimer);realtimeConnectTimer=null;}
    disableFallbackPolling();
  };
  source.onerror=function(){
    if(realtimeSource===source)handleRealtimeFailure();
  };
  source.addEventListener('ready',function(evt){
    let payload=parseRealtimePayload(evt);
    realtimeConnected=true;
    if(payload&&payload.retryMs)realtimeRetryMs=payload.retryMs;
    if(payload&&payload.fallbackPollMs)realtimeFallbackPollMs=payload.fallbackPollMs;
    if(realtimeConnectTimer){clearTimeout(realtimeConnectTimer);realtimeConnectTimer=null;}
    disableFallbackPolling();
  });
  source.addEventListener('health',function(evt){applyRealtimeHealth(parseRealtimePayload(evt));});
  source.addEventListener('delivery-health',function(evt){applyRealtimeDeliveryHealth(parseRealtimePayload(evt));});
  source.addEventListener('metrics-snapshot',function(evt){applyRealtimeMetrics(parseRealtimePayload(evt));});
  source.addEventListener('rules-stats',function(evt){applyRealtimeRuleStats(parseRealtimePayload(evt));});
  source.addEventListener('health-transitions',function(evt){applyRealtimeHealthTransitions(parseRealtimePayload(evt));});
  source.addEventListener('events',function(evt){applyRealtimeEvents(parseRealtimePayload(evt));});
}

function isRealtimeConnected(){return realtimeConnected;}

function loadAll(){
  return Promise.all([${OPERATOR_UI_BOOTSTRAP_REQUESTS.map((path) => `apiJson('${path}')`).join(',')}])
  .then(function(r){applyBootstrapResponses(r,true);setUiState({loading:false});updateTopbarStatus();})
  .catch(function(){setUiState({loading:false});});
}
function refresh(){
  if(formActive)return Promise.resolve();
  return Promise.all([${OPERATOR_UI_BOOTSTRAP_REQUESTS.map((path) => `apiJson('${path}')`).join(',')}])
  .then(function(r){applyBootstrapResponses(r,false);navigate();});
}
function refreshSlowData(){
  return Promise.all([
    conditionalApi('/capabilities',capsEtag),
    conditionalApi('/plugins/logging/config/history',configHistoryEtag),
  ]).then(function(r){
    let next={};
    if(r[0].ok&&!r[0].notModified&&r[0].body!==null){next.caps=r[0].body;if(r[0].etag)capsEtag=r[0].etag;}
    if(r[1].ok&&!r[1].notModified&&r[1].body!==null){next.configHistory=r[1].body;if(r[1].etag)configHistoryEtag=r[1].etag;}
    if(Object.keys(next).length)setUiState(next);
    if(!formActive){
      let page=currentPage();
      if(page==='capabilities'||page==='config')navigate();
    }
  });
}`);
}
