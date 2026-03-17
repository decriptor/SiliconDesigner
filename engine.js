/**
 * SiliconDesigner — VLSI Layout Canvas Engine
 * Handles rendering, pan/zoom, grid, hit-testing, and element management.
 */

// ── Layer Definitions ────────────────────────────────────────────────
const LAYERS = [
  { id: 'nwell',   name: 'N-Well',       color: '#fbbf24', fill: 'stripe',  opacity: 0.35, visible: true, zIndex: 0 },
  { id: 'pwell',   name: 'P-Well',       color: '#a78bfa', fill: 'stripe',  opacity: 0.30, visible: true, zIndex: 0 },
  { id: 'active',  name: 'Active',       color: '#34d399', fill: 'solid',   opacity: 0.50, visible: true, zIndex: 1 },
  { id: 'ndiff',   name: 'N+ Diffusion', color: '#4ade80', fill: 'solid',   opacity: 0.45, visible: true, zIndex: 2 },
  { id: 'pdiff',   name: 'P+ Diffusion', color: '#f472b6', fill: 'solid',   opacity: 0.45, visible: true, zIndex: 2 },
  { id: 'poly',    name: 'Polysilicon',  color: '#f87171', fill: 'solid',   opacity: 0.55, visible: true, zIndex: 3 },
  { id: 'contact', name: 'Contact/Via',  color: '#94a3b8', fill: 'cross',   opacity: 0.70, visible: true, zIndex: 4 },
  { id: 'metal1',  name: 'Metal 1',      color: '#60a5fa', fill: 'solid',   opacity: 0.50, visible: true, zIndex: 5 },
  { id: 'via1',    name: 'Via 1',        color: '#c084fc', fill: 'dot',     opacity: 0.70, visible: true, zIndex: 6 },
  { id: 'metal2',  name: 'Metal 2',      color: '#c084fc', fill: 'solid',   opacity: 0.45, visible: true, zIndex: 7 },
  { id: 'via2',    name: 'Via 2',        color: '#fbbf24', fill: 'dot',     opacity: 0.70, visible: true, zIndex: 8 },
  { id: 'metal3',  name: 'Metal 3',      color: '#fb923c', fill: 'solid',   opacity: 0.40, visible: true, zIndex: 9 },
];

// ── Technology Definitions ───────────────────────────────────────────
const TECHNOLOGIES = {
  scmos:  { lambda: 0.3,   metals: 3, name: 'SCMOS (λ-rules)' },
  '90nm': { lambda: 0.045, metals: 6, name: '90nm CMOS' },
  '45nm': { lambda: 0.0225, metals: 8, name: '45nm CMOS' },
  '22nm': { lambda: 0.011, metals: 10, name: '22nm FinFET' },
  '7nm':  { lambda: 0.0035, metals: 13, name: '7nm FinFET' },
};

// ── Design Rule Definitions (in lambda units) ────────────────────────
const DESIGN_RULES = {
  scmos: {
    minWidth: { nwell: 10, pwell: 10, active: 3, ndiff: 3, pdiff: 3, poly: 2, contact: 2, metal1: 3, metal2: 3, metal3: 3, via1: 2, via2: 2 },
    minSpacing: { nwell: 9, pwell: 9, active: 3, ndiff: 3, pdiff: 3, poly: 2, contact: 2, metal1: 3, metal2: 3, metal3: 4, via1: 3, via2: 3 },
    minOverlap: { contact: { metal1: 1, poly: 1.5, active: 1.5 } },
  }
};

// ── Engine Class ─────────────────────────────────────────────────────
class LayoutEngine {
  constructor(canvasId, minimapId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.minimapCanvas = document.getElementById(minimapId);
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    // Viewport state
    this.offsetX = 0;
    this.offsetY = 0;
    this.zoom = 1.0;
    this.gridSize = 1; // in lambda
    this.gridPixels = 20; // pixels per lambda at zoom=1

    // Design state
    this.elements = [];
    this.selectedIds = new Set();
    this.technology = 'scmos';
    this.layers = JSON.parse(JSON.stringify(LAYERS));

    // Undo/Redo
    this.undoStack = [];
    this.redoStack = [];
    this.maxHistory = 100;

    // Pattern caches
    this.patternCache = {};

    // Unique ID counter
    this._idCounter = 0;

    this.setupCanvas();
    this.createPatterns();
  }

