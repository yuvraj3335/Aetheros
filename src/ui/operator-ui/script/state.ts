import {
  createInitialOperatorUiAppState,
  type OperatorUiAppState,
} from '../app-state.js';

export type OperatorUiState = OperatorUiAppState;

export interface OperatorUiSampleInput {
  eventType: string;
  channel: string;
  method: string;
  path: string;
  statusCode: string;
  requestBody: string;
  responseBody: string;
  requestHeaders: string;
  responseHeaders: string;
  state: string;
}

const initialState: OperatorUiState = createInitialOperatorUiAppState();

const simulatorSample: OperatorUiSampleInput = {
  eventType: 'http.response',
  channel: 'http',
  method: 'POST',
  path: '/orders',
  statusCode: '200',
  requestBody: '{\n  "customerId": "cust-123",\n  "orderId": "ord-42"\n}',
  responseBody: '{\n  "ok": true,\n  "orderId": "ord-42"\n}',
  requestHeaders: '{\n  "content-type": "application/json",\n  "x-tenant-id": "acme"\n}',
  responseHeaders: '{\n  "content-type": "application/json"\n}',
  state: '{\n  "_log.tenant": "acme"\n}',
};

const privacyPreviewSample: OperatorUiSampleInput = {
  eventType: 'http.response',
  channel: 'http',
  method: 'POST',
  path: '/checkout',
  statusCode: '200',
  requestBody: '{\n  "email": "customer@example.com",\n  "password": "super-secret",\n  "cardNumber": "4111 1111 1111 1111"\n}',
  responseBody: '{\n  "ok": true,\n  "customerEmail": "customer@example.com"\n}',
  requestHeaders: '{\n  "content-type": "application/json",\n  "authorization": "Bearer test-secret"\n}',
  responseHeaders: '{\n  "content-type": "application/json"\n}',
  state: '{\n  "_log.customerEmail": "customer@example.com"\n}',
};

function toScriptJson(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

export function getOperatorUiStateBootstrapScript(): string {
  return [
    '(function(){',
    "'use strict';",
    '',
    `const operatorUiStore=createStore(${toScriptJson(initialState)});`,
    'const S=operatorUiStore.getState();',
    'function getUiState(){return operatorUiStore.getState();}',
    'function setUiState(update){return operatorUiStore.setState(update);}',
    "function setEventsPage(update){",
    '  let current=getUiState().eventsPage;',
    "  let patch=typeof update==='function'?update(current):update;",
    "  if(!patch||typeof patch!=='object')return current;",
    '  let next=Object.assign({},current,patch);',
    "  if(!Object.prototype.hasOwnProperty.call(next,'filter'))next.filter=current.filter;",
    "  if(!Object.prototype.hasOwnProperty.call(next,'openRows'))next.openRows=current.openRows;",
    '  setUiState({eventsPage:next});',
    '  return next;',
    '}',
    "let formActive = false;",
    "let wzStep = 0;",
    "let wzData = {};",
    "let simRecentEvents = [];",
    "let simResult = null;",
    "let simLoading = false;",
    "let simSourceType = 'recent';",
    "let simSelectedSeq = '';",
    "let simSelectedTarget = '';",
    "let simUseOverride = false;",
    "let simOverrideText = '';",
    `let simSample = ${toScriptJson(simulatorSample)};`,
    "let privacyPreviewResult = null;",
    "let privacyPreviewLoading = false;",
    "let privacyPreviewSourceType = 'sample';",
    "let privacyPreviewSelectedSeq = '';",
    "let privacyDraftConfig = null;",
    `let privacyPreviewSample = ${toScriptJson(privacyPreviewSample)};`,
    "let ruleFormTargets = [];",
    "let rulePreviewResult = null;",
    "let rulePreviewLoading = false;",
    "let configHistoryDiff = null;",
    "let configHistoryLoading = false;",
    "let configChangeSummary = '';",
    "let configRollbackSummary = '';",
    "let preflightState = {",
    "  live: { loading: false, result: null },",
    "  edit: { loading: false, result: null },",
    "  preview: { loading: false, result: null },",
    "  wizard: { loading: false, result: null },",
    "};",
  ].join('\n');
}
