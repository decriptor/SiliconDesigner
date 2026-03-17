/**
 * SiliconDesigner — Application Controller
 * Manages user interaction, tool state, and UI binding.
 */

// ── Safe HTML helper ───────────────────────────────────────────────
function esc(str) {
  const d = document.createElement('div');
  d.textContent = String(str);
  return d.innerHTML;
}

function el(tag, attrs, ...children) {
  const e = document.createElement(tag);
  if (attrs) {
    Object.entries(attrs).forEach(([k, v]) => {
      if (k === 'className') e.className = v;
      else if (k === 'style') Object.assign(e.style, v);
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    });
  }
  children.forEach(c => {
    if (typeof c === 'string') e.appendChild(document.createTextNode(c));
    else if (c) e.appendChild(c);
  });
  return e;
}

class SiliconDesignerApp {
  constructor() {
    this.engine = new LayoutEngine('layout-canvas', 'minimap-canvas');
    this.activeTool = 'select';
    this.activeLayerId = 'metal1';
    this.bitWidth = 8;

    // Interaction state
    this.isDrawing = false;
    this.isPanning = false;
    this.drawStart = null;
    this.drawPreview = null;
    this.wirePoints = [];
    this.lastMouse = { x: 0, y: 0 };
    this.dragStartWorld = null;
    this.dragElements = [];
    this.selectionBox = null;
    this.placingCell = null;

    this.init();
  }

  // ── Initialization ───────────────────────────────────────────────
  init() {
    this._buildLayerPalette();
    this._buildHierarchy();
    this._bindCanvasEvents();
    this._bindKeyboard();
    this._bindResize();
    this._bindBitWidth();
    this._bindFileImport();
    this.engine.render();

    // Load demo design
    this._loadDemo();
  }