  nextId() {
    return `el_${++this._idCounter}`;
  }

  // ── Canvas Setup ─────────────────────────────────────────────────
  setupCanvas() {
    const container = this.canvas.parentElement;
    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();

    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;
    this.canvas.style.width = rect.width + 'px';
    this.canvas.style.height = rect.height + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.canvasW = rect.width;
    this.canvasH = rect.height;

    // Center the view
    this.offsetX = rect.width / 2;
    this.offsetY = rect.height / 2;

    // Minimap
    const mRect = this.minimapCanvas.parentElement.getBoundingClientRect();
    this.minimapCanvas.width = mRect.width * dpr;
    this.minimapCanvas.height = mRect.height * dpr;
    this.minimapCanvas.style.width = mRect.width + 'px';
    this.minimapCanvas.style.height = mRect.height + 'px';
    this.minimapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.minimapW = mRect.width;
    this.minimapH = mRect.height;
  }

  // ── Pattern Creation ─────────────────────────────────────────────
  createPatterns() {
    this.layers.forEach(layer => {
      this.patternCache[layer.id] = this._makePattern(layer);
    });
  }

  _makePattern(layer) {
    const size = 8;
    const pc = document.createElement('canvas');
    pc.width = size;
    pc.height = size;
    const pctx = pc.getContext('2d');

    pctx.fillStyle = layer.color;

    if (layer.fill === 'stripe') {
      pctx.globalAlpha = 0.6;
      pctx.fillRect(0, 0, size, 2);
    } else if (layer.fill === 'cross') {
      pctx.globalAlpha = 0.7;
      pctx.fillRect(0, 0, 2, size);
      pctx.fillRect(0, 0, size, 2);
    } else if (layer.fill === 'dot') {
      pctx.globalAlpha = 0.8;
      pctx.beginPath();
      pctx.arc(size/2, size/2, 1.5, 0, Math.PI * 2);
      pctx.fill();
    } else {
      pctx.globalAlpha = 1;
      pctx.fillRect(0, 0, size, size);
    }
    return this.ctx.createPattern(pc, 'repeat');
  }

  // ── Coordinate Transforms ────────────────────────────────────────
  screenToWorld(sx, sy) {
    return {
      x: (sx - this.offsetX) / (this.zoom * this.gridPixels),
      y: (sy - this.offsetY) / (this.zoom * this.gridPixels),
    };
  }

  worldToScreen(wx, wy) {
    return {
      x: wx * this.zoom * this.gridPixels + this.offsetX,
      y: wy * this.zoom * this.gridPixels + this.offsetY,
    };
  }

  snapToGrid(val) {
    return Math.round(val / this.gridSize) * this.gridSize;
  }

  // ── Element Management ───────────────────────────────────────────
  addElement(el) {
    el.id = el.id || this.nextId();
    this.pushUndo();
    this.elements.push(el);
    this.render();
    return el;
  }

  removeElement(id) {
    this.pushUndo();
    this.elements = this.elements.filter(e => e.id !== id);
    this.selectedIds.delete(id);
    this.render();
  }

  updateElement(id, props) {
    this.pushUndo();
    const el = this.elements.find(e => e.id === id);
    if (el) Object.assign(el, props);
    this.render();
  }

  getElement(id) {
    return this.elements.find(e => e.id === id);
  }

  clearAll() {
    this.pushUndo();
    this.elements = [];
    this.selectedIds.clear();
    this.render();
  }

