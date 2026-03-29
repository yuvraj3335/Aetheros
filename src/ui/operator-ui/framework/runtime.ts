import { normalizeOperatorUiScript } from '../script/utils.js';

export const RAW_HTML_NODE = '__plugcore_raw_html__';
export const TEXT_NODE = '__plugcore_text__';

export type ReactiveChild =
  | ReactiveVNode
  | string
  | number
  | boolean
  | null
  | undefined
  | ReactiveChild[];

export interface ReactiveVNode {
  tag: string;
  props: Record<string, unknown>;
  children: ReactiveChild[];
  key: string | number | null;
}

type DomishDocument = {
  createElement(tag: string): DomishElement;
  createTextNode(text: string): DomishTextNode;
};

type DomishNode = {
  childNodes?: DomishNode[];
  ownerDocument?: DomishDocument;
  appendChild(node: DomishNode): DomishNode;
  insertBefore(node: DomishNode, anchor: DomishNode | null): DomishNode;
  removeChild(node: DomishNode): DomishNode;
  replaceChild(node: DomishNode, oldNode: DomishNode): DomishNode;
  [key: string]: unknown;
};

type DomishElement = DomishNode & {
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  addEventListener(name: string, listener: EventListener): void;
  removeEventListener(name: string, listener: EventListener): void;
  className?: string;
  style?: {
    setProperty(name: string, value: string): void;
    display?: string;
  };
  innerHTML?: string;
  value?: string;
  checked?: boolean;
  disabled?: boolean;
  selected?: boolean;
  __plugcoreListeners?: Record<string, EventListener>;
};

type DomishTextNode = DomishNode & {
  data: string;
};

export interface ReactiveStore<TState extends Record<string, unknown>> {
  getState(): TState;
  setState(update: Partial<TState> | ((state: TState) => Partial<TState> | void)): TState;
  subscribe(
    selector: ((state: TState) => unknown) | undefined,
    callback: (selection: unknown, state: TState) => void,
  ): () => void;
}

export interface ReactiveComponentContext<TState = Record<string, unknown>, TProps = Record<string, unknown>> {
  props: TProps;
  state: TState;
  setState: (update: Partial<TState> | ((state: TState) => Partial<TState> | void)) => TState;
  component: ReactiveComponentInstance<TState, TProps>;
}

export interface ReactiveComponentInstance<TState = Record<string, unknown>, TProps = Record<string, unknown>> {
  getState(): TState;
  setState(update: Partial<TState> | ((state: TState) => Partial<TState> | void)): TState;
  mount(container: DomishNode, props?: TProps): ReactiveComponentInstance<TState, TProps>;
  update(props?: TProps): ReactiveComponentInstance<TState, TProps>;
  onCleanup(cleanup: () => void): () => void;
  destroy(): void;
}

export interface ReactiveUiRuntime {
  h(tag: string, props?: Record<string, unknown> | null, ...children: ReactiveChild[]): ReactiveVNode;
  html(strings: TemplateStringsArray | string[], ...values: unknown[]): ReactiveVNode;
  render(vnode: ReactiveChild, container: DomishNode): unknown;
  component<TState = Record<string, unknown>, TProps = Record<string, unknown>>(
    renderFn: (context: ReactiveComponentContext<TState, TProps>) => ReactiveChild,
    initialState?: TState,
  ): (props?: TProps) => ReactiveComponentInstance<TState, TProps>;
  createStore<TState extends Record<string, unknown>>(initialState: TState): ReactiveStore<TState>;
}