  // ── Layer Palette ────────────────────────────────────────────────
  _buildLayerPalette() {
    const container = document.getElementById('layer-palette');
    container.replaceChildren();

    this.engine.layers.forEach(layer => {
      const visBtn = el('button', {
        className: 'layer-vis-btn',
        title: 'Toggle visibility',
      }, layer.visible ? '\u{1F441}' : '\u2014');

      visBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        layer.visible = !layer.visible;
        visBtn.textContent = layer.visible ? '\u{1F441}' : '\u2014';
        this.engine.render();
      });

      const swatch = el('div', {
        className: 'layer-swatch',
        style: { background: layer.color, opacity: layer.opacity },
      });

      const nameSpan = el('span', { className: 'layer-name' }, layer.name);

      const div = el('div', {
        className: `layer-item${layer.id === this.activeLayerId ? ' active' : ''}`,
      }, swatch, nameSpan, visBtn);

      div.dataset.layerId = layer.id;
      div.addEventListener('click', (e) => {
        if (e.target.closest('.layer-vis-btn')) return;
        this.activeLayerId = layer.id;
        container.querySelectorAll('.layer-item').forEach(d => d.classList.remove('active'));
        div.classList.add('active');
      });

      container.appendChild(div);
    });
  }

  // ── Hierarchy ────────────────────────────────────────────────────
  _buildHierarchy() {
    const container = document.getElementById('hierarchy-tree');
    container.replaceChildren();

    // Group by type
    const groups = { cell: [], rect: [], wire: [], via: [], label: [] };
    this.engine.elements.forEach(elem => {
      if (groups[elem.type]) groups[elem.type].push(elem);
    });

    // Root node
    const root = el('div', { className: 'hier-node active' },
      el('span', { className: 'text-violet-400' }, '\u25BE'),
      document.createTextNode(' '),
      el('span', { className: 'text-silicon-200' }, 'Design Root'),
      el('span', { className: 'text-silicon-500 ml-auto' }, String(this.engine.elements.length))
    );
    container.appendChild(root);

    Object.entries(groups).forEach(([type, items]) => {
      if (items.length === 0) return;

      const arrow = el('span', { className: 'text-silicon-500' }, '\u25B8');
      const typeName = type.charAt(0).toUpperCase() + type.slice(1) + 's';
      const typeNode = el('div', { className: 'hier-node ml-3' },
        arrow,
        document.createTextNode(' '),
        el('span', { className: 'text-silicon-300' }, typeName),
        el('span', { className: 'text-silicon-500 ml-auto' }, String(items.length))
      );

      let expanded = false;
      const childContainer = el('div', { className: 'hidden ml-6' });

      items.forEach(elem => {
        const layerDef = this.engine.layers.find(l => l.id === elem.layer);
        const label = elem.cellName || elem.label || elem.text || elem.layer || elem.id;

        const dot = layerDef
          ? el('span', { className: 'inline-block w-2 h-2 rounded-full mr-1', style: { background: layerDef.color } })
          : null;

        const elNode = el('div', {
          className: `hier-node${this.engine.selectedIds.has(elem.id) ? ' active' : ''}`,
        },
          dot,
          el('span', { className: 'text-silicon-300 truncate' }, label),
          el('span', { className: 'text-silicon-600 ml-auto text-[9px]' }, elem.id)
        );

        elNode.addEventListener('click', () => {
          this.engine.selectedIds.clear();
          this.engine.selectedIds.add(elem.id);
          this.engine.render();
          this._updateProperties();
          this._buildHierarchy();
        });
        childContainer.appendChild(elNode);
      });

      typeNode.addEventListener('click', () => {
        expanded = !expanded;
        childContainer.classList.toggle('hidden');
        arrow.textContent = expanded ? '\u25BE' : '\u25B8';
      });

      container.appendChild(typeNode);
      container.appendChild(childContainer);
    });
  }

  // ── Properties Panel ─────────────────────────────────────────────
  _updateProperties() {
    const panel = document.getElementById('properties-panel');
    const infoBox = document.getElementById('selection-info');
    const detailsEl = document.getElementById('selection-details');

    panel.replaceChildren();
    detailsEl.replaceChildren();

    if (this.engine.selectedIds.size === 0) {
      panel.appendChild(el('div', { className: 'text-silicon-500 italic text-[11px]' }, 'No element selected'));
      infoBox.classList.add('hidden');
      return;
    }

    if (this.engine.selectedIds.size > 1) {
      panel.appendChild(el('div', { className: 'text-silicon-300 text-[11px]' },
        `${this.engine.selectedIds.size} elements selected`));
      infoBox.classList.add('hidden');
      return;
    }

    const id = [...this.engine.selectedIds][0];
    const elem = this.engine.getElement(id);
    if (!elem) return;

    const layerDef = this.engine.layers.find(l => l.id === elem.layer);

    const row = (label, valueEl) => {
      const r = el('div', { className: 'flex justify-between' },
        el('span', { className: 'text-silicon-400' }, label),
        valueEl
      );
      return r;
    };

    panel.appendChild(row('ID', el('span', { className: 'font-mono text-cyan-400' }, elem.id)));
    panel.appendChild(row('Type', el('span', { className: 'text-silicon-200' }, elem.type)));

    const layerVal = el('span', { className: 'flex items-center gap-1' });
    if (layerDef) {
      const dot = el('span', { className: 'w-2 h-2 rounded-full', style: { background: layerDef.color } });
      layerVal.appendChild(dot);
      layerVal.appendChild(document.createTextNode(layerDef.name));
    } else {
      layerVal.textContent = elem.layer;
    }
    panel.appendChild(row('Layer', layerVal));

    if (elem.type === 'rect' || elem.type === 'cell') {
      panel.appendChild(row('Position', el('span', { className: 'font-mono' }, `(${elem.x}, ${elem.y})`)));
      panel.appendChild(row('Size', el('span', { className: 'font-mono' }, `${elem.w}\u03BB \u00D7 ${elem.h}\u03BB`)));
      panel.appendChild(row('Area', el('span', { className: 'font-mono' }, `${elem.w * elem.h}\u03BB\u00B2`)));
    }
    if (elem.type === 'via') {
      panel.appendChild(row('Position', el('span', { className: 'font-mono' }, `(${elem.x}, ${elem.y})`)));
      panel.appendChild(row('Size', el('span', { className: 'font-mono' }, `${elem.size || 2}\u03BB`)));
    }
    if (elem.type === 'wire') {
      panel.appendChild(row('Width', el('span', { className: 'font-mono' }, `${elem.width || 2}\u03BB`)));
      panel.appendChild(row('Points', el('span', { className: 'font-mono' }, String(elem.points?.length || 0))));
    }
    if (elem.cellName) {
      panel.appendChild(row('Cell', el('span', { className: 'text-violet-300 font-semibold' }, elem.cellName)));
    }

    const delBtn = el('button', {
      className: 'mt-2 w-full py-1 rounded bg-red-900/30 border border-red-500/30 text-red-400 text-[11px] hover:bg-red-900/50 transition-colors',
    }, 'Delete Element');
    delBtn.addEventListener('click', () => this.deleteSelected());
    panel.appendChild(delBtn);

    // Floating selection info
    infoBox.classList.remove('hidden');
    detailsEl.appendChild(el('div', null, `${elem.type.toUpperCase()} on ${layerDef?.name || elem.layer}`));
    if (elem.type === 'rect' || elem.type === 'cell') {
      detailsEl.appendChild(el('div', null, `${elem.w}\u03BB \u00D7 ${elem.h}\u03BB at (${elem.x}, ${elem.y})`));
    }
    if (elem.cellName) {
      detailsEl.appendChild(el('div', { className: 'text-violet-300' }, elem.cellName));
    }
  }

  // ── Canvas Events ────────────────────────────────────────────────
  _bindCanvasEvents() {
    const canvas = this.engine.canvas;

    canvas.addEventListener('mousedown', (e) => this._onMouseDown(e));
    canvas.addEventListener('mousemove', (e) => this._onMouseMove(e));
    canvas.addEventListener('mouseup', (e) => this._onMouseUp(e));
    canvas.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Double-click to fit view
    canvas.addEventListener('dblclick', () => this.engine.fitView());
  }

  _getCanvasPos(e) {
    const rect = this.engine.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  _onMouseDown(e) {
    const pos = this._getCanvasPos(e);
    const world = this.engine.screenToWorld(pos.x, pos.y);

    // Middle mouse or right mouse = pan
    if (e.button === 1 || e.button === 2 || (this.activeTool === 'pan')) {
      this.isPanning = true;
      this.lastMouse = pos;
      this.engine.canvas.classList.add('panning');
      return;
    }

    // Space + click = pan
    if (this._spaceDown) {
      this.isPanning = true;
      this.lastMouse = pos;
      this.engine.canvas.classList.add('panning');
      return;
    }

    const snappedX = this.engine.snapToGrid(world.x);
    const snappedY = this.engine.snapToGrid(world.y);
    const snap = document.getElementById('snap-grid').checked;

    switch (this.activeTool) {
      case 'select': {
        const hit = this.engine.hitTest(world.x, world.y);
        if (hit) {
          if (e.shiftKey) {
            if (this.engine.selectedIds.has(hit.id)) {
              this.engine.selectedIds.delete(hit.id);
            } else {
              this.engine.selectedIds.add(hit.id);
            }
          } else {
            if (!this.engine.selectedIds.has(hit.id)) {
              this.engine.selectedIds.clear();
              this.engine.selectedIds.add(hit.id);
            }
            // Start drag
            this.dragStartWorld = { x: snap ? snappedX : world.x, y: snap ? snappedY : world.y };
            this.dragElements = [...this.engine.selectedIds].map(id => {
              const elem = this.engine.getElement(id);
              return elem ? { id, startX: elem.x, startY: elem.y } : null;
            }).filter(Boolean);
          }
        } else {
          // Start selection box
          if (!e.shiftKey) this.engine.selectedIds.clear();
          this.selectionBox = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
        }
        this._updateProperties();
        this._buildHierarchy();
        this.engine.render();
        break;
      }

      case 'rect': {
        this.isDrawing = true;
        this.drawStart = { x: snap ? snappedX : world.x, y: snap ? snappedY : world.y };
        break;
      }

      case 'wire': {
        const wx = snap ? snappedX : world.x;
        const wy = snap ? snappedY : world.y;
        if (this.wirePoints.length === 0) {
          this.wirePoints.push({ x: wx, y: wy });
        }
        this.wirePoints.push({ x: wx, y: wy }); // New segment point
        break;
      }

      case 'via': {
        const vx = snap ? snappedX : world.x;
        const vy = snap ? snappedY : world.y;
        this.engine.addElement({
          type: 'via',
          layer: this.activeLayerId,
          x: vx,
          y: vy,
          size: 2,
        });
        this._buildHierarchy();
        break;
      }

      case 'label': {
        const text = prompt('Label text:', 'Signal');
        if (text) {
          this.engine.addElement({
            type: 'label',
            layer: this.activeLayerId,
            x: snap ? snappedX : world.x,
            y: snap ? snappedY : world.y,
            text,
          });
          this._buildHierarchy();
        }
        break;
      }

      case 'erase': {
        const hitEl = this.engine.hitTest(world.x, world.y);
        if (hitEl) {
          this.engine.removeElement(hitEl.id);
          this._updateProperties();
          this._buildHierarchy();
        }
        break;
      }

      case 'measure': {
        this.isDrawing = true;
        this.drawStart = { x: world.x, y: world.y };
        break;
      }
    }
  }

  _onMouseMove(e) {
    const pos = this._getCanvasPos(e);
    const world = this.engine.screenToWorld(pos.x, pos.y);
    const snap = document.getElementById('snap-grid').checked;
    const snappedX = this.engine.snapToGrid(world.x);
    const snappedY = this.engine.snapToGrid(world.y);

    // Update coordinates
    document.getElementById('coord-x').textContent = (snap ? snappedX : world.x).toFixed(1);
    document.getElementById('coord-y').textContent = (snap ? snappedY : world.y).toFixed(1);

    // Panning
    if (this.isPanning) {
      const dx = pos.x - this.lastMouse.x;
      const dy = pos.y - this.lastMouse.y;
      this.engine.pan(dx, dy);
      this.lastMouse = pos;
      return;
    }

    // Placing cell preview
    if (this.placingCell) {
      this.engine.render();
      const cellDef = CELL_LIBRARY[this.placingCell];
      if (cellDef) {
        const ctx = this.engine.ctx;
        const cx = snap ? snappedX : world.x;
        const cy = snap ? snappedY : world.y;
        const s = this.engine.worldToScreen(cx, cy);
        const gpx = this.engine.gridPixels * this.engine.zoom;
        ctx.globalAlpha = 0.4;
        ctx.strokeStyle = '#a5b4fc';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(s.x, s.y, cellDef.w * gpx, cellDef.h * gpx);
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = '#a5b4fc';
        ctx.fillRect(s.x, s.y, cellDef.w * gpx, cellDef.h * gpx);
        ctx.globalAlpha = 0.7;
        ctx.font = `600 ${12 * this.engine.zoom}px "Inter", sans-serif`;
        ctx.fillStyle = '#a5b4fc';
        ctx.fillText(cellDef.name, s.x + 4, s.y + 14 * this.engine.zoom);
        ctx.globalAlpha = 1;
      }
      return;
    }

    // Drawing rectangle
    if (this.isDrawing && this.activeTool === 'rect' && this.drawStart) {
      this.engine.render();
      const ctx = this.engine.ctx;
      const layerDef = this.engine.layers.find(l => l.id === this.activeLayerId);
      const ex = snap ? snappedX : world.x;
      const ey = snap ? snappedY : world.y;
      const s1 = this.engine.worldToScreen(this.drawStart.x, this.drawStart.y);
      const s2 = this.engine.worldToScreen(ex, ey);

      ctx.strokeStyle = layerDef ? layerDef.color : '#fff';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.globalAlpha = 0.6;
      ctx.strokeRect(
        Math.min(s1.x, s2.x), Math.min(s1.y, s2.y),
        Math.abs(s2.x - s1.x), Math.abs(s2.y - s1.y)
      );
      ctx.setLineDash([]);

      // Dimension labels
      const dw = Math.abs(ex - this.drawStart.x).toFixed(1);
      const dh = Math.abs(ey - this.drawStart.y).toFixed(1);
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#e2e8f0';
      ctx.globalAlpha = 0.8;
      ctx.fillText(`${dw}\u03BB \u00D7 ${dh}\u03BB`, Math.min(s1.x, s2.x), Math.min(s1.y, s2.y) - 5);
      ctx.globalAlpha = 1;
      return;
    }

    // Wire drawing preview
    if (this.wirePoints.length > 0 && this.activeTool === 'wire') {
      this.engine.render();
      const ctx = this.engine.ctx;
      const layerDef = this.engine.layers.find(l => l.id === this.activeLayerId);
      const wireW = parseInt(document.getElementById('wire-width').value) || 2;
      const gpx = this.engine.gridPixels * this.engine.zoom;

      ctx.strokeStyle = layerDef ? layerDef.color : '#fff';
      ctx.lineWidth = wireW * gpx;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = 0.5;

      ctx.beginPath();
      const p0 = this.engine.worldToScreen(this.wirePoints[0].x, this.wirePoints[0].y);
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < this.wirePoints.length - 1; i++) {
        const p = this.engine.worldToScreen(this.wirePoints[i].x, this.wirePoints[i].y);
        ctx.lineTo(p.x, p.y);
      }
      // Manhattan routing: current cursor position snaps to H or V
      const lastPt = this.wirePoints[this.wirePoints.length - 2] || this.wirePoints[0];
      const curX = snap ? snappedX : world.x;
      const curY = snap ? snappedY : world.y;
      const dx = Math.abs(curX - lastPt.x);
      const dy = Math.abs(curY - lastPt.y);

      let midX, midY;
      if (dx > dy) {
        midX = curX; midY = lastPt.y;
      } else {
        midX = lastPt.x; midY = curY;
      }

      const sMid = this.engine.worldToScreen(midX, midY);
      const sEnd = this.engine.worldToScreen(curX, curY);
      ctx.lineTo(sMid.x, sMid.y);
      ctx.lineTo(sEnd.x, sEnd.y);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Draw wire points
      ctx.fillStyle = layerDef ? layerDef.color : '#fff';
      this.wirePoints.forEach(p => {
        const sp = this.engine.worldToScreen(p.x, p.y);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 3, 0, Math.PI * 2);
        ctx.fill();
      });
      return;
    }

    // Measure tool
    if (this.isDrawing && this.activeTool === 'measure' && this.drawStart) {
      this.engine.render();
      const ctx = this.engine.ctx;
      const s1 = this.engine.worldToScreen(this.drawStart.x, this.drawStart.y);
      const s2 = this.engine.worldToScreen(world.x, world.y);

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.stroke();
      ctx.setLineDash([]);

      const dx = Math.abs(world.x - this.drawStart.x);
      const dy = Math.abs(world.y - this.drawStart.y);
      const dist = Math.sqrt(dx*dx + dy*dy);
      ctx.font = '12px "JetBrains Mono", monospace';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(`${dist.toFixed(2)}\u03BB (\u0394x:${dx.toFixed(1)} \u0394y:${dy.toFixed(1)})`,
        (s1.x + s2.x) / 2 + 8, (s1.y + s2.y) / 2 - 8);
      return;
    }

    // Drag selected elements
    if (this.dragStartWorld && this.dragElements.length > 0) {
      const dx = (snap ? snappedX : world.x) - this.dragStartWorld.x;
      const dy = (snap ? snappedY : world.y) - this.dragStartWorld.y;
      this.dragElements.forEach(de => {
        const elem = this.engine.getElement(de.id);
        if (elem) {
          elem.x = de.startX + (snap ? this.engine.snapToGrid(dx) : dx);
          elem.y = de.startY + (snap ? this.engine.snapToGrid(dy) : dy);
        }
      });
      this.engine.render();
      this._updateProperties();
      return;
    }

    // Selection box
    if (this.selectionBox) {
      this.selectionBox.x2 = world.x;
      this.selectionBox.y2 = world.y;
      this.engine.render();
      // Draw selection box
      const ctx = this.engine.ctx;
      const s1 = this.engine.worldToScreen(this.selectionBox.x1, this.selectionBox.y1);
      const s2 = this.engine.worldToScreen(this.selectionBox.x2, this.selectionBox.y2);
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(Math.min(s1.x, s2.x), Math.min(s1.y, s2.y),
        Math.abs(s2.x - s1.x), Math.abs(s2.y - s1.y));
      ctx.setLineDash([]);
      ctx.fillStyle = '#60a5fa11';
      ctx.fillRect(Math.min(s1.x, s2.x), Math.min(s1.y, s2.y),
        Math.abs(s2.x - s1.x), Math.abs(s2.y - s1.y));
    }
  }

  _onMouseUp(e) {
    const pos = this._getCanvasPos(e);
    const world = this.engine.screenToWorld(pos.x, pos.y);
    const snap = document.getElementById('snap-grid').checked;
    const snappedX = this.engine.snapToGrid(world.x);
    const snappedY = this.engine.snapToGrid(world.y);

    // End pan
    if (this.isPanning) {
      this.isPanning = false;
      this.engine.canvas.classList.remove('panning');
      return;
    }

    // Place cell
    if (this.placingCell) {
      const cellDef = CELL_LIBRARY[this.placingCell];
      if (cellDef) {
        const cx = snap ? snappedX : world.x;
        const cy = snap ? snappedY : world.y;
        this.engine.addElement({
          type: 'cell',
          layer: 'metal1',
          x: cx,
          y: cy,
          w: cellDef.w,
          h: cellDef.h,
          cellName: cellDef.name,
          cellType: this.placingCell,
          subElements: JSON.parse(JSON.stringify(cellDef.subElements)),
        });
        this._buildHierarchy();
      }
      this.placingCell = null;
      this.engine.canvas.style.cursor = '';
      this.setTool(this.activeTool);
      return;
    }

    // End rect drawing
    if (this.isDrawing && this.activeTool === 'rect' && this.drawStart) {
      const ex = snap ? snappedX : world.x;
      const ey = snap ? snappedY : world.y;
      const x = Math.min(this.drawStart.x, ex);
      const y = Math.min(this.drawStart.y, ey);
      const w = Math.abs(ex - this.drawStart.x);
      const h = Math.abs(ey - this.drawStart.y);

      if (w > 0.5 && h > 0.5) {
        this.engine.addElement({
          type: 'rect',
          layer: this.activeLayerId,
          x, y, w, h,
        });
        this._buildHierarchy();
      }

      this.isDrawing = false;
      this.drawStart = null;
      return;
    }

    // End measure
    if (this.isDrawing && this.activeTool === 'measure') {
      this.isDrawing = false;
      this.drawStart = null;
      this.engine.render();
      return;
    }

    // End drag
    if (this.dragStartWorld && this.dragElements.length > 0) {
      const dx = (snap ? snappedX : world.x) - this.dragStartWorld.x;
      const dy = (snap ? snappedY : world.y) - this.dragStartWorld.y;
      if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) {
        this.engine.pushUndo();
      }
      this.dragStartWorld = null;
      this.dragElements = [];
      return;
    }

    // End selection box
    if (this.selectionBox) {
      const hits = this.engine.hitTestRegion(
        this.selectionBox.x1, this.selectionBox.y1,
        this.selectionBox.x2, this.selectionBox.y2
      );
      hits.forEach(elem => this.engine.selectedIds.add(elem.id));
      this.selectionBox = null;
      this._updateProperties();
      this._buildHierarchy();
      this.engine.render();
    }
  }

  _onWheel(e) {
    e.preventDefault();
    const pos = this._getCanvasPos(e);
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    this.engine.zoomAt(pos.x, pos.y, factor);
  }

  // ── Keyboard ─────────────────────────────────────────────────────
  _spaceDown = false;

  _bindKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        this._spaceDown = true;
        this.engine.canvas.classList.add('tool-pan');
      }

      // Tool shortcuts
      const toolMap = { 'KeyV': 'select', 'KeyR': 'rect', 'KeyW': 'wire', 'KeyC': 'via', 'KeyL': 'label', 'KeyM': 'measure', 'KeyE': 'erase' };
      if (toolMap[e.code]) {
        this.setTool(toolMap[e.code]);
      }

      // Undo/Redo
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) this.redo(); else this.undo();
      }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') {
        e.preventDefault();
        this.redo();
      }

      // Delete
      if (e.code === 'Delete' || e.code === 'Backspace') {
        this.deleteSelected();
      }

      // Escape
      if (e.code === 'Escape') {
        this.cancelAction();
      }

      // Fit to view
      if (e.code === 'KeyF' && !e.ctrlKey) {
        this.engine.fitView();
      }

      // Zoom +/-
      if (e.code === 'Equal' || e.code === 'NumpadAdd') {
        this.engine.zoomAt(this.engine.canvasW / 2, this.engine.canvasH / 2, 1.2);
      }
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
        this.engine.zoomAt(this.engine.canvasW / 2, this.engine.canvasH / 2, 1 / 1.2);
      }
    });

    document.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this._spaceDown = false;
        this.engine.canvas.classList.remove('tool-pan');
      }
    });
  }

  // ── Resize ───────────────────────────────────────────────────────
  _bindResize() {
    window.addEventListener('resize', () => {
      this.engine.setupCanvas();
      this.engine.createPatterns();
      this.engine.render();
    });
  }

  // ── Bit Width ────────────────────────────────────────────────────
  _bindBitWidth() {
    const slider = document.getElementById('bit-width');
    const label = document.getElementById('bit-width-label');
    slider.addEventListener('input', () => {
      this.bitWidth = parseInt(slider.value);
      label.textContent = `${this.bitWidth}-bit`;
    });
  }

  setBitWidth(val) {
    this.bitWidth = val;
    document.getElementById('bit-width').value = val;
    document.getElementById('bit-width-label').textContent = `${val}-bit`;
    document.querySelectorAll('.bus-btn').forEach(btn => {
      btn.classList.toggle('active', parseInt(btn.textContent) === val);
    });
  }

  // ── File Import ──────────────────────────────────────────────────
  _bindFileImport() {
    document.getElementById('file-import').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          this.engine.deserialize(ev.target.result);
          this._buildLayerPalette();
          this._buildHierarchy();
          this._updateProperties();
        } catch (err) {
          alert('Failed to import: ' + err.message);
        }
      };
      reader.readAsText(file);
    });
  }

  // ── Public Actions ───────────────────────────────────────────────
  setTool(toolId) {
    // Cancel any in-progress wire
    if (this.activeTool === 'wire' && this.wirePoints.length > 0) {
      this._finishWire();
    }
    this.activeTool = toolId;
    this.placingCell = null;

    document.querySelectorAll('.tool-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tool === toolId);
    });

    // Update canvas cursor
    const canvas = this.engine.canvas;
    canvas.className = '';
    canvas.classList.add(`tool-${toolId}`);
  }

  cancelAction() {
    this.isDrawing = false;
    this.drawStart = null;
    this.wirePoints = [];
    this.placingCell = null;
    this.selectionBox = null;
    this.dragStartWorld = null;
    this.dragElements = [];
    this.engine.canvas.style.cursor = '';
    this.engine.render();
  }

  _finishWire() {
    if (this.wirePoints.length >= 2) {
      const wireW = parseInt(document.getElementById('wire-width').value) || 2;
      // Remove last duplicate point
      const points = this.wirePoints.slice(0, -1);
      if (points.length >= 2) {
        this.engine.addElement({
          type: 'wire',
          layer: this.activeLayerId,
          points: points,
          width: wireW,
        });
        this._buildHierarchy();
      }
    }
    this.wirePoints = [];
    this.engine.render();
  }

  deleteSelected() {
    if (this.engine.selectedIds.size === 0) return;
    this.engine.pushUndo();
    [...this.engine.selectedIds].forEach(id => {
      this.engine.elements = this.engine.elements.filter(e => e.id !== id);
    });
    this.engine.selectedIds.clear();
    this._updateProperties();
    this._buildHierarchy();
    this.engine.render();
  }

  undo() { this.engine.undo(); this._buildHierarchy(); this._updateProperties(); }
  redo() { this.engine.redo(); this._buildHierarchy(); this._updateProperties(); }

  newDesign() {
    if (this.engine.elements.length > 0) {
      if (!confirm('Clear current design? This cannot be undone.')) return;
    }
    this.engine.clearAll();
    this._buildHierarchy();
    this._updateProperties();
  }

  exportDesign() {
    const data = this.engine.serialize();
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'silicon-design.sdf';
    a.click();
    URL.revokeObjectURL(url);
  }

  importDesign() {
    document.getElementById('file-import').click();
  }

  placeCell(cellType) {
    if (!CELL_LIBRARY[cellType]) return;
    this.placingCell = cellType;
    this.engine.canvas.style.cursor = 'crosshair';
  }

  setTechnology(tech) {
    this.engine.technology = tech;
    const techDef = TECHNOLOGIES[tech];
    if (techDef) {
      document.getElementById('lambda-value').textContent = techDef.lambda >= 0.01
        ? `${techDef.lambda}\u00B5m`
        : `${(techDef.lambda * 1000).toFixed(1)}nm`;
      document.getElementById('metal-count').textContent = techDef.metals;
    }
    this.engine.render();
  }

  runDRC() {
    const results = this.engine.runDRC();
    const container = document.getElementById('drc-results');
    container.replaceChildren();

    const summary = el('div', { className: 'text-silicon-300 mb-2 text-[11px]' },
      `${results.errors.length} error(s), ${results.warnings.length} warning(s) \u2014 Technology: ${this.engine.technology}`);
    container.appendChild(summary);

    if (results.errors.length === 0 && results.warnings.length === 0) {
      const pass = el('div', { className: 'drc-pass' },
        el('span', { className: 'text-emerald-400' }, '\u2713'),
        el('span', { className: 'text-emerald-300' }, 'All design rules pass! No violations found.')
      );
      container.appendChild(pass);
    } else {
      results.errors.forEach(e => {
        const row = el('div', { className: 'drc-error' },
          el('span', { className: 'text-red-400 font-bold' }, '\u2715'),
          el('div', null,
            el('span', { className: 'text-red-300 font-semibold' }, e.rule + ': '),
            el('span', { className: 'text-red-200' }, e.msg)
          )
        );
        container.appendChild(row);
      });
      results.warnings.forEach(w => {
        const row = el('div', { className: 'drc-warn' },
          el('span', { className: 'text-amber-400 font-bold' }, '\u26A0'),
          el('div', null,
            el('span', { className: 'text-amber-300 font-semibold' }, w.rule + ': '),
            el('span', { className: 'text-amber-200' }, w.msg)
          )
        );
        container.appendChild(row);
      });
    }

    document.getElementById('drc-modal').classList.remove('hidden');
  }

  showCrossSection() {
    const canvas = document.getElementById('cross-section-canvas');
    const centerWorld = this.engine.screenToWorld(this.engine.canvasW / 2, this.engine.canvasH / 2);
    this.engine.renderCrossSection(canvas, centerWorld.y);
    document.getElementById('cross-section-modal').classList.remove('hidden');
  }

  // ── Demo Design ──────────────────────────────────────────────────
  _loadDemo() {
    // Place a small demo: inverter cell + NAND + wires + buses
    this.engine.addElement({
      type: 'cell',
      layer: 'metal1',
      x: -20, y: -15,
      w: 16, h: 24,
      cellName: 'INV',
      cellType: 'inv',
      subElements: JSON.parse(JSON.stringify(CELL_LIBRARY.inv.subElements)),
    });

    this.engine.addElement({
      type: 'cell',
      layer: 'metal1',
      x: 5, y: -15,
      w: 24, h: 24,
      cellName: 'NAND2',
      cellType: 'nand2',
      subElements: JSON.parse(JSON.stringify(CELL_LIBRARY.nand2.subElements)),
    });

    // Wire connecting them
    this.engine.addElement({
      type: 'wire',
      layer: 'metal1',
      points: [{ x: -4, y: -3 }, { x: 5, y: -3 }],
      width: 2,
    });

    // VDD bus
    this.engine.addElement({
      type: 'rect',
      layer: 'metal2',
      x: -22, y: -18,
      w: 54, h: 3,
    });

    // GND bus
    this.engine.addElement({
      type: 'rect',
      layer: 'metal2',
      x: -22, y: 11,
      w: 54, h: 3,
    });

    // VDD label
    this.engine.addElement({ type: 'label', layer: 'metal2', x: -22, y: -19, text: 'VDD' });

    // GND label
    this.engine.addElement({ type: 'label', layer: 'metal2', x: -22, y: 16, text: 'GND' });

    // Some vias
    this.engine.addElement({ type: 'via', layer: 'via1', x: -12, y: -15, size: 2 });
    this.engine.addElement({ type: 'via', layer: 'via1', x: -12, y: 9, size: 2 });
    this.engine.addElement({ type: 'via', layer: 'via1', x: 17, y: -15, size: 2 });
    this.engine.addElement({ type: 'via', layer: 'via1', x: 17, y: 9, size: 2 });

    // N-Well background
    this.engine.addElement({
      type: 'rect',
      layer: 'nwell',
      x: -25, y: -20,
      w: 58, h: 20,
    });

    this.engine.fitView();
    this._buildHierarchy();
  }
}

// ── Tool Palette Click Binding ─────────────────────────────────────
document.querySelectorAll('.tool-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    if (btn.dataset.tool) app.setTool(btn.dataset.tool);
  });
});

// ── Wire Finish on Double-click ────────────────────────────────────
document.getElementById('layout-canvas').addEventListener('dblclick', (e) => {
  if (app.activeTool === 'wire' && app.wirePoints.length > 1) {
    app._finishWire();
  }
});

// ── Boot ───────────────────────────────────────────────────────────
const app = new SiliconDesignerApp();