  // ── Hit Testing ──────────────────────────────────────────────────
  hitTest(wx, wy) {
    // Iterate from top z-index to bottom
    const sorted = [...this.elements].sort((a, b) => {
      const la = this.layers.find(l => l.id === a.layer);
      const lb = this.layers.find(l => l.id === b.layer);
      return (lb ? lb.zIndex : 0) - (la ? la.zIndex : 0);
    });

    for (const el of sorted) {
      const layerDef = this.layers.find(l => l.id === el.layer);
      if (layerDef && !layerDef.visible) continue;

      if (el.type === 'rect' || el.type === 'cell') {
        if (wx >= el.x && wx <= el.x + el.w && wy >= el.y && wy <= el.y + el.h) {
          return el;
        }
      } else if (el.type === 'wire') {
        // Simple bounding box hit for each segment
        for (let i = 0; i < el.points.length - 1; i++) {
          const p1 = el.points[i];
          const p2 = el.points[i + 1];
          const hw = (el.width || 1) / 2 + 0.5;
          const minX = Math.min(p1.x, p2.x) - hw;
          const maxX = Math.max(p1.x, p2.x) + hw;
          const minY = Math.min(p1.y, p2.y) - hw;
          const maxY = Math.max(p1.y, p2.y) + hw;
          if (wx >= minX && wx <= maxX && wy >= minY && wy <= maxY) return el;
        }
      } else if (el.type === 'via') {
        const s = (el.size || 2) / 2 + 0.5;
        if (wx >= el.x - s && wx <= el.x + s && wy >= el.y - s && wy <= el.y + s) return el;
      } else if (el.type === 'label') {
        // Rough bounding box for labels
        if (wx >= el.x && wx <= el.x + (el.text?.length || 3) * 0.8 && wy >= el.y - 1 && wy <= el.y + 1) return el;
      }
    }
    return null;
  }

  // Get elements in a rectangular region
  hitTestRegion(x1, y1, x2, y2) {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    return this.elements.filter(el => {
      if (el.type === 'rect' || el.type === 'cell') {
        return el.x >= minX && el.x + el.w <= maxX && el.y >= minY && el.y + el.h <= maxY;
      } else if (el.type === 'via') {
        return el.x >= minX && el.x <= maxX && el.y >= minY && el.y <= maxY;
      }
      return false;
    });
  }

  // ── Undo / Redo ──────────────────────────────────────────────────
  pushUndo() {
    this.undoStack.push(JSON.stringify(this.elements));
    if (this.undoStack.length > this.maxHistory) this.undoStack.shift();
    this.redoStack = [];
  }

  undo() {
    if (this.undoStack.length === 0) return;
    this.redoStack.push(JSON.stringify(this.elements));
    this.elements = JSON.parse(this.undoStack.pop());
    this.selectedIds.clear();
    this.render();
  }

  redo() {
    if (this.redoStack.length === 0) return;
    this.undoStack.push(JSON.stringify(this.elements));
    this.elements = JSON.parse(this.redoStack.pop());
    this.selectedIds.clear();
    this.render();
  }

  // ── Pan & Zoom ───────────────────────────────────────────────────
  pan(dx, dy) {
    this.offsetX += dx;
    this.offsetY += dy;
    this.render();
  }

  zoomAt(sx, sy, factor) {
    const oldZoom = this.zoom;
    this.zoom = Math.max(0.1, Math.min(20, this.zoom * factor));
    const ratio = this.zoom / oldZoom;
    this.offsetX = sx - (sx - this.offsetX) * ratio;
    this.offsetY = sy - (sy - this.offsetY) * ratio;
    this.render();
  }

