import { normalizeOperatorUiScript } from '../script/utils.js';

export function getMetricsPageScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Metrics & Alerts ── */
function pgMetrics(){
  let mj=S.metricsJson, al=S.alerts;
  let o=ph('Metrics & Alerts','Delivery telemetry, threshold posture, and operator alert guidance.');
  let thresholdSummary=al&&al.summary?al.summary:null;
  let thresholdAlerts=al&&al.alerts?al.alerts:[];
  let defaultPolicy=currentThresholdPolicy('default');
  let auditPolicy=currentThresholdPolicy('audit');
  let auditOverrides=thresholdAuditOverridesConfigured();

  o+='<div class="section"><h2>Scrape Endpoints</h2>';
  o+='<div class="grid-3">';
  o+='<div class="feature-card"><h4>Prometheus</h4><p>Scrape-ready metrics in Prometheus text format.</p><code class="mono" style="font-size:11px;display:block;margin-top:8px;padding:8px;background:var(--bg);border-radius:4px">GET /metrics</code></div>';
  o+='<div class="feature-card"><h4>JSON Metrics</h4><p>Structured metrics with labels and types.</p><code class="mono" style="font-size:11px;display:block;margin-top:8px;padding:8px;background:var(--bg);border-radius:4px">GET /metrics/json</code></div>';
  o+='<div class="feature-card"><h4>Health Transitions</h4><p>Destination health state change events.</p><code class="mono" style="font-size:11px;display:block;margin-top:8px;padding:8px;background:var(--bg);border-radius:4px">GET /metrics/transitions</code></div>';
  o+='</div></div>';

  if(!mj){
    o+=renderThresholdPostureSection(thresholdSummary,thresholdAlerts);
    o+=renderThresholdPolicySection(defaultPolicy,auditPolicy,auditOverrides);
    return o+empty('No metrics data available. Ensure the logging plugin is running with remote destinations configured.');
  }

  o+='<div class="metric-grid">';
  o+=mc('Overall Health',hBadge(mj.overallHealth),pBadge(mj.overallPressure));
  let totSent=0,totDrop=0,totFilt=0,totQueue=0,totSpill=0;
  if(mj.metrics){mj.metrics.forEach(function(m){
    if(m.name==='plugcore_delivery_channel_sent_events_total')totSent+=m.value;
    if(m.name==='plugcore_delivery_channel_dropped_events_total')totDrop+=m.value;
    if(m.name==='plugcore_delivery_channel_filtered_events_total')totFilt+=m.value;
    if(m.name==='plugcore_delivery_channel_queue_depth')totQueue+=m.value;
    if(m.name==='plugcore_delivery_channel_spillover_depth')totSpill+=m.value;
  });}
  o+=mc('Total Sent',fmtN(totSent),'events','success');
  o+=mc('Total Dropped',fmtN(totDrop),'events',totDrop>0?'error':'success');
  o+=mc('Queue Depth',fmtN(totQueue),'items',totQueue>0?'warning':'muted');
  o+=mc('Spillover Depth',fmtN(totSpill),'items',totSpill>0?'warning':'muted');
  if(thresholdSummary){
    o+=mc('Threshold Posture',thresholdStatusBadge(thresholdSummary.status),thresholdSummary.activeAlerts+' active alerts',thresholdSummary.status==='critical'?'error':thresholdSummary.status==='warning'?'warning':'success');
    o+=mc('Alert Noise',thresholdSummary.noisy?tag('noisy','warning'):'<span class="text-muted">quiet</span>',thresholdSummary.noisy?fmtN(thresholdSummary.noisyTransitions)+' transitions in 15m':'stable posture',thresholdSummary.noisy?'warning':'muted');
  }
  o+='</div>';

  if(mj.metrics){
    let sampMetrics=mj.metrics.filter(function(m){return m.name&&m.name.indexOf('plugcore_sampling_')===0;});
    if(sampMetrics.length){
      o+='<div class="section"><h2>Sampling</h2>';
      o+='<div class="grid-2">';
      ['default','audit'].forEach(function(cn){
        let chm=sampMetrics.filter(function(m){return m.labels&&m.labels.channel===cn;});
        if(!chm.length)return;
        let sv=function(n){let f=chm.find(function(m){return m.name===n;});return f?f.value:0;};
        let total=sv('plugcore_sampling_total_requests');
        let sampled=sv('plugcore_sampling_sampled_responses');
        let pct=total>0?((sampled/total)*100).toFixed(1)+'%':'-';
        let body='<div class="kv-list">';
        body+=kv('Success Rate',String(sv('plugcore_sampling_success_rate')));
        body+=kv('Error Rate',String(sv('plugcore_sampling_error_rate')));
        body+=kv('Slow Rate',sv('plugcore_sampling_slow_rate')+' (threshold: '+sv('plugcore_sampling_slow_threshold_ms')+'ms)');
        body+='</div>';
        body+='<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border-light)">';
        body+='<div class="metric-grid" style="grid-template-columns:repeat(3,1fr)">';
        body+=mc('Total Evaluated',fmtN(total),'requests');
        body+=mc('Sampled',fmtN(sampled)+' ('+pct+')','responses',sampled<total?'warning':'success');
        let totalDropped=sv('plugcore_sampling_dropped_by_success_rate')+sv('plugcore_sampling_dropped_by_error_rate')+sv('plugcore_sampling_dropped_by_slow_rate');
        body+=mc('Dropped',fmtN(totalDropped),'responses',totalDropped>0?'error':'success');
        body+='</div>';
        body+='<div class="kv-list" style="margin-top:8px">';
        body+=kv('Dropped by Success',String(sv('plugcore_sampling_dropped_by_success_rate')));
        body+=kv('Dropped by Error',String(sv('plugcore_sampling_dropped_by_error_rate')));
        body+=kv('Dropped by Slow',String(sv('plugcore_sampling_dropped_by_slow_rate')));
        body+='</div></div>';
        o+=card(cn.charAt(0).toUpperCase()+cn.slice(1)+' Channel Sampling',body);
      });
      o+='</div></div>';
    }
  }

  o+=renderThresholdPostureSection(thresholdSummary,thresholdAlerts);
  o+=renderThresholdPolicySection(defaultPolicy,auditPolicy,auditOverrides);

  let destMetrics=[];
  if(mj.metrics){
    let byDest={};
    mj.metrics.forEach(function(m){
      if(!m.labels||!m.labels.destination)return;
      let key=m.labels.channel+'/'+m.labels.transport+'/'+m.labels.destination;
      if(!byDest[key])byDest[key]={key:key,ch:m.labels.channel,tp:m.labels.transport,id:m.labels.destination,metrics:{}};
      if(m.labels.state||m.labels.level){
        if(m.name==='plugcore_delivery_health'&&m.value===1)byDest[key].health=m.labels.state;
        if(m.name==='plugcore_delivery_pressure'&&m.value===1)byDest[key].pressure=m.labels.level;
      }else{byDest[key].metrics[m.name]=m.value;}
    });
    for(let k in byDest)destMetrics.push(byDest[k]);
  }
  if(destMetrics.length){
    o+='<div class="section"><h2>Per-Destination Telemetry</h2>';
    o+='<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr>';
    o+='<th>Destination</th><th>Channel</th><th>Transport</th><th>Health</th><th>Queue</th><th>Spillover</th><th>Drop Rate</th><th>Replay Lag</th><th>Sent</th><th>Dropped</th><th>Failures</th>';
    o+='</tr></thead><tbody>';
    destMetrics.forEach(function(d){
      let v=function(n){return d.metrics[n]||0;};
      o+='<tr>';
      o+='<td class="mono">'+esc(d.id)+'</td>';
      o+='<td>'+tag(d.ch,'info')+'</td>';
      o+='<td>'+tag(d.tp)+'</td>';
      o+='<td>'+(d.health?hBadge(d.health):'<span class="badge badge-muted">-</span>')+'</td>';
      o+='<td>'+fmtN(v('plugcore_delivery_queue_depth'))+' <span class="text-muted">('+fmtPct(v('plugcore_delivery_queue_utilization_pct'))+')</span></td>';
      o+='<td>'+fmtN(v('plugcore_delivery_spillover_depth'))+' <span class="text-muted">('+fmtPct(v('plugcore_delivery_spillover_utilization_pct'))+')</span></td>';
      o+='<td>'+fmtPct(v('plugcore_delivery_drop_rate_pct'))+'</td>';
      o+='<td>'+(v('plugcore_delivery_replay_lag_ms')>0?fmtUp(v('plugcore_delivery_replay_lag_ms')):'-')+'</td>';
      o+='<td>'+fmtN(v('plugcore_delivery_sent_events_total'))+'</td>';
      o+='<td style="color:'+(v('plugcore_delivery_dropped_events_total')>0?'var(--error)':'inherit')+'">'+fmtN(v('plugcore_delivery_dropped_events_total'))+'</td>';
      o+='<td>'+fmtN(v('plugcore_delivery_consecutive_failures'))+'</td>';
      o+='</tr>';
    });
    o+='</tbody></table></div></div></div>';
  }

  if(mj.recentTransitions&&mj.recentTransitions.length){
    o+='<div class="section"><h2>Recent Health Transitions</h2>';
    o+='<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr>';
    o+='<th>Time</th><th>Channel</th><th>Transport</th><th>Destination</th><th>From</th><th>To</th>';
    o+='</tr></thead><tbody>';
    let recent=mj.recentTransitions.slice(-20).reverse();
    recent.forEach(function(t){
      o+='<tr>';
      o+='<td class="mono" style="font-size:11px">'+fmtTime(t.timestamp)+'</td>';
      o+='<td>'+tag(t.channel,'info')+'</td>';
      o+='<td>'+tag(t.transport)+'</td>';
      o+='<td class="mono">'+esc(t.destinationId)+'</td>';
      o+='<td>'+hBadge(t.from)+'</td>';
      o+='<td>'+hBadge(t.to)+'</td>';
      o+='</tr>';
    });
    o+='</tbody></table></div></div></div>';
  }

  if(al&&al.recommendations&&al.recommendations.length){
    o+='<div class="section"><h2>Alert Rule Recommendations</h2>';
    o+='<p class="page-subtitle" style="margin-bottom:16px">Suggested alerting rules aligned with the active default-channel threshold policy. Use these with Prometheus, Grafana, or any PromQL-compatible system.</p>';
    al.recommendations.forEach(function(r){
      let sev=r.severity==='critical'?'error':'warning';
      o+='<div class="card" style="margin-bottom:12px"><div class="card-header"><h3>'+esc(r.name)+' <span class="badge badge-'+sev+'">'+esc(r.severity)+'</span></h3></div>';
      o+='<div class="card-body"><div class="kv-list">';
      o+=kv('Metric','<code class="mono" style="font-size:11px">'+esc(r.metric)+'</code>');
      o+=kv('Condition',esc(r.condition));
      o+=kv('Description',esc(r.description));
      o+=kv('PromQL','<code class="mono" style="font-size:11px;display:block;margin-top:4px;padding:6px 10px;background:var(--bg);border-radius:4px;white-space:pre-wrap">'+esc(r.promqlExample)+'</code>');
      o+='</div></div></div>';
    });
    o+='</div>';
  }

  return o;
}

