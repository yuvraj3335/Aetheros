import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { buildOperatorUI } from '../../../src/ui/index.js';

describe('legacy operator UI composition', () => {
  it('builds a self-contained operator UI document from modular sections', () => {
    const html = buildOperatorUI();

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<style>');
    expect(html).toContain('<script>');
    expect(html).toContain('id="app"');
    expect(html).toContain('id="sidebar"');
    expect(html).toContain('id="content"');
    expect(html).toContain('Dashboard');
    expect(html).toContain('Configuration');
    expect(html).toContain('Payload Simulator');
    expect(html).toContain('Reusable Config');
    expect(html).toContain('Threshold Posture');
    expect(html).toContain('Threshold Policies');
    expect(html).toContain('metrics-threshold-preview');
    expect(html).toContain('metrics-threshold-default');
    expect(html).toContain('Datadog');
    expect(html).toContain('Splunk HEC');
    expect(html).toContain('Grafana Loki');
    expect(html).toContain('OTLP Collector');
    expect(html).toContain('Buffered HTTP Sink');
    expect(html).toContain('data-workflow-pick="true"');
    expect(html).toContain('let formActive = false;');
    expect(html).toContain("new EventSource('/sse')");
    expect(html).toContain('if-none-match');
    expect(html).toContain('refreshSlowData');
    expect(html).toContain('startRealtimeUpdates');
    expect(html).toContain('evtApplyRealtimeEvents');
    expect(html).toContain('buildEventInspectorSummary');
    expect(html).toContain('const operatorUiRuntime=');
    expect(html).toContain("registerReactivePage('dashboard'");
    expect(html).toContain("registerStoreReactivePage('capabilities'");
    expect(html).toContain("registerHtmlReactivePage('setup'");
    expect(html).toContain("registerStoreReactivePage('channels'");
    expect(html).toContain("registerReactivePage('delivery'");
    expect(html).toContain("registerReactivePage('events'");
    expect(html).toContain("registerStoreReactivePage('outputs'");
    expect(html).toContain("registerHtmlReactivePage('spillover'");
    expect(html).toContain("registerHtmlReactivePage('metrics'");
    expect(html).toContain("registerHtmlReactivePage('reuse'");
    expect(html).toContain("registerHtmlReactivePage('processing'");
    expect(html).toContain("registerHtmlReactivePage('config'");
    expect(html).toContain('const renderUiTableCard=');
    expect(html).toContain('const renderUiModalFrame=');
    expect(html).not.toContain("document.getElementById('content').innerHTML=fn();");
    expect(html).not.toMatch(/\bvar\s+[A-Za-z_$]/);
    expect(html).not.toContain('[object Object]');
  });

  it('emits an inline script that parses as valid JavaScript', () => {
    const html = buildOperatorUI();
    const match = html.match(/<script>([\s\S]*)<\/script>/);

    expect(match).toBeTruthy();
    expect(() => new vm.Script(match![1])).not.toThrow();
  });
});
