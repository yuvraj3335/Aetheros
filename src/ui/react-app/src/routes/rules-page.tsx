import type { JSX } from 'react';
import { OperationsPageTemplate } from '../components/page-templates.js';
import { PageHeader } from '../components/ui.js';
import { RulesWorkspace } from './rules-workspace.js';

export function RulesPage(): JSX.Element {
  return (
    <OperationsPageTemplate
      header={(
        <PageHeader
          title="Rules"
          subtitle="Create, test, and manage route-specific logging behavior."
        />
      )}
      workspace={<RulesWorkspace />}
    />
  );
}