function renderThresholdPostureSection(summary,alerts){
  let o='<div class="section"><h2>Threshold Posture</h2>';
  if(!summary||!summary.observed){
    return o+empty('Threshold posture will appear once PlugCore has live remote delivery health to evaluate.')+'</div>';
  }
  o+='<div class="grid-2">';
  let postureBody='<div class="kv-list">';
  postureBody+=kv('Status',thresholdStatusBadge(summary.status));
  postureBody+=kv('Active Alerts',fmtN(summary.activeAlerts));
  postureBody+=kv('Warnings',fmtN(summary.warningAlerts));
  postureBody+=kv('Critical',fmtN(summary.criticalAlerts));
  postureBody+=kv('Noise',summary.noisy?tag('noisy','warning'):'<span class="text-muted">quiet</span>');
  if(summary.noisy)postureBody+=kv('Recent Transitions',fmtN(summary.noisyTransitions)+' in 15m');
  postureBody+='</div>';
  o+=card('Current Posture',postureBody);
  let guidanceBody='<div class="kv-list">';
  (summary.guidance||[]).forEach(function(msg,idx){guidanceBody+=kv(idx===0?'Guidance':'',esc(msg));});
  guidanceBody+='</div>';
  o+=card('Operator Guidance',guidanceBody);
  o+='</div>';
  if(alerts&&alerts.length){
    o+='<div class="card" style="margin-top:16px"><div class="card-header"><h3>Active Threshold Alerts</h3></div><div class="card-body"><div class="table-wrap"><table class="tbl"><thead><tr>';
    o+='<th>Severity</th><th>Channel</th><th>Scope</th><th>Metric</th><th>Current</th><th>Threshold</th><th>Guidance</th>';
    o+='</tr></thead><tbody>';
    alerts.forEach(function(alert){
      o+='<tr>';
      o+='<td>'+thresholdSeverityBadge(alert.severity)+'</td>';
      o+='<td>'+tag(alert.channel,'info')+'</td>';
      o+='<td>'+esc(alert.label)+'</td>';
      o+='<td>'+esc(thresholdMetricLabel(alert.metric))+'</td>';
      o+='<td>'+esc(thresholdValue(alert.current,alert.unit))+'</td>';
      o+='<td>'+esc(thresholdValue(alert.threshold,alert.unit))+'</td>';
      o+='<td style="min-width:220px">'+esc(alert.guidance)+'</td>';
      o+='</tr>';
    });
    o+='</tbody></table></div></div></div>';
  }
  return o+'</div>';
}