export function createReactiveUiRuntime(): ReactiveUiRuntime {
  function isArray(value: unknown): value is unknown[] {
    return Array.isArray(value);
  }

  function isPlainObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !isArray(value);
  }

  function cloneValue<T>(value: T): T {
    if (isArray(value)) {
      return value.map((entry) => cloneValue(entry)) as T;
    }
    if (isPlainObject(value)) {
      return Object.fromEntries(
        Object.entries(value).map(([key, entry]) => [key, cloneValue(entry)]),
      ) as T;
    }
    return value;
  }

  function escapeHtml(value: unknown): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function textNode(value: string): ReactiveVNode {
    return {
      tag: TEXT_NODE,
      props: { textContent: value },
      children: [],
      key: null,
    };
  }

  function flattenChildren(source: ReactiveChild[], target: ReactiveChild[]): void {
    source.forEach((child) => {
      if (isArray(child)) {
        flattenChildren(child, target);
        return;
      }
      if (child === false || child === null || child === undefined) {
        return;
      }
      target.push(child);
    });
  }

  function normalizeChildren(children: ReactiveChild[]): ReactiveVNode[] {
    const flat: ReactiveChild[] = [];
    flattenChildren(children, flat);
    return flat.map((child) => {
      if (typeof child === 'string' || typeof child === 'number') {
        return textNode(String(child));
      }
      if (child === true) {
        return textNode('true');
      }
      return child as ReactiveVNode;
    });
  }

  function h(tag: string, props?: Record<string, unknown> | null, ...children: ReactiveChild[]): ReactiveVNode {
    const nextProps = props ? { ...props } : {};
    const key = typeof nextProps.key === 'string' || typeof nextProps.key === 'number'
      ? nextProps.key
      : null;
    if (Object.prototype.hasOwnProperty.call(nextProps, 'key')) {
      delete nextProps.key;
    }
    return {
      tag,
      props: nextProps,
      children: normalizeChildren(children),
      key,
    };
  }

  function renderVNodeToHtml(vnode: ReactiveVNode): string {
    if (vnode.tag === TEXT_NODE) {
      return escapeHtml(vnode.props.textContent ?? '');
    }
    if (vnode.tag === RAW_HTML_NODE) {
      return String(vnode.props.html ?? '');
    }
    const attrs = Object.entries(vnode.props)
      .filter(([key, value]) => value !== false && value !== null && value !== undefined && !key.startsWith('on'))
      .map(([key, value]) => {
        if (key === 'className') {
          return ` class="${escapeHtml(value)}"`;
        }
        if (key === 'style' && isPlainObject(value)) {
          const styleValue = Object.entries(value)
            .map(([styleKey, styleEntry]) => `${styleKey}:${String(styleEntry)}`)
            .join(';');
          return styleValue ? ` style="${escapeHtml(styleValue)}"` : '';
        }
        if (key === 'checked' || key === 'disabled' || key === 'selected') {
          return value ? ` ${key}` : '';
        }
        return ` ${key}="${escapeHtml(value)}"`;
      })
      .join('');
    const childrenHtml = vnode.children.map((child) => renderVNodeToHtml(child as ReactiveVNode)).join('');
    return `<${vnode.tag}${attrs}>${childrenHtml}</${vnode.tag}>`;
  }

  function html(strings: TemplateStringsArray | string[], ...values: unknown[]): ReactiveVNode {
    let result = '';
    strings.forEach((segment, index) => {
      result += segment;
      if (index >= values.length) {
        return;
      }
      const value = values[index];
      if (value === null || value === undefined || value === false) {
        return;
      }
      if (value === true) {
        result += 'true';
        return;
      }
      if (isArray(value)) {
        result += value.map((entry) => escapeHtml(entry)).join('');
        return;
      }
      if (isPlainObject(value) && typeof (value as unknown as ReactiveVNode).tag === 'string') {
        result += renderVNodeToHtml(value as unknown as ReactiveVNode);
        return;
      }
      result += escapeHtml(value);
    });
    return {
      tag: RAW_HTML_NODE,
      props: { html: result },
      children: [],
      key: null,
    };
  }

  function getDocument(container: DomishNode): DomishDocument {
    const ownerDocument = container.ownerDocument as { createElement?: unknown } | undefined;
    if (ownerDocument && typeof ownerDocument.createElement === 'function') {
      return ownerDocument as DomishDocument;
    }
    return document as unknown as DomishDocument;
  }

  function isSameVNodeType(left: ReactiveVNode, right: ReactiveVNode): boolean {
    return left.tag === right.tag && left.key === right.key;
  }

  function setDomProperty(
    node: DomishElement,
    key: string,
    nextValue: unknown,
    prevValue: unknown,
  ): void {
    if (key === 'key') {
      return;
    }

    if (key.startsWith('on')) {
      const eventName = key.slice(2).toLowerCase();
      const listeners = (node.__plugcoreListeners as Record<string, EventListener>) ?? {};
      if (typeof prevValue === 'function' && listeners[eventName]) {
        node.removeEventListener(eventName, listeners[eventName]);
        delete listeners[eventName];
      }
      if (typeof nextValue === 'function') {
        listeners[eventName] = nextValue as EventListener;
        node.addEventListener(eventName, listeners[eventName]);
      }
      node.__plugcoreListeners = listeners;
      return;
    }

    if (key === 'className') {
      if (node.className !== String(nextValue ?? '')) {
        node.className = String(nextValue ?? '');
      }
      return;
    }

    if (key === 'style' && isPlainObject(nextValue)) {
      const styles = nextValue as Record<string, unknown>;
      Object.keys(styles).forEach((styleKey) => {
        node.style?.setProperty(styleKey, String(styles[styleKey] ?? ''));
      });
      return;
    }

    if (key === 'value') {
      const next = String(nextValue ?? '');
      if (node.value !== next) {
        node.value = next;
      }
      return;
    }

    if (key === 'checked') {
      node.checked = !!nextValue;
      return;
    }

    if (key === 'disabled') {
      node.disabled = !!nextValue;
      return;
    }

    if (key === 'selected') {
      node.selected = !!nextValue;
      return;
    }

    if (nextValue === false || nextValue === null || nextValue === undefined) {
      node.removeAttribute(key);
      return;
    }

    if (nextValue === true) {
      node.setAttribute(key, key);
      return;
    }

    node.setAttribute(key, String(nextValue));
  }

  function syncDomProperties(
    node: DomishElement,
    oldProps: Record<string, unknown>,
    newProps: Record<string, unknown>,
  ): void {
    Object.keys(oldProps).forEach((key) => {
      if (key === 'key' || Object.prototype.hasOwnProperty.call(newProps, key)) {
        return;
      }
      setDomProperty(node, key, undefined, oldProps[key]);
    });
    Object.keys(newProps).forEach((key) => {
      setDomProperty(node, key, newProps[key], oldProps[key]);
    });
  }

  function createDomNode(vnode: ReactiveVNode, ownerDocument: DomishDocument): DomishNode {
    if (vnode.tag === TEXT_NODE) {
      return ownerDocument.createTextNode(String(vnode.props.textContent ?? ''));
    }

    if (vnode.tag === RAW_HTML_NODE) {
      const rawContainer = ownerDocument.createElement('span');
      rawContainer.setAttribute('data-raw-html', 'true');
      if (rawContainer.style) {
        rawContainer.style.display = 'contents';
      }
      rawContainer.innerHTML = String(vnode.props.html ?? '');
      return rawContainer;
    }

    const element = ownerDocument.createElement(vnode.tag);
    syncDomProperties(element, {}, vnode.props);
    vnode.children.forEach((child) => {
      element.appendChild(createDomNode(child as ReactiveVNode, ownerDocument));
    });
    return element;
  }

  function clearNode(container: DomishNode): void {
    const childNodes = container.childNodes ?? [];
    while (childNodes.length > 0) {
      container.removeChild(childNodes[0]);
    }
  }

  function patchChildren(
    element: DomishElement,
    oldChildren: ReactiveVNode[],
    newChildren: ReactiveVNode[],
  ): void {
    const max = Math.max(oldChildren.length, newChildren.length);
    for (let index = 0; index < max; index += 1) {
      const existingNode = (element.childNodes ?? [])[index] ?? null;
      const oldChild = oldChildren[index] ?? null;
      const newChild = newChildren[index] ?? null;

      if (!oldChild && newChild) {
        element.appendChild(createDomNode(newChild, getDocument(element)));
        continue;
      }

      if (oldChild && !newChild && existingNode) {
        element.removeChild(existingNode);
        index -= 1;
        continue;
      }

      if (oldChild && newChild && existingNode) {
        const patched = patchNode(element, existingNode, oldChild, newChild);
        if (patched && (element.childNodes ?? [])[index] !== patched) {
          element.insertBefore(patched, (element.childNodes ?? [])[index] ?? null);
        }
      }
    }
  }

  function patchNode(
    parent: DomishNode,
    domNode: DomishNode,
    oldVNode: ReactiveVNode,
    newVNode: ReactiveVNode,
  ): DomishNode {
    if (!isSameVNodeType(oldVNode, newVNode)) {
      const nextNode = createDomNode(newVNode, getDocument(parent));
      parent.replaceChild(nextNode, domNode);
      return nextNode;
    }

    if (newVNode.tag === TEXT_NODE) {
      const nextText = String(newVNode.props.textContent ?? '');
      if ((domNode as DomishTextNode).data !== nextText) {
        (domNode as DomishTextNode).data = nextText;
      }
      return domNode;
    }

    if (newVNode.tag === RAW_HTML_NODE) {
      const nextHtml = String(newVNode.props.html ?? '');
      if ((domNode as DomishElement).innerHTML !== nextHtml) {
        (domNode as DomishElement).innerHTML = nextHtml;
      }
      return domNode;
    }

    const element = domNode as DomishElement;
    syncDomProperties(element, oldVNode.props, newVNode.props);
    patchChildren(element, normalizeChildren(oldVNode.children), normalizeChildren(newVNode.children));
    return element;
  }

  function render(vnode: ReactiveChild, container: DomishNode): unknown {
    const normalized = normalizeChildren([vnode])[0] ?? null;
    const previous = (container.__plugcoreVNode as ReactiveVNode | null) ?? null;
    const existingNode = (container.childNodes ?? [])[0] ?? null;

    if (!normalized) {
      clearNode(container);
      container.__plugcoreVNode = null;
      return null;
    }

    if (!previous || !existingNode) {
      clearNode(container);
      const mounted = createDomNode(normalized, getDocument(container));
      container.appendChild(mounted);
      container.__plugcoreVNode = normalized;
      return mounted;
    }

    const patched = patchNode(container, existingNode, previous, normalized);
    container.__plugcoreVNode = normalized;
    return patched;
  }

  function isSelectionEqual(left: unknown, right: unknown): boolean {
    if (Object.is(left, right)) {
      return true;
    }
    if (isArray(left) && isArray(right)) {
      return left.length === right.length && left.every((entry, index) => Object.is(entry, right[index]));
    }
    if (isPlainObject(left) && isPlainObject(right)) {
      const leftKeys = Object.keys(left);
      const rightKeys = Object.keys(right);
      if (leftKeys.length !== rightKeys.length) {
        return false;
      }
      return leftKeys.every((key) => Object.is(left[key], right[key]));
    }
    return false;
  }

  function createStore<TState extends Record<string, unknown>>(initialState: TState): ReactiveStore<TState> {
    const state = cloneValue(initialState);
    const subscribers: Array<{
      selector: ((current: TState) => unknown) | undefined;
      callback: (selection: unknown, current: TState) => void;
      selection: unknown;
    }> = [];

    function getSelection(
      selector: ((current: TState) => unknown) | undefined,
      currentState: TState,
    ): unknown {
      return selector ? selector(currentState) : currentState;
    }

    function notify(): void {
      subscribers.forEach((subscriber) => {
        const nextSelection = getSelection(subscriber.selector, state);
        if (!isSelectionEqual(subscriber.selection, nextSelection)) {
          subscriber.selection = nextSelection;
          subscriber.callback(nextSelection, state);
        }
      });
    }

    return {
      getState(): TState {
        return state;
      },

      setState(update: Partial<TState> | ((current: TState) => Partial<TState> | void)): TState {
        const patch = typeof update === 'function' ? update(state) : update;
        if (!patch || !isPlainObject(patch)) {
          return state;
        }
        Object.assign(state, patch);
        notify();
        return state;
      },

      subscribe(
        selector: ((current: TState) => unknown) | undefined,
        callback: (selection: unknown, current: TState) => void,
      ): () => void {
        const subscriber = {
          selector,
          callback,
          selection: getSelection(selector, state),
        };
        subscribers.push(subscriber);
        return () => {
          const index = subscribers.indexOf(subscriber);
          if (index >= 0) {
            subscribers.splice(index, 1);
          }
        };
      },
    };
  }

  function component<TState = Record<string, unknown>, TProps = Record<string, unknown>>(
    renderFn: (context: ReactiveComponentContext<TState, TProps>) => ReactiveChild,
    initialState?: TState,
  ): (props?: TProps) => ReactiveComponentInstance<TState, TProps> {
    return function createComponentInstance(props?: TProps): ReactiveComponentInstance<TState, TProps> {
      let container: DomishNode | null = null;
      let currentProps = props ?? {} as TProps;
      const state = cloneValue((initialState ?? {} as TState));
      const cleanups: Array<() => void> = [];

      const instance: ReactiveComponentInstance<TState, TProps> = {
        getState(): TState {
          return state;
        },

        setState(update: Partial<TState> | ((current: TState) => Partial<TState> | void)): TState {
          const patch = typeof update === 'function' ? update(state) : update;
          if (patch && isPlainObject(patch)) {
            Object.assign(state as Record<string, unknown>, patch as Record<string, unknown>);
          }
          if (container) {
            const nextVNode = renderFn({ props: currentProps, state, setState: instance.setState, component: instance });
            render(nextVNode, container);
          }
          return state;
        },

        mount(nextContainer: DomishNode, nextProps?: TProps): ReactiveComponentInstance<TState, TProps> {
          container = nextContainer;
          if (nextProps) {
            currentProps = nextProps;
          }
          const nextVNode = renderFn({ props: currentProps, state, setState: instance.setState, component: instance });
          render(nextVNode, container);
          return instance;
        },

        update(nextProps?: TProps): ReactiveComponentInstance<TState, TProps> {
          if (nextProps) {
            currentProps = nextProps;
          }
          if (container) {
            const nextVNode = renderFn({ props: currentProps, state, setState: instance.setState, component: instance });
            render(nextVNode, container);
          }
          return instance;
        },

        onCleanup(cleanup: () => void): () => void {
          cleanups.push(cleanup);
          return cleanup;
        },

        destroy(): void {
          while (cleanups.length > 0) {
            const cleanup = cleanups.pop();
            cleanup?.();
          }
          if (container) {
            render(null, container);
          }
          container = null;
        },
      };

      return instance;
    };
  }

  return {
    h,
    html,
    render,
    component,
    createStore,
  };
}

export function getOperatorUiFrameworkScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Reactive Framework ── */
const operatorUiRuntime=(${createReactiveUiRuntime.toString()})();
const h=operatorUiRuntime.h;
const html=operatorUiRuntime.html;
const render=operatorUiRuntime.render;
const component=operatorUiRuntime.component;
const createStore=operatorUiRuntime.createStore;`);
}
