import { describe, expect, it } from 'vitest';
import { createReactiveUiRuntime } from '../../../src/ui/operator-ui/framework/runtime.js';
import { FakeDocument } from './fake-dom.js';

describe('reactive UI runtime', () => {
  it('preserves a focused input node and scroll position across rerenders', () => {
    const runtime = createReactiveUiRuntime();
    const document = new FakeDocument();
    const container = document.createElement('section');
    container.scrollTop = 120;

    runtime.render(
      runtime.h(
        'div',
        null,
        runtime.h('input', { value: 'typed locally' }),
        runtime.h('span', null, 'alpha'),
      ),
      container,
    );

    const root = container.childNodes[0] as ReturnType<FakeDocument['createElement']>;
    const input = root.childNodes[0] as ReturnType<FakeDocument['createElement']>;
    document.activeElement = input;
    input.value = 'typed locally';

    runtime.render(
      runtime.h(
        'div',
        null,
        runtime.h('input', { value: 'typed locally' }),
        runtime.h('span', null, 'beta'),
      ),
      container,
    );

    const nextRoot = container.childNodes[0] as ReturnType<FakeDocument['createElement']>;
    const nextInput = nextRoot.childNodes[0];

    expect(nextInput).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(container.scrollTop).toBe(120);
    expect(nextRoot.childNodes[1]?.textContent).toBe('beta');
  });

  it('only notifies store subscribers when the selected slice changes', () => {
    const runtime = createReactiveUiRuntime();
    const store = runtime.createStore({
      other: 0,
      nested: { value: 1 },
    });

    let notifications = 0;
    store.subscribe((state) => state.nested, () => {
      notifications += 1;
    });

    store.setState({ other: 1 });
    store.setState({ nested: { value: 2 } });

    expect(notifications).toBe(1);
  });

  it('rerenders component state in place without remounting the root node', () => {
    const runtime = createReactiveUiRuntime();
    const document = new FakeDocument();
    const container = document.createElement('div');
    const createLabel = runtime.component(
      ({ state }) => runtime.h('div', null, state.label),
      { label: 'alpha' },
    );

    const instance = createLabel();
    instance.mount(container);

    const firstRoot = container.childNodes[0];
    instance.setState({ label: 'beta' });

    expect(container.childNodes[0]).toBe(firstRoot);
    expect(container.childNodes[0]?.textContent).toBe('beta');
  });
});