function renderThresholdPolicySection(defaultPolicy,auditPolicy,auditOverrides){
  let o='<div class="section"><h2>Threshold Policies</h2>';
  o+='<p class="page-subtitle" style="margin-bottom:16px">Tune when PlugCore should surface delivery pressure as warning or critical. Preview changes before applying them live.</p>';
  o+='<div class="grid-2">';
  o+=card('Default Channel Policy',renderThresholdPolicyCard('metrics-threshold-default',defaultPolicy,true),'');
  o+=card('Audit Channel Policy',renderThresholdPolicyCard('metrics-threshold-audit',auditPolicy,auditOverrides),auditOverrides?'<span class="badge badge-info">override</span>':'<span class="badge badge-muted">inherits default</span>');
  o+='</div>';
  o+='<div class="card" style="margin-top:16px"><div class="card-body">';
  o+='<div class="form-actions">';
  o+='<button class="btn btn-primary" id="metrics-threshold-preview">Preview Threshold Update</button>';
  o+='<button class="btn" id="metrics-threshold-reset">Reset to Current Policy</button>';
  o+='</div>';
  o+='<div class="hint">Queue and spillover percentages feed runtime pressure posture. Failure, drop-rate, replay-lag, and degraded-destination thresholds drive operator alerts and guidance.</div>';
  o+='</div></div>';
  return o+'</div>';
}

