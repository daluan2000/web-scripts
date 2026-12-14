const CHECKBOX_SIZE = 18;
const CHECKBOX_INSET = 3;
const CONTROL_EVENTS = [
  'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend',
  'click', 'dblclick', 'auxclick', 'keydown', 'keyup', 'input', 'change',
];
const CHECKBOX_STYLE = `
  input {
    position: absolute;
    box-sizing: border-box;
    margin: 0;
    pointer-events: auto;
    cursor: pointer;
    color-scheme: light;
    accent-color: #1677ff;
  }
  input:focus-visible {
    outline: 2px solid #1677ff;
    outline-offset: 1px;
  }
`;

function visitImages(node, visit) {
  if (node.localName === 'img') visit(node);
  node.querySelectorAll?.('img').forEach(visit);
}

function getClippingBounds(element, cache) {
  if (cache.has(element)) return cache.get(element);

  const { overflowX, overflowY } = window.getComputedStyle(element);
  let bounds = null;
  if (overflowX !== 'visible' || overflowY !== 'visible') {
    const rect = element.getBoundingClientRect();
    const scaleX = element.offsetWidth ? rect.width / element.offsetWidth : 1;
    const scaleY = element.offsetHeight ? rect.height / element.offsetHeight : 1;
    const left = rect.left + element.clientLeft * scaleX;
    const top = rect.top + element.clientTop * scaleY;
    bounds = {
      left: overflowX === 'visible' ? -Infinity : left,
      right: overflowX === 'visible' ? Infinity : left + element.clientWidth * scaleX,
      top: overflowY === 'visible' ? -Infinity : top,
      bottom: overflowY === 'visible' ? Infinity : top + element.clientHeight * scaleY,
    };
  }

  cache.set(element, bounds);
  return bounds;
}