  fitView() {
    if (this.elements.length === 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    this.elements.forEach(el => {
      if (el.type === 'rect' || el.type === 'cell') {
        minX = Math.min(minX, el.x);
        minY = Math.min(minY, el.y);
        maxX = Math.max(maxX, el.x + el.w);
        maxY = Math.max(maxY, el.y + el.h);
      } else if (el.type === 'via') {
        minX = Math.min(minX, el.x - 1);
        minY = Math.min(minY, el.y - 1);
        maxX = Math.max(maxX, el.x + 1);
        maxY = Math.max(maxY, el.y + 1);
      }
    });
    const padding = 10;
    const designW = (maxX - minX + padding * 2);
    const designH = (maxY - minY + padding * 2);
    const scaleX = this.canvasW / (designW * this.gridPixels);
    const scaleY = this.canvasH / (designH * this.gridPixels);
    this.zoom = Math.min(scaleX, scaleY, 4);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    this.offsetX = this.canvasW / 2 - cx * this.zoom * this.gridPixels;
    this.offsetY = this.canvasH / 2 - cy * this.zoom * this.gridPixels;
    this.render();
  }

  // ── Rendering ────────────────────────────────────────────────────
  render() {
    const ctx = this.ctx;
    const w = this.canvasW;
    const h = this.canvasH;

    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, w, h);

    // Grid
    this._drawGrid(ctx, w, h);

    // Origin crosshair
    this._drawOrigin(ctx);

    // Elements (sorted by z-index)
    const sortedEls = [...this.elements].sort((a, b) => {
      const la = this.layers.find(l => l.id === a.layer);
      const lb = this.layers.find(l => l.id === b.layer);
      return (la ? la.zIndex : 0) - (lb ? lb.zIndex : 0);
    });

    for (const el of sortedEls) {
      const layerDef = this.layers.find(l => l.id === el.layer);
      if (!layerDef || !layerDef.visible) continue;

      ctx.save();
      ctx.globalAlpha = layerDef.opacity;

      if (el.type === 'rect') {
        this._drawRect(ctx, el, layerDef);
      } else if (el.type === 'wire') {
        this._drawWire(ctx, el, layerDef);
      } else if (el.type === 'via') {
        this._drawVia(ctx, el, layerDef);
      } else if (el.type === 'label') {
        this._drawLabel(ctx, el, layerDef);
      } else if (el.type === 'cell') {
        this._drawCell(ctx, el, layerDef);
      }

      // Selection highlight
      if (this.selectedIds.has(el.id)) {
        this._drawSelectionHighlight(ctx, el);
      }

      ctx.restore();
    }

    // Render minimap
    this._renderMinimap();

    // Update UI counters
    const elCount = document.getElementById('element-count');
    if (elCount) elCount.textContent = this.elements.length;
    const zoomLvl = document.getElementById('zoom-level');
    if (zoomLvl) zoomLvl.textContent = Math.round(this.zoom * 100);
  }