function renderThresholdPolicyCard(prefix,policy,enabled){
  let o='';
  if(prefix==='metrics-threshold-audit'){
    o+=fToggle(prefix+'-enabled','Use a dedicated audit-channel policy',enabled);
  }else{
    o+='<p class="hint" style="margin-bottom:12px">Default thresholds are also used for alert recommendations unless audit overrides are enabled.</p>';
  }
  o+='<div id="'+prefix+'-fields"'+((prefix==='metrics-threshold-audit'&&!enabled)?' style="display:none"':'')+'>';
  o+='<div class="fg-row">';
  o+=fg(prefix+'-queue-depth-warning','Queue warning %',fInput(prefix+'-queue-depth-warning','number',String(policy.queueDepthPct.warning),'data-threshold-field="true" min="0" max="100" step="0.1"'),'Warn when queue utilization reaches this percentage');
  o+=fg(prefix+'-queue-depth-critical','Queue critical %',fInput(prefix+'-queue-depth-critical','number',String(policy.queueDepthPct.critical),'data-threshold-field="true" min="0" max="100" step="0.1"'),'Critical posture once queue utilization reaches this percentage');
  o+='</div><div class="fg-row">';
  o+=fg(prefix+'-spillover-depth-warning','Spillover warning %',fInput(prefix+'-spillover-depth-warning','number',String(policy.spilloverDepthPct.warning),'data-threshold-field="true" min="0" max="100" step="0.1"'),'Warn when persisted spillover reaches this percentage of capacity');
  o+=fg(prefix+'-spillover-depth-critical','Spillover critical %',fInput(prefix+'-spillover-depth-critical','number',String(policy.spilloverDepthPct.critical),'data-threshold-field="true" min="0" max="100" step="0.1"'),'Critical posture once persisted spillover reaches this percentage');
  o+='</div><div class="fg-row">';
  o+=fg(prefix+'-consecutive-failures-warning','Failure warning',fInput(prefix+'-consecutive-failures-warning','number',String(policy.consecutiveFailures.warning),'data-threshold-field="true" min="0" step="1"'),'Warn after this many consecutive destination failures');
  o+=fg(prefix+'-consecutive-failures-critical','Failure critical',fInput(prefix+'-consecutive-failures-critical','number',String(policy.consecutiveFailures.critical),'data-threshold-field="true" min="0" step="1"'),'Critical posture after this many consecutive failures');
  o+='</div><div class="fg-row">';
  o+=fg(prefix+'-drop-rate-warning','Drop-rate warning %',fInput(prefix+'-drop-rate-warning','number',String(policy.dropRatePct.warning),'data-threshold-field="true" min="0" max="100" step="0.1"'),'Warn when the processed drop ratio reaches this percentage');
  o+=fg(prefix+'-drop-rate-critical','Drop-rate critical %',fInput(prefix+'-drop-rate-critical','number',String(policy.dropRatePct.critical),'data-threshold-field="true" min="0" max="100" step="0.1"'),'Critical posture once the processed drop ratio reaches this percentage');
  o+='</div><div class="fg-row">';
  o+=fg(prefix+'-drop-rate-min-events','Drop-rate minimum events',fInput(prefix+'-drop-rate-min-events','number',String(policy.dropRatePct.minEvents),'data-threshold-field="true" min="1" step="1"'),'Ignore drop-rate posture until this many processed events are observed');
  o+=fg(prefix+'-degraded-destinations-warning','Degraded warning',fInput(prefix+'-degraded-destinations-warning','number',String(policy.degradedDestinations.warning),'data-threshold-field="true" min="0" step="1"'),'Warn once this many destinations are degraded');
  o+='</div><div class="fg-row">';
  o+=fg(prefix+'-replay-lag-minutes-warning','Replay-lag warning (minutes)',fInput(prefix+'-replay-lag-minutes-warning','number',String((policy.replayLagMs.warning/60000).toFixed(1).replace(/\\.0$/,'')),'data-threshold-field="true" min="0" step="0.1"'),'Warn once oldest persisted spillover exceeds this age');
  o+=fg(prefix+'-replay-lag-minutes-critical','Replay-lag critical (minutes)',fInput(prefix+'-replay-lag-minutes-critical','number',String((policy.replayLagMs.critical/60000).toFixed(1).replace(/\\.0$/,'')),'data-threshold-field="true" min="0" step="0.1"'),'Critical posture once oldest persisted spillover exceeds this age');
  o+='</div><div class="fg-row">';
  o+=fg(prefix+'-degraded-destinations-critical','Degraded critical',fInput(prefix+'-degraded-destinations-critical','number',String(policy.degradedDestinations.critical),'data-threshold-field="true" min="0" step="1"'),'Critical posture once this many destinations are degraded');
  o+='<div></div></div></div>';
  return o;
}

function thresholdMetricLabel(metric){
  if(metric==='queueDepthPct')return'Queue depth %';
  if(metric==='spilloverDepthPct')return'Spillover depth %';
  if(metric==='consecutiveFailures')return'Consecutive failures';
  if(metric==='dropRatePct')return'Drop rate %';
  if(metric==='replayLagMs')return'Replay lag';
  if(metric==='degradedDestinations')return'Degraded destinations';
  return metric;
}
function thresholdValue(value,unit){
  if(unit==='pct')return Number(value).toFixed(1)+'%';
  if(unit==='ms')return fmtUp(Number(value));
  return fmtN(value);
}
function thresholdStatusBadge(status){
  let cls=status==='critical'?'error':status==='warning'?'warning':'success';
  return'<span class="badge badge-'+cls+'">'+esc(status||'healthy')+'</span>';
}
function thresholdSeverityBadge(status){
  let cls=status==='critical'?'error':'warning';
  return'<span class="badge badge-'+cls+'">'+esc(status)+'</span>';
}
registerHtmlReactivePage('metrics',function(){return pgMetrics();},{
  select:function(state){return[state.metricsJson,state.alerts];},
  afterRender:bindForms
});
`);
}