function getCheckboxPosition(image, viewport, clipCache) {
  if (image.checkVisibility) {
    if (!image.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
  } else if (window.getComputedStyle(image).visibility !== 'visible') {
    return null;
  }

  const rect = image.getBoundingClientRect();
  let left = Math.max(viewport.left, rect.left);
  let right = Math.min(viewport.right, rect.right);
  let top = Math.max(viewport.top, rect.top);
  let bottom = Math.min(viewport.bottom, rect.bottom);

  for (let parent = image.parentElement; parent && parent !== document.documentElement; parent = parent.parentElement) {
    const clip = getClippingBounds(parent, clipCache);
    if (!clip) continue;
    left = Math.max(left, clip.left);
    right = Math.min(right, clip.right);
    top = Math.max(top, clip.top);
    bottom = Math.min(bottom, clip.bottom);
  }

  const size = Math.min(CHECKBOX_SIZE, right - left, bottom - top);
  if (size < 1) return null;
  const inset = Math.min(CHECKBOX_INSET, right - left - size, bottom - top - size);
  return { left: right - inset - size, top: top + inset, size };
}

export class PageImageSelector {
  constructor({ isDownloaderUi, getSource, isSelected, onSelectionChange }) {
    this.isDownloaderUi = isDownloaderUi;
    this.getSource = getSource;
    this.isSelected = isSelected;
    this.onSelectionChange = onSelectionChange;
    this.observedImages = new Set();
    this.visibleImages = new Set();
    this.controls = new Map();
    this.host = null;
    this.frame = null;

    this.scheduleRefresh = () => {
      if (!this.host || this.frame !== null) return;
      this.frame = window.requestAnimationFrame(() => {
        this.frame = null;
        this.refresh();
      });
    };
  }

  start() {
    if (this.host) return;

    const host = document.createElement('div');
    host.id = 'id-page-image-overlay';
    host.style.cssText = `
      all: initial !important;
      display: block !important;
      position: fixed !important;
      inset: 0 !important;
      overflow: hidden !important;
      pointer-events: none !important;
      z-index: 2147483645 !important;
    `;
    this.host = host;
    this.root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = CHECKBOX_STYLE;
    this.root.append(style);
    CONTROL_EVENTS.forEach((type) => {
      this.root.addEventListener(type, (event) => event.stopPropagation());
    });
    document.documentElement.append(host);

    this.resizeObserver = new ResizeObserver(this.scheduleRefresh);
    this.resizeObserver.observe(document.documentElement);
    this.resizeObserver.observe(document.body);

    this.intersectionObserver = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!this.observedImages.has(target)) continue;
        if (isIntersecting) {
          this.visibleImages.add(target);
          this.resizeObserver.observe(target);
        } else {
          this.visibleImages.delete(target);
          this.resizeObserver.unobserve(target);
        }
      }
      this.scheduleRefresh();
    });
    visitImages(document, (image) => this.observeImage(image));

    this.mutationObserver = new MutationObserver((mutations) => {
      let pageChanged = false;
      for (const { target, addedNodes, removedNodes, type } of mutations) {
        const element = target instanceof Element ? target : target.parentElement;
        if (this.isDownloaderUi(element)) continue;
        pageChanged = true;
        if (type !== 'childList') continue;
        for (const node of addedNodes) visitImages(node, (image) => this.observeImage(image));
        for (const node of removedNodes) visitImages(node, (image) => this.unobserveRemovedImage(image));
      }
      if (pageChanged) this.scheduleRefresh();
    });
    this.mutationObserver.observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [
        'src', 'srcset', 'sizes', 'media', 'data-src', 'data-original', 'data-lazy',
        'class', 'style', 'hidden', 'open', 'width', 'height', 'alt',
      ],
    });

    this.listeners = new AbortController();
    const options = { capture: true, passive: true, signal: this.listeners.signal };
    window.addEventListener('scroll', this.scheduleRefresh, options);
    window.addEventListener('resize', this.scheduleRefresh, options);
    window.visualViewport?.addEventListener('scroll', this.scheduleRefresh, options);
    window.visualViewport?.addEventListener('resize', this.scheduleRefresh, options);
    document.addEventListener('load', this.scheduleRefresh, options);
  }

  stop() {
    if (!this.host) return;

    this.listeners.abort();
    this.intersectionObserver.disconnect();
    this.resizeObserver.disconnect();
    this.mutationObserver.disconnect();
    if (this.frame !== null) window.cancelAnimationFrame(this.frame);

    this.host.remove();
    this.host = null;
    this.root = null;
    this.frame = null;
    this.observedImages.clear();
    this.visibleImages.clear();
    this.controls.clear();
  }

  observeImage(image) {
    if (this.observedImages.has(image) || this.isDownloaderUi(image)) return;
    this.observedImages.add(image);
    this.intersectionObserver.observe(image);
  }

  unobserveRemovedImage(image) {
    if (image.isConnected && !this.isDownloaderUi(image)) return;
    if (!this.observedImages.delete(image)) return;
    this.visibleImages.delete(image);
    this.intersectionObserver.unobserve(image);
    this.resizeObserver.unobserve(image);
  }

  syncSelection() {
    for (const { input, src } of this.controls.values()) {
      input.checked = this.isSelected(src);
    }
  }

  refresh() {
    const visualViewport = window.visualViewport;
    const root = document.documentElement;
    const left = visualViewport?.offsetLeft ?? 0;
    const top = visualViewport?.offsetTop ?? 0;
    const viewport = {
      left,
      top,
      right: left + (visualViewport?.width ?? root.clientWidth),
      bottom: top + (visualViewport?.height ?? root.clientHeight),
    };
    const clipCache = new Map();
    const placements = new Map();
    for (const image of this.visibleImages) {
      if (!image.isConnected) continue;
      const position = getCheckboxPosition(image, viewport, clipCache);
      const src = position && this.getSource(image);
      if (src) placements.set(image, { ...position, src });
    }

    for (const [image, { input }] of this.controls) {
      if (placements.has(image)) continue;
      input.remove();
      this.controls.delete(image);
    }

    for (const [image, { left, top, size, src }] of placements) {
      const control = this.controls.get(image) ?? this.createControl(image);
      control.src = src;
      const { input } = control;
      input.setAttribute('aria-label', image.alt?.trim() ? `选择图片：${image.alt.trim()}` : '选择图片');
      input.checked = this.isSelected(src);
      input.style.left = `${left}px`;
      input.style.top = `${top}px`;
      input.style.width = `${size}px`;
      input.style.height = `${size}px`;
    }
  }

  createControl(image) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    const control = { input, src: '' };
    input.addEventListener('change', () => {
      const currentSrc = image.isConnected ? this.getSource(image) : null;
      if (!currentSrc || currentSrc !== control.src) {
        this.syncSelection();
        this.scheduleRefresh();
        return;
      }
      this.onSelectionChange(currentSrc, input.checked);
    });
    this.controls.set(image, control);
    this.root.append(input);
    return control;
  }
}
