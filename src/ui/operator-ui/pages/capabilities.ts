import type { OperatorUiAppState } from '../app-state.js';
import { renderUiFeatureCard, renderUiNotice } from '../components/library.js';
import type { ReactivePageDeps } from '../framework/page-deps.js';
import { normalizeOperatorUiScript } from '../script/utils.js';

export function renderCapabilitiesPage(state: OperatorUiAppState, deps: ReactivePageDeps) {
  const caps = state.caps;

  return deps.h(
    'div',
    { className: 'capabilities-page' },
    deps.pageHeader('Capabilities', 'Discover everything PlugCore can do for your logging infrastructure.'),
    !caps
      ? deps.emptyState('Could not load capability catalog.')
      : deps.h(
        'div',
        null,
        renderUiNotice(
          deps,
          caps.product.tagline ?? 'PlugCore',
          caps.product.description,
          'info',
        ),
        (caps.categories ?? []).map((category) => deps.section(
          category.name,
          deps.h(
            'div',
            null,
            deps.h(
              'div',
              {
                className: 'cat-header',
                style: { marginBottom: '14px' },
              },
              deps.h(
                'p',
                {
                  className: 'page-subtitle',
                  style: { margin: '0' },
                },
                category.description,
              ),
            ),
            deps.h(
              'div',
              { className: 'feature-grid' },
              category.capabilities.map((capability) => renderUiFeatureCard(
                deps,
                capability.name,
                capability.summary,
                capability.details,
                capability.configHint ?? null,
              )),
            ),
          ),
        )),
      ),
  );
}

export function getCapabilitiesPageScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Capabilities ── */
const renderCapabilitiesPage=${renderCapabilitiesPage.toString()};
registerStoreReactivePage('capabilities',function(){
  let deps=createReactivePageDeps({h:h,html:html});
  return renderCapabilitiesPage(getUiState(),deps);
},{select:function(state){return[state.caps];}});`);
}
