import { normalizeOperatorUiScript } from './utils.js';

export function getOperatorUiActionScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Actions ── */
function runRuntimeAction(action,payload,button){
  let actionName=String(action||'');
  let nextPayload=payload&&typeof payload==='object'?Object.assign({},payload):{};
  if(actionName==='purge'){
    let target=nextPayload.destinationId||nextPayload.sinkId||'the selected destination set';
    if(!window.confirm('Purge disk spillover for '+target+'? This permanently deletes queued spill files and cannot be undone.'))return Promise.resolve(false);
    nextPayload.confirmPurge=true;
    if(!nextPayload.destinationId)nextPayload.confirmAll=true;
  }
  let originalLabel=button?button.textContent:actionName;
  if(button){
    button.disabled=true;
    button.textContent='...';
  }
  return jsonRequest('/plugins/logging/runtime/actions/'+actionName,'POST',nextPayload)
  .then(function(res){
    let message=res.body&&typeof res.body==='object'&&res.body.error?res.body.error:null;
    showToast(res.ok?'Action completed: '+actionName:(message||'Action failed'));
    if(res.ok)return refresh().then(function(){return true;});
    return false;
  })
  .catch(function(err){
    showToast('Error: '+err.message);
    return false;
  })
  .finally(function(){
    if(button){
      button.disabled=false;
      button.textContent=originalLabel;
    }
  });
}
function handleAction(e){
  let b=e.currentTarget;
  let payload={};
  let a=b.getAttribute('data-action');
  ['channel','transport','destination','sink-id'].forEach(function(k){let v=b.getAttribute('data-'+k);if(v)payload[k.replace('-','I').replace('I','')]= v;});
  if(payload.sinkid){payload.sinkId=payload.sinkid;delete payload.sinkid;}
  if(payload.destination){payload.destinationId=payload.destination;delete payload.destination;}
  if(payload.transport==='sinks'&&payload.sinkId)delete payload.transport;
  runRuntimeAction(a,payload,b);
}
function showToast(m){let t=document.getElementById('toast');t.textContent=m;t.classList.add('show');setTimeout(function(){t.classList.remove('show');},3000);}`);
}