  _drawGrid(ctx, w, h) {
    const gpx = this.gridPixels * this.zoom;

    if (gpx < 4) return; // Too zoomed out for grid

    const startX = this.offsetX % gpx;
    const startY = this.offsetY % gpx;

    // Minor grid (dots)
    if (gpx >= 8) {
      ctx.fillStyle = '#252547';
      for (let x = startX; x < w; x += gpx) {
        for (let y = startY; y < h; y += gpx) {
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    // Major grid (every 5 lambda)
    const majorGpx = gpx * 5;
    if (majorGpx >= 20) {
      ctx.strokeStyle = '#252547';
      ctx.lineWidth = 0.5;
      const majorStartX = this.offsetX % majorGpx;
      const majorStartY = this.offsetY % majorGpx;
      ctx.beginPath();
      for (let x = majorStartX; x < w; x += majorGpx) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = majorStartY; y < h; y += majorGpx) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
    }
  }

  _drawOrigin(ctx) {
    const sp = this.worldToScreen(0, 0);
    ctx.strokeStyle = '#4c6ef544';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(sp.x, 0);
    ctx.lineTo(sp.x, this.canvasH);
    ctx.moveTo(0, sp.y);
    ctx.lineTo(this.canvasW, sp.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  _drawRect(ctx, el, layerDef) {
    const s = this.worldToScreen(el.x, el.y);
    const gpx = this.gridPixels * this.zoom;
    const pw = el.w * gpx;
    const ph = el.h * gpx;

    // Fill with pattern or solid
    if (layerDef.fill === 'solid') {
      ctx.fillStyle = layerDef.color;
      ctx.fillRect(s.x, s.y, pw, ph);
    } else {
      // Solid background at lower opacity first
      ctx.fillStyle = layerDef.color;
      ctx.globalAlpha = layerDef.opacity * 0.3;
      ctx.fillRect(s.x, s.y, pw, ph);
      ctx.globalAlpha = layerDef.opacity;
      // Pattern overlay
      const pattern = this.patternCache[layerDef.id];
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(s.x, s.y, pw, ph);
      }
    }

    // Border
    ctx.strokeStyle = layerDef.color;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(s.x, s.y, pw, ph);
  }

  _drawWire(ctx, el, layerDef) {
    if (!el.points || el.points.length < 2) return;
    const gpx = this.gridPixels * this.zoom;
    const wireW = (el.width || 2) * gpx;

    ctx.strokeStyle = layerDef.color;
    ctx.lineWidth = wireW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    const p0 = this.worldToScreen(el.points[0].x, el.points[0].y);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < el.points.length; i++) {
      const p = this.worldToScreen(el.points[i].x, el.points[i].y);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    // Center line highlight
    ctx.strokeStyle = '#ffffff22';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < el.points.length; i++) {
      const p = this.worldToScreen(el.points[i].x, el.points[i].y);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  _drawVia(ctx, el, layerDef) {
    const s = this.worldToScreen(el.x, el.y);
    const gpx = this.gridPixels * this.zoom;
    const size = (el.size || 2) * gpx;

    // Outer square
    ctx.fillStyle = layerDef.color;
    ctx.fillRect(s.x - size/2, s.y - size/2, size, size);

    // Inner cross
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.5;
    const m = size * 0.25;
    ctx.beginPath();
    ctx.moveTo(s.x - size/2 + m, s.y - size/2 + m);
    ctx.lineTo(s.x + size/2 - m, s.y + size/2 - m);
    ctx.moveTo(s.x + size/2 - m, s.y - size/2 + m);
    ctx.lineTo(s.x - size/2 + m, s.y + size/2 - m);
    ctx.stroke();

    // Border
    ctx.strokeStyle = layerDef.color;
    ctx.lineWidth = 1;
    ctx.strokeRect(s.x - size/2, s.y - size/2, size, size);
  }

  _drawLabel(ctx, el) {
    const s = this.worldToScreen(el.x, el.y);
    const fontSize = Math.max(10, 12 * this.zoom);
    ctx.globalAlpha = 0.9;
    ctx.font = `${fontSize}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(el.text || 'label', s.x, s.y);
  }

  _drawCell(ctx, el, layerDef) {
    const s = this.worldToScreen(el.x, el.y);
    const gpx = this.gridPixels * this.zoom;
    const pw = el.w * gpx;
    const ph = el.h * gpx;

    // Draw sub-elements
    if (el.subElements) {
      for (const sub of el.subElements) {
        const subLayer = this.layers.find(l => l.id === sub.layer);
        if (!subLayer || !subLayer.visible) continue;
        ctx.save();
        ctx.globalAlpha = subLayer.opacity;
        const subEl = {
          ...sub,
          x: el.x + sub.x,
          y: el.y + sub.y,
        };
        if (sub.type === 'rect') this._drawRect(ctx, subEl, subLayer);
        else if (sub.type === 'wire') {
          const shifted = {
            ...sub,
            points: sub.points.map(p => ({ x: p.x + el.x, y: p.y + el.y }))
          };
          this._drawWire(ctx, shifted, subLayer);
        }
        ctx.restore();
      }
    }

    // Cell bounding box
    ctx.strokeStyle = '#a5b4fc44';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(s.x, s.y, pw, ph);
    ctx.setLineDash([]);

    // Cell name
    const fontSize = Math.max(9, 10 * this.zoom);
    ctx.font = `600 ${fontSize}px "Inter", sans-serif`;
    ctx.fillStyle = '#a5b4fc';
    ctx.globalAlpha = 0.8;
    ctx.fillText(el.cellName || 'CELL', s.x + 3, s.y + fontSize + 2);
  }

  _drawSelectionHighlight(ctx, el) {
    ctx.globalAlpha = 1;
    const gpx = this.gridPixels * this.zoom;

    if (el.type === 'rect' || el.type === 'cell') {
      const s = this.worldToScreen(el.x, el.y);
      const pw = el.w * gpx;
      const ph = el.h * gpx;

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(s.x - 2, s.y - 2, pw + 4, ph + 4);
      ctx.setLineDash([]);

      // Resize handles
      ctx.fillStyle = '#fbbf24';
      const hs = 5;
      const corners = [
        [s.x, s.y], [s.x + pw, s.y],
        [s.x, s.y + ph], [s.x + pw, s.y + ph],
      ];
      corners.forEach(([cx, cy]) => {
        ctx.fillRect(cx - hs/2, cy - hs/2, hs, hs);
      });
    } else if (el.type === 'via') {
      const s = this.worldToScreen(el.x, el.y);
      const size = (el.size || 2) * gpx;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(s.x - size/2 - 3, s.y - size/2 - 3, size + 6, size + 6);
      ctx.setLineDash([]);
    } else if (el.type === 'wire') {
      // Highlight wire points
      if (el.points) {
        ctx.fillStyle = '#fbbf24';
        el.points.forEach(p => {
          const sp = this.worldToScreen(p.x, p.y);
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 4, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    }
  }

  // ── Minimap ──────────────────────────────────────────────────────
  _renderMinimap() {
    const ctx = this.minimapCtx;
    const w = this.minimapW;
    const h = this.minimapH;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0f0f23';
    ctx.fillRect(0, 0, w, h);

    if (this.elements.length === 0) return;

    // Find bounds
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    this.elements.forEach(el => {
      if (el.type === 'rect' || el.type === 'cell') {
        minX = Math.min(minX, el.x); minY = Math.min(minY, el.y);
        maxX = Math.max(maxX, el.x + el.w); maxY = Math.max(maxY, el.y + el.h);
      } else if (el.type === 'via') {
        minX = Math.min(minX, el.x - 1); minY = Math.min(minY, el.y - 1);
        maxX = Math.max(maxX, el.x + 1); maxY = Math.max(maxY, el.y + 1);
      } else if (el.type === 'wire' && el.points) {
        el.points.forEach(p => {
          minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
        });
      }
    });

    const padding = 5;
    const designW = maxX - minX + padding * 2;
    const designH = maxY - minY + padding * 2;
    const scaleX = w / designW;
    const scaleY = h / designH;
    const scale = Math.min(scaleX, scaleY);
    const ox = (w - designW * scale) / 2 - (minX - padding) * scale;
    const oy = (h - designH * scale) / 2 - (minY - padding) * scale;

    // Draw elements
    this.elements.forEach(el => {
      const layerDef = this.layers.find(l => l.id === el.layer);
      if (!layerDef || !layerDef.visible) return;

      ctx.fillStyle = layerDef.color;
      ctx.globalAlpha = 0.7;

      if (el.type === 'rect' || el.type === 'cell') {
        ctx.fillRect(el.x * scale + ox, el.y * scale + oy, el.w * scale, el.h * scale);
      } else if (el.type === 'via') {
        ctx.fillRect((el.x - 1) * scale + ox, (el.y - 1) * scale + oy, 2 * scale, 2 * scale);
      } else if (el.type === 'wire' && el.points && el.points.length >= 2) {
        ctx.strokeStyle = layerDef.color;
        ctx.lineWidth = Math.max(1, (el.width || 1) * scale);
        ctx.beginPath();
        ctx.moveTo(el.points[0].x * scale + ox, el.points[0].y * scale + oy);
        for (let i = 1; i < el.points.length; i++) {
          ctx.lineTo(el.points[i].x * scale + ox, el.points[i].y * scale + oy);
        }
        ctx.stroke();
      }
    });

    // Viewport rectangle
    ctx.globalAlpha = 1;
    const tlWorld = this.screenToWorld(0, 0);
    const brWorld = this.screenToWorld(this.canvasW, this.canvasH);
    const vx = tlWorld.x * scale + ox;
    const vy = tlWorld.y * scale + oy;
    const vw = (brWorld.x - tlWorld.x) * scale;
    const vh = (brWorld.y - tlWorld.y) * scale;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vx, vy, vw, vh);
  }

  // ── Design Rule Check ────────────────────────────────────────────
  runDRC() {
    const rules = DESIGN_RULES[this.technology] || DESIGN_RULES.scmos;
    const errors = [];
    const warnings = [];

    // Check minimum width
    this.elements.forEach(el => {
      if (el.type !== 'rect') return;
      const minW = rules.minWidth[el.layer];
      if (minW) {
        if (el.w < minW) {
          errors.push({
            type: 'error',
            rule: 'Min Width',
            msg: `${el.layer} rect width ${el.w}λ < minimum ${minW}λ`,
            elementId: el.id,
          });
        }
        if (el.h < minW) {
          errors.push({
            type: 'error',
            rule: 'Min Width',
            msg: `${el.layer} rect height ${el.h}λ < minimum ${minW}λ`,
            elementId: el.id,
          });
        }
      }
    });

    // Check minimum spacing between same-layer elements
    const layerGroups = {};
    this.elements.forEach(el => {
      if (el.type !== 'rect') return;
      if (!layerGroups[el.layer]) layerGroups[el.layer] = [];
      layerGroups[el.layer].push(el);
    });

    Object.entries(layerGroups).forEach(([layerId, rects]) => {
      const minS = rules.minSpacing[layerId];
      if (!minS) return;
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i], b = rects[j];
          // Check if they overlap — if so, skip
          const overlapX = a.x < b.x + b.w && a.x + a.w > b.x;
          const overlapY = a.y < b.y + b.h && a.y + a.h > b.y;
          if (overlapX && overlapY) continue;

          // Compute spacing
          let spacingX = Infinity, spacingY = Infinity;
          if (a.x + a.w <= b.x) spacingX = b.x - (a.x + a.w);
          else if (b.x + b.w <= a.x) spacingX = a.x - (b.x + b.w);
          if (a.y + a.h <= b.y) spacingY = b.y - (a.y + a.h);
          else if (b.y + b.h <= a.y) spacingY = a.y - (b.y + b.h);

          const spacing = Math.min(spacingX, spacingY);
          if (spacing < minS && spacing !== Infinity) {
            warnings.push({
              type: 'warning',
              rule: 'Min Spacing',
              msg: `${layerId} spacing ${spacing.toFixed(1)}λ < minimum ${minS}λ`,
              elementId: a.id,
            });
          }
        }
      }
    });

    return { errors, warnings };
  }

  // ── Cross-Section Rendering ──────────────────────────────────────
  renderCrossSection(canvas, ySlice) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background - substrate
    const substGrad = ctx.createLinearGradient(0, h * 0.6, 0, h);
    substGrad.addColorStop(0, '#6d4c2a');
    substGrad.addColorStop(1, '#4a3320');
    ctx.fillStyle = substGrad;
    ctx.fillRect(0, h * 0.6, w, h * 0.4);

    // Silicon dioxide (SiO2)
    ctx.fillStyle = '#8ecae633';
    ctx.fillRect(0, h * 0.35, w, h * 0.25);

    // Horizontal axis label
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`Y = ${ySlice.toFixed(1)}λ cross-section`, 10, 20);

    // Find elements that intersect the Y slice
    const intersecting = this.elements.filter(el => {
      if (el.type === 'rect' || el.type === 'cell') {
        return el.y <= ySlice && el.y + el.h >= ySlice;
      }
      return false;
    });

    if (intersecting.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = '13px "Inter", sans-serif';
      ctx.fillText('No elements at this Y position. Draw elements and try again.', 10, h / 2);
      return;
    }

    // Find x range
    let minX = Infinity, maxX = -Infinity;
    intersecting.forEach(el => {
      minX = Math.min(minX, el.x);
      maxX = Math.max(maxX, el.x + el.w);
    });

    const padding = 5;
    const rangeX = maxX - minX + padding * 2;
    const scaleX = (w - 40) / rangeX;
    const offsetX = 20 - (minX - padding) * scaleX;

    // Layer height mapping for cross-section
    const layerYMap = {
      nwell: { top: 0.50, height: 0.15, label: 'N-Well' },
      pwell: { top: 0.50, height: 0.15, label: 'P-Well' },
      active: { top: 0.48, height: 0.08, label: 'Active' },
      ndiff: { top: 0.45, height: 0.10, label: 'N+ Diff' },
      pdiff: { top: 0.45, height: 0.10, label: 'P+ Diff' },
      poly: { top: 0.35, height: 0.06, label: 'Poly' },
      contact: { top: 0.27, height: 0.08, label: 'Contact' },
      metal1: { top: 0.22, height: 0.06, label: 'Metal1' },
      via1: { top: 0.17, height: 0.05, label: 'Via1' },
      metal2: { top: 0.12, height: 0.06, label: 'Metal2' },
      via2: { top: 0.08, height: 0.04, label: 'Via2' },
      metal3: { top: 0.04, height: 0.05, label: 'Metal3' },
    };

    // Draw each layer element
    const sorted = [...intersecting].sort((a, b) => {
      const la = this.layers.find(l => l.id === a.layer);
      const lb = this.layers.find(l => l.id === b.layer);
      return (la ? la.zIndex : 0) - (lb ? lb.zIndex : 0);
    });

    sorted.forEach(el => {
      const layerDef = this.layers.find(l => l.id === el.layer);
      if (!layerDef) return;
      const yMap = layerYMap[el.layer];
      if (!yMap) return;

      const sx = el.x * scaleX + offsetX;
      const sw = el.w * scaleX;
      const sy = yMap.top * h;
      const sh = yMap.height * h;

      ctx.fillStyle = layerDef.color;
      ctx.globalAlpha = 0.7;
      ctx.fillRect(sx, sy, sw, sh);

      ctx.strokeStyle = layerDef.color;
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1;
      ctx.strokeRect(sx, sy, sw, sh);

      // Layer label
      if (sw > 30) {
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.fillStyle = '#fff';
        ctx.globalAlpha = 0.8;
        ctx.fillText(yMap.label, sx + 3, sy + sh - 3);
      }
    });

    ctx.globalAlpha = 1;

    // Substrate label
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#d4a06a';
    ctx.fillText('P-type Silicon Substrate', 10, h - 15);

    // SiO₂ label
    ctx.fillStyle = '#8ecae6';
    ctx.fillText('SiO₂', 10, h * 0.45);

    // Scale bar
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    const barW = 10 * scaleX;
    ctx.beginPath();
    ctx.moveTo(w - 30 - barW, h - 15);
    ctx.lineTo(w - 30, h - 15);
    ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.fillText('10λ', w - 28 - barW + barW / 2 - 10, h - 20);
  }

  // ── Serialization ────────────────────────────────────────────────
  serialize() {
    return JSON.stringify({
      version: 1,
      technology: this.technology,
      elements: this.elements,
      layers: this.layers.map(l => ({ id: l.id, visible: l.visible })),
    }, null, 2);
  }

  deserialize(json) {
    const data = JSON.parse(json);
    if (data.elements) this.elements = data.elements;
    if (data.technology) this.technology = data.technology;
    if (data.layers) {
      data.layers.forEach(saved => {
        const layer = this.layers.find(l => l.id === saved.id);
        if (layer) layer.visible = saved.visible;
      });
    }
    // Restore id counter
    let maxId = 0;
    this.elements.forEach(el => {
      const num = parseInt((el.id || '').replace('el_', ''));
      if (num > maxId) maxId = num;
    });
    this._idCounter = maxId;
    this.selectedIds.clear();
    this.undoStack = [];
    this.redoStack = [];
    this.fitView();
    this.render();
  }
}
