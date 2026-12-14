import { createElement } from '@/shared/dom.js';
import { enableDraggable } from '@/shared/draggable.js';
import { enableResizable } from '@/shared/resizable.js';
import { hidePanel } from './floatingButton.js';

/**
 * 创建主面板
 * @returns {HTMLElement} 面板元素
 */
export function createPanel() {
  // 如果已存在则返回
  const existing = document.getElementById('id-panel');
  if (existing) return existing;

  const panel = createElement('div', { id: 'id-panel', className: 'id-panel' });
  panel.innerHTML = `
    <div class="id-panel-header">
      <span class="id-panel-title">📷 图片批量下载器</span>
      <button class="id-panel-close" id="id-close-btn" title="关闭">×</button>
    </div>
    <div class="id-enhancer-status" id="id-enhancer-status"></div>
    <div class="id-panel-controls">
      <section class="id-size-filter" aria-labelledby="id-size-filter-title">
        <div class="id-size-filter-header">
          <span class="id-size-filter-title" id="id-size-filter-title">尺寸筛选</span>
          <span class="id-size-filter-summary" id="id-size-filter-summary">展示 0/0 · 尺寸未知 0</span>
        </div>
        <div class="id-size-filter-controls">
          <div class="id-size-filter-group">
            <span class="id-size-filter-group-label">宽度</span>
            <div class="id-size-range-control">
              <input type="number" id="id-min-width" class="id-size-input" min="1" step="1" placeholder="最小" aria-label="最小宽度" />
              <span class="id-size-range-separator">至</span>
              <input type="number" id="id-max-width" class="id-size-input" min="1" step="1" placeholder="最大" aria-label="最大宽度" />
              <span class="id-size-unit">px</span>
            </div>
          </div>
          <div class="id-size-filter-group">
            <span class="id-size-filter-group-label">高度</span>
            <div class="id-size-range-control">
              <input type="number" id="id-min-height" class="id-size-input" min="1" step="1" placeholder="最小" aria-label="最小高度" />
              <span class="id-size-range-separator">至</span>
              <input type="number" id="id-max-height" class="id-size-input" min="1" step="1" placeholder="最大" aria-label="最大高度" />
              <span class="id-size-unit">px</span>
            </div>
          </div>
          <div class="id-size-filter-actions">
            <label class="id-include-unknown-label" title="尺寸未知的图片不受宽高条件限制">
              <input type="checkbox" id="id-include-unknown" checked />
              包含未知尺寸
            </label>
            <button type="button" class="id-btn id-size-filter-reset" id="id-reset-size-filter">重置</button>
          </div>
        </div>
        <span class="id-size-filter-error" id="id-size-filter-error" role="alert"></span>
      </section>
    </div>
    <div class="id-image-grid"></div>
    <div class="id-panel-footer">
      <span class="id-status">点击「捕获图片」开始</span>
      <span class="id-downloaded-count" id="id-downloaded-count">历史下载数: 0</span>
    </div>
    <div class="id-resize-handle"></div>
  `;

  panel.querySelector('.id-panel-controls').prepend(createToolbar());
  document.body.appendChild(panel);

  // 初始化拖拽功能
  initDraggable(panel);

  // 初始化改变大小功能
  initResizable(panel);

  // 关闭按钮 - 直接隐藏面板
  panel.querySelector('#id-close-btn').addEventListener('click', () => {
    hidePanel();
  });

  return panel;
}

/**
 * 初始化拖拽功能
 * @param {HTMLElement} panel - 面板元素
 */
function initDraggable(panel) {
  const header = panel.querySelector('.id-panel-header');
  enableDraggable({
    target: panel,
    handle: header,
    bodyCursor: 'move',
    removeTransformOnStart: true,
    shouldStart: (e) => {
      // 不允许在关闭按钮上拖拽
      return !e.target.closest('.id-panel-close');
    },
  });
}

/**
 * 初始化改变大小功能
 * @param {HTMLElement} panel - 面板元素
 */
function initResizable(panel) {
  const handle = panel.querySelector('.id-resize-handle');
  if (!handle) return;

  enableResizable({
    target: panel,
    handle,
    minWidth: 300,
    minHeight: 300,
  });
}

/**
 * 创建图片网格容器
 * @returns {HTMLElement} 网格容器
 */
export function createImageGrid() {
  const grid = document.createElement('div');
  grid.className = 'id-image-grid';
  return grid;
}

function renderSwitch(id, label, title, checked = false) {
  return `<label class="id-switch-label" title="${title}">
    <span>${label}</span>
    <input type="checkbox" role="switch" id="${id}" ${checked ? 'checked' : ''} />
    <span class="id-switch-track" aria-hidden="true"></span>
  </label>`;
}

export function createToolbar() {
  const toolbar = document.createElement('div');
  toolbar.className = 'id-toolbar';
  toolbar.innerHTML = `
    <div class="id-toolbar-actions">
      <div class="id-toolbar-primary" role="group" aria-label="捕获和下载">
        <button type="button" class="id-btn id-btn-outline" id="id-capture" title="快捷键 Ctrl+Shift+I">捕获图片</button>
        <button type="button" class="id-btn id-btn-primary" id="id-download" disabled>下载选中</button>
      </div>
      <div class="id-toolbar-selection" role="group" aria-label="选择图片">
        <button type="button" class="id-btn" id="id-select-all">全选</button>
        <button type="button" class="id-btn" id="id-select-none">全不选</button>
        <button type="button" class="id-btn" id="id-clear-captured">清空捕获</button>
      </div>
    </div>
    <div class="id-toolbar-settings">
      <div class="id-toolbar-modes" role="group" aria-label="图片模式">
        ${renderSwitch('id-auto-capture-toggle', '自动捕获', '开启后会在滚动和页面变化时持续累计图片')}
        ${renderSwitch('id-page-selection-toggle', '网页选图', '在网页图片右上角显示复选框')}
        ${renderSwitch('id-gif-quality-toggle', '动图清晰模式', '清晰下载速度更慢，体积更大', true)}
      </div>
      <div class="id-toolbar-file">
        <label class="id-prefix-label">
          <span>文件前缀</span>
          <input type="text" id="id-prefix" class="id-input" placeholder="如 photo" />
        </label>
        <button type="button" class="id-btn id-btn-danger" id="id-clear-storage">清除存储</button>
      </div>
    </div>
  `;
  return toolbar;
}
