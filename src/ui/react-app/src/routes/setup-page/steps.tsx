import { useState, type Dispatch, type JSX, type SetStateAction } from 'react';
import { AuthoringSection } from '../../components/authoring.js';
import {
  Field,
  KeyValueList,
  Notice,
  SelectInput,
  TextInput,
} from '../../components/ui.js';
import type { SetupStepGuide } from './guide.js';
import { getWelcomePathLabel } from './welcome.js';
import type { SetupDraft, WelcomeSetupPath } from './types.js';
import {
  COMPACT_LIST_CLASS,
  STEP_CHECKLIST_CLASS,
  STEP_FACTS_CLASS,
  STEPS,
  WORKFLOW_SECTION_STACK_CLASS,
  setDraftValue,
  withHelpId,
} from './types.js';

export const SetupFieldSection = AuthoringSection;

export function SetupStepChecklist({
  step,
  guide,
  welcomePath,
}: {
  step: number;
  guide: SetupStepGuide;
  welcomePath: WelcomeSetupPath | null;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <div className={STEP_CHECKLIST_CLASS}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-[var(--text-dim)]">
          <span>Step {step + 1} of {STEPS.length}</span>
          <span>·</span>
          <span className="text-[var(--text-muted)]">{STEPS[step]}</span>
          {welcomePath
            ? <span className="ml-1 rounded-sm bg-[var(--surface-subtle)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-soft)]">{getWelcomePathLabel(welcomePath)}</span>
            : <span className="ml-1 rounded-sm bg-[var(--surface-subtle)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-dim)]">Live-config merge</span>}
        </div>
        <button
          type="button"
          className="text-xs text-[var(--text-muted)] hover:text-[var(--text-soft)] bg-transparent border-0 cursor-pointer transition-colors"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? 'Hide guidance' : 'Step guidance'}
        </button>
      </div>
      {open ? (
        <div className={STEP_FACTS_CLASS}>
          <div className="grid gap-1.5">
            <p className="m-0 text-xs text-[var(--text-dim)]">Current defaults</p>
            <KeyValueList entries={guide.facts} />
          </div>
          <div className="grid gap-1.5">
            <p className="m-0 text-xs text-[var(--text-dim)]">Guidance</p>
            <ul className={COMPACT_LIST_CLASS}>
              {guide.bullets.map((bullet) => (
                <li key={bullet} className="flex gap-2 text-xs before:mt-[0.4em] before:h-1 before:w-1 before:shrink-0 before:rounded-full before:bg-[var(--text-dim)]">{bullet}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function renderBasicsStep(
  draft: SetupDraft,
  setDraft: Dispatch<SetStateAction<SetupDraft>>,
  welcomePath: WelcomeSetupPath | null,
  proxyTarget: string | null,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      {welcomePath ? (
        <Notice tone="info">
          {getWelcomePathLabel(welcomePath)} defaults are already loaded into this draft. Use this step to confirm the global posture before you move deeper into outputs or delivery.
        </Notice>
      ) : null}

      <SetupFieldSection
        title="Proxy target"
        summary="Confirm the upstream service Aetheros is forwarding traffic to before you rely on this draft for live verification."
      >
        <Field
          {...withHelpId({
            label: 'Upstream target',
            hint: 'Read-only here. Update proxy.target through the bootstrap config or CLI start command.',
          }, 'guided-setup')}
        >
          <TextInput
            placeholder="Not configured"
            readOnly
            value={proxyTarget ?? ''}
          />
        </Field>
        {!proxyTarget ? (
          <Notice tone="warning">
            No upstream target is configured yet. Set <code>proxy.target</code> in the bootstrap config or start Aetheros with <code>--target</code> before you expect live traffic to flow through this setup.
          </Notice>
        ) : null}
      </SetupFieldSection>

      <SetupFieldSection
        title="Defaults"
        summary="Set the baseline preset, log level, and schema before configuring destinations."
      >
        <Field
          {...withHelpId({
            label: 'Preset',
            hint: "Seeds capture and output expectations. Choose the preset closest to your service's traffic pattern.",
          }, 'guided-setup')}
        >
          <SelectInput value={draft.preset} onChange={(event) => setDraftValue(setDraft, 'preset', event.currentTarget.value)}>
            <option value="service">Service</option>
            <option value="dev">Development</option>
            <option value="high-volume">High Volume</option>
            <option value="compliance">Compliance</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Log level' }, 'log-levels')}>
          <SelectInput value={draft.level} onChange={(event) => setDraftValue(setDraft, 'level', event.currentTarget.value)}>
            <option value="debug">debug</option>
            <option value="info">info</option>
            <option value="warn">warn</option>
            <option value="error">error</option>
          </SelectInput>
        </Field>
        <Field
          {...withHelpId({
            label: 'Schema profile',
            hint: 'Defines the shape operators and downstream tools see everywhere.',
          }, 'schema-profiles')}
        >
          <SelectInput value={draft.schemaProfile} onChange={(event) => setDraftValue(setDraft, 'schemaProfile', event.currentTarget.value)}>
            <option value="aetheros">aetheros</option>
            <option value="ecs">ecs</option>
            <option value="otel-flat">otel-flat</option>
          </SelectInput>
        </Field>
      </SetupFieldSection>

      <SetupFieldSection
        title="Sampling"
        summary="Set the baseline behavior before route-specific overrides."
        collapsible
        defaultOpen={false}
        openLabel="Show sampling"
        closeLabel="Hide sampling"
      >
        <Field {...withHelpId({ label: 'Success rate' }, 'sampling')}>
          <TextInput value={draft.successRate} onChange={(event) => setDraftValue(setDraft, 'successRate', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Error rate' }, 'sampling')}>
          <TextInput value={draft.errorRate} onChange={(event) => setDraftValue(setDraft, 'errorRate', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Slow request rate' }, 'sampling')}>
          <TextInput value={draft.slowRate} onChange={(event) => setDraftValue(setDraft, 'slowRate', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Slow threshold (ms)' }, 'sampling')}>
          <TextInput value={draft.slowThresholdMs} onChange={(event) => setDraftValue(setDraft, 'slowThresholdMs', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>
    </div>
  );
}

export function renderLocalStep(
  draft: SetupDraft,
  setDraft: Dispatch<SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      <SetupFieldSection
        title="Standard output"
        summary="Log to stdout for terminal visibility and container-native collection."
      >
        <Field {...withHelpId({ label: 'Stdout enabled' }, 'stdout')}>
          <SelectInput value={draft.stdoutEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'stdoutEnabled', event.currentTarget.value === 'yes')}>
            <option value="yes">yes</option>
            <option value="no">no</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Stdout format' }, 'stdout')}>
          <SelectInput value={draft.stdoutFormat} onChange={(event) => setDraftValue(setDraft, 'stdoutFormat', event.currentTarget.value)}>
            <option value="json">json</option>
            <option value="pretty">pretty</option>
          </SelectInput>
        </Field>
      </SetupFieldSection>

      <SetupFieldSection
        title="File output"
        summary="Enable rolling file output as a secondary fallback when you need a persistent local log trail."
        collapsible
        defaultOpen={draft.fileEnabled}
        openLabel="Configure file output"
        closeLabel="Hide file output"
      >
        <Field {...withHelpId({ label: 'File logging enabled' }, 'file-outputs')}>
          <SelectInput value={draft.fileEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'fileEnabled', event.currentTarget.value === 'yes')}>
            <option value="no">no</option>
            <option value="yes">yes</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'File path' }, 'file-outputs')}>
          <TextInput value={draft.filePath} onChange={(event) => setDraftValue(setDraft, 'filePath', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Rotation frequency' }, 'file-outputs')}>
          <SelectInput value={draft.fileFrequency} onChange={(event) => setDraftValue(setDraft, 'fileFrequency', event.currentTarget.value)}>
            <option value="daily">daily</option>
            <option value="hourly">hourly</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Max files' }, 'file-outputs')}>
          <TextInput value={draft.fileMaxFiles} onChange={(event) => setDraftValue(setDraft, 'fileMaxFiles', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>
    </div>
  );
}

export function renderRemoteStep(
  draft: SetupDraft,
  setDraft: Dispatch<SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      <SetupFieldSection
        title="Destination"
        summary="Set the transport type, endpoint, and optional profile before adding authentication or routing."
      >
        <Field {...withHelpId({ label: 'Destination type' }, 'destination-workflows')}>
          <SelectInput value={draft.destinationType} onChange={(event) => setDraftValue(setDraft, 'destinationType', event.currentTarget.value as SetupDraft['destinationType'])}>
            <option value="none">None</option>
            <option value="http">HTTP</option>
            <option value="otlp">OTLP</option>
            <option value="sinks">Sink</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Destination id' }, 'destination-workflows')}>
          <TextInput value={draft.destinationId} onChange={(event) => setDraftValue(setDraft, 'destinationId', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Destination URL' }, 'destination-workflows')}>
          <TextInput value={draft.destinationUrl} onChange={(event) => setDraftValue(setDraft, 'destinationUrl', event.currentTarget.value)} />
        </Field>
        <Field
          {...withHelpId({
            label: 'Profile or sink type',
            hint: 'Use Datadog, Elastic, Loki, buffered-http, or a compatible runtime profile.',
          }, 'destination-workflows')}
        >
          <TextInput value={draft.destinationProfile} onChange={(event) => setDraftValue(setDraft, 'destinationProfile', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Reusable template' }, 'templates-defaults')}>
          <TextInput value={draft.destinationTemplate} onChange={(event) => setDraftValue(setDraft, 'destinationTemplate', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>

      <SetupFieldSection
        title="Authentication"
        summary="Configure credentials only for the auth method your destination requires."
        collapsible
        defaultOpen={draft.authType !== 'none'}
        openLabel="Configure authentication"
        closeLabel="Hide authentication"
      >
        <Field {...withHelpId({ label: 'Auth type' }, 'transport-auth')}>
          <SelectInput value={draft.authType} onChange={(event) => setDraftValue(setDraft, 'authType', event.currentTarget.value as SetupDraft['authType'])}>
            <option value="none">none</option>
            <option value="bearer">bearer</option>
            <option value="basic">basic</option>
            <option value="header">header</option>
          </SelectInput>
        </Field>
        {draft.authType === 'bearer' ? (
          <Field {...withHelpId({ label: 'Token env var' }, 'transport-auth')}>
            <TextInput value={draft.authTokenEnv} onChange={(event) => setDraftValue(setDraft, 'authTokenEnv', event.currentTarget.value)} />
          </Field>
        ) : null}
        {draft.authType === 'basic' ? (
          <>
            <Field {...withHelpId({ label: 'Username env var' }, 'transport-auth')}>
              <TextInput value={draft.authUsernameEnv} onChange={(event) => setDraftValue(setDraft, 'authUsernameEnv', event.currentTarget.value)} />
            </Field>
            <Field {...withHelpId({ label: 'Password env var' }, 'transport-auth')}>
              <TextInput value={draft.authPasswordEnv} onChange={(event) => setDraftValue(setDraft, 'authPasswordEnv', event.currentTarget.value)} />
            </Field>
          </>
        ) : null}
        {draft.authType === 'header' ? (
          <>
            <Field {...withHelpId({ label: 'Header name' }, 'transport-auth')}>
              <TextInput value={draft.authHeader} onChange={(event) => setDraftValue(setDraft, 'authHeader', event.currentTarget.value)} />
            </Field>
            <Field {...withHelpId({ label: 'Header value env var' }, 'transport-auth')}>
              <TextInput value={draft.authValueEnv} onChange={(event) => setDraftValue(setDraft, 'authValueEnv', event.currentTarget.value)} />
            </Field>
          </>
        ) : null}
      </SetupFieldSection>

      <SetupFieldSection
        title="Routing filters"
        summary="Scope this destination to specific channels, events, or log levels. Leave empty to receive all traffic."
        collapsible
        defaultOpen={[
          draft.routingChannels,
          draft.routingEvents,
          draft.routingLevels,
          draft.routingOutcomes,
        ].some((value) => value.trim().length > 0)}
        openLabel="Configure routing"
        closeLabel="Hide routing"
      >
        <Field {...withHelpId({ label: 'Routing channels' }, 'channel-routing')}>
          <TextInput value={draft.routingChannels} onChange={(event) => setDraftValue(setDraft, 'routingChannels', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Routing events' }, 'event-routing')}>
          <TextInput value={draft.routingEvents} onChange={(event) => setDraftValue(setDraft, 'routingEvents', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Routing levels' }, 'level-routing')}>
          <TextInput value={draft.routingLevels} onChange={(event) => setDraftValue(setDraft, 'routingLevels', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Routing outcomes' }, 'outcome-routing')}>
          <TextInput value={draft.routingOutcomes} onChange={(event) => setDraftValue(setDraft, 'routingOutcomes', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>
    </div>
  );
}

export function renderDeliveryStep(
  draft: SetupDraft,
  setDraft: Dispatch<SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      <SetupFieldSection
        title="Queue and batch"
        summary="Control buffering behavior. Leave empty to use runtime defaults."
      >
        <Field {...withHelpId({ label: 'Queue max items' }, 'delivery-config')}>
          <TextInput value={draft.queueMaxItems} onChange={(event) => setDraftValue(setDraft, 'queueMaxItems', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Queue overflow' }, 'delivery-config')}>
          <SelectInput value={draft.queueOverflow} onChange={(event) => setDraftValue(setDraft, 'queueOverflow', event.currentTarget.value)}>
            <option value="">runtime default</option>
            <option value="drop-oldest">drop-oldest</option>
            <option value="drop-newest">drop-newest</option>
            <option value="block">block</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Batch max items' }, 'delivery-config')}>
          <TextInput value={draft.batchMaxItems} onChange={(event) => setDraftValue(setDraft, 'batchMaxItems', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Batch flush interval (ms)' }, 'delivery-config')}>
          <TextInput value={draft.batchFlushMs} onChange={(event) => setDraftValue(setDraft, 'batchFlushMs', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>

      <SetupFieldSection
        title="Disk spillover"
        summary="Spill to local disk during remote outages. Enables automatic replay when the destination recovers."
        collapsible
        defaultOpen={draft.spilloverEnabled || [
          draft.spilloverPath,
          draft.spilloverMaxItems,
          draft.spilloverMaxBytes,
        ].some((value) => value.trim().length > 0)}
        openLabel="Configure spillover"
        closeLabel="Hide spillover"
      >
        <Field {...withHelpId({ label: 'Disk spillover enabled' }, 'spillover')}>
          <SelectInput value={draft.spilloverEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'spilloverEnabled', event.currentTarget.value === 'yes')}>
            <option value="no">no</option>
            <option value="yes">yes</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Spillover path' }, 'spillover')}>
          <TextInput value={draft.spilloverPath} onChange={(event) => setDraftValue(setDraft, 'spilloverPath', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Spillover max items' }, 'spillover')}>
          <TextInput value={draft.spilloverMaxItems} onChange={(event) => setDraftValue(setDraft, 'spilloverMaxItems', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Spillover max bytes' }, 'spillover')}>
          <TextInput value={draft.spilloverMaxBytes} onChange={(event) => setDraftValue(setDraft, 'spilloverMaxBytes', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>
    </div>
  );
}

export function renderPrivacyStep(
  draft: SetupDraft,
  setDraft: Dispatch<SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      <SetupFieldSection
        title="Redaction"
        summary="Apply a reusable profile or add inline rules for headers and query params that need redacting."
      >
        <Field {...withHelpId({ label: 'Reusable redaction profile' }, 'redaction')}>
          <TextInput value={draft.redactionTemplate} onChange={(event) => setDraftValue(setDraft, 'redactionTemplate', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Built-in redaction profile' }, 'redaction')}>
          <SelectInput value={draft.redactionProfile} onChange={(event) => setDraftValue(setDraft, 'redactionProfile', event.currentTarget.value)}>
            <option value="">none</option>
            <option value="default">default</option>
            <option value="strict">strict</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Headers to redact' }, 'redaction')}>
          <TextInput value={draft.redactionHeaders} onChange={(event) => setDraftValue(setDraft, 'redactionHeaders', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Query params to redact' }, 'redaction')}>
          <TextInput value={draft.redactionQuery} onChange={(event) => setDraftValue(setDraft, 'redactionQuery', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>

      <SetupFieldSection
        title="Masking"
        summary="Preserve field structure while hiding sensitive values. Separate from redaction — use both where needed."
        collapsible
        defaultOpen={draft.maskingEnabled || [
          draft.maskingTemplate,
          draft.maskingPatterns,
          draft.maskingFields,
        ].some((value) => value.trim().length > 0)}
        openLabel="Configure masking"
        closeLabel="Hide masking"
      >
        <Field {...withHelpId({ label: 'Masking enabled' }, 'masking')}>
          <SelectInput value={draft.maskingEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'maskingEnabled', event.currentTarget.value === 'yes')}>
            <option value="no">no</option>
            <option value="yes">yes</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Reusable masking profile' }, 'masking')}>
          <TextInput value={draft.maskingTemplate} onChange={(event) => setDraftValue(setDraft, 'maskingTemplate', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Mask builtin patterns' }, 'masking')}>
          <TextInput value={draft.maskingPatterns} onChange={(event) => setDraftValue(setDraft, 'maskingPatterns', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Mask fields' }, 'masking')}>
          <TextInput value={draft.maskingFields} onChange={(event) => setDraftValue(setDraft, 'maskingFields', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>
    </div>
  );
}

export function renderAuditStep(
  draft: SetupDraft,
  setDraft: Dispatch<SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      <SetupFieldSection
        title="Audit channel"
        summary="Configure whether the audit channel is active and which traffic preset it applies."
      >
        <Field {...withHelpId({ label: 'Audit channel enabled' }, 'audit-channel')}>
          <SelectInput value={draft.auditEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'auditEnabled', event.currentTarget.value === 'yes')}>
            <option value="no">no</option>
            <option value="yes">yes</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Audit preset' }, 'audit-channel')}>
          <SelectInput value={draft.auditPreset} onChange={(event) => setDraftValue(setDraft, 'auditPreset', event.currentTarget.value)}>
            <option value="compliance">compliance</option>
            <option value="service">service</option>
            <option value="high-volume">high-volume</option>
            <option value="dev">dev</option>
          </SelectInput>
        </Field>
      </SetupFieldSection>

      <SetupFieldSection
        title="Capture posture"
        summary="Control whether response bodies and error details are included in audit events."
        collapsible
        defaultOpen={draft.auditCaptureResponse || !draft.auditCaptureErrors}
        openLabel="Configure capture"
        closeLabel="Hide capture"
      >
        <Field {...withHelpId({ label: 'Capture response bodies' }, 'audit-channel')}>
          <SelectInput value={draft.auditCaptureResponse ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'auditCaptureResponse', event.currentTarget.value === 'yes')}>
            <option value="no">no</option>
            <option value="yes">yes</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Capture error details' }, 'audit-channel')}>
          <SelectInput value={draft.auditCaptureErrors ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'auditCaptureErrors', event.currentTarget.value === 'yes')}>
            <option value="yes">yes</option>
            <option value="no">no</option>
          </SelectInput>
        </Field>
      </SetupFieldSection>
    </div>
  );
}
