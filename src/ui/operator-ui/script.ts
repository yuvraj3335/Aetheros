import { getDashboardPageScript } from './pages/dashboard.js';
import { getCapabilitiesPageScript } from './pages/capabilities.js';
import { getChannelsPageScript } from './pages/channels.js';
import { getEventsPageScript } from './pages/events.js';
import { getSimulatorPageScript } from './pages/simulator.js';
import { getOutputsPageScript } from './pages/outputs.js';
import { getDeliveryPageScript } from './pages/delivery.js';
import { getSpilloverPageScript } from './pages/spillover.js';
import { getMetricsPageScript } from './pages/metrics.js';
import { getProcessingPageScript } from './pages/processing.js';
import { getReusePageScript } from './pages/reuse.js';
import { getConfigurationPageScript } from './pages/configuration.js';
import { getOperatorUiReactivePageDepsScript } from './framework/page-deps.js';
import { getOperatorUiFrameworkScript } from './framework/runtime.js';
import { getOperatorUiComponentLibraryScript } from './components/library.js';
import { getOperatorUiActionScript } from './script/actions.js';
import { getOperatorUiApiScript } from './script/api.js';
import { getOperatorUiBindingScript } from './script/bindings.js';
import { getOperatorUiComponentScript } from './script/components.js';
import { getOperatorUiConfigurationEnhancementScript } from './script/config-enhancements.js';
import { getOperatorUiWorkflowScript } from './script/forms.js';
import { getOperatorUiInitScript } from './script/init.js';
import { getOperatorUiOutputsEnhancementScript } from './script/outputs-enhancements.js';
import { getOperatorUiPartnerOnboardingScript } from './script/partner-onboarding.js';
import { getOperatorUiRouterScript } from './script/router.js';
import { getOperatorUiSetupPageScript } from './script/setup.js';
import { getOperatorUiStateBootstrapScript } from './script/state.js';

export function buildOperatorUiScript(): string {
  return [
    getOperatorUiFrameworkScript(),
    getOperatorUiStateBootstrapScript(),
    getOperatorUiComponentScript(),
    getOperatorUiReactivePageDepsScript(),
    getOperatorUiComponentLibraryScript(),
    getOperatorUiApiScript(),
    getOperatorUiRouterScript(),
    getOperatorUiActionScript(),
    getDashboardPageScript(),
    getCapabilitiesPageScript(),
    getChannelsPageScript(),
    getEventsPageScript(),
    getSimulatorPageScript(),
    getOutputsPageScript(),
    getDeliveryPageScript(),
    getSpilloverPageScript(),
    getMetricsPageScript(),
    getProcessingPageScript(),
    getReusePageScript(),
    getConfigurationPageScript(),
    getOperatorUiWorkflowScript(),
    getOperatorUiPartnerOnboardingScript(),
    getOperatorUiSetupPageScript(),
    getOperatorUiOutputsEnhancementScript(),
    getOperatorUiConfigurationEnhancementScript(),
    getOperatorUiBindingScript(),
    getOperatorUiInitScript(),
    '})();',
  ].join('\n\n');
}
