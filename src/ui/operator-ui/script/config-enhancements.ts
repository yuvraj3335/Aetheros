import { normalizeOperatorUiScript } from './utils.js';

export function getOperatorUiConfigurationEnhancementScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Enhanced Config Page ── */
let showCfgEdit=false, showAddRule=false, showEditRule=null;
let _pgConf=pgConf;
pgConf=function(){
  if(showCfgEdit){
    return ph('Configuration','Edit your logging plugin configuration.')+renderConfigEditForm();
  }
  if(showAddRule){
    return ph('Configuration','Add a new logging rule.')+renderAddRuleForm();
  }
  if(showEditRule){
    return ph('Configuration','Edit logging rule: '+showEditRule.id)+renderEditRuleForm(showEditRule);
  }
  let o=_pgConf();
  let ruleHdr=o.indexOf('Active Rules');
  if(ruleHdr>-1){
    let afterH2=o.indexOf('</h2>',ruleHdr);
    if(afterH2>-1) o=o.slice(0,afterH2+5)+'<div style="margin-bottom:12px"><button class="btn btn-primary btn-sm" id="btn-add-rule">Add Rule</button></div>'+o.slice(afterH2+5);
  }
  let cfgHdr=o.indexOf('Logging Plugin Configuration');
  if(cfgHdr>-1){
    let afterCfg=o.indexOf('</h2>',cfgHdr);
    if(afterCfg>-1) o=o.slice(0,afterCfg+5)+'<div style="margin-bottom:12px"><button class="btn btn-sm" id="btn-edit-cfg">Edit Config</button> <button class="btn btn-sm" id="btn-export-cfg">Export YAML</button></div>'+o.slice(afterCfg+5);
  }
  return o;
};
`);
}
