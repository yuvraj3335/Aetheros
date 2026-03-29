import { normalizeOperatorUiScript } from './utils.js';

export function getOperatorUiRouterScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Router ── */
const titles={dashboard:'Dashboard',capabilities:'Capabilities',setup:'Setup',channels:'Channels',events:'Event Inspector',simulator:'Payload Simulator',outputs:'Outputs',delivery:'Delivery & Controls',spillover:'Spillover Ops Center',metrics:'Metrics & Alerts',reuse:'Reusable Config',processing:'Processing',config:'Configuration'};
const reactivePages={};
let activeReactivePage=null;
function selectOperatorDataState(state){
  return[state.health,state.plugin,state.config,state.rules,state.caps,state.metricsJson,state.alerts,state.configHistory];
}
function registerReactivePage(page,createPage){
  reactivePages[page]=createPage;
}
function enhanceReactivePageInstance(instance,options){
  let select=options&&typeof options.select==='function'?options.select:selectOperatorDataState;
  let afterRender=options&&typeof options.afterRender==='function'?options.afterRender:null;
  instance.onCleanup(operatorUiStore.subscribe(select,function(){
    instance.update();
  }));
  if(afterRender){
    let baseMount=instance.mount;
    let baseUpdate=instance.update;
    instance.mount=function(container,props){
      baseMount.call(instance,container,props);
      afterRender();
      return instance;
    };
    instance.update=function(props){
      baseUpdate.call(instance,props);
      afterRender();
      return instance;
    };
  }
  return instance;
}
function registerStoreReactivePage(page,renderPage,options){
  registerReactivePage(page,function(){
    let createPageComponent=component(function(){
      return renderPage(getUiState());
    },{});
    return enhanceReactivePageInstance(createPageComponent({}),options);
  });
}
function registerHtmlReactivePage(page,renderPage,options){
  registerStoreReactivePage(page,function(){
    return html([renderPage(getUiState())]);
  },options);
}
function hasReactivePage(page){
  return typeof reactivePages[page]==='function';
}
function destroyReactivePage(){
  if(!activeReactivePage||!activeReactivePage.instance)return;
  if(typeof activeReactivePage.instance.destroy==='function')activeReactivePage.instance.destroy();
  activeReactivePage=null;
}
function mountReactivePage(page){
  let container=document.getElementById('content');
  if(!container)return;
  if(activeReactivePage&&activeReactivePage.page===page){
    if(activeReactivePage.instance&&typeof activeReactivePage.instance.update==='function')activeReactivePage.instance.update({page:page});
    return;
  }
  destroyReactivePage();
  let createPage=reactivePages[page];
  if(typeof createPage!=='function')return;
  let instance=createPage({page:page});
  if(instance&&typeof instance.mount==='function')instance.mount(container,{page:page});
  activeReactivePage={page:page,instance:instance};
}
function rerenderReactivePage(page){
  if(!activeReactivePage||!activeReactivePage.instance)return false;
  if(page&&activeReactivePage.page!==page)return false;
  if(typeof activeReactivePage.instance.update==='function')activeReactivePage.instance.update({page:activeReactivePage.page});
  return true;
}
function navigate(){
  let page=location.hash.slice(1)||'dashboard';
  if(!hasReactivePage(page))page='dashboard';
  document.getElementById('topbar-title').textContent=titles[page]||'Dashboard';
  let st=document.getElementById('topbar-status');
  if(S.health)st.textContent='Up '+fmtUp(S.health.uptime);
  document.querySelectorAll('.nav-item').forEach(function(el){
    let t=(el.getAttribute('href')||'').slice(1);
    el.classList.toggle('active',t===page||(page==='dashboard'&&!t));
  });
  mountReactivePage(page);
  let sb=document.getElementById('sidebar');if(sb)sb.classList.remove('open');
}`);
}
