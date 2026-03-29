class FakeStyle {
  private readonly values = new Map<string, string>();

  display = '';

  setProperty(name: string, value: string): void {
    this.values.set(name, value);
    if (name === 'display') {
      this.display = value;
    }
  }
}

class FakeNode {
  childNodes: FakeNode[] = [];

  parentNode: FakeNode | null = null;

  ownerDocument: FakeDocument;

  constructor(ownerDocument: FakeDocument) {
    this.ownerDocument = ownerDocument;
  }

  appendChild(node: FakeNode): FakeNode {
    if (node.parentNode) {
      node.parentNode.removeChild(node);
    }
    this.childNodes.push(node);
    node.parentNode = this;
    return node;
  }

  insertBefore(node: FakeNode, anchor: FakeNode | null): FakeNode {
    if (!anchor) {
      return this.appendChild(node);
    }
    if (node.parentNode) {
      node.parentNode.removeChild(node);
    }
    const index = this.childNodes.indexOf(anchor);
    if (index === -1) {
      return this.appendChild(node);
    }
    this.childNodes.splice(index, 0, node);
    node.parentNode = this;
    return node;
  }

  removeChild(node: FakeNode): FakeNode {
    const index = this.childNodes.indexOf(node);
    if (index >= 0) {
      this.childNodes.splice(index, 1);
      node.parentNode = null;
    }
    return node;
  }

  replaceChild(node: FakeNode, oldNode: FakeNode): FakeNode {
    const index = this.childNodes.indexOf(oldNode);
    if (index >= 0) {
      if (node.parentNode) {
        node.parentNode.removeChild(node);
      }
      this.childNodes[index] = node;
      node.parentNode = this;
      oldNode.parentNode = null;
    }
    return oldNode;
  }

  get textContent(): string {
    return this.childNodes.map((child) => child.textContent).join('');
  }

  set textContent(value: string) {
    this.childNodes = [new FakeText(this.ownerDocument, value)];
  }
}

class FakeText extends FakeNode {
  data: string;

  constructor(ownerDocument: FakeDocument, text: string) {
    super(ownerDocument);
    this.data = text;
  }

  override get textContent(): string {
    return this.data;
  }

  override set textContent(value: string) {
    this.data = value;
  }
}

class FakeElement extends FakeNode {
  readonly tagName: string;

  readonly attributes = new Map<string, string>();

  readonly style = new FakeStyle();

  readonly listeners = new Map<string, Set<EventListener>>();

  className = '';

  innerHTML = '';

  value = '';

  checked = false;

  disabled = false;

  selected = false;

  scrollTop = 0;

  constructor(ownerDocument: FakeDocument, tagName: string) {
    super(ownerDocument);
    this.tagName = tagName.toUpperCase();
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
    if (name === 'class' || name === 'className') {
      this.className = value;
    }
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }

  addEventListener(name: string, listener: EventListener): void {
    if (!this.listeners.has(name)) {
      this.listeners.set(name, new Set());
    }
    this.listeners.get(name)?.add(listener);
  }

  removeEventListener(name: string, listener: EventListener): void {
    this.listeners.get(name)?.delete(listener);
  }
}

export class FakeDocument {
  activeElement: FakeElement | null = null;

  createElement(tag: string): FakeElement {
    return new FakeElement(this, tag);
  }

  createTextNode(text: string): FakeText {
    return new FakeText(this, text);
  }
}
