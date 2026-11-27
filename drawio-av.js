/** DrawIO AV Suite v1.0.0 — Unified Equipment, Cabling, Lighting DMX & Schedules Plugin */
"use strict";
(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // src/domain/utils.ts
  var FEET_PER_METER = 3.28084;
  var HTML_ESCAPE_MAP = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  };
  function escapeHtml(value) {
    const str = value == null ? "" : String(value);
    return str.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
  }
  var HTML_ENTITY_DECODE_MAP = {
    nbsp: " ",
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    "#39": "'"
  };
  function stripHtmlToText(html) {
    if (!html) return "";
    return html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "").replace(/&(nbsp|amp|lt|gt|quot|#39);/gi, (full, entity) => {
      return HTML_ENTITY_DECODE_MAP[entity.toLowerCase()] ?? full;
    }).trim();
  }
  function parseIpv4(ip) {
    const trimmed = ip.trim();
    if (!trimmed) return null;
    const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(trimmed);
    if (!match) return null;
    let result = 0;
    for (let i = 1; i <= 4; i++) {
      const part = match[i];
      if (part === void 0) return null;
      if (part.length > 1 && part.startsWith("0")) return null;
      const octet = Number(part);
      if (!Number.isInteger(octet) || octet < 0 || octet > 255) {
        return null;
      }
      result = result * 256 + octet;
    }
    return result >>> 0;
  }
  function isValidIpv4(ip) {
    return parseIpv4(ip) !== null;
  }
  function compareIpv4(a, b) {
    const numA = parseIpv4(a);
    const numB = parseIpv4(b);
    if (numA !== null && numB !== null) {
      return numA - numB;
    }
    if (numA !== null) return -1;
    if (numB !== null) return 1;
    return a.trim().localeCompare(b.trim());
  }
  function roundLength(value) {
    if (!Number.isFinite(value)) return 0;
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }
  function parseLengthInput(raw, defaultUnit) {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const match = /^([+-]?\d+(?:\.\d+)?)\s*(ft|feet|foot|'|m|meters?|metres?)?$/i.exec(trimmed);
    if (!match) return null;
    const numStr = match[1];
    if (numStr === void 0) return null;
    const numeric = Number(numStr);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return null;
    }
    const rawUnit = match[2]?.toLowerCase();
    let unit = defaultUnit;
    if (rawUnit) {
      if (rawUnit === "m" || rawUnit.startsWith("meter") || rawUnit.startsWith("metre")) {
        unit = "m";
      } else {
        unit = "ft";
      }
    }
    return {
      value: roundLength(numeric),
      unit
    };
  }
  function convertLength(value, fromUnit, toUnit) {
    if (!Number.isFinite(value)) return 0;
    if (fromUnit === toUnit) return roundLength(value);
    if (fromUnit === "m" && toUnit === "ft") {
      return roundLength(value * FEET_PER_METER);
    }
    return roundLength(value / FEET_PER_METER);
  }
  function formatLength(value, unit) {
    if (value === null || !Number.isFinite(value) || value <= 0) {
      return "";
    }
    return `${roundLength(value)}${unit}`;
  }
  function formatDmxAddress(universe, channel, format) {
    const u = Math.max(0, Math.trunc(universe));
    const c = Math.max(0, Math.trunc(channel));
    if (u <= 0 || c <= 0) {
      return "Unpatched";
    }
    if (format === "slash") {
      return `${u}/${String(c).padStart(3, "0")}`;
    }
    return `${u}.${c}`;
  }
  function formatDmxRange(universe, startChannel, footprint, format) {
    const u = Math.max(0, Math.trunc(universe));
    const start = Math.max(0, Math.trunc(startChannel));
    const fp = Math.max(1, Math.trunc(footprint || 1));
    if (u <= 0 || start <= 0) {
      return "Unpatched";
    }
    const end = start + fp - 1;
    if (fp === 1) {
      return formatDmxAddress(u, start, format);
    }
    if (format === "slash") {
      return `${u}/${String(start).padStart(3, "0")}–${String(end).padStart(3, "0")}`;
    }
    return `${u}.${start}–${u}.${end}`;
  }
  function compareNatural(a, b) {
    return a.localeCompare(b, void 0, { numeric: true, sensitivity: "base" });
  }
  function encodeCsvCell(value) {
    const raw = value == null ? "" : String(value);
    if (/[",\r\n]/.test(raw) || raw.startsWith(" ") || raw.endsWith(" ")) {
      return `"${raw.replace(/"/g, '""')}"`;
    }
    return raw;
  }
  function serializeCsv(headers, rows) {
    const lines = [];
    lines.push(headers.map((h2) => encodeCsvCell(h2)).join(","));
    for (const row of rows) {
      lines.push(row.map((cell) => encodeCsvCell(cell)).join(","));
    }
    return lines.join("\r\n");
  }
  function parseStyle(style) {
    const baseTokens = [];
    const map = {};
    if (!style) {
      return { baseTokens, map };
    }
    const parts = style.split(";");
    for (const rawPart of parts) {
      const part = rawPart.trim();
      if (!part) continue;
      const eqIndex = part.indexOf("=");
      if (eqIndex === -1) {
        baseTokens.push(part);
      } else {
        const key = part.slice(0, eqIndex).trim();
        const val = part.slice(eqIndex + 1).trim();
        if (key) {
          map[key] = val;
        }
      }
    }
    return { baseTokens, map };
  }
  function toEvaluatedStyleMap(style) {
    const { baseTokens, map } = parseStyle(style);
    const out = { ...map };
    const firstToken = baseTokens[0];
    if (firstToken && out["shape"] === void 0) {
      out["shape"] = firstToken;
    }
    return out;
  }
  function serializeStyle(baseTokens, map) {
    const segments = [...baseTokens];
    for (const [key, val] of Object.entries(map)) {
      segments.push(`${key}=${val}`);
    }
    return segments.length > 0 ? `${segments.join(";")};` : "";
  }

  // src/adapters/mx-graph-adapter.ts
  function getMxGlobals() {
    return globalThis;
  }
  function isDomElement(value) {
    const globals = getMxGlobals();
    if (globals.mxUtils?.isNode) {
      return globals.mxUtils.isNode(value);
    }
    return typeof value === "object" && value !== null && "nodeType" in value && value.nodeType === 1 && typeof value.getAttribute === "function";
  }
  function createXmlObjectNode(tagName = "object") {
    const globals = getMxGlobals();
    if (globals.mxUtils?.createXmlDocument) {
      return globals.mxUtils.createXmlDocument().createElement(tagName);
    }
    if (typeof document !== "undefined" && typeof document.implementation?.createDocument === "function") {
      const doc = document.implementation.createDocument(null, null, null);
      return doc.createElement(tagName);
    }
    throw new Error("XML document factory is unavailable in current environment.");
  }
  var BrowserStorageAdapter = class {
    constructor() {
      __publicField(this, "fallback", /* @__PURE__ */ new Map());
    }
    getItem(key) {
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          return window.localStorage.getItem(key);
        }
      } catch {
      }
      return this.fallback.get(key) ?? null;
    }
    setItem(key, value) {
      this.fallback.set(key, value);
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.setItem(key, value);
        }
      } catch {
      }
    }
  };
  var MxGraphAdapter = class {
    constructor(ui) {
      __publicField(this, "ui");
      __publicField(this, "graph");
      __publicField(this, "model");
      __publicField(this, "activeHighlights", []);
      __publicField(this, "transactionDepth", 0);
      __publicField(this, "undoRedoDepth", 0);
      __publicField(this, "pendingTargetEdit", null);
      this.ui = ui;
      this.graph = ui.editor.graph;
      this.model = this.graph.getModel();
    }
    /**
     * Returns true while DrawIO AV is inside an internal graph transaction (standard or piggybacked).
     */
    isExecutingTransaction() {
      return this.transactionDepth > 0;
    }
    /**
     * Returns true while Draw.io's undoManager is actively executing an Undo or Redo operation.
     */
    isUndoOrRedoInProgress() {
      return this.undoRedoDepth > 0;
    }
    /**
     * Binds Draw.io model/selection/undo listeners to notify an AvEngine cleanly without undo loops.
     * Returns a deterministic disposer function.
     */
    bindEngineEvents(engine) {
      const mxEvent = getMxGlobals().mxEvent ?? {
        CHANGE: "change",
        UNDO: "undo",
        REDO: "redo"
      };
      const undoManager = this.ui.editor.undoManager;
      let lastWasUndoRedo = false;
      let disposed = false;
      let microtaskQueued = false;
      let queuedIsUndoRedo = false;
      let queuedTargetEdit = null;
      const extractEventEdit = (evt) => {
        if (typeof evt === "object" && evt !== null && "getProperty" in evt) {
          const getProp = evt.getProperty;
          if (typeof getProp === "function") {
            const edit = getProp.call(evt, "edit");
            if (edit && Array.isArray(edit.changes)) {
              return edit;
            }
          }
        }
        return null;
      };
      const onUndoOrRedo = () => {
        lastWasUndoRedo = true;
        engine.notifyExternalGraphChange({ isUndoOrRedo: true });
      };
      const onModelChange = (_sender, evt) => {
        if (this.transactionDepth > 0) {
          return;
        }
        const isUndo = this.undoRedoDepth > 0 || lastWasUndoRedo;
        if (lastWasUndoRedo) {
          lastWasUndoRedo = false;
        }
        const incomingEdit = extractEventEdit(evt);
        const modelState = this.model;
        const isModelMidUpdate = modelState.endingUpdate === true || (modelState.updateLevel ?? 0) > 0;
        if (isModelMidUpdate) {
          if (!isUndo) {
            queuedIsUndoRedo = false;
          } else if (!microtaskQueued) {
            queuedIsUndoRedo = true;
          }
          if (incomingEdit) {
            queuedTargetEdit = incomingEdit;
          }
          if (!microtaskQueued) {
            microtaskQueued = true;
            queueMicrotask(() => {
              microtaskQueued = false;
              const targetEdit = queuedTargetEdit;
              const notifyAsUndo = queuedIsUndoRedo;
              queuedTargetEdit = null;
              queuedIsUndoRedo = false;
              if (disposed) return;
              this.pendingTargetEdit = targetEdit;
              try {
                engine.notifyExternalGraphChange({ isUndoOrRedo: notifyAsUndo });
              } finally {
                this.pendingTargetEdit = null;
              }
            });
          }
          return;
        }
        this.pendingTargetEdit = incomingEdit;
        try {
          engine.notifyExternalGraphChange({ isUndoOrRedo: isUndo });
        } finally {
          this.pendingTargetEdit = null;
        }
      };
      const onSelectionChange = () => {
        this.clearHighlights();
        if (this.transactionDepth > 0) {
          return;
        }
        engine.notifyExternalGraphChange({ isUndoOrRedo: true });
      };
      const rawUndoMgr = undoManager;
      const origUndo = rawUndoMgr?.undo;
      const origRedo = rawUndoMgr?.redo;
      if (rawUndoMgr && typeof origUndo === "function") {
        rawUndoMgr.undo = (...args) => {
          this.undoRedoDepth += 1;
          try {
            origUndo.apply(rawUndoMgr, args);
          } finally {
            this.undoRedoDepth -= 1;
          }
        };
      }
      if (rawUndoMgr && typeof origRedo === "function") {
        rawUndoMgr.redo = (...args) => {
          this.undoRedoDepth += 1;
          try {
            origRedo.apply(rawUndoMgr, args);
          } finally {
            this.undoRedoDepth -= 1;
          }
        };
      }
      this.model.addListener?.(mxEvent.CHANGE, onModelChange);
      this.graph.getSelectionModel().addListener?.(mxEvent.CHANGE, onSelectionChange);
      undoManager?.addListener?.(mxEvent.UNDO, onUndoOrRedo);
      undoManager?.addListener?.(mxEvent.REDO, onUndoOrRedo);
      return () => {
        disposed = true;
        this.model.removeListener?.(onModelChange);
        this.graph.getSelectionModel().removeListener?.(onSelectionChange);
        undoManager?.removeListener?.(onUndoOrRedo);
        if (rawUndoMgr && origUndo) {
          rawUndoMgr.undo = origUndo;
        }
        if (rawUndoMgr && origRedo) {
          rawUndoMgr.redo = origRedo;
        }
        this.clearHighlights();
      };
    }
    getDefaultParentId() {
      const parent = this.graph.getDefaultParent();
      return String(parent.id);
    }
    getDiagramAttributes() {
      const root = this.model.getRoot();
      const rootAttrs = this.extractCellAttributes(root);
      if (Object.keys(rootAttrs).length > 0) {
        return rootAttrs;
      }
      const defaultParent = this.graph.getDefaultParent();
      return this.extractCellAttributes(defaultParent);
    }
    setDiagramAttributes(attrs) {
      this.batchTransaction(() => {
        const root = this.model.getRoot();
        const currentVal = this.model.getValue(root);
        const node = isDomElement(currentVal) ? currentVal.cloneNode(true) : createXmlObjectNode("object");
        if (!isDomElement(currentVal) && typeof currentVal === "string" && currentVal) {
          node.setAttribute("label", currentVal);
        }
        for (const [k, v] of Object.entries(attrs)) {
          node.setAttribute(k, v);
        }
        this.model.setValue(root, node);
      });
    }
    getAllPageCells() {
      const snapshots = [];
      const defaultParent = this.graph.getDefaultParent();
      const traverse = (parent) => {
        const count = this.model.getChildCount(parent);
        for (let i = 0; i < count; i++) {
          const child = this.model.getChildAt(parent, i);
          if (!child) continue;
          snapshots.push(this.snapshotCell(child));
          traverse(child);
        }
      };
      traverse(defaultParent);
      return snapshots;
    }
    getCell(cellId) {
      const cell = this.model.getCell(cellId);
      if (!cell) return null;
      return this.snapshotCell(cell);
    }
    getSelectedCellIds() {
      return this.graph.getSelectionCells().filter((c) => Boolean(c && c.id !== void 0)).map((c) => String(c.id));
    }
    setSelectedCellIds(cellIds) {
      const cells = [];
      for (const id of cellIds) {
        const cell = this.model.getCell(id);
        if (cell) {
          cells.push(cell);
        }
      }
      this.graph.setSelectionCells(cells);
    }
    highlightCells(cellIds, colorHex = "#ef4444") {
      this.clearHighlights();
      const HighlightCtor = getMxGlobals().mxCellHighlight;
      if (!HighlightCtor) return;
      for (const id of cellIds) {
        const cell = this.model.getCell(id);
        if (!cell) continue;
        const state = this.graph.view.getState(cell);
        if (!state) continue;
        const hl = new HighlightCtor(this.graph, colorHex, 4);
        hl.highlight(state);
        this.activeHighlights.push(hl);
      }
    }
    clearHighlights() {
      for (const hl of this.activeHighlights) {
        try {
          hl.destroy();
        } catch {
        }
      }
      this.activeHighlights = [];
    }
    getViewportInsertPoint() {
      let baseX = 80;
      let baseY = 80;
      if (typeof this.graph.getInsertPoint === "function") {
        const pt = this.graph.getInsertPoint();
        if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
          baseX = pt.x;
          baseY = pt.y;
        }
      } else if (this.graph.container && this.graph.view) {
        const scale = this.graph.view.scale || 1;
        const tr = this.graph.view.translate || { x: 0, y: 0 };
        const scrollLeft = this.graph.container.scrollLeft || 0;
        const scrollTop = this.graph.container.scrollTop || 0;
        baseX = Math.round(scrollLeft / scale - tr.x + 60);
        baseY = Math.round(scrollTop / scale - tr.y + 60);
      }
      const snap = (v) => typeof this.graph.snap === "function" ? this.graph.snap(v) : Math.round(v / 10) * 10;
      return this.staggerNonOverlapping(snap(baseX), snap(baseY));
    }
    batchTransaction(fn) {
      const isOutermost = this.transactionDepth === 0;
      this.transactionDepth += 1;
      if (isOutermost) {
        this.model.beginUpdate();
      }
      try {
        return fn();
      } finally {
        try {
          if (isOutermost) {
            this.model.endUpdate();
          }
        } finally {
          this.transactionDepth -= 1;
        }
      }
    }
    /**
     * Executes schedule auto-updates after a native user canvas edit by temporarily suppressing
     * undoManager recording and appending the resulting model changes onto `history[indexOfNextAdd - 1]`.
     * Pressing Ctrl+Z undoes both the user's canvas edit and the schedule refresh in ONE atomic step.
     */
    batchPiggybackTransaction(fn) {
      const undoManager = this.ui.editor.undoManager;
      if (!undoManager || this.transactionDepth > 0) {
        return this.batchTransaction(fn);
      }
      const prevEditIndex = undoManager.indexOfNextAdd - 1;
      const targetEdit = this.pendingTargetEdit ?? (prevEditIndex >= 0 ? undoManager.history[prevEditIndex] : void 0);
      const capturedEdits = [];
      const originalUndoableEditHappened = undoManager.undoableEditHappened;
      this.transactionDepth += 1;
      undoManager.undoableEditHappened = (incomingEdit) => {
        if (incomingEdit && Array.isArray(incomingEdit.changes)) {
          capturedEdits.push(incomingEdit);
        }
      };
      try {
        this.model.beginUpdate();
        try {
          return fn();
        } finally {
          this.model.endUpdate();
        }
      } finally {
        undoManager.undoableEditHappened = originalUndoableEditHappened;
        if (targetEdit && Array.isArray(targetEdit.changes)) {
          for (const edit of capturedEdits) {
            for (const change of edit.changes) {
              targetEdit.changes.push(change);
            }
          }
        } else {
          for (const edit of capturedEdits) {
            originalUndoableEditHappened.call(undoManager, edit);
          }
        }
        this.transactionDepth -= 1;
      }
    }
    insertVertex(spec) {
      return this.batchTransaction(() => {
        const parent = spec.parentId ? this.model.getCell(spec.parentId) ?? this.graph.getDefaultParent() : this.graph.getDefaultParent();
        let value = spec.label;
        if (spec.attributes !== void 0) {
          const obj = createXmlObjectNode("object");
          obj.setAttribute("label", spec.label);
          for (const [k, v] of Object.entries(spec.attributes)) {
            obj.setAttribute(k, v);
          }
          value = obj;
        }
        const vertex = this.graph.insertVertex(
          parent,
          spec.id ?? null,
          value,
          spec.x,
          spec.y,
          spec.width,
          spec.height,
          spec.style
        );
        return String(vertex.id);
      });
    }
    removeCells(cellIds, includeEdges = true) {
      this.batchTransaction(() => {
        const cells = [];
        for (const id of cellIds) {
          const cell = this.model.getCell(id);
          if (cell) {
            cells.push(cell);
          }
        }
        if (cells.length > 0) {
          this.graph.removeCells(cells, includeEdges);
        }
      });
    }
    reorderChild(parentId, childId, targetIndex) {
      this.batchTransaction(() => {
        const parent = this.model.getCell(parentId);
        const child = this.model.getCell(childId);
        if (!parent || !child) return;
        const count = this.model.getChildCount(parent);
        const clamped = Math.max(0, Math.min(targetIndex, count));
        this.model.add(parent, child, clamped);
      });
    }
    groupCells(cellIds) {
      return this.batchTransaction(() => {
        const cells = [];
        for (const id of cellIds) {
          const cell = this.model.getCell(id);
          if (cell) {
            cells.push(cell);
          }
        }
        const group = this.graph.groupCells(null, 0, cells);
        return String(group.id);
      });
    }
    setCellData(cellId, options) {
      this.batchTransaction(() => {
        const cell = this.model.getCell(cellId);
        if (!cell) return;
        const currentVal = this.model.getValue(cell);
        let node;
        if (isDomElement(currentVal)) {
          node = currentVal.cloneNode(true);
        } else {
          node = createXmlObjectNode("object");
          const existingLabel = currentVal == null ? "" : String(currentVal);
          node.setAttribute("label", existingLabel);
        }
        if (options.label !== void 0) {
          node.setAttribute("label", options.label);
        }
        if (options.attributes) {
          for (const [k, v] of Object.entries(options.attributes)) {
            if (v === null) {
              node.removeAttribute(k);
            } else {
              node.setAttribute(k, v);
            }
          }
        }
        this.model.setValue(cell, node);
      });
    }
    setCellStyleString(cellId, style) {
      this.batchTransaction(() => {
        const cell = this.model.getCell(cellId);
        if (!cell) return;
        this.model.setStyle(cell, style);
      });
    }
    setCellStyleValues(cellId, styles) {
      this.batchTransaction(() => {
        const cell = this.model.getCell(cellId);
        if (!cell) return;
        if (typeof this.graph.setCellStyles === "function") {
          for (const [key, val] of Object.entries(styles)) {
            this.graph.setCellStyles(key, val === null ? null : String(val), [cell]);
          }
        } else {
          const currentStyle = this.model.getStyle(cell) ?? "";
          const { baseTokens, map } = parseStyle(currentStyle);
          for (const [key, val] of Object.entries(styles)) {
            if (val === null) {
              delete map[key];
            } else {
              map[key] = String(val);
            }
          }
          this.model.setStyle(cell, serializeStyle(baseTokens, map));
        }
        if (this.model.isEdge(cell) && String(styles["libavoidRouting"] ?? "") === "1") {
          getMxGlobals().LibavoidRouting?.autoReroute?.(this.graph, [cell]);
        }
      });
    }
    setCellGeometry(cellId, patch, autoSize) {
      this.batchTransaction(() => {
        const cell = this.model.getCell(cellId);
        if (!cell) return;
        const existing = this.model.getGeometry(cell);
        const GeometryCtor = getMxGlobals().mxGeometry;
        let nextGeo = null;
        if (existing && typeof existing.clone === "function") {
          nextGeo = existing.clone();
          if (patch.x !== void 0) nextGeo.x = patch.x;
          if (patch.y !== void 0) nextGeo.y = patch.y;
          if (patch.width !== void 0) nextGeo.width = patch.width;
          if (patch.height !== void 0) nextGeo.height = patch.height;
        } else if (GeometryCtor) {
          nextGeo = new GeometryCtor(
            patch.x ?? 0,
            patch.y ?? 0,
            patch.width ?? 100,
            patch.height ?? 40
          );
        }
        if (nextGeo) {
          this.model.setGeometry(cell, nextGeo);
        }
        if (autoSize) {
          this.graph.updateCellSize(cell);
        }
      });
    }
    updateCellSize(cellId) {
      this.batchTransaction(() => {
        const cell = this.model.getCell(cellId);
        if (!cell) return;
        this.graph.updateCellSize(cell);
      });
    }
    staggerNonOverlapping(startX, startY) {
      const defaultParent = this.graph.getDefaultParent();
      const childCount = this.model.getChildCount(defaultParent);
      const occupied = [];
      for (let i = 0; i < childCount; i++) {
        const child = this.model.getChildAt(defaultParent, i);
        if (!child || !this.model.isVertex(child)) continue;
        const geo = this.model.getGeometry(child);
        if (geo) {
          occupied.push({ x: geo.x, y: geo.y });
        }
      }
      let x = startX;
      let y = startY;
      const step = 30;
      for (let attempt = 0; attempt < 25; attempt++) {
        const collides = occupied.some(
          (pt) => Math.abs(pt.x - x) < 20 && Math.abs(pt.y - y) < 20
        );
        if (!collides) {
          break;
        }
        x += step;
        y += step;
      }
      return { x, y };
    }
    extractCellAttributes(cell) {
      const attrs = {};
      const val = this.model.getValue(cell);
      if (isDomElement(val)) {
        const namedMap = val.attributes;
        for (let i = 0; i < namedMap.length; i++) {
          const attr = namedMap.item(i);
          if (attr) {
            attrs[attr.name] = attr.value;
          }
        }
      }
      return attrs;
    }
    snapshotCell(cell) {
      const val = this.model.getValue(cell);
      const attributes = this.extractCellAttributes(cell);
      let valueText = "";
      if (isDomElement(val)) {
        valueText = val.getAttribute("label") ?? "";
      } else if (val != null) {
        valueText = String(val);
      }
      const parent = this.model.getParent(cell);
      const childCount = this.model.getChildCount(cell);
      const childIds = [];
      for (let i = 0; i < childCount; i++) {
        const child = this.model.getChildAt(cell, i);
        if (child && child.id !== void 0) {
          childIds.push(String(child.id));
        }
      }
      const isEdge = Boolean(this.model.isEdge(cell));
      const isVertex = Boolean(this.model.isVertex(cell));
      const source = isEdge ? this.model.getTerminal(cell, true) : null;
      const target = isEdge ? this.model.getTerminal(cell, false) : null;
      const rawStyle = this.model.getStyle(cell) ?? "";
      const styleMap = toEvaluatedStyleMap(rawStyle);
      if (typeof this.graph.getCellStyle === "function") {
        try {
          const evaluated = this.graph.getCellStyle(cell);
          if (evaluated && typeof evaluated === "object") {
            for (const [k, v] of Object.entries(evaluated)) {
              if (v !== void 0 && v !== null && styleMap[k] === void 0) {
                styleMap[k] = String(v);
              }
            }
          }
        } catch {
        }
      }
      const geo = this.model.getGeometry(cell);
      const geometry = {
        x: geo?.x ?? 0,
        y: geo?.y ?? 0,
        width: geo?.width ?? 0,
        height: geo?.height ?? 0
      };
      return {
        id: String(cell.id),
        isVertex,
        isEdge,
        parentId: parent && parent.id !== void 0 ? String(parent.id) : null,
        childIds,
        sourceId: source && source.id !== void 0 ? String(source.id) : null,
        targetId: target && target.id !== void 0 ? String(target.id) : null,
        valueText,
        attributes,
        style: rawStyle,
        styleMap,
        geometry
      };
    }
  };

  // src/domain/auditor.ts
  function describeEntity(entity) {
    if (entity.kind === "fixture") {
      const fid = entity.fixtureId.trim() ? `FID ${entity.fixtureId.trim()}` : "Unnamed Fixture";
      const model = entity.model.trim();
      return model ? `${model} (${fid})` : fid;
    }
    if (entity.role.trim()) {
      return entity.role.trim();
    }
    const makeModel = [entity.make.trim(), entity.model.trim()].filter(Boolean).join(" ");
    return makeModel || `Equipment ${entity.cellId}`;
  }
  function describeCable(cable) {
    const idPart = cable.cableId.trim() ? `Cable "${cable.cableId.trim()}"` : `Cable (${cable.signalType})`;
    const endpoints = cable.fromEquipment || cable.toEquipment ? ` [${cable.fromEquipment || "?"} -> ${cable.toEquipment || "?"}]` : "";
    return `${idPart}${endpoints}`;
  }
  function auditDiagramEntities(equipment, cables, settings) {
    const findings = [];
    const fixtures = equipment.filter((e) => e.kind === "fixture");
    for (const fixture of fixtures) {
      const fp = Math.max(1, Math.trunc(fixture.dmxFootprint || 1));
      const endChannel = fixture.dmxChannel + fp - 1;
      if (fixture.dmxUniverse < 1 || fixture.dmxChannel < 1 || endChannel > 512) {
        const reason = fixture.dmxUniverse < 1 || fixture.dmxChannel < 1 ? `has invalid start address (${fixture.dmxUniverse}.${fixture.dmxChannel})` : `exceeds 512 channels (${formatDmxRange(
          fixture.dmxUniverse,
          fixture.dmxChannel,
          fp,
          settings.dmxFormat
        )})`;
        findings.push({
          id: `dmx-overflow:${fixture.cellId}`,
          severity: "error",
          category: "dmx-overflow",
          message: `${describeEntity(fixture)} ${reason}.`,
          cellIds: [fixture.cellId]
        });
      }
    }
    const byUniverse = /* @__PURE__ */ new Map();
    for (const fixture of fixtures) {
      if (fixture.dmxUniverse < 1 || fixture.dmxChannel < 1) continue;
      const fp = Math.max(1, Math.trunc(fixture.dmxFootprint || 1));
      const start = fixture.dmxChannel;
      const end = start + fp - 1;
      let list = byUniverse.get(fixture.dmxUniverse);
      if (!list) {
        list = [];
        byUniverse.set(fixture.dmxUniverse, list);
      }
      list.push({ fixture, start, end });
    }
    const sortedUniverses = Array.from(byUniverse.keys()).sort((a, b) => a - b);
    for (const universe of sortedUniverses) {
      const intervals = byUniverse.get(universe);
      intervals.sort((a, b) => a.start !== b.start ? a.start - b.start : a.end - b.end);
      let clusterIndex = 0;
      let i = 0;
      while (i < intervals.length) {
        const first = intervals[i];
        let maxEnd = first.end;
        const cluster = [first];
        let j = i + 1;
        while (j < intervals.length && intervals[j].start <= maxEnd) {
          const current = intervals[j];
          cluster.push(current);
          if (current.end > maxEnd) {
            maxEnd = current.end;
          }
          j += 1;
        }
        if (cluster.length > 1) {
          clusterIndex += 1;
          const names = cluster.map(
            (item) => `${describeEntity(item.fixture)} (${formatDmxRange(
              universe,
              item.start,
              item.end - item.start + 1,
              settings.dmxFormat
            )})`
          ).join(", ");
          findings.push({
            id: `dmx-overlap:u${universe}:${clusterIndex}`,
            severity: "error",
            category: "dmx-overlap",
            message: `Universe ${universe} DMX address collision: ${names}.`,
            cellIds: cluster.map((item) => item.fixture.cellId)
          });
        }
        i = j;
      }
    }
    const byFid = /* @__PURE__ */ new Map();
    for (const fixture of fixtures) {
      const rawFid = fixture.fixtureId.trim();
      if (!rawFid) continue;
      const normFid = rawFid.toLowerCase();
      let group = byFid.get(normFid);
      if (!group) {
        group = [];
        byFid.set(normFid, group);
      }
      group.push(fixture);
    }
    for (const [normFid, group] of byFid.entries()) {
      if (group.length > 1) {
        const displayFid = group[0].fixtureId.trim();
        findings.push({
          id: `duplicate-fid:${normFid}`,
          severity: "error",
          category: "duplicate-fid",
          message: `Duplicate Fixture ID "${displayFid}" assigned to ${group.length} fixtures.`,
          cellIds: group.map((f) => f.cellId)
        });
      }
    }
    const byNumericIp = /* @__PURE__ */ new Map();
    for (const entity of equipment) {
      const rawIp = entity.ip.trim();
      if (!rawIp) continue;
      const numericIp = parseIpv4(rawIp);
      if (numericIp === null) {
        findings.push({
          id: `invalid-ip:${entity.cellId}`,
          severity: "error",
          category: "invalid-ip",
          message: `${describeEntity(entity)} has an invalid IPv4 address "${rawIp}".`,
          cellIds: [entity.cellId]
        });
      } else {
        let group = byNumericIp.get(numericIp);
        if (!group) {
          group = [];
          byNumericIp.set(numericIp, group);
        }
        group.push(entity);
      }
    }
    const sortedIps = Array.from(byNumericIp.keys()).sort((a, b) => a - b);
    for (const numIp of sortedIps) {
      const group = byNumericIp.get(numIp);
      if (group.length > 1) {
        const displayIp = group[0].ip.trim();
        const labels = group.map(describeEntity).join(", ");
        findings.push({
          id: `duplicate-ip:${displayIp}`,
          severity: "error",
          category: "duplicate-ip",
          message: `Duplicate IP address ${displayIp} shared by: ${labels}.`,
          cellIds: group.map((e) => e.cellId)
        });
      }
    }
    for (const cable of cables) {
      if (cable.lengthValue === null || cable.lengthValue <= 0) {
        findings.push({
          id: `missing-cable-length:${cable.cellId}`,
          severity: "warning",
          category: "missing-cable-length",
          message: `${describeCable(cable)} is missing a cable length.`,
          cellIds: [cable.cellId]
        });
      }
    }
    return findings;
  }

  // src/domain/schema.ts
  var AV_ATTRS = {
    kind: "av-kind",
    origin: "av-origin",
    part: "av-part",
    portId: "av-port-id",
    portDir: "av-port-dir",
    caption: "av-caption",
    schedule: "av-schedule",
    tags: "tags",
    label: "label",
    placeholders: "placeholders",
    role: "eq-role",
    make: "eq-make",
    model: "eq-model",
    wattage: "eq-wattage",
    weight: "eq-weight",
    ip: "eq-ip",
    laneColor: "eq-lane-color",
    portsIn: "eq-ports-in",
    portsOut: "eq-ports-out",
    fixtureId: "fixture-id",
    dmxMode: "dmx-mode",
    dmxFootprint: "dmx-footprint",
    dmxUniverse: "dmx-universe",
    dmxChannel: "dmx-channel",
    cableId: "cable-id",
    signalType: "signal-type",
    cableLength: "cable-length",
    cableLengthValue: "cable-length-val",
    cableLengthUnit: "cable-length-unit",
    // Root diagram settings attributes
    rootUnit: "av-unit",
    rootVoltage: "av-voltage",
    rootDmxFormat: "av-dmx-format",
    rootAutoUpdate: "av-auto-update",
    rootGroupByLocation: "av-group-location",
    rootDmxSort: "av-dmx-sort",
    rootCableMode: "av-cable-mode",
    rootCustomSignals: "av-custom-signals"
  };
  var LEGACY_ATTRS = {
    lineType: "line-type",
    countId: "count-id",
    amperage: "eq-amperage",
    bomTable: "is-bom-table",
    powerTable: "is-power-table",
    ipTable: "is-ip-table",
    cableTable: "is-cable-table"
  };
  var STORAGE_KEYS = {
    catalog: "drawio-av.catalog.v1",
    panelState: "drawio-av.panel-state.v1"
  };

  // src/domain/catalog.ts
  var BUILT_IN_SIGNAL_TYPES = [
    {
      key: "SDI",
      label: "SDI",
      color: "#00FF00",
      startArrow: "none",
      endArrow: "classic",
      startFill: 0,
      endFill: 1,
      builtIn: true
    },
    {
      key: "HDMI",
      label: "HDMI",
      color: "#EF3025",
      startArrow: "oval",
      endArrow: "classic",
      startFill: 1,
      endFill: 1,
      builtIn: true
    },
    {
      key: "DISPLAYPORT",
      label: "DisplayPort",
      color: "#3333FF",
      startArrow: "none",
      endArrow: "classic",
      startFill: 0,
      endFill: 1,
      builtIn: true
    },
    {
      key: "FIBER",
      label: "Fiber",
      color: "#00FFFF",
      startArrow: "none",
      endArrow: "classic",
      startFill: 0,
      endFill: 1,
      builtIn: true
    },
    {
      key: "SMPTE FIBER",
      label: "SMPTE Fiber",
      color: "#0EA5E9",
      startArrow: "diamond",
      endArrow: "classic",
      startFill: 1,
      endFill: 1,
      dashed: true,
      builtIn: true
    },
    {
      key: "ETHERNET",
      label: "Ethernet",
      color: "#000000",
      startArrow: "diamond",
      endArrow: "diamond",
      startFill: 1,
      endFill: 1,
      builtIn: true
    },
    {
      key: "DMX",
      label: "DMX",
      color: "#FFFF00",
      startArrow: "none",
      endArrow: "classic",
      startFill: 0,
      endFill: 1,
      builtIn: true
    },
    {
      key: "XLR",
      label: "XLR",
      color: "#CC00CC",
      startArrow: "none",
      endArrow: "classic",
      startFill: 0,
      endFill: 1,
      builtIn: true
    },
    {
      key: "NL4",
      label: "NL4 Speaker",
      color: "#7C3AED",
      startArrow: "none",
      endArrow: "block",
      startFill: 0,
      endFill: 1,
      builtIn: true
    },
    {
      key: "USB",
      label: "USB",
      color: "#FF9104",
      startArrow: "oval",
      endArrow: "oval",
      startFill: 1,
      endFill: 1,
      builtIn: true
    },
    {
      key: "BNC/GENLOCK",
      label: "BNC / Genlock",
      color: "#16A34A",
      startArrow: "oval",
      endArrow: "classic",
      startFill: 0,
      endFill: 1,
      dashed: true,
      builtIn: true
    },
    {
      key: "TRUE1",
      label: "powerCON TRUE1",
      color: "#DC2626",
      startArrow: "block",
      endArrow: "block",
      startFill: 1,
      endFill: 1,
      dashed: true,
      builtIn: true
    },
    {
      key: "SOCAPEX",
      label: "Socapex 19-Pin",
      color: "#991B1B",
      startArrow: "diamond",
      endArrow: "block",
      startFill: 1,
      endFill: 1,
      dashed: true,
      builtIn: true
    }
  ];
  var BUILT_IN_PROFILES = [
    // --- LIGHTING ---
    {
      id: "builtin-light-eclipse-fs-leko",
      category: "lighting",
      kind: "fixture",
      make: "PROLIGHTS",
      model: "Eclipse FS Leko",
      defaultRole: "FOH Leko",
      wattage: 220,
      weight: 16,
      color: "#d5e8d4",
      strokeColor: "#82b366",
      portsIn: ["DMX In", "TRUE1 In"],
      portsOut: ["DMX Thru", "TRUE1 Thru"],
      dmxModes: [
        { name: "1ch Dimmer", footprint: 1 },
        { name: "6ch RGBW", footprint: 6 },
        { name: "13ch Studio", footprint: 13 }
      ],
      defaultDmxMode: "1ch Dimmer",
      fixtureShape: "trapezoid",
      builtIn: true
    },
    {
      id: "builtin-light-diablo-s-profile",
      category: "lighting",
      kind: "fixture",
      make: "Ayrton",
      model: "Diablo S Profile",
      defaultRole: "Key Profile",
      wattage: 550,
      weight: 48,
      color: "#dae8fc",
      strokeColor: "#6c8ebf",
      portsIn: ["DMX In", "TRUE1 In"],
      portsOut: ["DMX Thru"],
      dmxModes: [
        { name: "Standard (34ch)", footprint: 34 },
        { name: "Basic (22ch)", footprint: 22 },
        { name: "Extended (55ch)", footprint: 55 }
      ],
      defaultDmxMode: "Standard (34ch)",
      fixtureShape: "ellipse",
      builtIn: true
    },
    {
      id: "builtin-light-maverick-storm-2",
      category: "lighting",
      kind: "fixture",
      make: "Chauvet Professional",
      model: "Maverick Storm 2",
      defaultRole: "Spot / Profile",
      wattage: 800,
      weight: 71,
      color: "#f8cecc",
      strokeColor: "#b85450",
      portsIn: ["DMX In", "EtherCON In", "TRUE1 In"],
      portsOut: ["DMX Thru", "EtherCON Thru"],
      dmxModes: [
        { name: "Tour (82ch)", footprint: 82 },
        { name: "Advanced (50ch)", footprint: 50 },
        { name: "Basic (34ch)", footprint: 34 }
      ],
      defaultDmxMode: "Tour (82ch)",
      fixtureShape: "hexagon",
      builtIn: true
    },
    {
      id: "builtin-light-mac-aura-pxl",
      category: "lighting",
      kind: "fixture",
      make: "Martin",
      model: "MAC Aura PXL",
      defaultRole: "LED Wash",
      wattage: 520,
      weight: 34,
      color: "#fff2cc",
      strokeColor: "#d6b656",
      portsIn: ["DMX In", "EtherCON In", "TRUE1 In"],
      portsOut: ["DMX Thru", "EtherCON Thru", "TRUE1 Thru"],
      dmxModes: [
        { name: "Compact (17ch)", footprint: 17 },
        { name: "Basic (28ch)", footprint: 28 },
        { name: "Ludicrous (165ch)", footprint: 165 }
      ],
      defaultDmxMode: "Basic (28ch)",
      fixtureShape: "rhombus",
      builtIn: true
    },
    {
      id: "builtin-light-grandma3-light",
      category: "lighting",
      kind: "equipment",
      make: "MA Lighting",
      model: "grandMA3 light",
      defaultRole: "Lighting Console",
      wattage: 300,
      weight: 73,
      color: "#fef3c7",
      strokeColor: "#d97706",
      portsIn: ["LTC In", "DMX In"],
      portsOut: ["EtherCON 1", "EtherCON 2", "EtherCON 3", "DMX A", "DMX B", "DMX C", "DMX D", "DP Out 1", "DP Out 2"],
      builtIn: true
    },
    {
      id: "builtin-light-luminode-12",
      category: "lighting",
      kind: "equipment",
      make: "Luminex",
      model: "LumiNode 12",
      defaultRole: "sACN / Art-Net Node",
      wattage: 30,
      weight: 7,
      color: "#fef9c3",
      strokeColor: "#ca8a04",
      portsIn: ["EtherCON 1", "EtherCON 2"],
      portsOut: ["DMX 1", "DMX 2", "DMX 3", "DMX 4", "DMX 5", "DMX 6", "DMX 7", "DMX 8"],
      builtIn: true
    },
    // --- VIDEO ---
    {
      id: "builtin-video-barco-e2-gen2",
      category: "video",
      kind: "equipment",
      make: "Barco",
      model: "Event Master E2 Gen 2",
      defaultRole: "Presentation Switcher",
      wattage: 1100,
      weight: 68,
      color: "#dbeafe",
      strokeColor: "#2563eb",
      portsIn: ["SDI In 1", "SDI In 2", "SDI In 3", "SDI In 4", "HDMI In 1", "HDMI In 2", "DP In 1", "DP In 2", "Genlock In"],
      portsOut: ["PGM SDI 1", "PGM SDI 2", "HDMI Out 1", "HDMI Out 2", "Multiviewer 1", "Multiviewer 2"],
      builtIn: true
    },
    {
      id: "builtin-video-atem-constellation-8k",
      category: "video",
      kind: "equipment",
      make: "Blackmagic Design",
      model: "ATEM Constellation 8K",
      defaultRole: "Camera Switcher",
      wattage: 300,
      weight: 28,
      color: "#e0f2fe",
      strokeColor: "#0284c7",
      portsIn: ["SDI In 1", "SDI In 2", "SDI In 3", "SDI In 4", "SDI In 5", "SDI In 6", "SDI In 7", "SDI In 8", "Ref In"],
      portsOut: ["PGM Out 1", "PGM Out 2", "AUX 1", "AUX 2", "MV Out 1", "MV Out 2"],
      builtIn: true
    },
    {
      id: "builtin-video-brompton-sx40",
      category: "video",
      kind: "equipment",
      make: "Brompton Technology",
      model: "Tessera SX40",
      defaultRole: "LED Wall Processor",
      wattage: 90,
      weight: 17,
      color: "#dcfce7",
      strokeColor: "#16a34a",
      portsIn: ["12G-SDI In", "HDMI 2.0 In", "DP 1.2 In", "Genlock In"],
      portsOut: ["Fiber Out 1", "Fiber Out 2", "XD Port 1", "XD Port 2", "XD Port 3", "XD Port 4"],
      builtIn: true
    },
    {
      id: "builtin-video-panasonic-rq35k",
      category: "video",
      kind: "equipment",
      make: "Panasonic",
      model: "PT-RQ35K",
      defaultRole: "Main Screen Projector",
      wattage: 2400,
      weight: 154,
      color: "#e0e7ff",
      strokeColor: "#4f46e5",
      portsIn: ["12G-SDI 1", "12G-SDI 2", "HDMI 1", "HDMI 2", "Fiber Link"],
      portsOut: ["12G-SDI Loop"],
      builtIn: true
    },
    // --- AUDIO ---
    {
      id: "builtin-audio-yamaha-dm7",
      category: "audio",
      kind: "equipment",
      make: "Yamaha",
      model: "DM7",
      defaultRole: "FOH Mixing Console",
      wattage: 240,
      weight: 52,
      color: "#fae8ff",
      strokeColor: "#a21caf",
      portsIn: ["Dante Pri", "Dante Sec", "Mic/Line 1", "Mic/Line 2", "Mic/Line 3", "Mic/Line 4", "Word Clock In"],
      portsOut: ["Omni Out 1", "Omni Out 2", "Omni Out 3", "Omni Out 4", "AES Out"],
      builtIn: true
    },
    {
      id: "builtin-audio-shure-ad4q",
      category: "audio",
      kind: "equipment",
      make: "Shure",
      model: "Axient Digital AD4Q",
      defaultRole: "Wireless Quad Receiver",
      wattage: 45,
      weight: 11,
      color: "#f3e8ff",
      strokeColor: "#7e22ce",
      portsIn: ["RF Ant A", "RF Ant B", "Dante Pri", "Dante Sec"],
      portsOut: ["XLR Out 1", "XLR Out 2", "XLR Out 3", "XLR Out 4"],
      builtIn: true
    },
    {
      id: "builtin-audio-lacoustics-la12x",
      category: "audio",
      kind: "equipment",
      make: "L-Acoustics",
      model: "LA12X",
      defaultRole: "PA Amplified Controller",
      wattage: 3300,
      weight: 32,
      color: "#fce7f3",
      strokeColor: "#be185d",
      portsIn: ["AVB Pri", "AVB Sec", "AES In", "Analog In 1", "Analog In 2"],
      portsOut: ["NL4 Out 1", "NL4 Out 2", "NL4 Out 3", "NL4 Out 4"],
      builtIn: true
    },
    // --- NETWORK ---
    {
      id: "builtin-net-luminex-gigacore-16rfo",
      category: "network",
      kind: "equipment",
      make: "Luminex",
      model: "GigaCore 16RFO",
      defaultRole: "Core AV Switch",
      wattage: 65,
      weight: 10,
      color: "#f1f5f9",
      strokeColor: "#334155",
      portsIn: ["Fiber ISL 1", "Fiber ISL 2"],
      portsOut: ["EtherCON 1", "EtherCON 2", "EtherCON 3", "EtherCON 4", "EtherCON 5", "EtherCON 6", "EtherCON 7", "EtherCON 8"],
      builtIn: true
    },
    {
      id: "builtin-net-netgear-m4250",
      category: "network",
      kind: "equipment",
      make: "Netgear",
      model: "M4250-10G2XF-PoE+",
      defaultRole: "Rack Network Switch",
      wattage: 290,
      weight: 9,
      color: "#e2e8f0",
      strokeColor: "#475569",
      portsIn: ["SFP+ Uplink 1", "SFP+ Uplink 2"],
      portsOut: ["PoE+ 1", "PoE+ 2", "PoE+ 3", "PoE+ 4", "PoE+ 5", "PoE+ 6", "PoE+ 7", "PoE+ 8"],
      builtIn: true
    }
  ];
  var VALID_CATEGORIES = /* @__PURE__ */ new Set(["video", "audio", "lighting", "network", "other"]);
  var VALID_SHAPES = /* @__PURE__ */ new Set([
    "ellipse",
    "trapezoid",
    "hexagon",
    "rhombus",
    "triangle",
    "rectangle"
  ]);
  var VALID_ARROWS = /* @__PURE__ */ new Set(["none", "classic", "oval", "diamond", "block"]);
  function cloneProfile(profile) {
    const cloned = {
      id: profile.id,
      category: profile.category,
      kind: profile.kind,
      make: profile.make,
      model: profile.model,
      defaultRole: profile.defaultRole,
      wattage: profile.wattage,
      weight: profile.weight,
      color: profile.color,
      portsIn: [...profile.portsIn],
      portsOut: [...profile.portsOut]
    };
    if (profile.strokeColor !== void 0) cloned.strokeColor = profile.strokeColor;
    if (profile.dmxModes !== void 0) {
      cloned.dmxModes = profile.dmxModes.map((m) => ({ name: m.name, footprint: m.footprint }));
    }
    if (profile.defaultDmxMode !== void 0) cloned.defaultDmxMode = profile.defaultDmxMode;
    if (profile.fixtureShape !== void 0) cloned.fixtureShape = profile.fixtureShape;
    if (profile.builtIn !== void 0) cloned.builtIn = profile.builtIn;
    return cloned;
  }
  function normalizeHexColor(color, fallback = "#f5f5f5") {
    if (typeof color !== "string") return fallback;
    const trimmed = color.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
    if (/^[0-9a-fA-F]{6}$/.test(trimmed)) return `#${trimmed}`;
    if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
      const r = trimmed[1];
      const g = trimmed[2];
      const b = trimmed[3];
      return `#${r}${r}${g}${g}${b}${b}`;
    }
    return fallback;
  }
  function sanitizeSignalTypeStyle(raw) {
    if (typeof raw !== "object" || raw === null) return null;
    const rec = raw;
    const key = typeof rec["key"] === "string" ? rec["key"].trim().toUpperCase() : "";
    if (!key) return null;
    const label = typeof rec["label"] === "string" && rec["label"].trim() ? rec["label"].trim() : key;
    const color = normalizeHexColor(rec["color"], "#64748B").toUpperCase();
    const startArrow = VALID_ARROWS.has(rec["startArrow"]) ? rec["startArrow"] : "none";
    const endArrow = VALID_ARROWS.has(rec["endArrow"]) ? rec["endArrow"] : "classic";
    const startFill = rec["startFill"] === 1 ? 1 : 0;
    const endFill = rec["endFill"] === 0 ? 0 : 1;
    const style = {
      key,
      label,
      color,
      startArrow,
      endArrow,
      startFill,
      endFill
    };
    if (typeof rec["dashed"] === "boolean") style.dashed = rec["dashed"];
    if (typeof rec["builtIn"] === "boolean") style.builtIn = rec["builtIn"];
    return style;
  }
  function validateAndNormalizeProfile(raw, fallbackId) {
    if (typeof raw !== "object" || raw === null) {
      throw new Error("Invalid Device Profile entry: expected an object.");
    }
    const rec = raw;
    const model = typeof rec["model"] === "string" ? rec["model"].trim() : "";
    if (!model) {
      throw new Error('Invalid Device Profile: "model" is required.');
    }
    const kind = rec["kind"] === "fixture" ? "fixture" : rec["kind"] === "equipment" ? "equipment" : null;
    if (!kind) {
      throw new Error(`Invalid Device Profile "${model}": "kind" must be "equipment" or "fixture".`);
    }
    const category = VALID_CATEGORIES.has(rec["category"]) ? rec["category"] : kind === "fixture" ? "lighting" : "other";
    const id = typeof rec["id"] === "string" && rec["id"].trim() ? rec["id"].trim() : fallbackId;
    const make = typeof rec["make"] === "string" ? rec["make"].trim() : "";
    const defaultRole = typeof rec["defaultRole"] === "string" ? rec["defaultRole"].trim() : model;
    const rawWatts = Number(rec["wattage"] ?? 0);
    const wattage = Number.isFinite(rawWatts) && rawWatts >= 0 ? Math.round(rawWatts * 100) / 100 : 0;
    const rawWeight = Number(rec["weight"] ?? 0);
    const weight = Number.isFinite(rawWeight) && rawWeight >= 0 ? Math.round(rawWeight * 100) / 100 : 0;
    const color = normalizeHexColor(rec["color"], "#f5f5f5");
    const strokeColor = typeof rec["strokeColor"] === "string" && rec["strokeColor"].trim() ? normalizeHexColor(rec["strokeColor"], "#334155") : void 0;
    const portsIn = Array.isArray(rec["portsIn"]) ? rec["portsIn"].filter((p) => typeof p === "string").map((p) => p.trim()).filter(Boolean) : [];
    const portsOut = Array.isArray(rec["portsOut"]) ? rec["portsOut"].filter((p) => typeof p === "string").map((p) => p.trim()).filter(Boolean) : [];
    const profile = {
      id,
      category,
      kind,
      make,
      model,
      defaultRole,
      wattage,
      weight,
      color,
      portsIn,
      portsOut
    };
    if (strokeColor !== void 0) {
      profile.strokeColor = strokeColor;
    }
    if (kind === "fixture") {
      const rawModes = Array.isArray(rec["dmxModes"]) ? rec["dmxModes"] : [];
      const dmxModes = [];
      for (const m of rawModes) {
        if (typeof m === "object" && m !== null) {
          const mRec = m;
          const mName = typeof mRec["name"] === "string" ? mRec["name"].trim() : "";
          const fp = Math.trunc(Number(mRec["footprint"] ?? 1));
          if (mName && Number.isFinite(fp) && fp >= 1) {
            dmxModes.push({ name: mName, footprint: Math.min(512, fp) });
          }
        }
      }
      if (dmxModes.length === 0) {
        dmxModes.push({ name: "Standard", footprint: 1 });
      }
      profile.dmxModes = dmxModes;
      const requestedDefaultMode = typeof rec["defaultDmxMode"] === "string" ? rec["defaultDmxMode"].trim() : "";
      const hasRequested = dmxModes.some((m) => m.name === requestedDefaultMode);
      profile.defaultDmxMode = hasRequested ? requestedDefaultMode : dmxModes[0].name;
      profile.fixtureShape = VALID_SHAPES.has(rec["fixtureShape"]) ? rec["fixtureShape"] : "ellipse";
    }
    if (typeof rec["builtIn"] === "boolean") {
      profile.builtIn = rec["builtIn"];
    }
    return profile;
  }
  var DeviceCatalogService = class {
    constructor(storage) {
      __publicField(this, "storage");
      __publicField(this, "profiles", []);
      __publicField(this, "idCounter", 1);
      this.storage = storage;
      this.loadFromStorage();
    }
    getCatalog() {
      return this.profiles.map(cloneProfile);
    }
    getProfileById(profileId) {
      const found = this.profiles.find((p) => p.id === profileId);
      return found ? cloneProfile(found) : null;
    }
    findProfileByModel(model, make) {
      const targetModel = model.trim().toLowerCase();
      if (!targetModel) return null;
      const targetMake = make?.trim().toLowerCase();
      if (targetMake) {
        const exact = this.profiles.find(
          (p) => p.model.trim().toLowerCase() === targetModel && p.make.trim().toLowerCase() === targetMake
        );
        if (exact) return cloneProfile(exact);
      }
      const byModel = this.profiles.find((p) => p.model.trim().toLowerCase() === targetModel);
      return byModel ? cloneProfile(byModel) : null;
    }
    saveProfile(input) {
      const assignedId = input.id && input.id.trim() ? input.id.trim() : this.generateProfileId(input.make, input.model);
      const normalized = validateAndNormalizeProfile(
        { ...input, id: assignedId },
        assignedId
      );
      const existingIdx = this.profiles.findIndex((p) => p.id === normalized.id);
      if (existingIdx >= 0) {
        const prev = this.profiles[existingIdx];
        if (prev.builtIn && input.builtIn === void 0) {
          normalized.builtIn = true;
        }
        this.profiles[existingIdx] = normalized;
      } else {
        this.profiles.push(normalized);
      }
      this.persist();
      return cloneProfile(normalized);
    }
    deleteProfile(profileId) {
      const next = this.profiles.filter((p) => p.id !== profileId);
      if (next.length !== this.profiles.length) {
        this.profiles = next;
        this.persist();
      }
    }
    resetBuiltInProfiles() {
      const builtInIds = new Set(BUILT_IN_PROFILES.map((p) => p.id));
      const customProfiles = this.profiles.filter((p) => !p.builtIn && !builtInIds.has(p.id));
      this.profiles = [
        ...BUILT_IN_PROFILES.map(cloneProfile),
        ...customProfiles
      ];
      this.persist();
    }
    exportCatalogJson() {
      return JSON.stringify(
        {
          version: 1,
          profiles: this.profiles
        },
        null,
        2
      );
    }
    importCatalogJson(jsonText, mode = "merge") {
      let parsed;
      try {
        parsed = JSON.parse(jsonText);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Malformed JSON";
        throw new Error(`Catalog JSON parse error: ${msg}`);
      }
      let rawList = null;
      if (Array.isArray(parsed)) {
        rawList = parsed;
      } else if (typeof parsed === "object" && parsed !== null && Array.isArray(parsed["profiles"])) {
        rawList = parsed["profiles"];
      }
      if (!rawList) {
        throw new Error('Catalog JSON must be an array of profiles or an object with a "profiles" array.');
      }
      const validated = rawList.map(
        (entry, idx) => validateAndNormalizeProfile(entry, this.generateProfileId("import", String(idx + 1)))
      );
      if (mode === "replace") {
        const deduped = /* @__PURE__ */ new Map();
        for (const p of validated) {
          deduped.set(p.id, p);
        }
        this.profiles = Array.from(deduped.values());
      } else {
        for (const incoming of validated) {
          const idxById = this.profiles.findIndex((p) => p.id === incoming.id);
          if (idxById >= 0) {
            this.profiles[idxById] = incoming;
          } else {
            const idxByMakeModel = this.profiles.findIndex(
              (p) => p.make.toLowerCase() === incoming.make.toLowerCase() && p.model.toLowerCase() === incoming.model.toLowerCase()
            );
            if (idxByMakeModel >= 0) {
              const existingId = this.profiles[idxByMakeModel].id;
              this.profiles[idxByMakeModel] = { ...incoming, id: existingId };
            } else {
              this.profiles.push(incoming);
            }
          }
        }
      }
      this.persist();
      return { imported: validated.length };
    }
    getMergedSignalTypes(customSignalTypes) {
      const byKey = /* @__PURE__ */ new Map();
      for (const preset of BUILT_IN_SIGNAL_TYPES) {
        byKey.set(preset.key, { ...preset });
      }
      for (const custom of Object.values(customSignalTypes)) {
        const clean = sanitizeSignalTypeStyle(custom);
        if (!clean) continue;
        const existing = byKey.get(clean.key);
        byKey.set(clean.key, {
          ...clean,
          builtIn: existing?.builtIn ?? false
        });
      }
      return Array.from(byKey.values());
    }
    loadFromStorage() {
      const raw = this.storage.getItem(STORAGE_KEYS.catalog);
      if (!raw) {
        this.profiles = BUILT_IN_PROFILES.map(cloneProfile);
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed) ? parsed : typeof parsed === "object" && parsed !== null && Array.isArray(parsed["profiles"]) ? parsed["profiles"] : null;
        if (!list) {
          this.profiles = BUILT_IN_PROFILES.map(cloneProfile);
          return;
        }
        const loaded = [];
        for (let i = 0; i < list.length; i++) {
          try {
            loaded.push(validateAndNormalizeProfile(list[i], `stored-${i + 1}`));
          } catch {
          }
        }
        this.profiles = loaded;
      } catch {
        this.profiles = BUILT_IN_PROFILES.map(cloneProfile);
      }
    }
    persist() {
      const payload = JSON.stringify({
        version: 1,
        profiles: this.profiles
      });
      this.storage.setItem(STORAGE_KEYS.catalog, payload);
    }
    generateProfileId(make, model) {
      const slug = `${make}-${model}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
      let candidate = `profile-${slug || "custom"}-${this.idCounter}`;
      while (this.profiles.some((p) => p.id === candidate)) {
        this.idCounter += 1;
        candidate = `profile-${slug || "custom"}-${this.idCounter}`;
      }
      this.idCounter += 1;
      return candidate;
    }
  };

  // src/domain/legacy-migrator.ts
  var VALID_SCHEDULE_KINDS = /* @__PURE__ */ new Set([
    "bom",
    "power",
    "ip",
    "cable-pull",
    "cable-run",
    "dmx-patch"
  ]);
  function hasTagToken(rawTags, targetTag) {
    if (!rawTags) return false;
    const tokens = rawTags.toLowerCase().split(/[\s,;]+/).map((t) => t.trim()).filter(Boolean);
    return tokens.includes(targetTag.toLowerCase());
  }
  function detectScheduleKind(cell, cableScheduleMode = "pull") {
    if (!cell.isVertex) return null;
    const explicit = cell.attributes[AV_ATTRS.schedule];
    if (explicit && VALID_SCHEDULE_KINDS.has(explicit)) {
      return explicit;
    }
    if (cell.attributes[LEGACY_ATTRS.bomTable] === "true") return "bom";
    if (cell.attributes[LEGACY_ATTRS.powerTable] === "true") return "power";
    if (cell.attributes[LEGACY_ATTRS.ipTable] === "true") return "ip";
    if (cell.attributes[LEGACY_ATTRS.cableTable] === "true") {
      return cableScheduleMode === "run" ? "cable-run" : "cable-pull";
    }
    return null;
  }
  function isLegacyScheduleVertex(cell) {
    if (!cell.isVertex) return false;
    if (cell.attributes[AV_ATTRS.schedule]) return false;
    return cell.attributes[LEGACY_ATTRS.bomTable] === "true" || cell.attributes[LEGACY_ATTRS.powerTable] === "true" || cell.attributes[LEGACY_ATTRS.ipTable] === "true" || cell.attributes[LEGACY_ATTRS.cableTable] === "true";
  }
  function detectEquipmentOrFixtureKind(cell) {
    if (!cell.isVertex) return null;
    if (cell.attributes[AV_ATTRS.part]) return null;
    if (detectScheduleKind(cell) !== null) return null;
    const explicitKind = cell.attributes[AV_ATTRS.kind];
    if (explicitKind === "fixture") return "fixture";
    if (explicitKind === "equipment") return "equipment";
    const tags = cell.attributes[AV_ATTRS.tags];
    if (hasTagToken(tags, "lighting")) {
      return "fixture";
    }
    if (hasTagToken(tags, "equipment")) {
      return "equipment";
    }
    if (cell.attributes[AV_ATTRS.fixtureId] !== void 0 || cell.attributes[AV_ATTRS.dmxUniverse] !== void 0 || cell.attributes[AV_ATTRS.dmxChannel] !== void 0) {
      return "fixture";
    }
    return null;
  }
  function resolveShapeOrigin(cell, kind) {
    const explicit = cell.attributes[AV_ATTRS.origin];
    if (explicit === "block" || explicit === "symbol" || explicit === "custom") {
      return explicit;
    }
    if (kind === "fixture") {
      const rawLabel = cell.attributes[AV_ATTRS.label] ?? cell.valueText;
      if (cell.attributes[AV_ATTRS.placeholders] === "1" && rawLabel.includes("%fixture-id%")) {
        return "symbol";
      }
      return "custom";
    }
    if (cell.styleMap["shape"] === "swimlane" && cell.styleMap["childLayout"] === "stackLayout") {
      return "block";
    }
    return "custom";
  }
  function resolveEquipmentRole(cell, kind, make) {
    const explicitRole = cell.attributes[AV_ATTRS.role];
    if (explicitRole !== void 0) {
      return explicitRole;
    }
    const rawLabel = cell.attributes[AV_ATTRS.label] ?? cell.valueText ?? "";
    if (!rawLabel) return "";
    if (kind === "fixture" && (cell.attributes[AV_ATTRS.placeholders] === "1" || rawLabel.includes("%fixture-id%"))) {
      return "";
    }
    const parts = rawLabel.split(/<br\s*\/?>|\r?\n/i);
    if (parts.length >= 2) {
      const firstLine = stripHtmlToText(parts[0]);
      const restText = stripHtmlToText(parts.slice(1).join(" "));
      if (make.trim() && firstLine.toLowerCase() === make.trim().toLowerCase()) {
        return restText;
      }
      if (!make.trim() && firstLine && restText) {
        return restText;
      }
    }
    return stripHtmlToText(rawLabel);
  }
  function resolveFixtureDmxMetadata(cell, make, model, catalog) {
    const fixtureId = (cell.attributes[AV_ATTRS.fixtureId] ?? "").trim();
    let dmxMode = (cell.attributes[AV_ATTRS.dmxMode] ?? "").trim();
    const rawFpStr = cell.attributes[AV_ATTRS.dmxFootprint];
    const parsedFp = rawFpStr !== void 0 && rawFpStr !== "" ? Number(rawFpStr) : Number.NaN;
    let dmxFootprint = 1;
    if (Number.isFinite(parsedFp) && parsedFp >= 1) {
      dmxFootprint = Math.trunc(parsedFp);
    } else {
      const matchedProfile = catalog.findProfileByModel(model, make);
      if (matchedProfile?.dmxModes && matchedProfile.dmxModes.length > 0) {
        const targetModeName = dmxMode || matchedProfile.defaultDmxMode || "";
        const matchedMode = matchedProfile.dmxModes.find(
          (m) => m.name.toLowerCase() === targetModeName.toLowerCase()
        ) ?? matchedProfile.dmxModes[0];
        dmxFootprint = Math.max(1, Math.trunc(matchedMode.footprint));
        if (!dmxMode) {
          dmxMode = matchedMode.name;
        }
      }
    }
    const rawUniv = cell.attributes[AV_ATTRS.dmxUniverse];
    const parsedUniv = rawUniv !== void 0 && rawUniv.trim() !== "" ? Number(rawUniv) : 0;
    const dmxUniverse = Number.isFinite(parsedUniv) ? Math.trunc(parsedUniv) : 0;
    const rawChan = cell.attributes[AV_ATTRS.dmxChannel];
    const parsedChan = rawChan !== void 0 && rawChan.trim() !== "" ? Number(rawChan) : 0;
    const dmxChannel = Number.isFinite(parsedChan) ? Math.trunc(parsedChan) : 0;
    return {
      fixtureId,
      dmxMode,
      dmxFootprint,
      dmxUniverse,
      dmxChannel
    };
  }
  function parseStoredPortSpecs(rawAttr, direction) {
    if (!rawAttr || !rawAttr.trim()) return [];
    try {
      const parsed = JSON.parse(rawAttr);
      if (Array.isArray(parsed)) {
        const out = [];
        for (let i = 0; i < parsed.length; i++) {
          const entry = parsed[i];
          if (typeof entry === "string" && entry.trim()) {
            out.push({
              id: `${direction}-${i + 1}`,
              name: entry.trim(),
              direction
            });
          } else if (typeof entry === "object" && entry !== null) {
            const rec = entry;
            const name = typeof rec["name"] === "string" ? rec["name"].trim() : "";
            const id = typeof rec["id"] === "string" && rec["id"].trim() ? rec["id"].trim() : `${direction}-${i + 1}`;
            if (name) {
              out.push({ id, name, direction });
            }
          }
        }
        return out;
      }
    } catch {
      return rawAttr.split(",").map((s) => s.trim()).filter(Boolean).map((name, idx) => ({
        id: `${direction}-${idx + 1}`,
        name,
        direction
      }));
    }
    return [];
  }
  function normalizeColorHexForMatch(color) {
    if (!color) return "";
    const cleaned = color.trim().replace(/^#/, "").toUpperCase();
    if (cleaned.length === 3 && /^[0-9A-F]{3}$/.test(cleaned)) {
      return `#${cleaned[0]}${cleaned[0]}${cleaned[1]}${cleaned[1]}${cleaned[2]}${cleaned[2]}`;
    }
    if (cleaned.length === 6 && /^[0-9A-F]{6}$/.test(cleaned)) {
      return `#${cleaned}`;
    }
    return "";
  }
  function resolveCableSignalType(cell, signalTypes) {
    const modern = cell.attributes[AV_ATTRS.signalType]?.trim();
    if (modern) {
      const matched = signalTypes.find((s) => s.key.toLowerCase() === modern.toLowerCase());
      return matched ? matched.key : modern.toUpperCase();
    }
    const legacy = cell.attributes[LEGACY_ATTRS.lineType]?.trim();
    if (legacy) {
      const matched = signalTypes.find((s) => s.key.toLowerCase() === legacy.toLowerCase());
      return matched ? matched.key : legacy.toUpperCase();
    }
    const strokeHex = normalizeColorHexForMatch(cell.styleMap["strokeColor"]);
    if (strokeHex) {
      const byColor = signalTypes.find(
        (s) => normalizeColorHexForMatch(s.color) === strokeHex
      );
      if (byColor) {
        return byColor.key;
      }
    }
    return "OTHER";
  }
  function resolveCableLength(cell, diagramUnit) {
    const storedValStr = cell.attributes[AV_ATTRS.cableLengthValue]?.trim();
    const storedUnitStr = cell.attributes[AV_ATTRS.cableLengthUnit]?.trim();
    if (storedValStr && (storedUnitStr === "ft" || storedUnitStr === "m")) {
      const num = Number(storedValStr);
      if (Number.isFinite(num) && num > 0) {
        const converted = convertLength(num, storedUnitStr, diagramUnit);
        return {
          lengthValue: converted,
          formattedLength: formatLength(converted, diagramUnit)
        };
      }
    }
    const rawLengthAttr = cell.attributes[AV_ATTRS.cableLength]?.trim() ?? "";
    if (rawLengthAttr) {
      const parsed = parseLengthInput(rawLengthAttr, diagramUnit);
      if (parsed) {
        const converted = convertLength(parsed.value, parsed.unit, diagramUnit);
        return {
          lengthValue: converted,
          formattedLength: formatLength(converted, diagramUnit)
        };
      }
    }
    return {
      lengthValue: null,
      formattedLength: ""
    };
  }

  // src/domain/shape-sync.ts
  var SHAPE_CONSTANTS = {
    blockWidth: 160,
    rowHeight: 24,
    headerHeight: 42,
    groupHeaderHeight: 24,
    defaultLaneColor: "#f5f5f5",
    bodyBgColor: "#ffffff",
    inputBgColor: "#d5e8d4",
    outputBgColor: "#ffe6cc",
    fixtureSize: 54,
    parentBaseStyle: "swimlane;fontStyle=1;childLayout=stackLayout;horizontal=1;startSize=42;horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=1;marginBottom=0;html=1;fontSize=12;rounded=1;absoluteArcSize=1;arcSize=12;swimlaneLine=1;strokeColor=#334155;fontColor=#0f172a;strokeWidth=2;",
    infoRowStyle: "text;strokeColor=#cbd5e1;fillColor=#ffffff;align=left;verticalAlign=middle;spacingLeft=6;spacingRight=6;overflow=hidden;rotatable=0;connectable=0;whiteSpace=wrap;html=1;fontSize=11;fontColor=#334155;",
    inputContainerStyle: "swimlane;fontStyle=1;fontSize=11;childLayout=stackLayout;horizontal=1;startSize=24;horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=1;marginBottom=0;html=1;rounded=0;strokeColor=#82b366;fillColor=#d5e8d4;swimlaneFillColor=#ffffff;fontColor=#14532d;connectable=0;",
    outputContainerStyle: "swimlane;fontStyle=1;fontSize=11;childLayout=stackLayout;horizontal=1;startSize=24;horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=1;marginBottom=0;html=1;rounded=0;strokeColor=#d79b00;fillColor=#ffe6cc;swimlaneFillColor=#ffffff;fontColor=#7c2d12;connectable=0;",
    portInStyle: "text;strokeColor=#e2e8f0;fillColor=#ffffff;align=left;verticalAlign=middle;spacingLeft=8;spacingRight=6;overflow=hidden;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;whiteSpace=wrap;html=1;fontSize=11;fontColor=#0f172a;",
    portOutStyle: "text;strokeColor=#e2e8f0;fillColor=#ffffff;align=right;verticalAlign=middle;spacingLeft=6;spacingRight=8;overflow=hidden;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;whiteSpace=wrap;html=1;fontSize=11;fontColor=#0f172a;"
  };
  var PRE_CAPTION_LABEL_ATTR = "av-orig-label";
  function sanitizeStyleColor(color, fallback) {
    if (!color) return fallback;
    const trimmed = color.trim();
    if (/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(trimmed)) {
      return trimmed;
    }
    if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
      return `#${trimmed}`;
    }
    if (trimmed.toLowerCase() === "none") {
      return "none";
    }
    const beforeDelimiter = trimmed.split(/[;\r\n]/)[0]?.trim() ?? "";
    if (/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(beforeDelimiter)) {
      return beforeDelimiter;
    }
    return fallback;
  }
  var AV_ACRONYMS = {
    sdi: "SDI",
    hdmi: "HDMI",
    dp: "DP",
    dmx: "DMX",
    xlr: "XLR",
    nl4: "NL4",
    usb: "USB",
    bnc: "BNC",
    aes: "AES",
    rf: "RF",
    ip: "IP",
    lan: "LAN",
    poe: "PoE",
    sfp: "SFP",
    ltc: "LTC",
    pgm: "PGM",
    aux: "AUX",
    mv: "MV"
  };
  function formatPortBaseName(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return "";
    if (trimmed !== trimmed.toLowerCase()) {
      return trimmed;
    }
    return trimmed.split(/\s+/).map((word) => {
      const acr = AV_ACRONYMS[word.toLowerCase()];
      if (acr) return acr;
      return word.charAt(0).toUpperCase() + word.slice(1);
    }).join(" ");
  }
  function parsePortShorthandText(portText, direction) {
    if (!portText || !portText.trim()) return [];
    const tokens = portText.split(/[,\r\n]+/).map((s) => s.trim()).filter(Boolean);
    const specs = [];
    const countRegex = /^(\d+)\s*[xX]\s*(.+)$/;
    let seq = 1;
    for (const token of tokens) {
      const match = countRegex.exec(token);
      if (match) {
        const rawCount = Number(match[1]);
        const count = Math.min(128, Math.max(1, Math.trunc(rawCount)));
        const base = formatPortBaseName(match[2]);
        for (let i = 1; i <= count; i++) {
          specs.push({
            id: `${direction}-${seq}`,
            name: `${base} ${i}`,
            direction
          });
          seq += 1;
        }
      } else {
        specs.push({
          id: `${direction}-${seq}`,
          name: formatPortBaseName(token),
          direction
        });
        seq += 1;
      }
    }
    return specs;
  }
  function buildBlockHeaderHtml(role, make, model) {
    const cleanRole = role.trim();
    const makeModel = [make.trim(), model.trim()].filter(Boolean).join(" ");
    if (cleanRole && makeModel) {
      return `<b>${escapeHtml(cleanRole)}</b><br><span style="font-weight:normal;font-size:10px;color:#475569;">${escapeHtml(makeModel)}</span>`;
    }
    if (cleanRole) {
      return `<b>${escapeHtml(cleanRole)}</b>`;
    }
    if (makeModel) {
      return `<b>${escapeHtml(makeModel)}</b>`;
    }
    return "<b>Equipment</b>";
  }
  function buildBlockInfoHtml(model, wattage, weight, unit) {
    const weightUnit = unit === "m" ? "kg" : "lb";
    const modelText = escapeHtml(model.trim() || "—");
    const wattsText = `${Math.max(0, Math.round(wattage * 100) / 100)}W`;
    const weightText = `${Math.max(0, Math.round(weight * 100) / 100)}${weightUnit}`;
    return `${modelText} &bull; ${escapeHtml(wattsText)} &bull; ${escapeHtml(weightText)}`;
  }
  function buildBlockIpHtml(ip) {
    const trimmed = ip.trim();
    return `IP: <span style="font-family:monospace;">${trimmed ? escapeHtml(trimmed) : "—"}</span>`;
  }
  function getFixtureShapeStyle(shapeKind, fillColor, strokeColor = "#334155") {
    let prefix = "ellipse;";
    switch (shapeKind) {
      case "trapezoid":
        prefix = "shape=trapezoid;perimeter=trapezoidPerimeter;direction=south;";
        break;
      case "hexagon":
        prefix = "shape=hexagon;perimeter=hexagonPerimeter2;";
        break;
      case "rhombus":
        prefix = "rhombus;";
        break;
      case "triangle":
        prefix = "triangle;direction=south;";
        break;
      case "rectangle":
        prefix = "rounded=1;arcSize=12;";
        break;
      case "ellipse":
      default:
        prefix = "ellipse;";
        break;
    }
    const safeFill = sanitizeStyleColor(fillColor, "#dae8fc");
    const safeStroke = sanitizeStyleColor(strokeColor, "#334155");
    return `${prefix}whiteSpace=wrap;html=1;fillColor=${safeFill};strokeColor=${safeStroke};strokeWidth=2;placeholders=1;verticalLabelPosition=bottom;verticalAlign=top;align=center;fontFamily=Helvetica;fontSize=11;spacingTop=4;`;
  }
  function buildSymbolFixtureLabelHtml(model, role, dmxUniverse, dmxChannel, dmxMode, dmxFootprint, dmxFormat) {
    const title = escapeHtml(model.trim() || role.trim() || "Fixture");
    const formattedAddr = escapeHtml(formatDmxAddress(dmxUniverse, dmxChannel, dmxFormat));
    const fp = Math.max(1, Math.trunc(dmxFootprint || 1));
    const modeDisplay = dmxMode.trim() ? `${escapeHtml(dmxMode.trim())} (${fp}ch)` : `${fp}ch`;
    return `<b>${title}</b><br><span style="font-size:10px;">FID: %fixture-id%<br>DMX: ${formattedAddr}<br>${modeDisplay}</span>`;
  }
  function buildCustomCaptionHtml(entity, dmxFormat) {
    if (entity.kind === "fixture") {
      const addr = escapeHtml(
        formatDmxAddress(entity.dmxUniverse, entity.dmxChannel, dmxFormat)
      );
      const fp = Math.max(1, Math.trunc(entity.dmxFootprint || 1));
      return `<b>%eq-model%</b><br><span style="font-size:10px;">FID: %fixture-id% &bull; ${addr} (${fp}ch)</span>`;
    }
    const lines = ["<b>%eq-role%</b>"];
    if (entity.make.trim() || entity.model.trim()) {
      lines.push('<span style="font-size:10px;">%eq-make% %eq-model%</span>');
    }
    if (entity.ip.trim()) {
      lines.push('<span style="font-size:10px;font-family:monospace;">%eq-ip%</span>');
    }
    return lines.join("<br>");
  }
  function insertGeneratedEquipmentBlock(graph, spec, settings) {
    return graph.batchTransaction(() => {
      const width = SHAPE_CONSTANTS.blockWidth;
      const laneColor = sanitizeStyleColor(spec.laneColor, SHAPE_CONSTANTS.defaultLaneColor);
      const headerHtml = buildBlockHeaderHtml(spec.role, spec.make, spec.model);
      const parentStyle = `${SHAPE_CONSTANTS.parentBaseStyle}fillColor=${laneColor};swimlaneFillColor=${SHAPE_CONSTANTS.bodyBgColor};`;
      const mainId = graph.insertVertex({
        label: headerHtml,
        attributes: {
          [AV_ATTRS.kind]: "equipment",
          [AV_ATTRS.origin]: "block",
          [AV_ATTRS.tags]: "equipment",
          [AV_ATTRS.role]: spec.role,
          [AV_ATTRS.make]: spec.make,
          [AV_ATTRS.model]: spec.model,
          [AV_ATTRS.wattage]: String(spec.wattage),
          [AV_ATTRS.weight]: String(spec.weight),
          [AV_ATTRS.ip]: spec.ip,
          [AV_ATTRS.laneColor]: laneColor,
          [AV_ATTRS.caption]: "0",
          [AV_ATTRS.portsIn]: JSON.stringify(spec.portsIn),
          [AV_ATTRS.portsOut]: JSON.stringify(spec.portsOut)
        },
        style: parentStyle,
        x: spec.x,
        y: spec.y,
        width,
        height: 120
      });
      graph.insertVertex({
        parentId: mainId,
        label: buildBlockInfoHtml(spec.model, spec.wattage, spec.weight, settings.unit),
        attributes: { [AV_ATTRS.part]: "info" },
        style: SHAPE_CONSTANTS.infoRowStyle,
        x: 0,
        y: 0,
        width,
        height: SHAPE_CONSTANTS.rowHeight
      });
      graph.insertVertex({
        parentId: mainId,
        label: buildBlockIpHtml(spec.ip),
        attributes: { [AV_ATTRS.part]: "ip" },
        style: SHAPE_CONSTANTS.infoRowStyle,
        x: 0,
        y: 0,
        width,
        height: SHAPE_CONSTANTS.rowHeight
      });
      syncBlockPortsNonDestructive(graph, mainId, spec.portsIn, spec.portsOut, width);
      graph.updateCellSize(mainId);
      graph.setCellGeometry(mainId, { width });
      return mainId;
    });
  }
  function insertGeneratedFixtureSymbol(graph, spec, settings) {
    return graph.batchTransaction(() => {
      const labelHtml = buildSymbolFixtureLabelHtml(
        spec.model,
        spec.role,
        spec.dmxUniverse,
        spec.dmxChannel,
        spec.dmxMode,
        spec.dmxFootprint,
        settings.dmxFormat
      );
      const safeFill = sanitizeStyleColor(spec.fillColor, "#dae8fc");
      const style = getFixtureShapeStyle(
        spec.shapeKind,
        safeFill,
        spec.strokeColor ?? "#334155"
      );
      return graph.insertVertex({
        label: labelHtml,
        attributes: {
          [AV_ATTRS.kind]: "fixture",
          [AV_ATTRS.origin]: "symbol",
          [AV_ATTRS.tags]: "equipment lighting",
          [AV_ATTRS.placeholders]: "1",
          [AV_ATTRS.role]: spec.role,
          [AV_ATTRS.make]: spec.make,
          [AV_ATTRS.model]: spec.model,
          [AV_ATTRS.wattage]: String(spec.wattage),
          [AV_ATTRS.weight]: String(spec.weight),
          [AV_ATTRS.ip]: spec.ip,
          [AV_ATTRS.laneColor]: safeFill,
          [AV_ATTRS.caption]: "1",
          [AV_ATTRS.portsIn]: JSON.stringify(spec.portsIn),
          [AV_ATTRS.portsOut]: JSON.stringify(spec.portsOut),
          [AV_ATTRS.fixtureId]: spec.fixtureId,
          [AV_ATTRS.dmxMode]: spec.dmxMode,
          [AV_ATTRS.dmxFootprint]: String(spec.dmxFootprint),
          [AV_ATTRS.dmxUniverse]: String(spec.dmxUniverse),
          [AV_ATTRS.dmxChannel]: String(spec.dmxChannel)
        },
        style,
        x: spec.x,
        y: spec.y,
        width: SHAPE_CONSTANTS.fixtureSize,
        height: SHAPE_CONSTANTS.fixtureSize
      });
    });
  }
  function stripDecorativeChildrenMetadata(graph, parentCellId) {
    const parent = graph.getCell(parentCellId);
    if (!parent) return;
    for (const childId of parent.childIds) {
      const child = graph.getCell(childId);
      if (!child) continue;
      if (child.isVertex && !child.attributes[AV_ATTRS.part]) {
        const existingTags = child.attributes[AV_ATTRS.tags] ?? "";
        const cleanedTags = existingTags.split(/[\s,;]+/).filter(
          (t) => t.trim() !== "" && t.toLowerCase() !== "equipment" && t.toLowerCase() !== "lighting"
        ).join(" ");
        const hasAnyEntityMeta = child.attributes[AV_ATTRS.kind] !== void 0 || existingTags.toLowerCase().includes("equipment") || existingTags.toLowerCase().includes("lighting") || child.attributes[AV_ATTRS.make] !== void 0 || child.attributes[AV_ATTRS.model] !== void 0;
        if (hasAnyEntityMeta) {
          graph.setCellData(child.id, {
            attributes: {
              [AV_ATTRS.tags]: cleanedTags || null,
              [AV_ATTRS.kind]: null,
              [AV_ATTRS.origin]: null,
              [AV_ATTRS.role]: null,
              [AV_ATTRS.make]: null,
              [AV_ATTRS.model]: null,
              [AV_ATTRS.wattage]: null,
              [AV_ATTRS.weight]: null,
              [AV_ATTRS.ip]: null,
              [AV_ATTRS.fixtureId]: null,
              [AV_ATTRS.dmxMode]: null,
              [AV_ATTRS.dmxFootprint]: null,
              [AV_ATTRS.dmxUniverse]: null,
              [AV_ATTRS.dmxChannel]: null
            }
          });
        }
      }
      if (child.childIds.length > 0) {
        stripDecorativeChildrenMetadata(graph, child.id);
      }
    }
  }
  function syncEntityShape(graph, entity, settings) {
    graph.batchTransaction(() => {
      const cell = graph.getCell(entity.cellId);
      if (!cell || !cell.isVertex) return;
      const safeLaneColor = sanitizeStyleColor(
        entity.laneColor,
        entity.kind === "fixture" ? "#dae8fc" : SHAPE_CONSTANTS.defaultLaneColor
      );
      const tags = entity.kind === "fixture" ? "equipment lighting" : "equipment";
      const baseAttrs = {
        [AV_ATTRS.kind]: entity.kind,
        [AV_ATTRS.origin]: entity.origin,
        [AV_ATTRS.tags]: tags,
        [AV_ATTRS.role]: entity.role,
        [AV_ATTRS.make]: entity.make,
        [AV_ATTRS.model]: entity.model,
        [AV_ATTRS.wattage]: String(entity.wattage),
        [AV_ATTRS.weight]: String(entity.weight),
        [AV_ATTRS.ip]: entity.ip,
        [AV_ATTRS.laneColor]: safeLaneColor,
        [AV_ATTRS.caption]: entity.showCaption ? "1" : "0",
        [AV_ATTRS.portsIn]: JSON.stringify(entity.portsIn),
        [AV_ATTRS.portsOut]: JSON.stringify(entity.portsOut),
        [LEGACY_ATTRS.amperage]: null
      };
      if (entity.kind === "fixture") {
        const safeFootprint = Number.isFinite(entity.dmxFootprint) && entity.dmxFootprint >= 1 ? Math.trunc(entity.dmxFootprint) : 1;
        baseAttrs[AV_ATTRS.fixtureId] = entity.fixtureId;
        baseAttrs[AV_ATTRS.dmxMode] = entity.dmxMode;
        baseAttrs[AV_ATTRS.dmxFootprint] = String(safeFootprint);
        baseAttrs[AV_ATTRS.dmxUniverse] = String(entity.dmxUniverse);
        baseAttrs[AV_ATTRS.dmxChannel] = String(entity.dmxChannel);
      }
      if (entity.origin === "block") {
        const width = Math.max(120, cell.geometry.width || SHAPE_CONSTANTS.blockWidth);
        const headerHtml = buildBlockHeaderHtml(entity.role, entity.make, entity.model);
        graph.setCellData(entity.cellId, {
          label: headerHtml,
          attributes: baseAttrs
        });
        graph.setCellStyleValues(entity.cellId, {
          fillColor: safeLaneColor,
          swimlaneFillColor: SHAPE_CONSTANTS.bodyBgColor,
          html: 1
        });
        syncBlockInfoAndIpRows(graph, cell, entity, settings, width);
        syncBlockPortsNonDestructive(
          graph,
          entity.cellId,
          entity.portsIn,
          entity.portsOut,
          width
        );
        graph.updateCellSize(entity.cellId);
        graph.setCellGeometry(entity.cellId, { width });
        return;
      }
      if (entity.origin === "symbol") {
        const symbolLabel = buildSymbolFixtureLabelHtml(
          entity.model,
          entity.role,
          entity.dmxUniverse,
          entity.dmxChannel,
          entity.dmxMode,
          entity.dmxFootprint,
          settings.dmxFormat
        );
        baseAttrs[AV_ATTRS.placeholders] = "1";
        graph.setCellData(entity.cellId, {
          label: symbolLabel,
          attributes: baseAttrs
        });
        graph.setCellStyleValues(entity.cellId, {
          fillColor: safeLaneColor,
          placeholders: 1,
          html: 1
        });
        return;
      }
      const currentRawLabel = cell.attributes[AV_ATTRS.label] ?? cell.valueText ?? "";
      const savedOrigLabel = cell.attributes[PRE_CAPTION_LABEL_ATTR];
      if (entity.showCaption) {
        if (savedOrigLabel === void 0) {
          baseAttrs[PRE_CAPTION_LABEL_ATTR] = currentRawLabel;
        }
        baseAttrs[AV_ATTRS.placeholders] = "1";
        const captionHtml = buildCustomCaptionHtml(entity, settings.dmxFormat);
        graph.setCellData(entity.cellId, {
          label: captionHtml,
          attributes: baseAttrs
        });
        graph.setCellStyleValues(entity.cellId, {
          placeholders: 1,
          html: 1,
          verticalLabelPosition: "bottom",
          verticalAlign: "top",
          align: "center"
        });
      } else {
        if (savedOrigLabel !== void 0) {
          baseAttrs[PRE_CAPTION_LABEL_ATTR] = null;
          baseAttrs[AV_ATTRS.placeholders] = null;
          graph.setCellData(entity.cellId, {
            label: savedOrigLabel,
            attributes: baseAttrs
          });
        } else {
          graph.setCellData(entity.cellId, {
            attributes: baseAttrs
          });
        }
      }
    });
  }
  function syncBlockInfoAndIpRows(graph, mainCell, entity, settings, width) {
    let infoCellId = null;
    let ipCellId = null;
    for (const childId of mainCell.childIds) {
      const child = graph.getCell(childId);
      if (!child || !child.isVertex) continue;
      const part = child.attributes[AV_ATTRS.part];
      const plain = stripHtmlToText(child.attributes[AV_ATTRS.label] ?? child.valueText);
      if (part === "info" || !part && plain.startsWith("Info:")) {
        infoCellId = child.id;
      } else if (part === "ip" || !part && plain.startsWith("IP:")) {
        ipCellId = child.id;
      }
    }
    const infoHtml = buildBlockInfoHtml(
      entity.model,
      entity.wattage,
      entity.weight,
      settings.unit
    );
    if (infoCellId) {
      graph.setCellData(infoCellId, {
        label: infoHtml,
        attributes: { [AV_ATTRS.part]: "info" }
      });
    } else {
      infoCellId = graph.insertVertex({
        parentId: mainCell.id,
        label: infoHtml,
        attributes: { [AV_ATTRS.part]: "info" },
        style: SHAPE_CONSTANTS.infoRowStyle,
        x: 0,
        y: 0,
        width,
        height: SHAPE_CONSTANTS.rowHeight
      });
    }
    const ipHtml = buildBlockIpHtml(entity.ip);
    if (ipCellId) {
      graph.setCellData(ipCellId, {
        label: ipHtml,
        attributes: { [AV_ATTRS.part]: "ip" }
      });
    } else {
      ipCellId = graph.insertVertex({
        parentId: mainCell.id,
        label: ipHtml,
        attributes: { [AV_ATTRS.part]: "ip" },
        style: SHAPE_CONSTANTS.infoRowStyle,
        x: 0,
        y: 0,
        width,
        height: SHAPE_CONSTANTS.rowHeight
      });
    }
    graph.reorderChild(mainCell.id, infoCellId, 0);
    graph.reorderChild(mainCell.id, ipCellId, 1);
  }
  function syncBlockPortsNonDestructive(graph, mainCellId, portsIn, portsOut, width) {
    graph.batchTransaction(() => {
      const mainCell = graph.getCell(mainCellId);
      if (!mainCell) return;
      const blockWidth = width ?? Math.max(120, mainCell.geometry.width || SHAPE_CONSTANTS.blockWidth);
      let inGroupId = null;
      let outGroupId = null;
      for (const childId of mainCell.childIds) {
        const child = graph.getCell(childId);
        if (!child || !child.isVertex) continue;
        const part = child.attributes[AV_ATTRS.part];
        const plain = stripHtmlToText(
          child.attributes[AV_ATTRS.label] ?? child.valueText
        ).toLowerCase();
        if (part === "in-group" || !part && plain === "input") {
          inGroupId = child.id;
        } else if (part === "out-group" || !part && plain === "output") {
          outGroupId = child.id;
        }
      }
      inGroupId = reconcilePortGroup(
        graph,
        mainCellId,
        inGroupId,
        "in",
        portsIn,
        blockWidth
      );
      outGroupId = reconcilePortGroup(
        graph,
        mainCellId,
        outGroupId,
        "out",
        portsOut,
        blockWidth
      );
      let nextSlot = 2;
      const refreshedMain = graph.getCell(mainCellId);
      const baseRowCount = refreshedMain ? refreshedMain.childIds.filter((id) => {
        const c = graph.getCell(id);
        const p = c?.attributes[AV_ATTRS.part];
        return p === "info" || p === "ip";
      }).length : 2;
      nextSlot = baseRowCount;
      if (inGroupId) {
        graph.reorderChild(mainCellId, inGroupId, nextSlot);
        nextSlot += 1;
      }
      if (outGroupId) {
        graph.reorderChild(mainCellId, outGroupId, nextSlot);
      }
      graph.setCellData(mainCellId, {
        attributes: {
          [AV_ATTRS.portsIn]: JSON.stringify(portsIn),
          [AV_ATTRS.portsOut]: JSON.stringify(portsOut)
        }
      });
      graph.updateCellSize(mainCellId);
      graph.setCellGeometry(mainCellId, { width: blockWidth });
    });
  }
  function reconcilePortGroup(graph, mainCellId, existingGroupId, direction, desiredPorts, width) {
    if (desiredPorts.length === 0) {
      if (existingGroupId) {
        graph.removeCells([existingGroupId], false);
      }
      return null;
    }
    const groupPart = direction === "in" ? "in-group" : "out-group";
    const portPart = direction === "in" ? "port-in" : "port-out";
    const groupTitle = direction === "in" ? "Inputs" : "Outputs";
    const groupStyle = direction === "in" ? SHAPE_CONSTANTS.inputContainerStyle : SHAPE_CONSTANTS.outputContainerStyle;
    const portStyle = direction === "in" ? SHAPE_CONSTANTS.portInStyle : SHAPE_CONSTANTS.portOutStyle;
    let groupId = existingGroupId;
    if (!groupId) {
      groupId = graph.insertVertex({
        parentId: mainCellId,
        label: groupTitle,
        attributes: { [AV_ATTRS.part]: groupPart },
        style: groupStyle,
        x: 0,
        y: 0,
        width,
        height: SHAPE_CONSTANTS.groupHeaderHeight + desiredPorts.length * SHAPE_CONSTANTS.rowHeight
      });
    } else {
      graph.setCellData(groupId, {
        label: groupTitle,
        attributes: { [AV_ATTRS.part]: groupPart }
      });
    }
    const groupCell = graph.getCell(groupId);
    const existingByPortId = /* @__PURE__ */ new Map();
    if (groupCell) {
      for (const childId of groupCell.childIds) {
        const child = graph.getCell(childId);
        if (!child || !child.isVertex) continue;
        const pid = child.attributes[AV_ATTRS.portId]?.trim() || child.id;
        existingByPortId.set(pid, child);
      }
    }
    const desiredPortIdSet = /* @__PURE__ */ new Set();
    const normalizedDesired = desiredPorts.map((p, idx) => {
      let pid = p.id.trim() || `${direction}-${idx + 1}`;
      while (desiredPortIdSet.has(pid)) {
        pid = `${pid}-${idx + 1}`;
      }
      desiredPortIdSet.add(pid);
      return {
        id: pid,
        name: p.name.trim() || `${direction.toUpperCase()} ${idx + 1}`,
        direction
      };
    });
    const toRemoveCellIds = [];
    for (const [pid, cell] of existingByPortId.entries()) {
      if (!desiredPortIdSet.has(pid)) {
        toRemoveCellIds.push(cell.id);
      }
    }
    if (toRemoveCellIds.length > 0) {
      graph.removeCells(toRemoveCellIds, false);
    }
    for (let i = 0; i < normalizedDesired.length; i++) {
      const spec = normalizedDesired[i];
      const escapedName = escapeHtml(spec.name);
      const existingCell = existingByPortId.get(spec.id);
      if (existingCell) {
        graph.setCellData(existingCell.id, {
          label: escapedName,
          attributes: {
            [AV_ATTRS.part]: portPart,
            [AV_ATTRS.portId]: spec.id,
            [AV_ATTRS.portDir]: direction
          }
        });
        graph.reorderChild(groupId, existingCell.id, i);
      } else {
        const insertedPortId = graph.insertVertex({
          parentId: groupId,
          label: escapedName,
          attributes: {
            [AV_ATTRS.part]: portPart,
            [AV_ATTRS.portId]: spec.id,
            [AV_ATTRS.portDir]: direction
          },
          style: portStyle,
          x: 0,
          y: 0,
          width,
          height: SHAPE_CONSTANTS.rowHeight
        });
        graph.reorderChild(groupId, insertedPortId, i);
      }
    }
    graph.updateCellSize(groupId);
    return groupId;
  }
  function syncCableEdgeVisuals(graph, cellId, spec, signalStyle) {
    graph.batchTransaction(() => {
      const cell = graph.getCell(cellId);
      if (!cell || !cell.isEdge) return;
      const existingTags = cell.attributes[AV_ATTRS.tags] ?? "";
      const hasCableTag = existingTags.toLowerCase().split(/[\s,;]+/).includes("cable");
      const nextTags = hasCableTag ? existingTags : existingTags.trim() ? `${existingTags.trim()} cable` : "cable";
      const labelSegments = [];
      if (spec.cableId.trim()) {
        labelSegments.push(`<b>${escapeHtml(spec.cableId.trim())}</b>`);
      }
      if (spec.signalType.trim() && spec.signalType !== "OTHER") {
        labelSegments.push(escapeHtml(spec.signalType.trim()));
      }
      const headerLine = labelSegments.join(" ");
      const lenLine = spec.formattedLength ? `(${escapeHtml(spec.formattedLength)})` : "";
      const finalLabel = headerLine && lenLine ? `${headerLine}<br>${lenLine}` : headerLine || lenLine;
      graph.setCellData(cellId, {
        label: finalLabel,
        attributes: {
          [AV_ATTRS.kind]: "cable",
          [AV_ATTRS.tags]: nextTags,
          [AV_ATTRS.cableId]: spec.cableId.trim(),
          [AV_ATTRS.signalType]: spec.signalType.trim(),
          [AV_ATTRS.cableLength]: spec.formattedLength,
          [AV_ATTRS.cableLengthValue]: spec.lengthValue !== null ? String(spec.lengthValue) : null,
          [AV_ATTRS.cableLengthUnit]: spec.lengthValue !== null ? spec.unit : null,
          [LEGACY_ATTRS.lineType]: null
        }
      });
      const styleUpdates = {
        html: 1,
        align: "center",
        verticalAlign: "middle",
        labelPosition: "center",
        verticalLabelPosition: "middle",
        labelBackgroundColor: "none",
        defaultLabelBackgroundColor: null,
        edgeStyle: "orthogonalEdgeStyle",
        curved: null,
        noEdgeStyle: null,
        libavoidRouting: 1,
        rounded: 1,
        jumpStyle: "gap",
        fontSize: 11,
        fontStyle: 1
      };
      if (signalStyle) {
        styleUpdates["strokeWidth"] = 3;
        styleUpdates["strokeColor"] = signalStyle.color;
        styleUpdates["startArrow"] = signalStyle.startArrow;
        styleUpdates["endArrow"] = signalStyle.endArrow;
        styleUpdates["startFill"] = signalStyle.startFill;
        styleUpdates["endFill"] = signalStyle.endFill;
        styleUpdates["dashed"] = signalStyle.dashed ? 1 : null;
      }
      graph.setCellStyleValues(cellId, styleUpdates);
      for (const childId of cell.childIds) {
        graph.setCellStyleValues(childId, {
          labelBackgroundColor: "none",
          defaultLabelBackgroundColor: null
        });
      }
    });
  }

  // src/domain/lighting-patcher.ts
  var SPATIAL_Y_BAND_PX = 40;
  function sortFixturesForPatching(fixtures, sortMode, selectedCellIds) {
    if (sortMode === "selection") {
      const orderIndex = /* @__PURE__ */ new Map();
      selectedCellIds.forEach((id, idx) => {
        orderIndex.set(id, idx);
      });
      return [...fixtures].sort((a, b) => {
        const idxA = orderIndex.get(a.cellId) ?? Number.MAX_SAFE_INTEGER;
        const idxB = orderIndex.get(b.cellId) ?? Number.MAX_SAFE_INTEGER;
        return idxA - idxB;
      });
    }
    return [...fixtures].sort((a, b) => {
      const rowA = Math.floor(a.y / SPATIAL_Y_BAND_PX);
      const rowB = Math.floor(b.y / SPATIAL_Y_BAND_PX);
      if (rowA !== rowB) {
        return rowA - rowB;
      }
      if (a.x !== b.x) {
        return a.x - b.x;
      }
      return a.cellId.localeCompare(b.cellId);
    });
  }
  function resolveTargetFixtures(allFixtures, selectedCellIds, ownerEquipmentIdByChildId) {
    if (allFixtures.length === 0) return [];
    if (selectedCellIds.length === 0) {
      return [...allFixtures];
    }
    const fixtureById = /* @__PURE__ */ new Map();
    for (const f of allFixtures) {
      fixtureById.set(f.cellId, f);
    }
    const resolvedSelectionIds = [];
    const seen = /* @__PURE__ */ new Set();
    for (const rawId of selectedCellIds) {
      const targetId = ownerEquipmentIdByChildId.get(rawId) ?? rawId;
      if (!seen.has(targetId) && fixtureById.has(targetId)) {
        seen.add(targetId);
        resolvedSelectionIds.push(targetId);
      }
    }
    return resolvedSelectionIds.map((id) => fixtureById.get(id)).filter((f) => f !== void 0);
  }
  function executeAutoNumberLightingIds(graph, targetFixtures, selectedCellIds, options, settings) {
    if (targetFixtures.length === 0) return 0;
    const sorted = sortFixturesForPatching(targetFixtures, options.sortMode, selectedCellIds);
    const startNum = Number.isFinite(options.startNumber) ? Math.trunc(options.startNumber) : 1;
    const prefix = options.prefix ?? "";
    graph.batchTransaction(() => {
      sorted.forEach((fixture, idx) => {
        const nextFid = `${prefix}${startNum + idx}`;
        syncEntityShape(
          graph,
          {
            ...fixture,
            fixtureId: nextFid
          },
          settings
        );
      });
    });
    return sorted.length;
  }
  function executeAutoPatchDmx(graph, targetFixtures, selectedCellIds, options, settings) {
    if (targetFixtures.length === 0) return 0;
    const sorted = sortFixturesForPatching(targetFixtures, options.sortMode, selectedCellIds);
    const startUniverse = Number.isFinite(options.startUniverse) && options.startUniverse >= 1 ? Math.trunc(options.startUniverse) : 1;
    const startChannel = Number.isFinite(options.startChannel) ? Math.min(512, Math.max(1, Math.trunc(options.startChannel))) : 1;
    const gap = Number.isFinite(options.channelGap) && options.channelGap >= 0 ? Math.trunc(options.channelGap) : 0;
    const normalizeFootprint = (rawFp) => Number.isFinite(rawFp) && rawFp >= 1 ? Math.trunc(rawFp) : 1;
    graph.batchTransaction(() => {
      if (!options.newUniversePerLocation) {
        let currentUniverse2 = startUniverse;
        let currentChannel = startChannel;
        let patchedInUniverse = 0;
        for (const fixture of sorted) {
          const fp = normalizeFootprint(fixture.dmxFootprint);
          if (currentChannel > 1 && currentChannel + fp - 1 > 512 && (patchedInUniverse > 0 || fp <= 512)) {
            currentUniverse2 += 1;
            currentChannel = 1;
            patchedInUniverse = 0;
          }
          syncEntityShape(
            graph,
            {
              ...fixture,
              dmxUniverse: currentUniverse2,
              dmxChannel: currentChannel
            },
            settings
          );
          patchedInUniverse += 1;
          currentChannel += fp + gap;
        }
        return;
      }
      const locationGroups = [];
      const groupByPath = /* @__PURE__ */ new Map();
      for (const fixture of sorted) {
        let bucket = groupByPath.get(fixture.locationPath);
        if (!bucket) {
          bucket = [];
          groupByPath.set(fixture.locationPath, bucket);
          locationGroups.push({ locationPath: fixture.locationPath, items: bucket });
        }
        bucket.push(fixture);
      }
      let currentUniverse = startUniverse;
      locationGroups.forEach((group, groupIdx) => {
        let currentChannel = groupIdx === 0 ? startChannel : 1;
        let patchedInUniverse = 0;
        if (groupIdx > 0) {
          currentUniverse += 1;
        }
        for (const fixture of group.items) {
          const fp = normalizeFootprint(fixture.dmxFootprint);
          if (currentChannel > 1 && currentChannel + fp - 1 > 512 && (patchedInUniverse > 0 || fp <= 512)) {
            currentUniverse += 1;
            currentChannel = 1;
            patchedInUniverse = 0;
          }
          syncEntityShape(
            graph,
            {
              ...fixture,
              dmxUniverse: currentUniverse,
              dmxChannel: currentChannel
            },
            settings
          );
          patchedInUniverse += 1;
          currentChannel += fp + gap;
        }
      });
    });
    return sorted.length;
  }

  // src/domain/location-scanner.ts
  function getEquipmentEndpointLabel(entity) {
    if (entity.role.trim()) {
      return entity.role.trim();
    }
    if (entity.kind === "fixture" && entity.fixtureId.trim()) {
      const modelPart = entity.model.trim() || "Fixture";
      return `${modelPart} (${entity.fixtureId.trim()})`;
    }
    const makeModel = [entity.make.trim(), entity.model.trim()].filter(Boolean).join(" ");
    return makeModel || "Unnamed";
  }
  function scanActivePage(graph, catalog, settings, signalTypes) {
    const defaultParentId = graph.getDefaultParentId();
    const allCells = graph.getAllPageCells();
    const cellMap = /* @__PURE__ */ new Map();
    for (const c of allCells) {
      cellMap.set(c.id, c);
    }
    const defaultParentCell = graph.getCell(defaultParentId);
    if (defaultParentCell) {
      cellMap.set(defaultParentId, defaultParentCell);
    }
    const equipment = [];
    const equipmentById = /* @__PURE__ */ new Map();
    const portLookup = /* @__PURE__ */ new Map();
    const ownerEquipmentIdByChildId = /* @__PURE__ */ new Map();
    const rawEdges = [];
    const indexEquipmentSubtree = (eqCell, portsInOut) => {
      const collectDecorativeDescendants = (parent) => {
        for (const childId of parent.childIds) {
          ownerEquipmentIdByChildId.set(childId, eqCell.id);
          const child = cellMap.get(childId);
          if (child) {
            collectDecorativeDescendants(child);
          }
        }
      };
      collectDecorativeDescendants(eqCell);
      for (const childId of eqCell.childIds) {
        const child = cellMap.get(childId);
        if (!child || !child.isVertex) continue;
        const part = child.attributes[AV_ATTRS.part];
        const plainLabel = stripHtmlToText(child.attributes[AV_ATTRS.label] ?? child.valueText);
        const isInGroup = part === "in-group" || !part && child.styleMap["shape"] === "swimlane" && plainLabel.toLowerCase() === "input";
        const isOutGroup = part === "out-group" || !part && child.styleMap["shape"] === "swimlane" && plainLabel.toLowerCase() === "output";
        if (isInGroup || isOutGroup) {
          const direction = isInGroup ? "in" : "out";
          const targetList = isInGroup ? portsInOut.portsIn : portsInOut.portsOut;
          for (const portCellId of child.childIds) {
            const portCell = cellMap.get(portCellId);
            if (!portCell || !portCell.isVertex) continue;
            const portId = portCell.attributes[AV_ATTRS.portId]?.trim() || portCell.id;
            const portName = stripHtmlToText(
              portCell.attributes[AV_ATTRS.label] ?? portCell.valueText
            );
            const spec = {
              id: portId,
              name: portName || portId,
              direction
            };
            targetList.push(spec);
            portLookup.set(portCell.id, {
              equipmentCellId: eqCell.id,
              portId: spec.id,
              portName: spec.name,
              direction
            });
          }
        } else if (part === "port-in" || part === "port-out") {
          const direction = part === "port-in" ? "in" : "out";
          const portId = child.attributes[AV_ATTRS.portId]?.trim() || child.id;
          const portName = plainLabel || portId;
          const spec = { id: portId, name: portName, direction };
          if (direction === "in") {
            portsInOut.portsIn.push(spec);
          } else {
            portsInOut.portsOut.push(spec);
          }
          portLookup.set(child.id, {
            equipmentCellId: eqCell.id,
            portId: spec.id,
            portName: spec.name,
            direction
          });
        }
      }
    };
    const buildEquipmentEntity = (cell, kind, locationPath, absX, absY) => {
      const origin = resolveShapeOrigin(cell, kind);
      const make = (cell.attributes[AV_ATTRS.make] ?? "").trim();
      const model = (cell.attributes[AV_ATTRS.model] ?? "").trim();
      const role = resolveEquipmentRole(cell, kind, make);
      const rawWatts = Number(cell.attributes[AV_ATTRS.wattage] ?? 0);
      const wattage = Number.isFinite(rawWatts) && rawWatts >= 0 ? Math.round(rawWatts * 100) / 100 : 0;
      const rawWeight = Number(cell.attributes[AV_ATTRS.weight] ?? 0);
      const weight = Number.isFinite(rawWeight) && rawWeight >= 0 ? Math.round(rawWeight * 100) / 100 : 0;
      const ip = (cell.attributes[AV_ATTRS.ip] ?? "").trim();
      const laneColor = cell.attributes[AV_ATTRS.laneColor]?.trim() || cell.styleMap["fillColor"] || "#f5f5f5";
      const showCaption = cell.attributes[AV_ATTRS.caption] === "1";
      const portsFromChildren = {
        portsIn: [],
        portsOut: []
      };
      indexEquipmentSubtree(cell, portsFromChildren);
      const portsIn = portsFromChildren.portsIn.length > 0 || origin === "block" ? portsFromChildren.portsIn : parseStoredPortSpecs(cell.attributes[AV_ATTRS.portsIn], "in");
      const portsOut = portsFromChildren.portsOut.length > 0 || origin === "block" ? portsFromChildren.portsOut : parseStoredPortSpecs(cell.attributes[AV_ATTRS.portsOut], "out");
      const dmx = kind === "fixture" ? resolveFixtureDmxMetadata(cell, make, model, catalog) : {
        fixtureId: "",
        dmxMode: "",
        dmxFootprint: 0,
        dmxUniverse: 0,
        dmxChannel: 0
      };
      return {
        cellId: cell.id,
        kind,
        origin,
        role,
        make,
        model,
        wattage,
        weight,
        ip,
        laneColor,
        showCaption,
        portsIn,
        portsOut,
        locationPath,
        x: absX,
        y: absY,
        fixtureId: dmx.fixtureId,
        dmxMode: dmx.dmxMode,
        dmxFootprint: dmx.dmxFootprint,
        dmxUniverse: dmx.dmxUniverse,
        dmxChannel: dmx.dmxChannel
      };
    };
    const visited = /* @__PURE__ */ new Set();
    const visitContainerChildren = (childIds, locationSegments, offsetX, offsetY) => {
      const currentLocationPath = locationSegments.length > 0 ? locationSegments.join(" / ") : "Unassigned";
      for (const childId of childIds) {
        if (visited.has(childId)) continue;
        visited.add(childId);
        const cell = cellMap.get(childId);
        if (!cell) continue;
        if (cell.isEdge) {
          rawEdges.push({ cell, enclosingLocationPath: currentLocationPath });
          continue;
        }
        if (!cell.isVertex) continue;
        if (detectScheduleKind(cell, settings.cableScheduleMode) !== null) {
          continue;
        }
        if (cell.attributes[AV_ATTRS.part]) {
          continue;
        }
        const absX = offsetX + cell.geometry.x;
        const absY = offsetY + cell.geometry.y;
        const entityKind = detectEquipmentOrFixtureKind(cell);
        if (entityKind !== null) {
          const entity = buildEquipmentEntity(
            cell,
            entityKind,
            currentLocationPath,
            absX,
            absY
          );
          equipment.push(entity);
          equipmentById.set(entity.cellId, entity);
          const collectInnerEdges = (parentCell) => {
            for (const innerId of parentCell.childIds) {
              const inner = cellMap.get(innerId);
              if (!inner) continue;
              if (inner.isEdge && !visited.has(inner.id)) {
                visited.add(inner.id);
                rawEdges.push({ cell: inner, enclosingLocationPath: currentLocationPath });
              } else if (inner.childIds.length > 0) {
                collectInnerEdges(inner);
              }
            }
          };
          collectInnerEdges(cell);
          continue;
        }
        if (cell.childIds.length > 0) {
          const containerName = stripHtmlToText(
            cell.attributes[AV_ATTRS.label] ?? cell.valueText
          );
          const nextSegments = containerName ? [...locationSegments, containerName] : locationSegments;
          visitContainerChildren(cell.childIds, nextSegments, absX, absY);
        }
      }
    };
    const topLevelChildIds = defaultParentCell ? defaultParentCell.childIds : allCells.filter((c) => c.parentId === defaultParentId).map((c) => c.id);
    visitContainerChildren(topLevelChildIds, [], 0, 0);
    const resolveTerminal = (terminalCellId) => {
      if (!terminalCellId) {
        return { equipmentLabel: "", portName: "", equipmentEntity: null };
      }
      const portRef = portLookup.get(terminalCellId);
      if (portRef) {
        const eq = equipmentById.get(portRef.equipmentCellId) ?? null;
        return {
          equipmentLabel: eq ? getEquipmentEndpointLabel(eq) : "",
          portName: portRef.portName,
          equipmentEntity: eq
        };
      }
      const directEq = equipmentById.get(terminalCellId);
      if (directEq) {
        return {
          equipmentLabel: getEquipmentEndpointLabel(directEq),
          portName: "",
          equipmentEntity: directEq
        };
      }
      const ownerEqId = ownerEquipmentIdByChildId.get(terminalCellId);
      if (ownerEqId) {
        const ownerEq = equipmentById.get(ownerEqId) ?? null;
        return {
          equipmentLabel: ownerEq ? getEquipmentEndpointLabel(ownerEq) : "",
          portName: "",
          equipmentEntity: ownerEq
        };
      }
      const rawVertex = cellMap.get(terminalCellId);
      if (rawVertex) {
        const plain = stripHtmlToText(
          rawVertex.attributes[AV_ATTRS.label] ?? rawVertex.valueText
        );
        return {
          equipmentLabel: plain,
          portName: "",
          equipmentEntity: null
        };
      }
      return { equipmentLabel: "", portName: "", equipmentEntity: null };
    };
    const cables = [];
    const cableById = /* @__PURE__ */ new Map();
    for (const { cell, enclosingLocationPath } of rawEdges) {
      const cableId = (cell.attributes[AV_ATTRS.cableId] ?? "").trim();
      const signalType = resolveCableSignalType(cell, signalTypes);
      const { lengthValue, formattedLength } = resolveCableLength(cell, settings.unit);
      const fromTerm = resolveTerminal(cell.sourceId);
      const toTerm = resolveTerminal(cell.targetId);
      let resolvedLocation = enclosingLocationPath;
      if (resolvedLocation === "Unassigned") {
        const srcLoc = fromTerm.equipmentEntity?.locationPath;
        const tgtLoc = toTerm.equipmentEntity?.locationPath;
        if (srcLoc && tgtLoc && srcLoc === tgtLoc && srcLoc !== "Unassigned") {
          resolvedLocation = srcLoc;
        } else if (srcLoc && !toTerm.equipmentEntity && srcLoc !== "Unassigned") {
          resolvedLocation = srcLoc;
        } else if (tgtLoc && !fromTerm.equipmentEntity && tgtLoc !== "Unassigned") {
          resolvedLocation = tgtLoc;
        }
      }
      const cable = {
        cellId: cell.id,
        cableId,
        signalType,
        lengthValue,
        formattedLength,
        fromEquipment: fromTerm.equipmentLabel,
        fromPort: fromTerm.portName,
        toEquipment: toTerm.equipmentLabel,
        toPort: toTerm.portName,
        locationPath: resolvedLocation
      };
      cables.push(cable);
      cableById.set(cable.cellId, cable);
    }
    return {
      equipment,
      cables,
      equipmentById,
      cableById,
      ownerEquipmentIdByChildId
    };
  }

  // src/domain/schedules.ts
  var SCHEDULE_VERTEX_STYLE = "text;html=1;align=left;verticalAlign=top;whiteSpace=nowrap;overflow=fill;fillColor=#ffffff;strokeColor=#cbd5e1;strokeWidth=1;rounded=1;arcSize=4;spacing=0;editable=0;resizable=0;rotatable=0;connectable=0;";
  var SCHEDULE_TITLES = {
    bom: "Bill of Materials (BOM)",
    power: "Power Schedule",
    ip: "IP Schedule",
    "cable-pull": "Cable Pull Summary",
    "cable-run": "Cable Run Schedule",
    "dmx-patch": "DMX Patch Schedule"
  };
  function buildCablePullBuckets(cables, signalTypes) {
    const colorBySignal = /* @__PURE__ */ new Map();
    for (const st of signalTypes) {
      colorBySignal.set(st.key.toUpperCase(), st.color);
    }
    const map = /* @__PURE__ */ new Map();
    for (const cable of cables) {
      const sigKey = cable.signalType.trim() || "OTHER";
      const color = colorBySignal.get(sigKey.toUpperCase()) ?? "#64748B";
      let bucket = map.get(sigKey);
      if (!bucket) {
        bucket = {
          signalType: sigKey,
          color,
          totalCount: 0,
          totalLength: 0,
          lengths: /* @__PURE__ */ new Map()
        };
        map.set(sigKey, bucket);
      }
      const hasLength = cable.lengthValue !== null && cable.lengthValue > 0;
      const lenLabel = hasLength ? cable.formattedLength : "Unset";
      const lenNum = hasLength ? cable.lengthValue : 0;
      let lenEntry = bucket.lengths.get(lenLabel);
      if (!lenEntry) {
        lenEntry = {
          formattedLength: lenLabel,
          lengthValue: lenNum,
          count: 0
        };
        bucket.lengths.set(lenLabel, lenEntry);
      }
      lenEntry.count += 1;
      bucket.totalCount += 1;
      bucket.totalLength = roundLength(bucket.totalLength + lenNum);
    }
    const sortedKeys = Array.from(map.keys()).sort(compareNatural);
    return sortedKeys.map((key) => {
      const b = map.get(key);
      const byLength = Array.from(b.lengths.values()).sort((a, c) => {
        const aUnset = a.formattedLength === "Unset";
        const cUnset = c.formattedLength === "Unset";
        if (aUnset && !cUnset) return 1;
        if (!aUnset && cUnset) return -1;
        if (a.lengthValue !== c.lengthValue) return a.lengthValue - c.lengthValue;
        return compareNatural(a.formattedLength, c.formattedLength);
      }).map((entry) => ({
        formattedLength: entry.formattedLength,
        lengthValue: entry.lengthValue,
        count: entry.count,
        subtotalLength: roundLength(entry.count * entry.lengthValue)
      }));
      return {
        signalType: b.signalType,
        color: b.color,
        totalCount: b.totalCount,
        totalLength: b.totalLength,
        byLength
      };
    });
  }
  function wrapScheduleHtml(title, subtitle, headers, bodyRowsHtml, footerRowHtml = "") {
    const thCells = headers.map(
      (h2) => `<th style="padding:6px 10px;background:#1e293b;color:#f8fafc;font-weight:700;text-align:left;border:1px solid #334155;white-space:nowrap;">${escapeHtml(h2)}</th>`
    ).join("");
    const subtitleSpan = subtitle ? `<span style="font-size:11px;font-weight:400;color:#cbd5e1;margin-left:8px;">${escapeHtml(subtitle)}</span>` : "";
    const emptyRow = bodyRowsHtml.length === 0 ? `<tr><td colspan="${headers.length}" style="padding:10px;text-align:center;color:#64748b;border:1px solid #cbd5e1;">No matching items on active diagram.</td></tr>` : bodyRowsHtml.join("");
    return `<div style="font-family:Helvetica,Arial,sans-serif;font-size:12px;color:#0f172a;background:#ffffff;"><div style="background:#0f172a;color:#ffffff;padding:7px 10px;font-weight:700;font-size:13px;">${escapeHtml(title)}${subtitleSpan}</div><table style="width:100%;border-collapse:collapse;font-size:11px;"><thead><tr>${thCells}</tr></thead><tbody>${emptyRow}</tbody>` + (footerRowHtml ? `<tfoot>${footerRowHtml}</tfoot>` : "") + `</table></div>`;
  }
  function td(escapedContent, align = "left", extraStyle = "") {
    return `<td style="padding:5px 10px;border:1px solid #cbd5e1;text-align:${align};white-space:nowrap;${extraStyle}">${escapedContent}</td>`;
  }
  function sortLocations(locations) {
    return Array.from(locations).sort((a, b) => {
      if (a === "Unassigned" && b !== "Unassigned") return 1;
      if (b === "Unassigned" && a !== "Unassigned") return -1;
      return compareNatural(a, b);
    });
  }
  function formatAmps(watts, voltage) {
    const amps = watts / voltage;
    return amps.toFixed(2);
  }
  function sortDmxFixtures(fixtures, mode) {
    return [...fixtures].sort((a, b) => {
      if (mode === "fixtureId") {
        const fidCmp = compareNatural(a.fixtureId || "", b.fixtureId || "");
        if (fidCmp !== 0) return fidCmp;
        if (a.dmxUniverse !== b.dmxUniverse) return a.dmxUniverse - b.dmxUniverse;
        return a.dmxChannel - b.dmxChannel;
      }
      if (a.dmxUniverse !== b.dmxUniverse) return a.dmxUniverse - b.dmxUniverse;
      if (a.dmxChannel !== b.dmxChannel) return a.dmxChannel - b.dmxChannel;
      return compareNatural(a.fixtureId || "", b.fixtureId || "");
    });
  }
  function renderScheduleHtml(kind, data, settings) {
    const title = SCHEDULE_TITLES[kind];
    switch (kind) {
      case "bom": {
        if (settings.groupByLocation) {
          const byLoc = /* @__PURE__ */ new Map();
          let grandTotal2 = 0;
          for (const item of data.equipment) {
            const loc = item.locationPath || "Unassigned";
            const make = item.make.trim() || "Unspecified";
            const model = item.model.trim() || "Unspecified";
            const key = `${make.toLowerCase()}||${model.toLowerCase()}`;
            let locMap = byLoc.get(loc);
            if (!locMap) {
              locMap = /* @__PURE__ */ new Map();
              byLoc.set(loc, locMap);
            }
            const existing = locMap.get(key);
            if (existing) {
              existing.qty += 1;
            } else {
              locMap.set(key, { make, model, qty: 1 });
            }
            grandTotal2 += 1;
          }
          const bodyRows2 = [];
          for (const loc of sortLocations(byLoc.keys())) {
            const locMap = byLoc.get(loc);
            const entries = Array.from(locMap.values()).sort(
              (a, b) => compareNatural(`${a.make} ${a.model}`, `${b.make} ${b.model}`)
            );
            let locQty = 0;
            for (const entry of entries) {
              locQty += entry.qty;
              bodyRows2.push(
                `<tr>` + td(escapeHtml(loc)) + td(escapeHtml(entry.make)) + td(escapeHtml(entry.model)) + td(escapeHtml(entry.qty), "center", "font-weight:600;") + `</tr>`
              );
            }
            bodyRows2.push(
              `<tr style="background:#f1f5f9;font-weight:700;"><td colspan="3" style="padding:5px 10px;border:1px solid #cbd5e1;text-align:right;">${escapeHtml(loc)} Subtotal:</td>` + td(escapeHtml(locQty), "center") + `</tr>`
            );
          }
          const footer2 = data.equipment.length > 0 ? `<tr style="background:#fef3c7;font-weight:700;"><td colspan="3" style="padding:6px 10px;border:1px solid #cbd5e1;text-align:right;">Grand Total Qty:</td>` + td(escapeHtml(grandTotal2), "center") + `</tr>` : "";
          const html2 = wrapScheduleHtml(
            title,
            "Grouped by Location",
            ["Location", "Make", "Model", "Qty"],
            bodyRows2,
            footer2
          );
          return {
            title,
            html: html2,
            estimatedWidth: 440,
            estimatedHeight: 74 + Math.max(1, bodyRows2.length + 1) * 26
          };
        }
        const counts = /* @__PURE__ */ new Map();
        let grandTotal = 0;
        for (const item of data.equipment) {
          const make = item.make.trim() || "Unspecified";
          const model = item.model.trim() || "Unspecified";
          const key = `${make.toLowerCase()}||${model.toLowerCase()}`;
          const existing = counts.get(key);
          if (existing) {
            existing.qty += 1;
          } else {
            counts.set(key, { make, model, qty: 1 });
          }
          grandTotal += 1;
        }
        const sortedEntries = Array.from(counts.values()).sort(
          (a, b) => compareNatural(`${a.make} ${a.model}`, `${b.make} ${b.model}`)
        );
        const bodyRows = sortedEntries.map(
          (entry) => `<tr>` + td(escapeHtml(entry.make)) + td(escapeHtml(entry.model)) + td(escapeHtml(entry.qty), "center", "font-weight:600;") + `</tr>`
        );
        const footer = sortedEntries.length > 0 ? `<tr style="background:#fef3c7;font-weight:700;"><td colspan="2" style="padding:6px 10px;border:1px solid #cbd5e1;text-align:right;">Grand Total Qty:</td>` + td(escapeHtml(grandTotal), "center") + `</tr>` : "";
        const html = wrapScheduleHtml(title, "", ["Make", "Model", "Qty"], bodyRows, footer);
        return {
          title,
          html,
          estimatedWidth: 360,
          estimatedHeight: 74 + Math.max(1, bodyRows.length + 1) * 26
        };
      }
      case "power": {
        const v = settings.nominalVoltage;
        const headers = ["Location", "Role / ID", "Make / Model", "Watts", `Est. Amps (${v}V)`];
        const bodyRows = [];
        let grandWatts = 0;
        const formatItemLabel = (item) => {
          if (item.role.trim()) return item.role.trim();
          if (item.kind === "fixture" && item.fixtureId.trim()) {
            return `FID ${item.fixtureId.trim()}`;
          }
          return item.model.trim() || "Unnamed";
        };
        const formatMakeModel = (item) => [item.make.trim(), item.model.trim()].filter(Boolean).join(" ") || "—";
        if (settings.groupByLocation) {
          const byLoc = /* @__PURE__ */ new Map();
          for (const item of data.equipment) {
            const loc = item.locationPath || "Unassigned";
            let arr = byLoc.get(loc);
            if (!arr) {
              arr = [];
              byLoc.set(loc, arr);
            }
            arr.push(item);
          }
          for (const loc of sortLocations(byLoc.keys())) {
            const items = byLoc.get(loc);
            let subWatts = 0;
            for (const item of items) {
              subWatts += item.wattage;
              grandWatts += item.wattage;
              bodyRows.push(
                `<tr>` + td(escapeHtml(loc)) + td(escapeHtml(formatItemLabel(item))) + td(escapeHtml(formatMakeModel(item))) + td(`${escapeHtml(roundLength(item.wattage))}W`, "right") + td(`${escapeHtml(formatAmps(item.wattage, v))}A`, "right") + `</tr>`
              );
            }
            bodyRows.push(
              `<tr style="background:#f1f5f9;font-weight:700;"><td colspan="3" style="padding:5px 10px;border:1px solid #cbd5e1;text-align:right;">${escapeHtml(loc)} Subtotal:</td>` + td(`${escapeHtml(roundLength(subWatts))}W`, "right") + td(`${escapeHtml(formatAmps(subWatts, v))}A`, "right") + `</tr>`
            );
          }
        } else {
          for (const item of data.equipment) {
            grandWatts += item.wattage;
            bodyRows.push(
              `<tr>` + td(escapeHtml(item.locationPath || "Unassigned")) + td(escapeHtml(formatItemLabel(item))) + td(escapeHtml(formatMakeModel(item))) + td(`${escapeHtml(roundLength(item.wattage))}W`, "right") + td(`${escapeHtml(formatAmps(item.wattage, v))}A`, "right") + `</tr>`
            );
          }
        }
        const footer = data.equipment.length > 0 ? `<tr style="background:#fef3c7;font-weight:700;"><td colspan="3" style="padding:6px 10px;border:1px solid #cbd5e1;text-align:right;">Grand Total (@ ${escapeHtml(v)}V):</td>` + td(`${escapeHtml(roundLength(grandWatts))}W`, "right") + td(`${escapeHtml(formatAmps(grandWatts, v))}A`, "right") + `</tr>` : "";
        const html = wrapScheduleHtml(title, `${v}V Reference`, headers, bodyRows, footer);
        return {
          title,
          html,
          estimatedWidth: 540,
          estimatedHeight: 74 + Math.max(1, bodyRows.length + 1) * 26
        };
      }
      case "ip": {
        const ipItems = data.equipment.filter((e) => e.ip.trim() !== "");
        const headers = ["Location", "Role", "Make / Model", "IP Address"];
        const bodyRows = [];
        const renderRow = (item) => {
          const roleLabel = item.role.trim() || (item.kind === "fixture" && item.fixtureId.trim() ? `FID ${item.fixtureId.trim()}` : "—");
          const hw = [item.make.trim(), item.model.trim()].filter(Boolean).join(" ") || "—";
          return `<tr>` + td(escapeHtml(item.locationPath || "Unassigned")) + td(escapeHtml(roleLabel)) + td(escapeHtml(hw)) + td(escapeHtml(item.ip.trim()), "left", "font-family:monospace;font-weight:600;") + `</tr>`;
        };
        if (settings.groupByLocation) {
          const byLoc = /* @__PURE__ */ new Map();
          for (const item of ipItems) {
            const loc = item.locationPath || "Unassigned";
            let arr = byLoc.get(loc);
            if (!arr) {
              arr = [];
              byLoc.set(loc, arr);
            }
            arr.push(item);
          }
          for (const loc of sortLocations(byLoc.keys())) {
            const sorted = [...byLoc.get(loc)].sort((a, b) => compareIpv4(a.ip, b.ip));
            for (const item of sorted) {
              bodyRows.push(renderRow(item));
            }
          }
        } else {
          const sorted = [...ipItems].sort((a, b) => compareIpv4(a.ip, b.ip));
          for (const item of sorted) {
            bodyRows.push(renderRow(item));
          }
        }
        const html = wrapScheduleHtml(title, `${ipItems.length} Assigned`, headers, bodyRows);
        return {
          title,
          html,
          estimatedWidth: 480,
          estimatedHeight: 74 + Math.max(1, bodyRows.length) * 26
        };
      }
      case "cable-pull": {
        const buckets = buildCablePullBuckets(data.cables, data.signalTypes);
        const unitLabel = settings.unit;
        const headers = ["Signal Type", "Length", "Qty", `Subtotal (${unitLabel})`];
        const bodyRows = [];
        let grandCount = 0;
        let grandLength = 0;
        for (const bucket of buckets) {
          grandCount += bucket.totalCount;
          grandLength = roundLength(grandLength + bucket.totalLength);
          const swatch = `<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${escapeHtml(bucket.color)};margin-right:6px;vertical-align:middle;"></span>`;
          bodyRows.push(
            `<tr style="background:#f1f5f9;font-weight:700;">` + td(`${swatch}${escapeHtml(bucket.signalType)}`) + td("TOTAL", "center", "color:#475569;font-size:10px;") + td(escapeHtml(bucket.totalCount), "center") + td(`${escapeHtml(bucket.totalLength)}${escapeHtml(unitLabel)}`, "right") + `</tr>`
          );
          for (const lenRow of bucket.byLength) {
            const subText = lenRow.formattedLength === "Unset" ? "—" : `${escapeHtml(lenRow.subtotalLength)}${escapeHtml(unitLabel)}`;
            bodyRows.push(
              `<tr>` + td("&rarr;", "right", "color:#94a3b8;") + td(escapeHtml(lenRow.formattedLength), "center") + td(escapeHtml(lenRow.count), "center") + td(subText, "right") + `</tr>`
            );
          }
        }
        const footer = buckets.length > 0 ? `<tr style="background:#fef3c7;font-weight:700;"><td colspan="2" style="padding:6px 10px;border:1px solid #cbd5e1;text-align:right;">Grand Total:</td>` + td(escapeHtml(grandCount), "center") + td(`${escapeHtml(grandLength)}${escapeHtml(unitLabel)}`, "right") + `</tr>` : "";
        const html = wrapScheduleHtml(title, `Unit: ${unitLabel}`, headers, bodyRows, footer);
        return {
          title,
          html,
          estimatedWidth: 380,
          estimatedHeight: 74 + Math.max(1, bodyRows.length + 1) * 26
        };
      }
      case "cable-run": {
        const headers = [
          "Cable ID",
          "Signal Type",
          "Length",
          "From Equipment",
          "From Port",
          "To Equipment",
          "To Port",
          "Location"
        ];
        const sortedCables = [...data.cables].sort((a, b) => {
          if (settings.groupByLocation && a.locationPath !== b.locationPath) {
            return sortLocations([a.locationPath, b.locationPath])[0] === a.locationPath ? -1 : 1;
          }
          const idCmp = compareNatural(a.cableId || "", b.cableId || "");
          if (idCmp !== 0) return idCmp;
          return compareNatural(a.signalType, b.signalType);
        });
        const bodyRows = sortedCables.map(
          (c) => `<tr>` + td(escapeHtml(c.cableId || "—"), "left", "font-weight:600;") + td(escapeHtml(c.signalType)) + td(escapeHtml(c.formattedLength || "Unset"), "center") + td(escapeHtml(c.fromEquipment || "—")) + td(escapeHtml(c.fromPort || "—")) + td(escapeHtml(c.toEquipment || "—")) + td(escapeHtml(c.toPort || "—")) + td(escapeHtml(c.locationPath || "Unassigned")) + `</tr>`
        );
        const html = wrapScheduleHtml(title, `${sortedCables.length} Runs`, headers, bodyRows);
        return {
          title,
          html,
          estimatedWidth: 700,
          estimatedHeight: 74 + Math.max(1, bodyRows.length) * 26
        };
      }
      case "dmx-patch": {
        const fixtures = data.equipment.filter((e) => e.kind === "fixture");
        const headers = [
          "FID",
          "Location",
          "Make / Model",
          "DMX Mode",
          "Footprint",
          "Address",
          "Range"
        ];
        const bodyRows = [];
        const renderFixtureRow = (f) => {
          const hw = [f.make.trim(), f.model.trim()].filter(Boolean).join(" ") || "Fixture";
          const addr = formatDmxAddress(f.dmxUniverse, f.dmxChannel, settings.dmxFormat);
          const range = formatDmxRange(
            f.dmxUniverse,
            f.dmxChannel,
            f.dmxFootprint,
            settings.dmxFormat
          );
          return `<tr>` + td(escapeHtml(f.fixtureId || "—"), "center", "font-weight:700;") + td(escapeHtml(f.locationPath || "Unassigned")) + td(escapeHtml(hw)) + td(escapeHtml(f.dmxMode || "Standard")) + td(`${escapeHtml(Math.max(1, f.dmxFootprint))}ch`, "center") + td(escapeHtml(addr), "left", "font-family:monospace;font-weight:600;") + td(escapeHtml(range), "left", "font-family:monospace;") + `</tr>`;
        };
        if (settings.groupByLocation) {
          const byLoc = /* @__PURE__ */ new Map();
          for (const f of fixtures) {
            const loc = f.locationPath || "Unassigned";
            let arr = byLoc.get(loc);
            if (!arr) {
              arr = [];
              byLoc.set(loc, arr);
            }
            arr.push(f);
          }
          for (const loc of sortLocations(byLoc.keys())) {
            const sorted = sortDmxFixtures(byLoc.get(loc), settings.dmxScheduleSort);
            for (const f of sorted) {
              bodyRows.push(renderFixtureRow(f));
            }
          }
        } else {
          const sorted = sortDmxFixtures(fixtures, settings.dmxScheduleSort);
          for (const f of sorted) {
            bodyRows.push(renderFixtureRow(f));
          }
        }
        const sortSubtitle = settings.dmxScheduleSort === "fixtureId" ? "Sorted by FID" : "Sorted by Address";
        const html = wrapScheduleHtml(title, sortSubtitle, headers, bodyRows);
        return {
          title,
          html,
          estimatedWidth: 620,
          estimatedHeight: 74 + Math.max(1, bodyRows.length) * 26
        };
      }
    }
  }
  function renderScheduleCsv(kind, data, settings) {
    switch (kind) {
      case "bom": {
        const headers = ["Location", "Make", "Model", "Qty"];
        const rows = [];
        if (settings.groupByLocation) {
          const byLoc = /* @__PURE__ */ new Map();
          for (const item of data.equipment) {
            const loc = item.locationPath || "Unassigned";
            const make = item.make.trim() || "Unspecified";
            const model = item.model.trim() || "Unspecified";
            const key = `${make.toLowerCase()}||${model.toLowerCase()}`;
            let locMap = byLoc.get(loc);
            if (!locMap) {
              locMap = /* @__PURE__ */ new Map();
              byLoc.set(loc, locMap);
            }
            const existing = locMap.get(key);
            if (existing) existing.qty += 1;
            else locMap.set(key, { make, model, qty: 1 });
          }
          for (const loc of sortLocations(byLoc.keys())) {
            const entries = Array.from(byLoc.get(loc).values()).sort(
              (a, b) => compareNatural(`${a.make} ${a.model}`, `${b.make} ${b.model}`)
            );
            for (const entry of entries) {
              rows.push([loc, entry.make, entry.model, entry.qty]);
            }
          }
        } else {
          const counts = /* @__PURE__ */ new Map();
          for (const item of data.equipment) {
            const make = item.make.trim() || "Unspecified";
            const model = item.model.trim() || "Unspecified";
            const key = `${make.toLowerCase()}||${model.toLowerCase()}`;
            const existing = counts.get(key);
            if (existing) existing.qty += 1;
            else counts.set(key, { make, model, qty: 1 });
          }
          const entries = Array.from(counts.values()).sort(
            (a, b) => compareNatural(`${a.make} ${a.model}`, `${b.make} ${b.model}`)
          );
          for (const entry of entries) {
            rows.push(["All", entry.make, entry.model, entry.qty]);
          }
        }
        return {
          filename: "drawio-av-bom.csv",
          csv: serializeCsv(headers, rows)
        };
      }
      case "power": {
        const v = settings.nominalVoltage;
        const headers = ["Location", "Role / ID", "Make", "Model", "Watts", `Est. Amps (${v}V)`];
        const rows = [];
        const items = settings.groupByLocation ? [...data.equipment].sort(
          (a, b) => compareNatural(a.locationPath || "Unassigned", b.locationPath || "Unassigned")
        ) : data.equipment;
        for (const item of items) {
          const roleOrId = item.role.trim() || (item.kind === "fixture" && item.fixtureId.trim() ? `FID ${item.fixtureId.trim()}` : "");
          rows.push([
            item.locationPath || "Unassigned",
            roleOrId,
            item.make,
            item.model,
            roundLength(item.wattage),
            Number(formatAmps(item.wattage, v))
          ]);
        }
        return {
          filename: "drawio-av-power.csv",
          csv: serializeCsv(headers, rows)
        };
      }
      case "ip": {
        const headers = ["Location", "Role", "Make", "Model", "IP Address"];
        const sorted = data.equipment.filter((e) => e.ip.trim() !== "").sort((a, b) => compareIpv4(a.ip, b.ip));
        const rows = sorted.map((item) => [
          item.locationPath || "Unassigned",
          item.role.trim() || (item.kind === "fixture" && item.fixtureId.trim() ? `FID ${item.fixtureId.trim()}` : ""),
          item.make,
          item.model,
          item.ip.trim()
        ]);
        return {
          filename: "drawio-av-ip.csv",
          csv: serializeCsv(headers, rows)
        };
      }
      case "cable-pull": {
        const unitLabel = settings.unit;
        const headers = ["Signal Type", "Length", "Qty", `Subtotal (${unitLabel})`, "Unit"];
        const buckets = buildCablePullBuckets(data.cables, data.signalTypes);
        const rows = [];
        for (const bucket of buckets) {
          for (const lenRow of bucket.byLength) {
            rows.push([
              bucket.signalType,
              lenRow.formattedLength,
              lenRow.count,
              lenRow.formattedLength === "Unset" ? 0 : lenRow.subtotalLength,
              unitLabel
            ]);
          }
        }
        return {
          filename: "drawio-av-cable-pull.csv",
          csv: serializeCsv(headers, rows)
        };
      }
      case "cable-run": {
        const headers = [
          "Cable ID",
          "Signal Type",
          "Length",
          "From Equipment",
          "From Port",
          "To Equipment",
          "To Port",
          "Location"
        ];
        const sorted = [...data.cables].sort((a, b) => {
          const idCmp = compareNatural(a.cableId || "", b.cableId || "");
          return idCmp !== 0 ? idCmp : compareNatural(a.signalType, b.signalType);
        });
        const rows = sorted.map((c) => [
          c.cableId,
          c.signalType,
          c.formattedLength || "Unset",
          c.fromEquipment,
          c.fromPort,
          c.toEquipment,
          c.toPort,
          c.locationPath || "Unassigned"
        ]);
        return {
          filename: "drawio-av-cable-run.csv",
          csv: serializeCsv(headers, rows)
        };
      }
      case "dmx-patch": {
        const headers = [
          "FID",
          "Location",
          "Make",
          "Model",
          "DMX Mode",
          "Footprint",
          "Universe",
          "Channel",
          "Address",
          "Range"
        ];
        const fixtures = sortDmxFixtures(
          data.equipment.filter((e) => e.kind === "fixture"),
          settings.dmxScheduleSort
        );
        const rows = fixtures.map((f) => [
          f.fixtureId,
          f.locationPath || "Unassigned",
          f.make,
          f.model,
          f.dmxMode,
          Math.max(1, f.dmxFootprint),
          f.dmxUniverse,
          f.dmxChannel,
          formatDmxAddress(f.dmxUniverse, f.dmxChannel, settings.dmxFormat),
          formatDmxRange(f.dmxUniverse, f.dmxChannel, f.dmxFootprint, settings.dmxFormat)
        ]);
        return {
          filename: "drawio-av-dmx-patch.csv",
          csv: serializeCsv(headers, rows)
        };
      }
    }
  }
  function findScheduleCellsOnPage(graph, settings) {
    const found = /* @__PURE__ */ new Map();
    const cells = graph.getAllPageCells();
    for (const cell of cells) {
      if (!cell.isVertex) continue;
      const kind = detectScheduleKind(cell, settings.cableScheduleMode);
      if (!kind) continue;
      let list = found.get(kind);
      if (!list) {
        list = [];
        found.set(kind, list);
      }
      list.push(cell);
    }
    return found;
  }
  function findNonOverlappingSchedulePoint(graph, preferredWidth) {
    const base = graph.getViewportInsertPoint();
    const defaultParentId = graph.getDefaultParentId();
    const topCells = graph.getAllPageCells().filter((c) => c.isVertex && c.parentId === defaultParentId);
    let x = base.x;
    let y = base.y;
    for (let attempt = 0; attempt < 30; attempt++) {
      const collides = topCells.some(
        (c) => Math.abs(c.geometry.x - x) < 30 && Math.abs(c.geometry.y - y) < 30
      );
      if (!collides) break;
      x += Math.min(60, Math.round(preferredWidth * 0.12));
      y += 40;
    }
    return { x, y };
  }
  function upsertScheduleVertexOnPage(graph, kind, data, settings) {
    return graph.batchTransaction(() => {
      const rendered = renderScheduleHtml(kind, data, settings);
      const existingMap = findScheduleCellsOnPage(graph, settings);
      let matchingCells = existingMap.get(kind) ?? [];
      if (matchingCells.length === 0 && (kind === "cable-pull" || kind === "cable-run")) {
        const legacyCableCells = graph.getAllPageCells().filter(
          (c) => c.isVertex && c.attributes[LEGACY_ATTRS.cableTable] === "true"
        );
        if (legacyCableCells.length > 0) {
          matchingCells = legacyCableCells;
        }
      }
      if (matchingCells.length > 0) {
        const primary = matchingCells[0];
        const extraDuplicates = matchingCells.slice(1).map((c) => c.id);
        if (extraDuplicates.length > 0) {
          graph.removeCells(extraDuplicates, true);
        }
        if (isLegacyScheduleVertex(primary) || primary.childIds.length > 0) {
          const preservedX = primary.geometry.x;
          const preservedY = primary.geometry.y;
          const preservedParent = primary.parentId ?? graph.getDefaultParentId();
          graph.removeCells([primary.id], true);
          const newId = graph.insertVertex({
            parentId: preservedParent,
            label: rendered.html,
            attributes: {
              [AV_ATTRS.schedule]: kind
            },
            style: SCHEDULE_VERTEX_STYLE,
            x: preservedX,
            y: preservedY,
            width: rendered.estimatedWidth,
            height: rendered.estimatedHeight
          });
          graph.updateCellSize(newId);
          return newId;
        }
        graph.setCellData(primary.id, {
          label: rendered.html,
          attributes: {
            [AV_ATTRS.schedule]: kind,
            [LEGACY_ATTRS.bomTable]: null,
            [LEGACY_ATTRS.powerTable]: null,
            [LEGACY_ATTRS.ipTable]: null,
            [LEGACY_ATTRS.cableTable]: null
          }
        });
        graph.setCellStyleString(primary.id, SCHEDULE_VERTEX_STYLE);
        graph.setCellGeometry(
          primary.id,
          {
            width: rendered.estimatedWidth,
            height: rendered.estimatedHeight
          },
          true
        );
        return primary.id;
      }
      const pt = findNonOverlappingSchedulePoint(graph, rendered.estimatedWidth);
      const insertedId = graph.insertVertex({
        label: rendered.html,
        attributes: {
          [AV_ATTRS.schedule]: kind
        },
        style: SCHEDULE_VERTEX_STYLE,
        x: pt.x,
        y: pt.y,
        width: rendered.estimatedWidth,
        height: rendered.estimatedHeight
      });
      graph.updateCellSize(insertedId);
      return insertedId;
    });
  }

  // src/domain/av-engine.ts
  var VALID_VOLTAGES = /* @__PURE__ */ new Set([120, 208, 230, 240]);
  var STOCK_LENGTHS_FT = [3, 6, 10, 15, 25, 50, 75, 100, 150, 200];
  var STOCK_LENGTHS_M = [0.5, 1, 2, 3, 5, 10, 15, 20, 30, 50, 100];
  function parseSettingsFromDiagramAttrs(attrs) {
    const unit = attrs[AV_ATTRS.rootUnit] === "m" ? "m" : "ft";
    const rawVolt = Number(attrs[AV_ATTRS.rootVoltage] ?? 120);
    const nominalVoltage = VALID_VOLTAGES.has(rawVolt) ? rawVolt : 120;
    const dmxFormat = attrs[AV_ATTRS.rootDmxFormat] === "slash" ? "slash" : "dot";
    const autoUpdateSchedules = attrs[AV_ATTRS.rootAutoUpdate] === void 0 ? true : attrs[AV_ATTRS.rootAutoUpdate] !== "0" && attrs[AV_ATTRS.rootAutoUpdate] !== "false";
    const groupByLocation = attrs[AV_ATTRS.rootGroupByLocation] === "1" || attrs[AV_ATTRS.rootGroupByLocation] === "true";
    const dmxScheduleSort = attrs[AV_ATTRS.rootDmxSort] === "fixtureId" ? "fixtureId" : "address";
    const cableScheduleMode = attrs[AV_ATTRS.rootCableMode] === "run" ? "run" : "pull";
    const customSignalTypes = {};
    const rawCustomSignals = attrs[AV_ATTRS.rootCustomSignals];
    if (rawCustomSignals) {
      try {
        const parsed = JSON.parse(rawCustomSignals);
        if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
          for (const val of Object.values(parsed)) {
            const clean = sanitizeSignalTypeStyle(val);
            if (clean) {
              customSignalTypes[clean.key] = clean;
            }
          }
        }
      } catch {
      }
    }
    return {
      unit,
      nominalVoltage,
      dmxFormat,
      autoUpdateSchedules,
      groupByLocation,
      dmxScheduleSort,
      cableScheduleMode,
      customSignalTypes
    };
  }
  function serializeSettingsToDiagramAttrs(settings) {
    return {
      [AV_ATTRS.rootUnit]: settings.unit,
      [AV_ATTRS.rootVoltage]: String(settings.nominalVoltage),
      [AV_ATTRS.rootDmxFormat]: settings.dmxFormat,
      [AV_ATTRS.rootAutoUpdate]: settings.autoUpdateSchedules ? "1" : "0",
      [AV_ATTRS.rootGroupByLocation]: settings.groupByLocation ? "1" : "0",
      [AV_ATTRS.rootDmxSort]: settings.dmxScheduleSort,
      [AV_ATTRS.rootCableMode]: settings.cableScheduleMode,
      [AV_ATTRS.rootCustomSignals]: JSON.stringify(settings.customSignalTypes)
    };
  }
  var AvEngine = class {
    constructor(graph, storage) {
      __publicField(this, "graph");
      __publicField(this, "catalogService");
      __publicField(this, "listeners", /* @__PURE__ */ new Set());
      __publicField(this, "isRefreshingSchedules", false);
      this.graph = graph;
      this.catalogService = new DeviceCatalogService(storage);
    }
    subscribe(listener) {
      this.listeners.add(listener);
      return () => {
        this.listeners.delete(listener);
      };
    }
    notifyExternalGraphChange(options) {
      if (this.isRefreshingSchedules) {
        return;
      }
      if (!options?.isUndoOrRedo) {
        const settings = this.getSettings();
        if (settings.autoUpdateSchedules) {
          const activeKinds = this.getActiveScheduleKindsInternal(settings);
          if (activeKinds.length > 0) {
            this.isRefreshingSchedules = true;
            try {
              const runTx = typeof this.graph.batchPiggybackTransaction === "function" ? this.graph.batchPiggybackTransaction.bind(this.graph) : this.graph.batchTransaction.bind(this.graph);
              runTx(() => {
                this.refreshSchedulesForKinds(activeKinds, settings);
              });
            } finally {
              this.isRefreshingSchedules = false;
            }
          }
        }
      }
      this.emit();
    }
    getSettings() {
      return parseSettingsFromDiagramAttrs(this.graph.getDiagramAttributes());
    }
    updateSettings(patch) {
      const prev = this.getSettings();
      const nextCustomSignals = {
        ...prev.customSignalTypes
      };
      if (patch.customSignalTypes !== void 0) {
        for (const k of Object.keys(nextCustomSignals)) {
          delete nextCustomSignals[k];
        }
        for (const val of Object.values(patch.customSignalTypes)) {
          const clean = sanitizeSignalTypeStyle(val);
          if (clean) {
            nextCustomSignals[clean.key] = clean;
          }
        }
      }
      const next = {
        unit: patch.unit === "m" || patch.unit === "ft" ? patch.unit : prev.unit,
        nominalVoltage: patch.nominalVoltage !== void 0 && VALID_VOLTAGES.has(patch.nominalVoltage) ? patch.nominalVoltage : prev.nominalVoltage,
        dmxFormat: patch.dmxFormat === "dot" || patch.dmxFormat === "slash" ? patch.dmxFormat : prev.dmxFormat,
        autoUpdateSchedules: patch.autoUpdateSchedules !== void 0 ? Boolean(patch.autoUpdateSchedules) : prev.autoUpdateSchedules,
        groupByLocation: patch.groupByLocation !== void 0 ? Boolean(patch.groupByLocation) : prev.groupByLocation,
        dmxScheduleSort: patch.dmxScheduleSort === "address" || patch.dmxScheduleSort === "fixtureId" ? patch.dmxScheduleSort : prev.dmxScheduleSort,
        cableScheduleMode: patch.cableScheduleMode === "pull" || patch.cableScheduleMode === "run" ? patch.cableScheduleMode : prev.cableScheduleMode,
        customSignalTypes: nextCustomSignals
      };
      this.graph.batchTransaction(() => {
        const unitChanged = prev.unit !== next.unit;
        const dmxFormatChanged = prev.dmxFormat !== next.dmxFormat;
        let preScan = null;
        if (unitChanged || dmxFormatChanged) {
          const prevSignals = this.catalogService.getMergedSignalTypes(prev.customSignalTypes);
          preScan = scanActivePage(this.graph, this.catalogService, prev, prevSignals);
        }
        this.graph.setDiagramAttributes(serializeSettingsToDiagramAttrs(next));
        const nextSignals = this.catalogService.getMergedSignalTypes(next.customSignalTypes);
        const signalMap = new Map(
          nextSignals.map((s) => [s.key.toUpperCase(), s])
        );
        if (unitChanged && preScan) {
          for (const cable of preScan.cables) {
            if (cable.lengthValue !== null && cable.lengthValue > 0) {
              const convertedVal = convertLength(cable.lengthValue, prev.unit, next.unit);
              const formatted = formatLength(convertedVal, next.unit);
              syncCableEdgeVisuals(
                this.graph,
                cable.cellId,
                {
                  cableId: cable.cableId,
                  signalType: cable.signalType,
                  formattedLength: formatted,
                  lengthValue: convertedVal,
                  unit: next.unit
                },
                signalMap.get(cable.signalType.toUpperCase())
              );
            }
          }
          for (const eq of preScan.equipment) {
            if (eq.origin === "block") {
              syncEntityShape(this.graph, eq, next);
            }
          }
        }
        if (dmxFormatChanged && preScan) {
          for (const eq of preScan.equipment) {
            if (eq.kind === "fixture") {
              syncEntityShape(this.graph, eq, next);
            }
          }
        }
        const activeKinds = this.getActiveScheduleKindsInternal(next);
        if (activeKinds.length > 0) {
          this.refreshSchedulesForKinds(activeKinds, next);
        }
      });
      this.emit();
      return next;
    }
    getSelectionInspectorState() {
      const rawSelectedIds = this.graph.getSelectedCellIds();
      if (rawSelectedIds.length === 0) {
        return {
          mode: "empty",
          selectedCount: 0,
          cellIds: [],
          mixedFields: []
        };
      }
      const settings = this.getSettings();
      const signalTypes = this.getSignalTypes();
      const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
      const resolvedIds = [];
      const seen = /* @__PURE__ */ new Set();
      for (const rawId of rawSelectedIds) {
        const ownerId = scan.ownerEquipmentIdByChildId.get(rawId) ?? rawId;
        const cell = this.graph.getCell(ownerId);
        if (!cell) continue;
        if (this.isScheduleOrScheduleDescendant(cell, settings.cableScheduleMode)) {
          continue;
        }
        if (!seen.has(ownerId)) {
          seen.add(ownerId);
          resolvedIds.push(ownerId);
        }
      }
      if (resolvedIds.length === 0) {
        return {
          mode: "empty",
          selectedCount: 0,
          cellIds: [],
          mixedFields: []
        };
      }
      const classifications = /* @__PURE__ */ new Set();
      const eqItems = [];
      const cableItems = [];
      for (const id of resolvedIds) {
        const eq = scan.equipmentById.get(id);
        if (eq) {
          classifications.add(eq.kind);
          eqItems.push(eq);
          continue;
        }
        const cable = scan.cableById.get(id);
        if (cable) {
          classifications.add("cable");
          cableItems.push(cable);
          continue;
        }
        const cell = this.graph.getCell(id);
        if (cell?.isEdge) {
          classifications.add("cable");
        } else {
          classifications.add("unprovisioned");
        }
      }
      if (classifications.size > 1) {
        return {
          mode: "heterogeneous",
          selectedCount: resolvedIds.length,
          cellIds: resolvedIds,
          mixedFields: []
        };
      }
      const soleKind = Array.from(classifications)[0];
      if (soleKind === "unprovisioned") {
        return {
          mode: "unprovisioned",
          selectedCount: resolvedIds.length,
          cellIds: resolvedIds,
          mixedFields: []
        };
      }
      if (soleKind === "cable") {
        const mixedFields2 = [];
        const first2 = cableItems[0];
        if (!first2) {
          return {
            mode: "cable",
            selectedCount: resolvedIds.length,
            cellIds: resolvedIds,
            mixedFields: [],
            cableValues: { cableId: "", signalType: "OTHER", lengthInput: "" }
          };
        }
        const allSame = (getter) => cableItems.every((c) => getter(c) === getter(first2));
        const sameCableId = allSame((c) => c.cableId);
        if (!sameCableId) mixedFields2.push("cableId");
        const sameSignal = allSame((c) => c.signalType);
        if (!sameSignal) mixedFields2.push("signalType");
        const sameLength = allSame((c) => c.formattedLength);
        if (!sameLength) mixedFields2.push("lengthInput");
        return {
          mode: "cable",
          selectedCount: cableItems.length,
          cellIds: resolvedIds,
          mixedFields: mixedFields2,
          cableValues: {
            cableId: sameCableId ? first2.cableId : "",
            signalType: sameSignal ? first2.signalType : "",
            lengthInput: sameLength ? first2.formattedLength : ""
          }
        };
      }
      const mixedFields = [];
      const first = eqItems[0];
      const allSameEq = (getter) => eqItems.every((e) => getter(e) === getter(first));
      const checkEqField = (fieldName, getter) => {
        const same = allSameEq(getter);
        if (!same) mixedFields.push(fieldName);
        return same;
      };
      const sameRole = checkEqField("role", (e) => e.role);
      const sameMake = checkEqField("make", (e) => e.make);
      const sameModel = checkEqField("model", (e) => e.model);
      const sameWatts = checkEqField("wattage", (e) => e.wattage);
      const sameWeight = checkEqField("weight", (e) => e.weight);
      const sameIp = checkEqField("ip", (e) => e.ip);
      const sameColor = checkEqField("laneColor", (e) => e.laneColor);
      const sameCaption = checkEqField("showCaption", (e) => e.showCaption);
      const sameOrigin = checkEqField("origin", (e) => e.origin);
      const originVal = sameOrigin ? first.origin : "mixed";
      const equipmentValues = {
        role: sameRole ? first.role : "",
        make: sameMake ? first.make : "",
        model: sameModel ? first.model : "",
        wattage: sameWatts ? String(first.wattage) : "",
        weight: sameWeight ? String(first.weight) : "",
        ip: sameIp ? first.ip : "",
        laneColor: sameColor ? first.laneColor : "#f5f5f5",
        showCaption: sameCaption ? first.showCaption : false,
        origin: originVal,
        portsIn: eqItems.length === 1 ? first.portsIn.map((p) => ({ ...p })) : [],
        portsOut: eqItems.length === 1 ? first.portsOut.map((p) => ({ ...p })) : []
      };
      if (soleKind === "equipment") {
        return {
          mode: "equipment",
          selectedCount: eqItems.length,
          cellIds: resolvedIds,
          mixedFields,
          equipmentValues
        };
      }
      const sameFid = checkEqField("fixtureId", (e) => e.fixtureId);
      const sameDmxMode = checkEqField("dmxMode", (e) => e.dmxMode);
      const sameFootprint = checkEqField("dmxFootprint", (e) => e.dmxFootprint);
      const sameUniverse = checkEqField("dmxUniverse", (e) => e.dmxUniverse);
      const sameChannel = checkEqField("dmxChannel", (e) => e.dmxChannel);
      return {
        mode: "fixture",
        selectedCount: eqItems.length,
        cellIds: resolvedIds,
        mixedFields,
        equipmentValues,
        fixtureValues: {
          fixtureId: sameFid ? first.fixtureId : "",
          dmxMode: sameDmxMode ? first.dmxMode : "",
          dmxFootprint: sameFootprint ? String(first.dmxFootprint) : "",
          dmxUniverse: sameUniverse ? String(first.dmxUniverse) : "",
          dmxChannel: sameChannel ? String(first.dmxChannel) : ""
        }
      };
    }
    provisionSelection(kind, groupFirst = false) {
      const settings = this.getSettings();
      const selectedIds = this.graph.getSelectedCellIds();
      if (selectedIds.length === 0) return 0;
      const candidateCells = selectedIds.map((id) => this.graph.getCell(id)).filter(
        (c) => c !== null && c.isVertex && !c.attributes[AV_ATTRS.part] && !this.isScheduleOrScheduleDescendant(c, settings.cableScheduleMode)
      );
      if (candidateCells.length === 0) return 0;
      let provisionedCount = 0;
      this.graph.batchTransaction(() => {
        const usedFids = kind === "fixture" ? new Set(
          this.getFixtures().map((f) => f.fixtureId.trim().toLowerCase()).filter(Boolean)
        ) : /* @__PURE__ */ new Set();
        if (groupFirst) {
          const targetId = candidateCells.length > 1 ? this.graph.groupCells(candidateCells.map((c) => c.id)) : candidateCells[0].id;
          stripDecorativeChildrenMetadata(this.graph, targetId);
          const targetCell = this.graph.getCell(targetId);
          if (targetCell) {
            this.provisionSingleCustomVertex(targetCell, kind, settings, usedFids);
            this.graph.setSelectedCellIds([targetId]);
            provisionedCount = 1;
          }
        } else {
          for (const cell of candidateCells) {
            if (cell.childIds.length > 0 && cell.attributes[AV_ATTRS.origin] !== "block") {
              stripDecorativeChildrenMetadata(this.graph, cell.id);
            }
            const fresh = this.graph.getCell(cell.id);
            if (fresh) {
              this.provisionSingleCustomVertex(fresh, kind, settings, usedFids);
              provisionedCount += 1;
            }
          }
        }
        this.autoRefreshSchedulesIfEnabled(settings);
      });
      if (provisionedCount > 0) {
        this.emit();
      }
      return provisionedCount;
    }
    applyEquipmentPatch(cellIds, patch) {
      if (cellIds.length === 0) return;
      const settings = this.getSettings();
      const signalTypes = this.getSignalTypes();
      const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
      this.graph.batchTransaction(() => {
        for (const rawId of cellIds) {
          const targetId = scan.ownerEquipmentIdByChildId.get(rawId) ?? rawId;
          const existing = scan.equipmentById.get(targetId);
          if (!existing) continue;
          const nextMake = patch.make !== void 0 ? patch.make.trim() : existing.make;
          const nextModel = patch.model !== void 0 ? patch.model.trim() : existing.model;
          let nextDmxMode = patch.dmxMode !== void 0 ? patch.dmxMode.trim() : existing.dmxMode;
          let nextFootprint = patch.dmxFootprint !== void 0 && Number.isFinite(patch.dmxFootprint) ? Math.max(1, Math.trunc(patch.dmxFootprint)) : existing.dmxFootprint;
          if (patch.dmxMode !== void 0 && patch.dmxFootprint === void 0 && existing.kind === "fixture") {
            const profile = this.catalogService.findProfileByModel(nextModel, nextMake);
            const matchedMode = profile?.dmxModes?.find(
              (m) => m.name.toLowerCase() === nextDmxMode.toLowerCase()
            );
            if (matchedMode) {
              nextFootprint = Math.max(1, Math.trunc(matchedMode.footprint));
              nextDmxMode = matchedMode.name;
            }
          }
          const updated = {
            ...existing,
            role: patch.role !== void 0 ? patch.role : existing.role,
            make: nextMake,
            model: nextModel,
            wattage: patch.wattage !== void 0 && Number.isFinite(patch.wattage) ? Math.max(0, Math.round(patch.wattage * 100) / 100) : existing.wattage,
            weight: patch.weight !== void 0 && Number.isFinite(patch.weight) ? Math.max(0, Math.round(patch.weight * 100) / 100) : existing.weight,
            ip: patch.ip !== void 0 ? patch.ip.trim() : existing.ip,
            laneColor: patch.laneColor !== void 0 ? patch.laneColor : existing.laneColor,
            showCaption: patch.showCaption !== void 0 ? patch.showCaption : existing.showCaption,
            fixtureId: patch.fixtureId !== void 0 ? patch.fixtureId.trim() : existing.fixtureId,
            dmxMode: nextDmxMode,
            dmxFootprint: existing.kind === "fixture" ? Math.max(1, nextFootprint) : 0,
            dmxUniverse: patch.dmxUniverse !== void 0 && Number.isFinite(patch.dmxUniverse) ? Math.trunc(patch.dmxUniverse) : existing.dmxUniverse,
            dmxChannel: patch.dmxChannel !== void 0 && Number.isFinite(patch.dmxChannel) ? Math.trunc(patch.dmxChannel) : existing.dmxChannel
          };
          syncEntityShape(this.graph, updated, settings);
        }
        this.autoRefreshSchedulesIfEnabled(settings);
      });
      this.emit();
    }
    applyCablePatch(cellIds, patch) {
      if (cellIds.length === 0) return;
      const settings = this.getSettings();
      const signalTypes = this.getSignalTypes();
      const signalMap = new Map(
        signalTypes.map((s) => [s.key.toUpperCase(), s])
      );
      const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
      this.graph.batchTransaction(() => {
        for (const cellId of cellIds) {
          const cell = this.graph.getCell(cellId);
          if (!cell || !cell.isEdge) continue;
          const currentCable = scan.cableById.get(cellId);
          const nextCableId = patch.cableId !== void 0 ? patch.cableId.trim() : currentCable?.cableId ?? "";
          let nextSignalType = currentCable?.signalType ?? "OTHER";
          if (patch.signalType !== void 0) {
            const requested = patch.signalType.trim();
            const matched = signalMap.get(requested.toUpperCase());
            nextSignalType = matched ? matched.key : requested.toUpperCase() || "OTHER";
          }
          let nextLengthValue = currentCable?.lengthValue ?? null;
          let nextFormattedLength = currentCable?.formattedLength ?? "";
          if (patch.lengthInput !== void 0) {
            const trimmedLen = patch.lengthInput.trim();
            if (trimmedLen === "") {
              nextLengthValue = null;
              nextFormattedLength = "";
            } else {
              const parsed = parseLengthInput(trimmedLen, settings.unit);
              if (parsed) {
                nextLengthValue = convertLength(parsed.value, parsed.unit, settings.unit);
                nextFormattedLength = formatLength(nextLengthValue, settings.unit);
              }
            }
          }
          const matchedStyle = patch.signalType !== void 0 || currentCable !== void 0 ? signalMap.get(nextSignalType.toUpperCase()) : void 0;
          syncCableEdgeVisuals(
            this.graph,
            cellId,
            {
              cableId: nextCableId,
              signalType: nextSignalType,
              formattedLength: nextFormattedLength,
              lengthValue: nextLengthValue,
              unit: settings.unit
            },
            matchedStyle
          );
        }
        this.autoRefreshSchedulesIfEnabled(settings);
      });
      this.emit();
    }
    updateEquipmentPorts(cellId, portsIn, portsOut) {
      const settings = this.getSettings();
      const signalTypes = this.getSignalTypes();
      const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
      const targetId = scan.ownerEquipmentIdByChildId.get(cellId) ?? cellId;
      const entity = scan.equipmentById.get(targetId);
      if (!entity) return;
      this.graph.batchTransaction(() => {
        if (entity.origin === "block") {
          syncBlockPortsNonDestructive(this.graph, targetId, portsIn, portsOut);
        } else {
          syncEntityShape(
            this.graph,
            {
              ...entity,
              portsIn: portsIn.map((p) => ({ ...p, direction: "in" })),
              portsOut: portsOut.map((p) => ({ ...p, direction: "out" }))
            },
            settings
          );
        }
        this.autoRefreshSchedulesIfEnabled(settings);
      });
      this.emit();
    }
    getCatalog() {
      return this.catalogService.getCatalog();
    }
    saveProfile(profile) {
      const saved = this.catalogService.saveProfile(profile);
      this.emit();
      return saved;
    }
    deleteProfile(profileId) {
      this.catalogService.deleteProfile(profileId);
      this.emit();
    }
    resetBuiltInProfiles() {
      this.catalogService.resetBuiltInProfiles();
      this.emit();
    }
    exportCatalogJson() {
      return this.catalogService.exportCatalogJson();
    }
    importCatalogJson(jsonText, mode = "merge") {
      const res = this.catalogService.importCatalogJson(jsonText, mode);
      this.emit();
      return res;
    }
    placeFromProfile(profileId, options) {
      const profile = this.catalogService.getProfileById(profileId);
      if (!profile) return null;
      const settings = this.getSettings();
      const pt = this.getStaggeredCanvasPoint();
      const portsIn = profile.portsIn.map((name, i) => ({
        id: `in-${i + 1}`,
        name,
        direction: "in"
      }));
      const portsOut = profile.portsOut.map((name, i) => ({
        id: `out-${i + 1}`,
        name,
        direction: "out"
      }));
      let insertedId = "";
      this.graph.batchTransaction(() => {
        if (profile.kind === "fixture") {
          const modes = profile.dmxModes ?? [{ name: "Standard", footprint: 1 }];
          const requestedMode = options?.dmxMode ?? profile.defaultDmxMode ?? modes[0].name;
          const activeMode = modes.find((m) => m.name.toLowerCase() === requestedMode.toLowerCase()) ?? modes[0];
          const existingFixtures = this.getFixtures();
          const usedFids = new Set(
            existingFixtures.map((f) => f.fixtureId.trim().toLowerCase()).filter(Boolean)
          );
          const nextFid = this.allocateNextFixtureId(usedFids);
          insertedId = insertGeneratedFixtureSymbol(
            this.graph,
            {
              x: pt.x,
              y: pt.y,
              shapeKind: profile.fixtureShape ?? "ellipse",
              role: profile.defaultRole || profile.model,
              make: profile.make,
              model: profile.model,
              wattage: profile.wattage,
              weight: profile.weight,
              ip: "",
              fillColor: profile.color || "#dae8fc",
              strokeColor: profile.strokeColor,
              portsIn,
              portsOut,
              fixtureId: nextFid,
              dmxMode: activeMode.name,
              dmxFootprint: activeMode.footprint,
              dmxUniverse: 1,
              dmxChannel: 1
            },
            settings
          );
        } else {
          insertedId = insertGeneratedEquipmentBlock(
            this.graph,
            {
              x: pt.x,
              y: pt.y,
              role: profile.defaultRole || profile.model,
              make: profile.make,
              model: profile.model,
              wattage: profile.wattage,
              weight: profile.weight,
              ip: "",
              laneColor: profile.color || "#f5f5f5",
              portsIn,
              portsOut
            },
            settings
          );
        }
        this.graph.setSelectedCellIds([insertedId]);
        this.autoRefreshSchedulesIfEnabled(settings);
      });
      this.emit();
      return insertedId;
    }
    buildCustomEquipmentBlock(input) {
      const settings = this.getSettings();
      const pt = this.getStaggeredCanvasPoint();
      const portsIn = this.parsePortShorthand(input.portsInText, "in");
      const portsOut = this.parsePortShorthand(input.portsOutText, "out");
      if (input.saveToCatalog && input.model.trim()) {
        this.catalogService.saveProfile({
          category: input.category ?? "other",
          kind: "equipment",
          make: input.make.trim(),
          model: input.model.trim(),
          defaultRole: input.role.trim() || input.model.trim(),
          wattage: Math.max(0, Number(input.wattage) || 0),
          weight: Math.max(0, Number(input.weight) || 0),
          color: input.laneColor || "#f5f5f5",
          portsIn: portsIn.map((p) => p.name),
          portsOut: portsOut.map((p) => p.name),
          builtIn: false
        });
      }
      let insertedId = "";
      this.graph.batchTransaction(() => {
        insertedId = insertGeneratedEquipmentBlock(
          this.graph,
          {
            x: pt.x,
            y: pt.y,
            role: input.role.trim() || input.model.trim() || "Equipment",
            make: input.make.trim(),
            model: input.model.trim(),
            wattage: Math.max(0, Number(input.wattage) || 0),
            weight: Math.max(0, Number(input.weight) || 0),
            ip: input.ip?.trim() ?? "",
            laneColor: input.laneColor || "#f5f5f5",
            portsIn,
            portsOut
          },
          settings
        );
        this.graph.setSelectedCellIds([insertedId]);
        this.autoRefreshSchedulesIfEnabled(settings);
      });
      this.emit();
      return insertedId;
    }
    syncCanvasFromProfile(profileId) {
      const profile = this.catalogService.getProfileById(profileId);
      if (!profile) return 0;
      const settings = this.getSettings();
      const signalTypes = this.getSignalTypes();
      const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
      const targetModel = profile.model.trim().toLowerCase();
      const targetMake = profile.make.trim().toLowerCase();
      const matchingEntities = scan.equipment.filter((e) => {
        if (e.model.trim().toLowerCase() !== targetModel) return false;
        if (targetMake && e.make.trim() && e.make.trim().toLowerCase() !== targetMake) {
          return false;
        }
        return true;
      });
      if (matchingEntities.length === 0) return 0;
      const reconcilePortSpecsPreservingIds = (existing, profileNames, direction) => {
        const usedIds = /* @__PURE__ */ new Set();
        return profileNames.map((name, idx) => {
          const bySameIndex = existing[idx];
          const bySameName = existing.find(
            (p) => p.name.toLowerCase() === name.toLowerCase() && !usedIds.has(p.id)
          );
          const chosen = bySameName ?? (bySameIndex && !usedIds.has(bySameIndex.id) ? bySameIndex : void 0);
          let id = chosen ? chosen.id : `${direction}-sync-${idx + 1}`;
          while (usedIds.has(id)) {
            id = `${id}-${idx + 1}`;
          }
          usedIds.add(id);
          return {
            id,
            name,
            direction
          };
        });
      };
      this.graph.batchTransaction(() => {
        for (const entity of matchingEntities) {
          const syncedPortsIn = reconcilePortSpecsPreservingIds(
            entity.portsIn,
            profile.portsIn,
            "in"
          );
          const syncedPortsOut = reconcilePortSpecsPreservingIds(
            entity.portsOut,
            profile.portsOut,
            "out"
          );
          let nextMode = entity.dmxMode;
          let nextFootprint = entity.dmxFootprint;
          if (entity.kind === "fixture" && profile.dmxModes && profile.dmxModes.length > 0) {
            const matchedMode = profile.dmxModes.find(
              (m) => m.name.toLowerCase() === entity.dmxMode.toLowerCase()
            ) ?? profile.dmxModes.find(
              (m) => m.name === profile.defaultDmxMode
            ) ?? profile.dmxModes[0];
            nextMode = matchedMode.name;
            nextFootprint = matchedMode.footprint;
          }
          syncEntityShape(
            this.graph,
            {
              ...entity,
              make: profile.make,
              model: profile.model,
              wattage: profile.wattage,
              weight: profile.weight,
              laneColor: profile.color || entity.laneColor,
              portsIn: syncedPortsIn,
              portsOut: syncedPortsOut,
              dmxMode: nextMode,
              dmxFootprint: nextFootprint
            },
            settings
          );
        }
        this.autoRefreshSchedulesIfEnabled(settings);
      });
      this.emit();
      return matchingEntities.length;
    }
    parsePortShorthand(portText, direction) {
      return parsePortShorthandText(portText, direction);
    }
    getEquipmentList() {
      const settings = this.getSettings();
      const signalTypes = this.getSignalTypes();
      return scanActivePage(this.graph, this.catalogService, settings, signalTypes).equipment;
    }
    getFixtures() {
      return this.getEquipmentList().filter((e) => e.kind === "fixture");
    }
    getCables() {
      const settings = this.getSettings();
      const signalTypes = this.getSignalTypes();
      return scanActivePage(this.graph, this.catalogService, settings, signalTypes).cables;
    }
    getCablePullBuckets() {
      const settings = this.getSettings();
      const signalTypes = this.getSignalTypes();
      const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
      return buildCablePullBuckets(scan.cables, signalTypes);
    }
    getSignalTypes() {
      const settings = this.getSettings();
      return this.catalogService.getMergedSignalTypes(settings.customSignalTypes);
    }
    saveCustomSignalType(style) {
      const clean = sanitizeSignalTypeStyle(style);
      if (!clean) {
        throw new Error("Invalid Signal Type style specification.");
      }
      const settings = this.getSettings();
      const isBuiltIn = BUILT_IN_SIGNAL_TYPES.some((b) => b.key === clean.key);
      const nextCustom = {
        ...settings.customSignalTypes,
        [clean.key]: { ...clean, builtIn: isBuiltIn }
      };
      this.graph.batchTransaction(() => {
        const updatedSettings = this.updateSettings({ customSignalTypes: nextCustom });
        const mergedSignals = this.catalogService.getMergedSignalTypes(
          updatedSettings.customSignalTypes
        );
        const updatedStyle = mergedSignals.find((s) => s.key === clean.key);
        if (updatedStyle) {
          const scan = scanActivePage(
            this.graph,
            this.catalogService,
            updatedSettings,
            mergedSignals
          );
          for (const cable of scan.cables) {
            if (cable.signalType.toUpperCase() === clean.key) {
              syncCableEdgeVisuals(
                this.graph,
                cable.cellId,
                {
                  cableId: cable.cableId,
                  signalType: cable.signalType,
                  formattedLength: cable.formattedLength,
                  lengthValue: cable.lengthValue,
                  unit: updatedSettings.unit
                },
                updatedStyle
              );
            }
          }
        }
      });
      this.emit();
    }
    deleteCustomSignalType(key) {
      const normKey = key.trim().toUpperCase();
      if (!normKey) return;
      const settings = this.getSettings();
      if (!(normKey in settings.customSignalTypes)) return;
      const nextCustom = { ...settings.customSignalTypes };
      delete nextCustom[normKey];
      this.updateSettings({ customSignalTypes: nextCustom });
    }
    getStockLengthPresets() {
      const settings = this.getSettings();
      return settings.unit === "m" ? [...STOCK_LENGTHS_M] : [...STOCK_LENGTHS_FT];
    }
    applyStockLengthToSelection(lengthInDiagramUnit) {
      if (!Number.isFinite(lengthInDiagramUnit) || lengthInDiagramUnit <= 0) {
        return 0;
      }
      const settings = this.getSettings();
      const edgeIds = this.graph.getSelectedCellIds().filter((id) => this.graph.getCell(id)?.isEdge === true);
      if (edgeIds.length === 0) return 0;
      this.applyCablePatch(edgeIds, {
        lengthInput: `${lengthInDiagramUnit}${settings.unit}`
      });
      return edgeIds.length;
    }
    autoNumberSelectedCables(prefix, startNumber) {
      const edgeIds = this.graph.getSelectedCellIds().filter((id) => this.graph.getCell(id)?.isEdge === true);
      if (edgeIds.length === 0) return 0;
      const settings = this.getSettings();
      const signalTypes = this.getSignalTypes();
      const signalMap = new Map(
        signalTypes.map((s) => [s.key.toUpperCase(), s])
      );
      const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
      const start = Number.isFinite(startNumber) ? Math.trunc(startNumber) : 1;
      this.graph.batchTransaction(() => {
        edgeIds.forEach((edgeId, idx) => {
          const currentCable = scan.cableById.get(edgeId);
          const nextSignalType = currentCable?.signalType ?? "OTHER";
          syncCableEdgeVisuals(
            this.graph,
            edgeId,
            {
              cableId: `${prefix}${start + idx}`,
              signalType: nextSignalType,
              formattedLength: currentCable?.formattedLength ?? "",
              lengthValue: currentCable?.lengthValue ?? null,
              unit: settings.unit
            },
            currentCable ? signalMap.get(nextSignalType.toUpperCase()) : void 0
          );
        });
        this.autoRefreshSchedulesIfEnabled(settings);
      });
      this.emit();
      return edgeIds.length;
    }
    autoTagNewEdges(edgeIds, signalTypeKey, defaultLengthInput) {
      const validEdgeIds = edgeIds.filter((id) => this.graph.getCell(id)?.isEdge === true);
      if (validEdgeIds.length === 0) return;
      const patch = {
        signalType: signalTypeKey
      };
      if (defaultLengthInput !== void 0 && defaultLengthInput.trim() !== "") {
        patch.lengthInput = defaultLengthInput;
      }
      this.applyCablePatch(validEdgeIds, patch);
    }
    selectAndHighlightCables(signalType, formattedLength) {
      const targetSig = signalType.trim().toUpperCase();
      const cables = this.getCables();
      const matchedIds = cables.filter((c) => {
        if (c.signalType.toUpperCase() !== targetSig) return false;
        if (formattedLength === void 0) return true;
        const cLen = c.formattedLength || "Unset";
        return cLen === formattedLength;
      }).map((c) => c.cellId);
      this.selectAndHighlightCells(matchedIds);
      return matchedIds.length;
    }
    autoNumberLightingIds(options) {
      const settings = this.getSettings();
      const signalTypes = this.getSignalTypes();
      const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
      const selectedIds = this.graph.getSelectedCellIds();
      const allFixtures = scan.equipment.filter((e) => e.kind === "fixture");
      const targetFixtures = resolveTargetFixtures(
        allFixtures,
        selectedIds,
        scan.ownerEquipmentIdByChildId
      );
      if (targetFixtures.length === 0) return 0;
      let count = 0;
      this.graph.batchTransaction(() => {
        count = executeAutoNumberLightingIds(
          this.graph,
          targetFixtures,
          selectedIds,
          options,
          settings
        );
        this.autoRefreshSchedulesIfEnabled(settings);
      });
      this.emit();
      return count;
    }
    autoPatchDmx(options) {
      const settings = this.getSettings();
      const signalTypes = this.getSignalTypes();
      const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
      const selectedIds = this.graph.getSelectedCellIds();
      const allFixtures = scan.equipment.filter((e) => e.kind === "fixture");
      const targetFixtures = resolveTargetFixtures(
        allFixtures,
        selectedIds,
        scan.ownerEquipmentIdByChildId
      );
      if (targetFixtures.length === 0) return 0;
      let count = 0;
      this.graph.batchTransaction(() => {
        count = executeAutoPatchDmx(
          this.graph,
          targetFixtures,
          selectedIds,
          options,
          settings
        );
        this.autoRefreshSchedulesIfEnabled(settings);
      });
      this.emit();
      return count;
    }
    runAudit() {
      const settings = this.getSettings();
      const signalTypes = this.getSignalTypes();
      const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
      return auditDiagramEntities(scan.equipment, scan.cables, settings);
    }
    selectAndHighlightCells(cellIds) {
      this.graph.setSelectedCellIds(cellIds);
      if (cellIds.length > 0) {
        this.graph.highlightCells(cellIds, "#ef4444");
      } else {
        this.graph.clearHighlights();
      }
      this.emit();
    }
    getActiveScheduleKinds() {
      return this.getActiveScheduleKindsInternal(this.getSettings());
    }
    insertOrRefreshSchedule(kind) {
      const settings = this.getSettings();
      const signalTypes = this.getSignalTypes();
      const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
      const scheduleCellId = upsertScheduleVertexOnPage(
        this.graph,
        kind,
        {
          equipment: scan.equipment,
          cables: scan.cables,
          signalTypes
        },
        settings
      );
      this.emit();
      return scheduleCellId;
    }
    refreshAllActiveSchedules() {
      const settings = this.getSettings();
      const activeKinds = this.getActiveScheduleKindsInternal(settings);
      if (activeKinds.length === 0) return;
      this.graph.batchTransaction(() => {
        this.refreshSchedulesForKinds(activeKinds, settings);
      });
      this.emit();
    }
    exportScheduleCsv(kind) {
      const settings = this.getSettings();
      const signalTypes = this.getSignalTypes();
      const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
      return renderScheduleCsv(
        kind,
        {
          equipment: scan.equipment,
          cables: scan.cables,
          signalTypes
        },
        settings
      );
    }
    getActiveScheduleKindsInternal(settings) {
      const map = findScheduleCellsOnPage(this.graph, settings);
      return Array.from(map.keys());
    }
    refreshSchedulesForKinds(kinds, settings) {
      if (kinds.length === 0) return;
      const signalTypes = this.catalogService.getMergedSignalTypes(settings.customSignalTypes);
      const scan = scanActivePage(this.graph, this.catalogService, settings, signalTypes);
      for (const kind of kinds) {
        upsertScheduleVertexOnPage(
          this.graph,
          kind,
          {
            equipment: scan.equipment,
            cables: scan.cables,
            signalTypes
          },
          settings
        );
      }
    }
    autoRefreshSchedulesIfEnabled(settings) {
      if (!settings.autoUpdateSchedules) return;
      const activeKinds = this.getActiveScheduleKindsInternal(settings);
      if (activeKinds.length > 0) {
        this.refreshSchedulesForKinds(activeKinds, settings);
      }
    }
    isScheduleOrScheduleDescendant(cell, cableScheduleMode) {
      let curr = cell;
      const visited = /* @__PURE__ */ new Set();
      while (curr && !visited.has(curr.id)) {
        visited.add(curr.id);
        if (detectScheduleKind(curr, cableScheduleMode) !== null) {
          return true;
        }
        curr = curr.parentId ? this.graph.getCell(curr.parentId) : null;
      }
      return false;
    }
    allocateNextFixtureId(usedLowercaseFids) {
      let candidate = Math.max(1, usedLowercaseFids.size + 1);
      while (usedLowercaseFids.has(String(candidate))) {
        candidate += 1;
      }
      const assigned = String(candidate);
      usedLowercaseFids.add(assigned);
      return assigned;
    }
    provisionSingleCustomVertex(cell, kind, settings, usedLowercaseFids) {
      const plainText = stripHtmlToText(cell.attributes[AV_ATTRS.label] ?? cell.valueText);
      const existingOrigin = cell.attributes[AV_ATTRS.origin];
      const origin = existingOrigin === "block" || existingOrigin === "symbol" ? existingOrigin : "custom";
      let resolvedFixtureId = "";
      if (kind === "fixture") {
        const explicitFid = cell.attributes[AV_ATTRS.fixtureId]?.trim() ?? "";
        if (explicitFid) {
          resolvedFixtureId = explicitFid;
          usedLowercaseFids?.add(explicitFid.toLowerCase());
        } else if (usedLowercaseFids) {
          resolvedFixtureId = this.allocateNextFixtureId(usedLowercaseFids);
        } else {
          resolvedFixtureId = "1";
        }
      }
      const entity = {
        cellId: cell.id,
        kind,
        origin,
        role: cell.attributes[AV_ATTRS.role] ?? (kind === "equipment" ? plainText : ""),
        make: cell.attributes[AV_ATTRS.make] ?? "",
        model: cell.attributes[AV_ATTRS.model] ?? (kind === "fixture" ? plainText || "Custom Fixture" : ""),
        wattage: Math.max(0, Number(cell.attributes[AV_ATTRS.wattage] ?? 0) || 0),
        weight: Math.max(0, Number(cell.attributes[AV_ATTRS.weight] ?? 0) || 0),
        ip: cell.attributes[AV_ATTRS.ip] ?? "",
        laneColor: cell.attributes[AV_ATTRS.laneColor] || cell.styleMap["fillColor"] || "#f5f5f5",
        showCaption: cell.attributes[AV_ATTRS.caption] === "1",
        portsIn: [],
        portsOut: [],
        locationPath: "Unassigned",
        x: cell.geometry.x,
        y: cell.geometry.y,
        fixtureId: resolvedFixtureId,
        dmxMode: kind === "fixture" ? cell.attributes[AV_ATTRS.dmxMode] || "Standard" : "",
        dmxFootprint: kind === "fixture" ? Math.max(1, Math.trunc(Number(cell.attributes[AV_ATTRS.dmxFootprint] ?? 1) || 1)) : 0,
        dmxUniverse: kind === "fixture" ? Math.max(1, Math.trunc(Number(cell.attributes[AV_ATTRS.dmxUniverse] ?? 1) || 1)) : 0,
        dmxChannel: kind === "fixture" ? Math.max(1, Math.trunc(Number(cell.attributes[AV_ATTRS.dmxChannel] ?? 1) || 1)) : 0
      };
      syncEntityShape(this.graph, entity, settings);
    }
    getStaggeredCanvasPoint() {
      const base = this.graph.getViewportInsertPoint();
      const defaultParentId = this.graph.getDefaultParentId();
      const topVertices = this.graph.getAllPageCells().filter((c) => c.isVertex && c.parentId === defaultParentId);
      let x = base.x;
      let y = base.y;
      for (let attempt = 0; attempt < 25; attempt++) {
        const collides = topVertices.some(
          (c) => Math.abs(c.geometry.x - x) < 20 && Math.abs(c.geometry.y - y) < 20
        );
        if (!collides) break;
        x += 30;
        y += 30;
      }
      return { x, y };
    }
    emit() {
      for (const listener of this.listeners) {
        try {
          listener();
        } catch {
        }
      }
    }
  };

  // src/ui/dom.ts
  var idCounter = 0;
  function uid(prefix = "av-ui") {
    idCounter += 1;
    return `${prefix}-${idCounter}`;
  }
  function appendChildren(parent, children) {
    for (const child of children) {
      if (child === null || child === void 0 || typeof child === "boolean") {
        continue;
      }
      if (Array.isArray(child)) {
        appendChildren(parent, child);
      } else if (child instanceof Node) {
        parent.appendChild(child);
      } else {
        parent.appendChild(document.createTextNode(String(child)));
      }
    }
  }
  function h(tag, attrs, ...children) {
    const element = document.createElement(tag);
    if (attrs) {
      if (attrs.id !== void 0) element.id = attrs.id;
      if (attrs.className !== void 0) element.className = attrs.className;
      if (attrs.title !== void 0) element.title = attrs.title;
      if (attrs.hidden !== void 0) element.hidden = attrs.hidden;
      if (attrs.tabIndex !== void 0) element.tabIndex = attrs.tabIndex;
      if (attrs.role !== void 0) element.setAttribute("role", attrs.role);
      if (attrs.style !== void 0) {
        if (typeof attrs.style === "string") {
          element.style.cssText = attrs.style;
        } else {
          Object.assign(element.style, attrs.style);
        }
      }
      if (attrs.htmlFor !== void 0 && element instanceof HTMLLabelElement) {
        element.htmlFor = attrs.htmlFor;
      }
      if (attrs.open !== void 0 && element instanceof HTMLDetailsElement) {
        element.open = attrs.open;
      }
      if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement || element instanceof HTMLButtonElement || element instanceof HTMLOptionElement) {
        if (attrs.disabled !== void 0 && !(element instanceof HTMLOptionElement)) {
          element.disabled = attrs.disabled;
        }
        if (attrs.name !== void 0 && !(element instanceof HTMLOptionElement)) {
          element.name = attrs.name;
        }
      }
      if (element instanceof HTMLButtonElement) {
        element.type = attrs.type ?? "button";
      } else if (element instanceof HTMLInputElement && attrs.type !== void 0) {
        element.type = attrs.type;
      }
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement || element instanceof HTMLOptionElement) {
        if (attrs.value !== void 0) {
          element.value = attrs.value;
        }
      }
      if (element instanceof HTMLInputElement) {
        if (attrs.placeholder !== void 0) element.placeholder = attrs.placeholder;
        if (attrs.checked !== void 0) element.checked = attrs.checked;
        if (attrs.readOnly !== void 0) element.readOnly = attrs.readOnly;
        if (attrs.required !== void 0) element.required = attrs.required;
        if (attrs.min !== void 0) element.min = String(attrs.min);
        if (attrs.max !== void 0) element.max = String(attrs.max);
        if (attrs.step !== void 0) element.step = String(attrs.step);
        if (attrs.accept !== void 0) element.accept = attrs.accept;
      }
      if (element instanceof HTMLTextAreaElement) {
        if (attrs.placeholder !== void 0) element.placeholder = attrs.placeholder;
        if (attrs.readOnly !== void 0) element.readOnly = attrs.readOnly;
        if (attrs.required !== void 0) element.required = attrs.required;
        if (attrs.rows !== void 0) element.rows = attrs.rows;
      }
      if (element instanceof HTMLOptionElement && attrs.selected !== void 0) {
        element.selected = attrs.selected;
      }
      if (attrs.dataset) {
        for (const [k, v] of Object.entries(attrs.dataset)) {
          if (v !== void 0) {
            element.dataset[k] = v;
          }
        }
      }
      if (attrs.aria) {
        for (const [k, v] of Object.entries(attrs.aria)) {
          if (v !== void 0) {
            element.setAttribute(`aria-${k}`, String(v));
          }
        }
      }
      const htmlEl = element;
      if (attrs.onClick) htmlEl.addEventListener("click", attrs.onClick);
      if (attrs.onInput) htmlEl.addEventListener("input", attrs.onInput);
      if (attrs.onChange) htmlEl.addEventListener("change", attrs.onChange);
      if (attrs.onKeyDown) htmlEl.addEventListener("keydown", attrs.onKeyDown);
      if (attrs.onFocus) htmlEl.addEventListener("focus", attrs.onFocus);
      if (attrs.onBlur) htmlEl.addEventListener("blur", attrs.onBlur);
      if (attrs.onSubmit && element instanceof HTMLFormElement) {
        element.addEventListener("submit", attrs.onSubmit);
      }
    }
    appendChildren(element, children);
    return element;
  }
  function clearChildren(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }
  var MIXED_PLACEHOLDER = "(Mixed — leave blank to keep)";
  function createTextField(opts) {
    const inputId = uid("av-input");
    const errorId = `${inputId}-err`;
    const isMixed = Boolean(opts.mixed);
    const defaultPlaceholder = opts.placeholder ?? "";
    const initialPlaceholder = isMixed ? opts.mixedPlaceholder ?? MIXED_PLACEHOLDER : defaultPlaceholder;
    const errorEl = h("div", {
      id: errorId,
      className: "av-field-error",
      role: "alert",
      hidden: true
    });
    const input = h("input", {
      id: inputId,
      type: opts.type ?? "text",
      className: isMixed ? "av-input is-mixed" : "av-input",
      value: isMixed ? "" : opts.value ?? "",
      placeholder: initialPlaceholder,
      min: opts.min,
      max: opts.max,
      step: opts.step,
      aria: { describedby: errorId },
      onInput: () => {
        input.classList.remove("is-mixed", "is-invalid");
        input.placeholder = isMixed ? initialPlaceholder : defaultPlaceholder;
        errorEl.hidden = true;
        opts.onInput?.(input.value);
      },
      onKeyDown: (ev) => {
        if (ev.isComposing) return;
        if (ev.key === "Enter" && opts.onEnter) {
          ev.preventDefault();
          opts.onEnter(input.value);
        } else if (ev.key === "Escape") {
          ev.stopPropagation();
          if (opts.onEscape) {
            opts.onEscape();
          } else {
            input.blur();
          }
        }
      }
    });
    const clearMixedBtn = isMixed && opts.allowClearMixed ? h(
      "button",
      {
        className: "av-btn av-btn-sm",
        title: `Clear ${opts.label} across all selected items`,
        aria: { label: `Clear ${opts.label}` },
        onClick: () => {
          input.value = "";
          input.classList.remove("is-mixed", "is-invalid");
          input.placeholder = "(Cleared — click Apply)";
          errorEl.hidden = true;
          opts.onClearMixed?.();
        }
      },
      "Clear"
    ) : null;
    const labelEl = h(
      "label",
      { htmlFor: inputId, className: "av-label" },
      h("span", null, opts.label),
      opts.unitHint ? h("span", { className: "av-field-hint" }, opts.unitHint) : null
    );
    const root = h(
      "div",
      { className: "av-field" },
      labelEl,
      clearMixedBtn ? h("div", { className: "av-row" }, input, clearMixedBtn) : input,
      opts.hint ? h("div", { className: "av-field-hint" }, opts.hint) : null,
      errorEl
    );
    return {
      root,
      input,
      errorEl,
      setError(message) {
        input.classList.add("is-invalid");
        errorEl.textContent = message;
        errorEl.hidden = false;
      },
      clearError() {
        input.classList.remove("is-invalid");
        errorEl.textContent = "";
        errorEl.hidden = true;
      }
    };
  }
  function createSelectField(opts) {
    const selectId = uid("av-select");
    const isMixed = Boolean(opts.mixed);
    const MIXED_SENTINEL = "__av_mixed__";
    const optionNodes = [];
    if (isMixed) {
      optionNodes.push(
        h(
          "option",
          { value: MIXED_SENTINEL, selected: true },
          opts.mixedLabel ?? "(Mixed — keep current)"
        )
      );
    }
    for (const item of opts.options) {
      optionNodes.push(
        h(
          "option",
          {
            value: item.value,
            selected: !isMixed && opts.value === item.value
          },
          item.label
        )
      );
    }
    const select = h(
      "select",
      {
        id: selectId,
        className: isMixed ? "av-select is-mixed" : "av-select",
        onChange: () => {
          if (select.value !== MIXED_SENTINEL) {
            select.classList.remove("is-mixed");
            opts.onChange?.(select.value);
          }
        },
        onKeyDown: (ev) => {
          if (ev.key === "Escape") {
            ev.stopPropagation();
            select.blur();
          }
        }
      },
      optionNodes
    );
    if (!isMixed && opts.value !== void 0) {
      select.value = opts.value;
    }
    const root = h(
      "div",
      { className: "av-field" },
      h("label", { htmlFor: selectId, className: "av-label" }, opts.label),
      select
    );
    return { root, select };
  }
  function createCheckboxField(opts) {
    const inputId = uid("av-check");
    const input = h("input", {
      id: inputId,
      type: "checkbox",
      checked: Boolean(opts.checked),
      onChange: () => {
        input.indeterminate = false;
        opts.onChange?.(input.checked);
      }
    });
    if (opts.indeterminate) {
      input.indeterminate = true;
    }
    const root = h(
      "label",
      { htmlFor: inputId, className: "av-checkbox-row" },
      input,
      h("span", null, opts.label)
    );
    return { root, input };
  }
  function bindKeyboardFormActions(container, handlers) {
    container.addEventListener("keydown", (ev) => {
      if (ev.isComposing) return;
      const target = ev.target;
      if (ev.key === "Enter" && handlers.onSubmit && target instanceof HTMLInputElement && target.type !== "checkbox" && target.type !== "color" && target.type !== "file") {
        ev.preventDefault();
        handlers.onSubmit();
      } else if (ev.key === "Escape" && handlers.onCancel) {
        ev.preventDefault();
        ev.stopPropagation();
        handlers.onCancel();
      }
    });
  }
  function isInputFocusedWithin(container) {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !container.contains(active)) {
      return false;
    }
    const tag = active.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || active.isContentEditable;
  }
  function normalizeHexColor2(color, fallback = "#dbeafe") {
    if (!color) return fallback;
    const trimmed = color.trim();
    const hex6 = /^#?([0-9a-fA-F]{6})$/.exec(trimmed);
    if (hex6?.[1]) {
      return `#${hex6[1].toLowerCase()}`;
    }
    const hex3 = /^#?([0-9a-fA-F]{3})$/.exec(trimmed);
    if (hex3?.[1]) {
      const [r, g, b] = hex3[1].split("");
      return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
    }
    return fallback;
  }
  var registeredElectronSaveData = null;
  function setHostSaveDataHandler(fn) {
    registeredElectronSaveData = fn;
  }
  function downloadTextFile(filename, content, mimeType = "text/plain;charset=utf-8;") {
    if (registeredElectronSaveData) {
      const dotIdx = filename.lastIndexOf(".");
      const ext = dotIdx >= 0 ? filename.slice(dotIdx + 1).toLowerCase() : "txt";
      registeredElectronSaveData(filename, ext, content, mimeType, false);
      return;
    }
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = h("a", { style: { display: "none" } });
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  function downloadCsvFile(filename, csvContent) {
    const safeName = filename.toLowerCase().endsWith(".csv") ? filename : `${filename}.csv`;
    const utf8WithBom = csvContent.startsWith("\uFEFF") ? csvContent : `\uFEFF${csvContent}`;
    downloadTextFile(safeName, utf8WithBom, "text/csv;charset=utf-8;");
  }
  function pickJsonFile() {
    return new Promise((resolve) => {
      const fileInput = h("input", {
        type: "file",
        accept: ".json,application/json",
        style: { display: "none" }
      });
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        if (fileInput.parentNode) {
          fileInput.parentNode.removeChild(fileInput);
        }
        resolve(result);
      };
      fileInput.addEventListener("change", () => {
        const file = fileInput.files?.[0];
        if (!file) {
          finish(null);
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          finish({
            filename: file.name,
            text: typeof reader.result === "string" ? reader.result : ""
          });
        };
        reader.onerror = () => finish(null);
        reader.readAsText(file);
      });
      fileInput.addEventListener("cancel", () => finish(null));
      document.body.appendChild(fileInput);
      fileInput.click();
    });
  }

  // src/ui/styles.ts
  var AV_PANEL_WIDTH = 312;
  var AV_STYLE_ID = "drawio-av-dock-styles";
  var AV_STYLESHEET = `
.av-dock-panel {
  --av-panel-width: ${AV_PANEL_WIDTH}px;
  --av-bg-panel: #f8fafc;
  --av-bg-surface: #ffffff;
  --av-bg-subtle: #f1f5f9;
  --av-bg-hover: #e2e8f0;
  --av-bg-input: #ffffff;
  --av-border: #cbd5e1;
  --av-border-subtle: #e2e8f0;
  --av-border-strong: #94a3b8;
  --av-text: #0f172a;
  --av-text-muted: #475569;
  --av-accent: #1d4ed8;
  --av-accent-hover: #1e40af;
  --av-accent-soft: #dbeafe;
  --av-accent-text: #1e3a8a;
  --av-success-bg: #dcfce7;
  --av-success-border: #86efac;
  --av-success-text: #166534;
  --av-warning-bg: #fef3c7;
  --av-warning-border: #fcd34d;
  --av-warning-text: #92400e;
  --av-danger-bg: #fee2e2;
  --av-danger-border: #fca5a5;
  --av-danger-text: #991b1b;
  --av-danger-btn: #b91c1c;
  --av-danger-btn-hover: #991b1b;
  --av-focus-ring: #2563eb;
  --av-shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.06);

  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: var(--av-panel-width);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  background: var(--av-bg-panel);
  color: var(--av-text);
  border-left: 1px solid var(--av-border);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 12px;
  line-height: 1.4;
  z-index: 4;
  user-select: none;
  overflow: hidden;
}

html.geDarkMode .av-dock-panel,
body.geDarkMode .av-dock-panel,
.geDarkMode .av-dock-panel {
  --av-bg-panel: #1e2024;
  --av-bg-surface: #26292f;
  --av-bg-subtle: #2f333b;
  --av-bg-hover: #383d47;
  --av-bg-input: #1b1d21;
  --av-border: #3f4552;
  --av-border-subtle: #323741;
  --av-border-strong: #5a6275;
  --av-text: #f1f5f9;
  --av-text-muted: #cbd5e1;
  --av-accent: #2563eb;
  --av-accent-hover: #3b82f6;
  --av-accent-soft: rgba(59, 130, 246, 0.22);
  --av-accent-text: #93c5fd;
  --av-success-bg: rgba(22, 163, 74, 0.2);
  --av-success-border: #15803d;
  --av-success-text: #86efac;
  --av-warning-bg: rgba(217, 119, 6, 0.22);
  --av-warning-border: #b45309;
  --av-warning-text: #fde68a;
  --av-danger-bg: rgba(220, 38, 38, 0.22);
  --av-danger-border: #b91c1c;
  --av-danger-text: #fca5a5;
  --av-danger-btn: #dc2626;
  --av-danger-btn-hover: #ef4444;
  --av-focus-ring: #60a5fa;
  --av-shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.28);
}

.geEditor.av-has-open-dock {
  --av-panel-width: ${AV_PANEL_WIDTH}px;
  grid-template-columns: min-content min-content 1fr min-content min-content;
}

.geEditor > .av-dock-panel {
  position: relative;
  top: auto;
  right: auto;
  bottom: auto;
  height: 100%;
  min-height: 0;
  min-width: 0;
  grid-column: 5;
  grid-row: 3;
  z-index: 2;
}

.geEditor.geSketch.av-has-open-dock > .geToolbarContainer[style*="right: 12px"],
.geEditor.geSketch.av-has-open-dock > .geToolbarContainer[style*="right:12px"] {
  right: calc(${AV_PANEL_WIDTH}px + 12px) !important;
}

.av-dock-panel[hidden] {
  display: none !important;
}

.av-dock-panel *,
.av-dock-panel *::before,
.av-dock-panel *::after {
  box-sizing: border-box;
}

.av-dock-panel :focus-visible {
  outline: 2px solid var(--av-focus-ring);
  outline-offset: 1px;
}

/* Header */
.av-dock-panel .av-header {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 10px;
  background: var(--av-bg-surface);
  border-bottom: 1px solid var(--av-border);
}

.av-dock-panel .av-header-brand {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}

.av-dock-panel .av-header-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--av-text);
  white-space: nowrap;
}

.av-dock-panel .av-header-hint {
  font-size: 10px;
  color: var(--av-text-muted);
  white-space: nowrap;
}

.av-dock-panel .av-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.av-dock-panel .av-audit-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  border: 1px solid transparent;
  cursor: pointer;
  background: var(--av-success-bg);
  border-color: var(--av-success-border);
  color: var(--av-success-text);
  line-height: 1.3;
}

.av-dock-panel .av-audit-pill.is-warning {
  background: var(--av-warning-bg);
  border-color: var(--av-warning-border);
  color: var(--av-warning-text);
}

.av-dock-panel .av-audit-pill.is-error {
  background: var(--av-danger-bg);
  border-color: var(--av-danger-border);
  color: var(--av-danger-text);
}

/* Tab Bar */
.av-dock-panel .av-tablist {
  flex: 0 0 auto;
  display: flex;
  align-items: stretch;
  background: var(--av-bg-surface);
  border-bottom: 1px solid var(--av-border);
  padding: 0 2px;
}

.av-dock-panel .av-tab {
  flex: 1 1 0;
  min-width: 0;
  appearance: none;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--av-text-muted);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  padding: 8px 2px 7px;
  text-align: center;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.12s ease, background-color 0.12s ease, border-color 0.12s ease;
}

.av-dock-panel .av-tab:hover {
  color: var(--av-text);
  background: var(--av-bg-subtle);
}

.av-dock-panel .av-tab[aria-selected="true"] {
  color: var(--av-accent-text);
  border-bottom-color: var(--av-focus-ring);
  background: var(--av-accent-soft);
}

/* Toast / Status Feedback Bar */
.av-dock-panel .av-toast-bar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  font-size: 11px;
  font-weight: 500;
  border-bottom: 1px solid var(--av-border);
  background: var(--av-success-bg);
  color: var(--av-success-text);
}

.av-dock-panel .av-toast-bar[hidden] {
  display: none !important;
}

.av-dock-panel .av-toast-bar.is-warning {
  background: var(--av-warning-bg);
  color: var(--av-warning-text);
  border-bottom-color: var(--av-warning-border);
}

.av-dock-panel .av-toast-bar.is-error {
  background: var(--av-danger-bg);
  color: var(--av-danger-text);
  border-bottom-color: var(--av-danger-border);
}

.av-dock-panel .av-toast-msg {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

/* Scrollable Tab Viewport */
.av-dock-panel .av-tabpanel-viewport {
  flex: 1 1 auto;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 10px;
  scroll-behavior: smooth;
}

.av-dock-panel .av-tabpanel[hidden] {
  display: none !important;
}

.av-dock-panel .av-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.av-dock-panel .av-stack-sm {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* Cards & Disclosures */
.av-dock-panel .av-card {
  background: var(--av-bg-surface);
  border: 1px solid var(--av-border);
  border-radius: 6px;
  padding: 10px;
  box-shadow: var(--av-shadow-sm);
}

.av-dock-panel .av-card.is-highlighted {
  border-color: var(--av-focus-ring);
}

.av-dock-panel .av-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 8px;
}

.av-dock-panel .av-card-title {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  color: var(--av-text);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.av-dock-panel .av-card-subtitle {
  margin: 0 0 8px;
  font-size: 11px;
  color: var(--av-text-muted);
}

.av-dock-panel details.av-disclosure {
  background: var(--av-bg-surface);
  border: 1px solid var(--av-border);
  border-radius: 6px;
  box-shadow: var(--av-shadow-sm);
  overflow: hidden;
}

.av-dock-panel details.av-disclosure > summary {
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 10px;
  font-size: 12px;
  font-weight: 700;
  color: var(--av-text);
  cursor: pointer;
  background: var(--av-bg-surface);
}

.av-dock-panel details.av-disclosure > summary::-webkit-details-marker {
  display: none;
}

.av-dock-panel details.av-disclosure > summary::after {
  content: "▸";
  font-size: 11px;
  color: var(--av-text-muted);
  transition: transform 0.15s ease;
}

.av-dock-panel details.av-disclosure[open] > summary {
  border-bottom: 1px solid var(--av-border-subtle);
  background: var(--av-bg-subtle);
}

.av-dock-panel details.av-disclosure[open] > summary::after {
  transform: rotate(90deg);
}

.av-dock-panel .av-disclosure-body {
  padding: 10px;
}

/* Forms & Inputs */
.av-dock-panel .av-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.av-dock-panel .av-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.av-dock-panel .av-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.av-dock-panel .av-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.av-dock-panel .av-row-between {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.av-dock-panel .av-row-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.av-dock-panel .av-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--av-text-muted);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.av-dock-panel .av-input,
.av-dock-panel .av-select,
.av-dock-panel .av-textarea {
  width: 100%;
  min-width: 0;
  padding: 5px 7px;
  border-radius: 4px;
  border: 1px solid var(--av-border);
  background: var(--av-bg-input);
  color: var(--av-text);
  font-family: inherit;
  font-size: 12px;
  line-height: 1.35;
}

.av-dock-panel .av-textarea {
  resize: vertical;
  min-height: 52px;
}

.av-dock-panel .av-input::placeholder,
.av-dock-panel .av-textarea::placeholder {
  color: var(--av-text-muted);
  opacity: 0.78;
}

.av-dock-panel .av-input.is-mixed,
.av-dock-panel .av-select.is-mixed {
  border-style: dashed;
  border-color: var(--av-warning-border);
  background: var(--av-bg-subtle);
}

.av-dock-panel .av-input.is-mixed::placeholder {
  font-style: italic;
  color: var(--av-warning-text);
  opacity: 0.95;
}

.av-dock-panel .av-input.is-invalid,
.av-dock-panel .av-select.is-invalid {
  border-color: var(--av-danger-btn);
}

.av-dock-panel .av-field-error {
  font-size: 11px;
  color: var(--av-danger-text);
  min-height: 0;
}

.av-dock-panel .av-field-error[hidden] {
  display: none !important;
}

.av-dock-panel .av-field-hint {
  font-size: 10px;
  color: var(--av-text-muted);
}

.av-dock-panel .av-checkbox-row {
  display: flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  font-size: 12px;
  color: var(--av-text);
  padding: 2px 0;
}

.av-dock-panel .av-checkbox-row input[type="checkbox"] {
  width: 14px;
  height: 14px;
  margin: 0;
  cursor: pointer;
  accent-color: var(--av-accent);
  flex-shrink: 0;
}

.av-dock-panel .av-color-control {
  display: flex;
  align-items: center;
  gap: 6px;
}

.av-dock-panel .av-color-picker {
  width: 28px;
  height: 26px;
  padding: 1px;
  border: 1px solid var(--av-border);
  border-radius: 4px;
  background: var(--av-bg-input);
  cursor: pointer;
  flex-shrink: 0;
}

/* Buttons */
.av-dock-panel .av-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 6px 10px;
  border-radius: 4px;
  border: 1px solid var(--av-border);
  background: var(--av-bg-subtle);
  color: var(--av-text);
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.12s ease, border-color 0.12s ease;
}

.av-dock-panel .av-btn:hover:not(:disabled) {
  background: var(--av-bg-hover);
  border-color: var(--av-border-strong);
}

.av-dock-panel .av-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.av-dock-panel .av-btn-primary {
  background: var(--av-accent);
  border-color: var(--av-accent);
  color: #ffffff;
}

.av-dock-panel .av-btn-primary:hover:not(:disabled) {
  background: var(--av-accent-hover);
  border-color: var(--av-accent-hover);
}

.av-dock-panel .av-btn-danger {
  background: var(--av-danger-bg);
  border-color: var(--av-danger-border);
  color: var(--av-danger-text);
}

.av-dock-panel .av-btn-danger:hover:not(:disabled) {
  background: var(--av-danger-btn);
  border-color: var(--av-danger-btn);
  color: #ffffff;
}

.av-dock-panel .av-btn-ghost {
  background: transparent;
  border-color: transparent;
  color: var(--av-text-muted);
}

.av-dock-panel .av-btn-ghost:hover:not(:disabled) {
  background: var(--av-bg-subtle);
  color: var(--av-text);
}

.av-dock-panel .av-btn-sm {
  padding: 4px 7px;
  font-size: 11px;
}

.av-dock-panel .av-btn-icon {
  width: 24px;
  height: 24px;
  padding: 0;
  font-size: 13px;
  flex-shrink: 0;
}

.av-dock-panel .av-btn-block {
  width: 100%;
}

/* Chips, Badges & Swatches */
.av-dock-panel .av-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid var(--av-border);
  background: var(--av-bg-surface);
  color: var(--av-text-muted);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.av-dock-panel .av-chip:hover {
  background: var(--av-bg-hover);
  color: var(--av-text);
}

.av-dock-panel .av-chip.is-active,
.av-dock-panel .av-chip[aria-pressed="true"] {
  background: var(--av-accent-soft);
  border-color: var(--av-focus-ring);
  color: var(--av-accent-text);
}

.av-dock-panel .av-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 700;
  border: 1px solid var(--av-border);
  background: var(--av-bg-subtle);
  color: var(--av-text-muted);
  white-space: nowrap;
}

.av-dock-panel .av-badge-success {
  background: var(--av-success-bg);
  border-color: var(--av-success-border);
  color: var(--av-success-text);
}

.av-dock-panel .av-badge-warning {
  background: var(--av-warning-bg);
  border-color: var(--av-warning-border);
  color: var(--av-warning-text);
}

.av-dock-panel .av-badge-error {
  background: var(--av-danger-bg);
  border-color: var(--av-danger-border);
  color: var(--av-danger-text);
}

.av-dock-panel .av-badge-info {
  background: var(--av-accent-soft);
  border-color: var(--av-focus-ring);
  color: var(--av-accent-text);
}

.av-dock-panel .av-swatch {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1px solid rgba(15, 23, 42, 0.28);
  flex-shrink: 0;
}

/* Empty States & Banners */
.av-dock-panel .av-empty-state {
  padding: 16px 12px;
  text-align: center;
  border: 1px dashed var(--av-border-strong);
  border-radius: 6px;
  background: var(--av-bg-surface);
  color: var(--av-text-muted);
}

.av-dock-panel .av-empty-title {
  margin: 0 0 4px;
  font-size: 12px;
  font-weight: 700;
  color: var(--av-text);
}

.av-dock-panel .av-empty-desc {
  margin: 0 0 10px;
  font-size: 11px;
  color: var(--av-text-muted);
}

.av-dock-panel .av-banner {
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid var(--av-border);
  background: var(--av-bg-subtle);
  font-size: 11px;
  color: var(--av-text);
}

.av-dock-panel .av-banner-success {
  background: var(--av-success-bg);
  border-color: var(--av-success-border);
  color: var(--av-success-text);
}

.av-dock-panel .av-banner-warning {
  background: var(--av-warning-bg);
  border-color: var(--av-warning-border);
  color: var(--av-warning-text);
}

/* Interactive Rows: Ports, Catalog, Cable Summary, Audits */
.av-dock-panel .av-port-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.av-dock-panel .av-port-row .av-input {
  padding: 3px 6px;
  font-size: 11px;
}

.av-dock-panel .av-profile-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 9px;
  border: 1px solid var(--av-border);
  border-left-width: 4px;
  border-radius: 6px;
  background: var(--av-bg-surface);
}

.av-dock-panel .av-profile-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--av-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.av-dock-panel .av-profile-meta {
  font-size: 11px;
  color: var(--av-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.av-dock-panel .av-summary-group {
  border: 1px solid var(--av-border-subtle);
  border-radius: 5px;
  overflow: hidden;
  background: var(--av-bg-surface);
}

.av-dock-panel .av-summary-header,
.av-dock-panel .av-summary-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  border: none;
  background: transparent;
  color: var(--av-text);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.av-dock-panel .av-summary-header {
  padding: 6px 8px;
  font-size: 12px;
  font-weight: 700;
  background: var(--av-bg-subtle);
}

.av-dock-panel .av-summary-row {
  padding: 4px 8px 4px 20px;
  font-size: 11px;
  color: var(--av-text-muted);
  border-top: 1px solid var(--av-border-subtle);
}

.av-dock-panel .av-summary-header:hover,
.av-dock-panel .av-summary-row:hover {
  background: var(--av-bg-hover);
  color: var(--av-text);
}

.av-dock-panel .av-audit-item {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 7px 9px;
  border-radius: 5px;
  border: 1px solid var(--av-border);
  background: var(--av-bg-surface);
  color: var(--av-text);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.av-dock-panel .av-audit-item:hover {
  background: var(--av-bg-subtle);
  border-color: var(--av-border-strong);
}

.av-dock-panel .av-audit-item.is-error {
  border-left: 3px solid var(--av-danger-btn);
}

.av-dock-panel .av-audit-item.is-warning {
  border-left: 3px solid var(--av-warning-border);
}

.av-dock-panel .av-audit-msg {
  font-size: 11px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.av-dock-panel .av-truncate {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.av-dock-panel .av-divider {
  border: none;
  border-top: 1px solid var(--av-border-subtle);
  margin: 4px 0;
}
`;
  function injectAvStyles(doc = document) {
    const existing = doc.getElementById(AV_STYLE_ID);
    if (existing instanceof HTMLStyleElement) {
      if (existing.textContent !== AV_STYLESHEET) {
        existing.textContent = AV_STYLESHEET;
      }
      return existing;
    }
    const styleEl = doc.createElement("style");
    styleEl.id = AV_STYLE_ID;
    styleEl.textContent = AV_STYLESHEET;
    (doc.head ?? doc.documentElement).appendChild(styleEl);
    return styleEl;
  }

  // src/ui/dock-shell.ts
  var AV_TABS = [
    { id: "inspector", label: "Inspector", title: "Selection Inspector & Batch Editor" },
    { id: "catalog", label: "Catalog", title: "Device Catalog & Quick Block Builder" },
    { id: "cables", label: "Cables", title: "Active Cable Mode, Presets & Pull Summary" },
    { id: "lighting", label: "Lighting", title: "Fixtures, Auto-ID & DMX Auto-Patch" },
    { id: "schedules", label: "Schedules", title: "Diagram Settings, Schedules, CSV & Audit" }
  ];
  function isValidTabId(value) {
    return value === "inspector" || value === "catalog" || value === "cables" || value === "lighting" || value === "schedules";
  }
  function loadPersistedPanelState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.panelState);
      if (!raw) {
        return { isOpen: false, activeTab: "inspector" };
      }
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        const rec = parsed;
        return {
          isOpen: typeof rec["isOpen"] === "boolean" ? rec["isOpen"] : false,
          activeTab: isValidTabId(rec["activeTab"]) ? rec["activeTab"] : "inspector"
        };
      }
    } catch {
    }
    return { isOpen: false, activeTab: "inspector" };
  }
  function savePersistedPanelState(state) {
    try {
      window.localStorage.setItem(STORAGE_KEYS.panelState, JSON.stringify(state));
    } catch {
    }
  }
  var AvDockShell = class {
    constructor(host, callbacks) {
      __publicField(this, "root");
      __publicField(this, "host");
      __publicField(this, "callbacks");
      __publicField(this, "auditBadgeBtn");
      __publicField(this, "toastBar");
      __publicField(this, "toastMsg");
      __publicField(this, "tabButtons", /* @__PURE__ */ new Map());
      __publicField(this, "tabPanels", /* @__PURE__ */ new Map());
      __publicField(this, "state");
      __publicField(this, "origRefresh", null);
      __publicField(this, "preAvDiagramRight", "");
      __publicField(this, "appliedDiagramRightPx", null);
      __publicField(this, "preAvTabRight", "");
      __publicField(this, "appliedTabRightPx", null);
      __publicField(this, "fallbackBaseRight", null);
      __publicField(this, "fallbackBaseTabRight", null);
      __publicField(this, "toastTimer", null);
      this.host = host ?? null;
      this.callbacks = callbacks;
      this.state = loadPersistedPanelState();
      injectAvStyles(document);
      this.auditBadgeBtn = h(
        "button",
        {
          className: "av-audit-pill",
          title: "View Diagram Audit",
          aria: { label: "Diagram audit status: clean" },
          onClick: () => this.callbacks.onAuditBadgeClick()
        },
        "✓ Clean"
      );
      const closeBtn = h(
        "button",
        {
          className: "av-btn av-btn-ghost av-btn-icon",
          title: "Close DrawIO AV (Ctrl+Shift+A)",
          aria: { label: "Close DrawIO AV panel" },
          onClick: () => this.callbacks.onToggleRequested(false)
        },
        "×"
      );
      const header = h(
        "header",
        { className: "av-header" },
        h(
          "div",
          { className: "av-header-brand" },
          h("h2", { className: "av-header-title" }, "DrawIO AV"),
          h("span", { className: "av-header-hint", title: "Shortcut: Ctrl+Shift+A" }, "Ctrl+Shift+A")
        ),
        h("div", { className: "av-header-actions" }, this.auditBadgeBtn, closeBtn)
      );
      const tablist = h("div", {
        className: "av-tablist",
        role: "tablist",
        aria: { label: "DrawIO AV Workspace Tabs" }
      });
      const viewport = h("div", { className: "av-tabpanel-viewport" });
      for (const tabMeta of AV_TABS) {
        const tabDomId = uid(`av-tab-${tabMeta.id}`);
        const panelDomId = uid(`av-panel-${tabMeta.id}`);
        const isSelected = this.state.activeTab === tabMeta.id;
        const btn = h(
          "button",
          {
            id: tabDomId,
            className: "av-tab",
            role: "tab",
            title: tabMeta.title,
            tabIndex: isSelected ? 0 : -1,
            aria: {
              selected: isSelected,
              controls: panelDomId
            },
            onClick: () => this.setActiveTab(tabMeta.id, true),
            onKeyDown: (ev) => this.handleTabKeyDown(ev, tabMeta.id)
          },
          tabMeta.label
        );
        const panel = h("section", {
          id: panelDomId,
          className: "av-tabpanel",
          role: "tabpanel",
          hidden: !isSelected,
          aria: { labelledby: tabDomId }
        });
        this.tabButtons.set(tabMeta.id, btn);
        this.tabPanels.set(tabMeta.id, panel);
        tablist.appendChild(btn);
        viewport.appendChild(panel);
      }
      this.toastMsg = h("span", { className: "av-toast-msg" });
      const dismissToastBtn = h(
        "button",
        {
          className: "av-btn av-btn-ghost av-btn-icon",
          title: "Dismiss message",
          aria: { label: "Dismiss notification" },
          onClick: () => this.hideToast()
        },
        "×"
      );
      this.toastBar = h(
        "div",
        {
          className: "av-toast-bar",
          role: "status",
          hidden: true,
          aria: { live: "polite" }
        },
        this.toastMsg,
        dismissToastBtn
      );
      this.root = h(
        "aside",
        {
          className: "av-dock-panel",
          hidden: !this.state.isOpen,
          aria: { label: "DrawIO AV Workspace" }
        },
        header,
        tablist,
        this.toastBar,
        viewport
      );
      const mountTarget = this.host?.container ?? document.body;
      mountTarget.appendChild(this.root);
      this.installHostRefreshHook();
      this.syncLayout();
    }
    isOpen() {
      return this.state.isOpen;
    }
    getActiveTab() {
      return this.state.activeTab;
    }
    getTabPanel(tab) {
      const panel = this.tabPanels.get(tab);
      if (!panel) {
        throw new Error(`Unknown tab panel: ${tab}`);
      }
      return panel;
    }
    setOpen(open) {
      if (this.state.isOpen === open) {
        this.root.hidden = !open;
        return;
      }
      this.state = { ...this.state, isOpen: open };
      this.root.hidden = !open;
      savePersistedPanelState(this.state);
      this.syncLayout();
    }
    setActiveTab(tab, notify = false, focusTab = false) {
      const changed = this.state.activeTab !== tab;
      this.state = { ...this.state, activeTab: tab };
      for (const [id, btn] of this.tabButtons.entries()) {
        const selected = id === tab;
        btn.setAttribute("aria-selected", String(selected));
        btn.tabIndex = selected ? 0 : -1;
        if (selected && focusTab) {
          btn.focus();
        }
      }
      for (const [id, panel] of this.tabPanels.entries()) {
        panel.hidden = id !== tab;
      }
      if (changed) {
        savePersistedPanelState(this.state);
      }
      if (notify || changed) {
        this.callbacks.onTabSelected(tab);
      }
    }
    updateAuditBadge(findings) {
      let errorCount = 0;
      let warnCount = 0;
      for (const f of findings) {
        if (f.severity === "error") errorCount += 1;
        else warnCount += 1;
      }
      this.auditBadgeBtn.classList.remove("is-warning", "is-error");
      if (errorCount > 0) {
        this.auditBadgeBtn.classList.add("is-error");
        const total = errorCount + warnCount;
        this.auditBadgeBtn.textContent = `✕ ${total} Issue${total === 1 ? "" : "s"}`;
        this.auditBadgeBtn.title = `${errorCount} error(s), ${warnCount} warning(s) — click to inspect`;
        this.auditBadgeBtn.setAttribute(
          "aria-label",
          `Diagram audit: ${errorCount} errors and ${warnCount} warnings`
        );
      } else if (warnCount > 0) {
        this.auditBadgeBtn.classList.add("is-warning");
        this.auditBadgeBtn.textContent = `⚠ ${warnCount} Warn`;
        this.auditBadgeBtn.title = `${warnCount} warning(s) — click to inspect`;
        this.auditBadgeBtn.setAttribute("aria-label", `Diagram audit: ${warnCount} warnings`);
      } else {
        this.auditBadgeBtn.textContent = "✓ Clean";
        this.auditBadgeBtn.title = "Zero diagram audit conflicts";
        this.auditBadgeBtn.setAttribute("aria-label", "Diagram audit status: clean");
      }
    }
    showToast(message, tone = "success") {
      if (this.toastTimer !== null) {
        clearTimeout(this.toastTimer);
        this.toastTimer = null;
      }
      this.toastBar.classList.remove("is-warning", "is-error");
      if (tone === "warning") {
        this.toastBar.classList.add("is-warning");
      } else if (tone === "error") {
        this.toastBar.classList.add("is-error");
      }
      this.toastMsg.textContent = message;
      this.toastBar.hidden = false;
      const durationMs = tone === "error" ? 6e3 : 3800;
      this.toastTimer = setTimeout(() => {
        this.hideToast();
      }, durationMs);
    }
    hideToast() {
      if (this.toastTimer !== null) {
        clearTimeout(this.toastTimer);
        this.toastTimer = null;
      }
      this.toastBar.hidden = true;
    }
    destroy() {
      this.hideToast();
      const mountTarget = this.getMountTarget();
      mountTarget?.classList.remove("av-has-open-dock");
      if (this.host && this.origRefresh) {
        this.restorePreAvHostOffsets();
        this.host.refresh = this.origRefresh;
        this.origRefresh = null;
        this.host.refresh(true);
      } else if (!this.isGridLayoutHost() && this.host?.diagramContainer) {
        if (this.fallbackBaseRight !== null) {
          this.host.diagramContainer.style.right = `${this.fallbackBaseRight}px`;
        }
        if (this.host.tabContainer && this.fallbackBaseTabRight !== null) {
          this.host.tabContainer.style.right = `${this.fallbackBaseTabRight}px`;
        }
      }
      if (this.root.parentNode) {
        this.root.parentNode.removeChild(this.root);
      }
    }
    handleTabKeyDown(ev, currentTab) {
      const idx = AV_TABS.findIndex((t) => t.id === currentTab);
      if (idx < 0) return;
      let nextIdx = -1;
      if (ev.key === "ArrowRight") {
        nextIdx = (idx + 1) % AV_TABS.length;
      } else if (ev.key === "ArrowLeft") {
        nextIdx = (idx - 1 + AV_TABS.length) % AV_TABS.length;
      } else if (ev.key === "Home") {
        nextIdx = 0;
      } else if (ev.key === "End") {
        nextIdx = AV_TABS.length - 1;
      }
      if (nextIdx >= 0) {
        const target = AV_TABS[nextIdx];
        if (target) {
          ev.preventDefault();
          this.setActiveTab(target.id, true, true);
        }
      }
    }
    getMountTarget() {
      return this.host?.container ?? this.root.parentElement;
    }
    isGridLayoutHost() {
      const target = this.getMountTarget();
      if (!target) return false;
      if (target.classList.contains("geEditor")) {
        return true;
      }
      try {
        return window.getComputedStyle(target).display === "grid";
      } catch {
        return false;
      }
    }
    applyGridLayoutSync() {
      const target = this.getMountTarget();
      target?.classList.toggle("av-has-open-dock", this.state.isOpen);
      this.root.style.top = "";
      this.root.style.right = "";
      this.root.style.bottom = "";
    }
    installHostRefreshHook() {
      const hostRef = this.host;
      const refreshFn = hostRef?.refresh;
      if (!hostRef || typeof refreshFn !== "function") {
        return;
      }
      this.preAvDiagramRight = hostRef.diagramContainer?.style.right ?? "";
      this.preAvTabRight = hostRef.tabContainer?.style.right ?? "";
      const orig = refreshFn.bind(hostRef);
      this.origRefresh = orig;
      hostRef.refresh = (sizeDidChange) => {
        if (this.isGridLayoutHost()) {
          this.restorePreAvHostOffsets();
          this.applyGridLayoutSync();
          orig(sizeDidChange);
          return;
        }
        this.restorePreAvHostOffsets();
        orig(sizeDidChange);
        this.applyHostOffsetsAfterNativeRefresh();
      };
    }
    restorePreAvHostOffsets() {
      const diagram = this.host?.diagramContainer;
      if (diagram && this.appliedDiagramRightPx !== null && diagram.style.right === this.appliedDiagramRightPx) {
        diagram.style.right = this.preAvDiagramRight;
      }
      this.appliedDiagramRightPx = null;
      const tab = this.host?.tabContainer;
      if (tab && this.appliedTabRightPx !== null && tab.style.right === this.appliedTabRightPx) {
        tab.style.right = this.preAvTabRight;
      }
      this.appliedTabRightPx = null;
    }
    syncLayout() {
      if (this.isGridLayoutHost()) {
        this.restorePreAvHostOffsets();
        this.applyGridLayoutSync();
        if (this.host && typeof this.host.refresh === "function") {
          this.host.refresh(true);
        } else {
          this.host?.editor?.graph?.sizeDidChange?.();
        }
        return;
      }
      if (this.host && typeof this.host.refresh === "function") {
        this.host.refresh(true);
        return;
      }
      this.applyFallbackOffsets();
    }
    isDockedVisibleFormatPanel(formatEl) {
      if (!formatEl) return false;
      if (formatEl.hidden || formatEl.style.display === "none") return false;
      if (formatEl.style.position === "fixed") return false;
      return true;
    }
    applyHostOffsetsAfterNativeRefresh() {
      const diagram = this.host?.diagramContainer;
      if (!diagram) {
        return;
      }
      this.preAvDiagramRight = diagram.style.right;
      if (this.host?.tabContainer) {
        this.preAvTabRight = this.host.tabContainer.style.right;
      }
      const formatEl = this.host?.formatContainer;
      const dockedFormatBottom = this.isDockedVisibleFormatPanel(formatEl) && formatEl.style.bottom && formatEl.style.bottom !== "auto" ? formatEl.style.bottom : "";
      const nativeTop = diagram.style.top || "0px";
      const nativeBottom = dockedFormatBottom || diagram.style.bottom || "0px";
      const nativeRight = parseFloat(diagram.style.right || "0") || 0;
      this.root.style.top = nativeTop;
      this.root.style.bottom = nativeBottom;
      this.root.style.right = `${nativeRight}px`;
      if (this.state.isOpen) {
        const nextRight = `${nativeRight + AV_PANEL_WIDTH}px`;
        diagram.style.right = nextRight;
        this.appliedDiagramRightPx = nextRight;
        if (this.host?.tabContainer) {
          const nativeTabRight = parseFloat(this.host.tabContainer.style.right || "0") || 0;
          const nextTabRight = `${nativeTabRight + AV_PANEL_WIDTH}px`;
          this.host.tabContainer.style.right = nextTabRight;
          this.appliedTabRightPx = nextTabRight;
        }
      }
    }
    applyFallbackOffsets() {
      const diagram = this.host?.diagramContainer;
      if (!diagram) {
        return;
      }
      if (this.fallbackBaseRight === null) {
        this.fallbackBaseRight = parseFloat(diagram.style.right || "0") || 0;
      }
      if (this.host?.tabContainer && this.fallbackBaseTabRight === null) {
        this.fallbackBaseTabRight = parseFloat(this.host.tabContainer.style.right || "0") || 0;
      }
      let formatWidth = this.fallbackBaseRight;
      const formatEl = this.host?.formatContainer;
      if (formatEl) {
        if (!this.isDockedVisibleFormatPanel(formatEl)) {
          formatWidth = 0;
        } else {
          const explicitFormatWidth = parseFloat(formatEl.style.width || "0") || formatEl.offsetWidth || 0;
          formatWidth = explicitFormatWidth > 0 ? explicitFormatWidth : this.fallbackBaseRight;
        }
      }
      this.root.style.top = diagram.style.top || "0px";
      this.root.style.bottom = diagram.style.bottom || "0px";
      this.root.style.right = `${formatWidth}px`;
      diagram.style.right = this.state.isOpen ? `${formatWidth + AV_PANEL_WIDTH}px` : `${formatWidth}px`;
      if (this.host?.tabContainer && this.fallbackBaseTabRight !== null) {
        this.host.tabContainer.style.right = this.state.isOpen ? `${this.fallbackBaseTabRight + AV_PANEL_WIDTH}px` : `${this.fallbackBaseTabRight}px`;
      }
    }
  };

  // src/ui/tabs/cables-tab.ts
  var ARROW_OPTIONS = [
    { value: "none", label: "None" },
    { value: "classic", label: "Classic Arrow" },
    { value: "block", label: "Block Arrow" },
    { value: "oval", label: "Oval / Dot" },
    { value: "diamond", label: "Diamond" }
  ];
  var CablesTab = class {
    constructor(ctx) {
      __publicField(this, "id", "cables");
      __publicField(this, "root");
      __publicField(this, "ctx");
      __publicField(this, "activeMode", {
        enabled: false,
        signalType: "SDI",
        defaultLength: ""
      });
      __publicField(this, "activeCard");
      __publicField(this, "activeSelect");
      __publicField(this, "activeSwatch");
      __publicField(this, "defaultLenUnitSpan");
      __publicField(this, "selectionBadge");
      __publicField(this, "batchSignalSelect");
      __publicField(this, "batchSignalSwatch");
      __publicField(this, "presetsWrap");
      __publicField(this, "customLenUnitSpan");
      __publicField(this, "customSignalsListEl");
      __publicField(this, "customSignalDetails");
      __publicField(this, "summaryListEl");
      __publicField(this, "sigKeyInput");
      __publicField(this, "sigLabelInput");
      __publicField(this, "sigColorInput");
      __publicField(this, "sigStartArrowSelect");
      __publicField(this, "sigEndArrowSelect");
      __publicField(this, "sigStartFillCheck");
      __publicField(this, "sigEndFillCheck");
      __publicField(this, "sigDashedCheck");
      this.ctx = ctx;
      const initialSignals = this.ctx.engine.getSignalTypes();
      if (initialSignals[0]) {
        this.activeMode.signalType = initialSignals[0].key;
      }
      const activeSwitchId = uid("av-cable-mode-toggle");
      const activeToggleInput = h("input", {
        id: activeSwitchId,
        type: "checkbox",
        checked: this.activeMode.enabled,
        onChange: () => {
          this.activeMode.enabled = activeToggleInput.checked;
          this.activeCard.classList.toggle("is-highlighted", this.activeMode.enabled);
          modeStatusBadge.textContent = this.activeMode.enabled ? "ON" : "OFF";
          modeStatusBadge.className = this.activeMode.enabled ? "av-badge av-badge-success" : "av-badge";
        }
      });
      const modeStatusBadge = h("span", { className: "av-badge" }, "OFF");
      const activeSelectId = uid("av-active-sig");
      this.activeSwatch = h("span", { className: "av-swatch" });
      this.activeSelect = h("select", {
        id: activeSelectId,
        className: "av-select",
        onChange: () => {
          this.activeMode.signalType = this.activeSelect.value;
          this.syncSwatchColor(this.activeSwatch, this.activeMode.signalType);
        }
      });
      const defLenId = uid("av-active-def-len");
      this.defaultLenUnitSpan = h("span", { className: "av-field-hint" }, "ft");
      const defLenInput = h("input", {
        id: defLenId,
        type: "text",
        className: "av-input",
        placeholder: "Optional (e.g. 25)",
        onInput: () => {
          this.activeMode.defaultLength = defLenInput.value.trim();
        }
      });
      this.activeCard = h(
        "div",
        { className: "av-card av-stack-sm" },
        h(
          "div",
          { className: "av-card-header" },
          h(
            "label",
            { htmlFor: activeSwitchId, className: "av-checkbox-row", style: { fontWeight: "700" } },
            activeToggleInput,
            h("span", null, "Active Cable Mode")
          ),
          modeStatusBadge
        ),
        h(
          "p",
          { className: "av-card-subtitle" },
          "When enabled, newly drawn connections are automatically styled and tagged with the active Signal Type."
        ),
        h(
          "div",
          { className: "av-field" },
          h("label", { htmlFor: activeSelectId, className: "av-label" }, "Active Signal Type"),
          h(
            "div",
            { className: "av-row" },
            this.activeSwatch,
            this.activeSelect
          )
        ),
        h(
          "div",
          { className: "av-field" },
          h(
            "label",
            { htmlFor: defLenId, className: "av-label" },
            h("span", null, "Default Length"),
            this.defaultLenUnitSpan
          ),
          defLenInput
        )
      );
      this.selectionBadge = h("span", { className: "av-badge" }, "0 Selected");
      const batchSigId = uid("av-batch-sig");
      this.batchSignalSwatch = h("span", { className: "av-swatch" });
      this.batchSignalSelect = h("select", {
        id: batchSigId,
        className: "av-select",
        onChange: () => {
          this.syncSwatchColor(this.batchSignalSwatch, this.batchSignalSelect.value);
        }
      });
      this.presetsWrap = h("div", { className: "av-row-wrap" });
      const customLenId = uid("av-batch-custom-len");
      this.customLenUnitSpan = h("span", { className: "av-field-hint" }, "ft");
      const customLenInput = h("input", {
        id: customLenId,
        type: "text",
        className: "av-input",
        placeholder: "Custom length (Enter to apply)",
        onKeyDown: (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            applyCustomLength();
          }
        }
      });
      const getSelectedCableIds = () => {
        const state = this.ctx.engine.getSelectionInspectorState();
        if (state.cellIds.length === 0) return [];
        const cableIdSet = new Set(this.ctx.engine.getCables().map((c) => c.cellId));
        return state.cellIds.filter((id) => cableIdSet.has(id));
      };
      const applyCustomLength = () => {
        const targetCableIds = getSelectedCableIds();
        if (targetCableIds.length === 0) {
          this.ctx.showToast("Select one or more Cables on the diagram first.", "warning");
          return;
        }
        const raw = customLenInput.value.trim();
        const currentUnit = this.ctx.engine.getSettings().unit;
        if (raw !== "" && parseLengthInput(raw, currentUnit) === null) {
          this.ctx.showToast(
            `Enter a valid positive length (e.g. 25, 25${currentUnit}, or 10m).`,
            "error"
          );
          return;
        }
        this.ctx.engine.applyCablePatch(targetCableIds, { lengthInput: raw });
        this.ctx.refreshHeaderAudit();
        this.refresh({ preserveFocus: true });
        this.ctx.showToast(
          raw ? `Applied length "${raw}" to ${targetCableIds.length} Cable${targetCableIds.length === 1 ? "" : "s"}.` : "Cleared length on selected Cables.",
          "success"
        );
      };
      const prefixField = createTextField({
        label: "ID Prefix",
        value: "C-",
        placeholder: "e.g. SDI-"
      });
      const startNumField = createTextField({
        label: "Start #",
        type: "number",
        min: 1,
        step: 1,
        value: "1"
      });
      const handleAutoNumber = () => {
        const prefix = prefixField.input.value.trim();
        const startNum = Math.max(1, Math.floor(Number(startNumField.input.value) || 1));
        const count = this.ctx.engine.autoNumberSelectedCables(prefix, startNum);
        if (count === 0) {
          this.ctx.showToast("Select Cables on the diagram to auto-number.", "warning");
          return;
        }
        this.ctx.showToast(`Auto-numbered ${count} Cable${count === 1 ? "" : "s"}.`, "success");
        this.refresh({ preserveFocus: true });
      };
      prefixField.input.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          handleAutoNumber();
        }
      });
      startNumField.input.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          handleAutoNumber();
        }
      });
      const batchCard = h(
        "div",
        { className: "av-card av-stack-sm" },
        h(
          "div",
          { className: "av-card-header" },
          h("h3", { className: "av-card-title" }, "Selected Cable Actions"),
          this.selectionBadge
        ),
        h(
          "div",
          { className: "av-field" },
          h("label", { htmlFor: batchSigId, className: "av-label" }, "Signal Type"),
          h(
            "div",
            { className: "av-row" },
            this.batchSignalSwatch,
            this.batchSignalSelect,
            h(
              "button",
              {
                className: "av-btn av-btn-sm",
                onClick: () => {
                  const targetCableIds = getSelectedCableIds();
                  if (targetCableIds.length === 0) {
                    this.ctx.showToast("Select one or more Cables on the diagram first.", "warning");
                    return;
                  }
                  const sig = this.batchSignalSelect.value;
                  this.ctx.engine.applyCablePatch(targetCableIds, { signalType: sig });
                  this.ctx.refreshHeaderAudit();
                  this.refresh({ preserveFocus: true });
                  this.ctx.showToast(
                    `Applied ${sig} to ${targetCableIds.length} Cable${targetCableIds.length === 1 ? "" : "s"}.`,
                    "success"
                  );
                }
              },
              "Apply"
            )
          )
        ),
        h(
          "div",
          { className: "av-field" },
          h("span", { className: "av-label" }, "Stock Length Presets"),
          this.presetsWrap
        ),
        h(
          "div",
          { className: "av-field" },
          h(
            "label",
            { htmlFor: customLenId, className: "av-label" },
            h("span", null, "Custom Length"),
            this.customLenUnitSpan
          ),
          h(
            "div",
            { className: "av-row" },
            customLenInput,
            h(
              "button",
              {
                className: "av-btn av-btn-sm",
                onClick: applyCustomLength
              },
              "Apply"
            )
          )
        ),
        h("hr", { className: "av-divider" }),
        h("div", { className: "av-label" }, "Auto-Number Cable IDs"),
        h("div", { className: "av-grid-2" }, prefixField.root, startNumField.root),
        h(
          "button",
          {
            className: "av-btn av-btn-block",
            onClick: handleAutoNumber
          },
          "Auto-Number Selected Cables"
        ),
        h(
          "button",
          {
            className: "av-btn av-btn-block",
            onClick: () => this.handleSelectUnassignedCables()
          },
          "Select Unassigned Cables"
        )
      );
      this.customSignalsListEl = h("div", { className: "av-stack-sm" });
      this.customSignalDetails = this.buildCustomSignalDisclosure();
      this.summaryListEl = h("div", { className: "av-stack-sm" });
      const summaryCard = h(
        "div",
        { className: "av-card av-stack-sm" },
        h(
          "div",
          { className: "av-card-header" },
          h("h3", { className: "av-card-title" }, "Project Cable Summary"),
          h("span", { className: "av-field-hint" }, "Click row to highlight")
        ),
        this.summaryListEl
      );
      this.root = h(
        "div",
        { className: "av-stack" },
        this.activeCard,
        batchCard,
        this.customSignalDetails,
        summaryCard
      );
      this.refresh();
    }
    getActiveCableMode() {
      return { ...this.activeMode };
    }
    refresh(options) {
      const settings = this.ctx.engine.getSettings();
      const signalTypes = this.ctx.engine.getSignalTypes();
      const inspector = this.ctx.engine.getSelectionInspectorState();
      this.defaultLenUnitSpan.textContent = `Unit: ${settings.unit}`;
      this.customLenUnitSpan.textContent = `Unit: ${settings.unit}`;
      if (inspector.mode === "cable") {
        this.selectionBadge.textContent = `${inspector.selectedCount} Cable${inspector.selectedCount === 1 ? "" : "s"}`;
        this.selectionBadge.className = "av-badge av-badge-info";
      } else if (inspector.selectedCount > 0) {
        this.selectionBadge.textContent = `${inspector.selectedCount} Selected`;
        this.selectionBadge.className = "av-badge";
      } else {
        this.selectionBadge.textContent = "None Selected";
        this.selectionBadge.className = "av-badge";
      }
      if (!signalTypes.some((s) => s.key === this.activeMode.signalType) && signalTypes[0]) {
        this.activeMode.signalType = signalTypes[0].key;
      }
      if (!(options?.preserveFocus && document.activeElement === this.activeSelect)) {
        this.populateSignalDropdown(this.activeSelect, signalTypes, this.activeMode.signalType);
      }
      this.syncSwatchColor(this.activeSwatch, this.activeMode.signalType, signalTypes);
      const prevBatchVal = this.batchSignalSelect.value || this.activeMode.signalType;
      const nextBatchVal = signalTypes.some((s) => s.key === prevBatchVal) ? prevBatchVal : signalTypes[0]?.key ?? "";
      if (!(options?.preserveFocus && document.activeElement === this.batchSignalSelect)) {
        this.populateSignalDropdown(this.batchSignalSelect, signalTypes, nextBatchVal);
      }
      this.syncSwatchColor(this.batchSignalSwatch, nextBatchVal, signalTypes);
      this.renderStockPresets(settings.unit);
      this.renderCustomSignalsList(signalTypes);
      this.renderCableSummary(settings.unit);
    }
    populateSignalDropdown(selectEl, signals, selectedKey) {
      clearChildren(selectEl);
      for (const sig of signals) {
        selectEl.appendChild(
          h(
            "option",
            {
              value: sig.key,
              selected: sig.key === selectedKey
            },
            `${sig.label} (${sig.key})`
          )
        );
      }
      if (selectedKey) {
        selectEl.value = selectedKey;
      }
    }
    syncSwatchColor(swatch, sigKey, signals) {
      const list = signals ?? this.ctx.engine.getSignalTypes();
      const match = list.find((s) => s.key === sigKey);
      swatch.style.backgroundColor = match ? normalizeHexColor2(match.color, "#64748b") : "#94a3b8";
    }
    renderStockPresets(unit) {
      clearChildren(this.presetsWrap);
      const presets = this.ctx.engine.getStockLengthPresets();
      for (const len of presets) {
        this.presetsWrap.appendChild(
          h(
            "button",
            {
              className: "av-chip",
              title: `Apply ${len}${unit} to selected Cables`,
              onClick: () => {
                const count = this.ctx.engine.applyStockLengthToSelection(len);
                if (count === 0) {
                  this.ctx.showToast("Select one or more Cables on the diagram first.", "warning");
                  return;
                }
                this.ctx.refreshHeaderAudit();
                this.refresh({ preserveFocus: true });
                this.ctx.showToast(
                  `Applied ${len}${unit} to ${count} Cable${count === 1 ? "" : "s"}.`,
                  "success"
                );
              }
            },
            `${len}${unit}`
          )
        );
      }
    }
    handleSelectUnassignedCables() {
      const unassignedSet = /* @__PURE__ */ new Set();
      for (const cable of this.ctx.engine.getCables()) {
        if (cable.lengthValue === null || !cable.formattedLength.trim() || !cable.signalType.trim()) {
          unassignedSet.add(cable.cellId);
        }
      }
      for (const finding of this.ctx.engine.runAudit()) {
        if (finding.category === "missing-cable-length") {
          for (const id of finding.cellIds) {
            unassignedSet.add(id);
          }
        }
      }
      const ids = Array.from(unassignedSet);
      if (ids.length === 0) {
        this.ctx.showToast("All Cables have an assigned Signal Type and length.", "success");
        return;
      }
      this.ctx.engine.selectAndHighlightCells(ids);
      this.ctx.showToast(
        `Selected ${ids.length} unassigned Cable${ids.length === 1 ? "" : "s"}.`,
        "warning"
      );
    }
    buildCustomSignalDisclosure() {
      const keyField = createTextField({
        label: "Key *",
        placeholder: "e.g. DANTE, TRUE1"
      });
      const labelField = createTextField({
        label: "Display Label",
        placeholder: "e.g. Dante Primary"
      });
      this.sigKeyInput = keyField.input;
      this.sigLabelInput = labelField.input;
      const colorId = uid("av-custom-sig-color");
      this.sigColorInput = h("input", {
        id: colorId,
        type: "color",
        className: "av-color-picker",
        value: "#0ea5e9"
      });
      const startArrow = createSelectField({
        label: "Start Arrow",
        options: ARROW_OPTIONS.map((a) => ({ value: a.value, label: a.label })),
        value: "none"
      });
      const endArrow = createSelectField({
        label: "End Arrow",
        options: ARROW_OPTIONS.map((a) => ({ value: a.value, label: a.label })),
        value: "classic"
      });
      this.sigStartArrowSelect = startArrow.select;
      this.sigEndArrowSelect = endArrow.select;
      const startFill = createCheckboxField({ label: "Fill Start", checked: false });
      const endFill = createCheckboxField({ label: "Fill End", checked: true });
      const dashed = createCheckboxField({ label: "Dashed Line", checked: false });
      this.sigStartFillCheck = startFill.input;
      this.sigEndFillCheck = endFill.input;
      this.sigDashedCheck = dashed.input;
      const handleSaveSignal = () => {
        keyField.clearError();
        const normalizedKey = keyField.input.value.trim().toUpperCase().replace(/\s+/g, "_");
        if (!normalizedKey) {
          keyField.setError("Signal Type key is required.");
          return;
        }
        const style = {
          key: normalizedKey,
          label: labelField.input.value.trim() || normalizedKey,
          color: this.sigColorInput.value.toUpperCase(),
          startArrow: startArrow.select.value,
          endArrow: endArrow.select.value,
          startFill: startFill.input.checked ? 1 : 0,
          endFill: endFill.input.checked ? 1 : 0,
          dashed: dashed.input.checked,
          builtIn: false
        };
        this.ctx.engine.saveCustomSignalType(style);
        this.activeMode.signalType = style.key;
        keyField.input.value = "";
        labelField.input.value = "";
        this.refresh();
        this.ctx.showToast(`Saved custom Signal Type "${style.key}".`, "success");
      };
      return h(
        "details",
        { className: "av-disclosure" },
        h("summary", null, "Custom Signal Types"),
        h(
          "div",
          { className: "av-disclosure-body av-stack-sm" },
          this.customSignalsListEl,
          h("hr", { className: "av-divider" }),
          h("div", { className: "av-grid-2" }, keyField.root, labelField.root),
          h(
            "div",
            { className: "av-row", style: { alignItems: "flex-end" } },
            h(
              "div",
              { className: "av-field" },
              h("label", { htmlFor: colorId, className: "av-label" }, "Color"),
              this.sigColorInput
            ),
            h("div", { style: { flex: "1 1 auto" } }, dashed.root)
          ),
          h("div", { className: "av-grid-2" }, startArrow.root, endArrow.root),
          h("div", { className: "av-grid-2" }, startFill.root, endFill.root),
          h(
            "button",
            {
              className: "av-btn av-btn-primary av-btn-block",
              onClick: handleSaveSignal
            },
            "Save Custom Signal Type"
          )
        )
      );
    }
    renderCustomSignalsList(signals) {
      if (isInputFocusedWithin(this.customSignalsListEl)) {
        return;
      }
      clearChildren(this.customSignalsListEl);
      const overriddenKeys = new Set(Object.keys(this.ctx.engine.getSettings().customSignalTypes));
      const customList = signals.filter((s) => !s.builtIn || overriddenKeys.has(s.key));
      if (customList.length === 0) {
        this.customSignalsListEl.appendChild(
          h("div", { className: "av-field-hint" }, "No custom Signal Types defined on this diagram.")
        );
        return;
      }
      for (const sig of customList) {
        this.customSignalsListEl.appendChild(
          h(
            "div",
            { className: "av-row-between" },
            h(
              "div",
              { className: "av-row av-truncate" },
              h("span", {
                className: "av-swatch",
                style: { backgroundColor: normalizeHexColor2(sig.color, "#64748b") }
              }),
              h(
                "span",
                { className: "av-truncate", title: `${sig.label} (${sig.key})` },
                `${sig.label} (${sig.key})${sig.dashed ? " · dashed" : ""}`
              )
            ),
            h(
              "div",
              { className: "av-row" },
              h(
                "button",
                {
                  className: "av-btn av-btn-sm",
                  onClick: () => {
                    this.sigKeyInput.value = sig.key;
                    this.sigLabelInput.value = sig.label;
                    this.sigColorInput.value = normalizeHexColor2(sig.color, "#0ea5e9");
                    this.sigStartArrowSelect.value = sig.startArrow;
                    this.sigEndArrowSelect.value = sig.endArrow;
                    this.sigStartFillCheck.checked = sig.startFill === 1;
                    this.sigEndFillCheck.checked = sig.endFill === 1;
                    this.sigDashedCheck.checked = Boolean(sig.dashed);
                    this.sigKeyInput.focus();
                  }
                },
                "Edit"
              ),
              h(
                "button",
                {
                  className: "av-btn av-btn-danger av-btn-sm",
                  onClick: () => {
                    this.ctx.engine.deleteCustomSignalType(sig.key);
                    this.refresh();
                    this.ctx.showToast(
                      sig.builtIn ? `Reset Signal Type "${sig.key}" to default.` : `Deleted Signal Type "${sig.key}".`,
                      "success"
                    );
                  }
                },
                sig.builtIn ? "Reset" : "Delete"
              )
            )
          )
        );
      }
    }
    renderCableSummary(unit) {
      clearChildren(this.summaryListEl);
      const buckets = this.ctx.engine.getCablePullBuckets();
      if (buckets.length === 0) {
        this.summaryListEl.appendChild(
          h(
            "div",
            { className: "av-empty-state" },
            h("p", { className: "av-empty-title" }, "No Cables on Diagram"),
            h(
              "p",
              { className: "av-empty-desc", style: { marginBottom: "0" } },
              "Enable Active Cable Mode or assign Signal Types and lengths to connections."
            )
          )
        );
        return;
      }
      for (const bucket of buckets) {
        const groupEl = h("div", { className: "av-summary-group" });
        const headerBtn = h(
          "button",
          {
            className: "av-summary-header",
            title: `Select all ${bucket.signalType} Cables on canvas`,
            onClick: () => {
              const count = this.ctx.engine.selectAndHighlightCables(bucket.signalType);
              this.ctx.showToast(
                `Highlighted ${count} ${bucket.signalType} Cable${count === 1 ? "" : "s"}.`,
                "success"
              );
            }
          },
          h(
            "span",
            { className: "av-row av-truncate" },
            h("span", {
              className: "av-swatch",
              style: { backgroundColor: normalizeHexColor2(bucket.color, "#64748b") }
            }),
            h("span", { className: "av-truncate" }, bucket.signalType)
          ),
          h(
            "span",
            { className: "av-badge" },
            `${bucket.totalCount}× · ${bucket.totalLength}${unit}`
          )
        );
        groupEl.appendChild(headerBtn);
        for (const item of bucket.byLength) {
          const lenRowBtn = h(
            "button",
            {
              className: "av-summary-row",
              title: `Select ${bucket.signalType} (${item.formattedLength}) Cables`,
              onClick: () => {
                const count = this.ctx.engine.selectAndHighlightCables(
                  bucket.signalType,
                  item.formattedLength
                );
                this.ctx.showToast(
                  `Highlighted ${count}× ${bucket.signalType} (${item.formattedLength}).`,
                  "success"
                );
              }
            },
            h("span", null, `↳ ${item.count}× ${item.formattedLength}`),
            h("span", null, `${item.subtotalLength}${unit}`)
          );
          groupEl.appendChild(lenRowBtn);
        }
        this.summaryListEl.appendChild(groupEl);
      }
    }
  };

  // src/ui/tabs/catalog-tab.ts
  var CATEGORY_FILTERS = [
    { id: "all", label: "All" },
    { id: "video", label: "Video" },
    { id: "audio", label: "Audio" },
    { id: "lighting", label: "Lighting" },
    { id: "network", label: "Network" },
    { id: "other", label: "Other" }
  ];
  var FIXTURE_SHAPES = [
    { value: "ellipse", label: "Circle / Spot (Ellipse)" },
    { value: "trapezoid", label: "Leko / Par (Trapezoid)" },
    { value: "hexagon", label: "Wash / Strobe (Hexagon)" },
    { value: "rhombus", label: "Mover (Rhombus)" },
    { value: "triangle", label: "Blinder / Wedge (Triangle)" },
    { value: "rectangle", label: "Linear / Cyc Bar (Rectangle)" }
  ];
  function formatCategoryLabel(cat) {
    return cat.charAt(0).toUpperCase() + cat.slice(1);
  }
  var CatalogTab = class {
    constructor(ctx) {
      __publicField(this, "id", "catalog");
      __publicField(this, "root");
      __publicField(this, "ctx");
      __publicField(this, "activeCategory", "all");
      __publicField(this, "searchQuery", "");
      __publicField(this, "editingProfileId", null);
      __publicField(this, "importMode", "merge");
      __publicField(this, "confirmResetPending", false);
      __publicField(this, "chipsContainer");
      __publicField(this, "searchInput");
      __publicField(this, "clearSearchBtn");
      __publicField(this, "profileListContainer");
      __publicField(this, "profileEditorDetails");
      __publicField(this, "profileEditorSummaryTitle");
      __publicField(this, "profileEditorBody");
      __publicField(this, "quickBuilderDetails");
      this.ctx = ctx;
      this.chipsContainer = h("div", {
        className: "av-row-wrap",
        role: "group",
        aria: { label: "Filter Device Catalog by category" }
      });
      const searchId = uid("av-catalog-search");
      this.searchInput = h("input", {
        id: searchId,
        type: "search",
        className: "av-input",
        placeholder: "Search Make, Model, or Role...",
        onInput: () => {
          this.searchQuery = this.searchInput.value;
          this.clearSearchBtn.hidden = this.searchQuery.length === 0;
          this.renderProfileList();
        },
        onKeyDown: (ev) => {
          if (ev.key === "Escape" && this.searchQuery.length > 0) {
            ev.stopPropagation();
            this.searchInput.value = "";
            this.searchQuery = "";
            this.clearSearchBtn.hidden = true;
            this.renderProfileList();
          }
        }
      });
      this.clearSearchBtn = h(
        "button",
        {
          className: "av-btn av-btn-sm",
          hidden: true,
          title: "Clear search filter",
          onClick: () => {
            this.searchInput.value = "";
            this.searchQuery = "";
            this.clearSearchBtn.hidden = true;
            this.renderProfileList();
            this.searchInput.focus();
          }
        },
        "Clear"
      );
      const filterCard = h(
        "div",
        { className: "av-card av-stack-sm" },
        h(
          "div",
          { className: "av-card-header" },
          h("label", { htmlFor: searchId, className: "av-card-title" }, "Device Catalog"),
          h(
            "button",
            {
              className: "av-btn av-btn-primary av-btn-sm",
              onClick: () => this.openProfileEditor(null)
            },
            "+ New Profile"
          )
        ),
        this.chipsContainer,
        h("div", { className: "av-row" }, this.searchInput, this.clearSearchBtn)
      );
      this.profileListContainer = h("div", { className: "av-stack-sm" });
      this.profileEditorSummaryTitle = h("span", null, "New Device Profile");
      this.profileEditorBody = h("div", { className: "av-disclosure-body av-stack-sm" });
      this.profileEditorDetails = h(
        "details",
        { className: "av-disclosure" },
        h("summary", null, this.profileEditorSummaryTitle),
        this.profileEditorBody
      );
      this.quickBuilderDetails = this.buildQuickBlockBuilder();
      const footerCard = this.buildCatalogFooter();
      this.root = h(
        "div",
        { className: "av-stack" },
        filterCard,
        this.profileListContainer,
        this.profileEditorDetails,
        this.quickBuilderDetails,
        footerCard
      );
      this.renderCategoryChips();
      this.renderProfileList();
      this.renderProfileEditorForm(null);
    }
    refresh(options) {
      this.renderCategoryChips();
      this.renderProfileList();
      if (options?.preserveFocus && isInputFocusedWithin(this.profileEditorDetails)) {
        return;
      }
      if (!this.profileEditorDetails.open) {
        this.editingProfileId = null;
        this.renderProfileEditorForm(null);
      }
    }
    renderCategoryChips() {
      clearChildren(this.chipsContainer);
      for (const cat of CATEGORY_FILTERS) {
        const active = this.activeCategory === cat.id;
        this.chipsContainer.appendChild(
          h(
            "button",
            {
              className: active ? "av-chip is-active" : "av-chip",
              aria: { pressed: active },
              onClick: () => {
                this.activeCategory = cat.id;
                this.renderCategoryChips();
                this.renderProfileList();
              }
            },
            cat.label
          )
        );
      }
    }
    renderProfileList() {
      clearChildren(this.profileListContainer);
      const catalog = this.ctx.engine.getCatalog();
      const q = this.searchQuery.trim().toLowerCase();
      const filtered = catalog.filter((profile) => {
        if (this.activeCategory !== "all" && profile.category !== this.activeCategory) {
          return false;
        }
        if (!q) return true;
        return profile.make.toLowerCase().includes(q) || profile.model.toLowerCase().includes(q) || profile.defaultRole.toLowerCase().includes(q) || profile.category.toLowerCase().includes(q);
      });
      if (filtered.length === 0) {
        this.profileListContainer.appendChild(
          h(
            "div",
            { className: "av-empty-state" },
            h(
              "p",
              { className: "av-empty-title" },
              catalog.length === 0 ? "Device Catalog is Empty" : "No Matching Device Profiles"
            ),
            h(
              "p",
              { className: "av-empty-desc" },
              catalog.length === 0 ? "Create a Device Profile below or restore the built-in catalog." : "Try clearing your search query or switching category filters."
            ),
            catalog.length === 0 ? h(
              "button",
              {
                className: "av-btn av-btn-primary av-btn-sm",
                onClick: () => {
                  this.ctx.engine.resetBuiltInProfiles();
                  this.ctx.showToast("Restored built-in Device Profiles.", "success");
                  this.refresh();
                }
              },
              "Restore Built-ins"
            ) : h(
              "button",
              {
                className: "av-btn av-btn-sm",
                onClick: () => {
                  this.activeCategory = "all";
                  this.searchQuery = "";
                  this.searchInput.value = "";
                  this.clearSearchBtn.hidden = true;
                  this.renderCategoryChips();
                  this.renderProfileList();
                }
              },
              "Reset Filters"
            )
          )
        );
        return;
      }
      for (const profile of filtered) {
        this.profileListContainer.appendChild(this.buildProfileCard(profile));
      }
    }
    buildProfileCard(profile) {
      const borderColor = normalizeHexColor2(profile.color, "#94a3b8");
      const isFixture = profile.kind === "fixture";
      const dmxModes = profile.dmxModes ?? [];
      let specsText = `${profile.wattage}W`;
      let specsTooltip = `${profile.make} ${profile.model} — ${profile.wattage}W`;
      if (isFixture) {
        const defaultMode = dmxModes.find((m) => m.name === profile.defaultDmxMode) ?? dmxModes[0];
        if (defaultMode) {
          specsText += ` · DMX: ${defaultMode.name} (${defaultMode.footprint}ch)`;
          specsTooltip += ` | Modes: ${dmxModes.map((m) => `${m.name} (${m.footprint}ch)`).join(", ")}`;
        }
      } else {
        specsText += ` · ${profile.portsIn.length} In / ${profile.portsOut.length} Out`;
        if (profile.portsIn.length > 0 || profile.portsOut.length > 0) {
          specsTooltip += ` | In: ${profile.portsIn.join(", ") || "None"} | Out: ${profile.portsOut.join(", ") || "None"}`;
        }
      }
      let modeSelect = null;
      if (isFixture && dmxModes.length > 1) {
        modeSelect = h(
          "select",
          {
            className: "av-select",
            style: { padding: "3px 5px", fontSize: "11px", maxWidth: "122px" },
            aria: { label: `Select DMX Mode for ${profile.model}` }
          },
          dmxModes.map(
            (m) => h(
              "option",
              {
                value: m.name,
                selected: m.name === (profile.defaultDmxMode ?? dmxModes[0]?.name)
              },
              `${m.name} (${m.footprint}ch)`
            )
          )
        );
      }
      const handlePlace = () => {
        const selectedMode = modeSelect?.value ?? profile.defaultDmxMode;
        const cellId = this.ctx.engine.placeFromProfile(
          profile.id,
          isFixture && selectedMode ? { dmxMode: selectedMode } : void 0
        );
        if (cellId) {
          this.ctx.refreshHeaderAudit();
          this.ctx.showToast(`Placed ${profile.make} ${profile.model}.`, "success");
        } else {
          this.ctx.showToast("Unable to place Device Profile onto canvas.", "error");
        }
      };
      const handleSync = () => {
        const syncedCount = this.ctx.engine.syncCanvasFromProfile(profile.id);
        this.ctx.refreshHeaderAudit();
        this.ctx.showToast(
          syncedCount > 0 ? `Synced ${syncedCount} diagram item${syncedCount === 1 ? "" : "s"} with ${profile.model}.` : `No matching ${profile.model} items found on diagram.`,
          syncedCount > 0 ? "success" : "warning"
        );
      };
      return h(
        "div",
        {
          className: "av-profile-card",
          style: { borderLeftColor: borderColor }
        },
        h(
          "div",
          { className: "av-row-between" },
          h(
            "div",
            {
              className: "av-profile-title",
              title: `${profile.make} ${profile.model}`
            },
            `${profile.make} ${profile.model}`
          ),
          h(
            "div",
            { className: "av-row" },
            isFixture ? h("span", { className: "av-badge av-badge-info" }, "Fixture") : null,
            h("span", { className: "av-badge" }, formatCategoryLabel(profile.category))
          )
        ),
        h(
          "div",
          { className: "av-profile-meta", title: specsTooltip },
          specsText
        ),
        h(
          "div",
          { className: "av-row-wrap" },
          modeSelect,
          h(
            "button",
            {
              className: "av-btn av-btn-primary av-btn-sm",
              onClick: handlePlace
            },
            "+ Place"
          ),
          h(
            "button",
            {
              className: "av-btn av-btn-sm",
              title: "Edit Device Profile specification",
              onClick: () => this.openProfileEditor(profile)
            },
            "Edit"
          ),
          h(
            "button",
            {
              className: "av-btn av-btn-sm",
              title: "Update matching Make/Model items on active diagram",
              onClick: handleSync
            },
            "Sync Canvas"
          ),
          !profile.builtIn ? h(
            "button",
            {
              className: "av-btn av-btn-danger av-btn-sm",
              title: "Delete custom Device Profile",
              onClick: () => {
                this.ctx.engine.deleteProfile(profile.id);
                if (this.editingProfileId === profile.id) {
                  this.editingProfileId = null;
                  this.profileEditorDetails.open = false;
                  this.renderProfileEditorForm(null);
                }
                this.ctx.showToast(`Deleted profile ${profile.model}.`, "success");
                this.renderProfileList();
              }
            },
            "Delete"
          ) : null
        )
      );
    }
    openProfileEditor(profile) {
      this.editingProfileId = profile?.id ?? null;
      this.renderProfileEditorForm(profile);
      this.profileEditorDetails.open = true;
      this.profileEditorDetails.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    renderProfileEditorForm(profile) {
      clearChildren(this.profileEditorBody);
      this.profileEditorSummaryTitle.textContent = profile ? `Edit Profile: ${profile.make} ${profile.model}` : "New / Edit Device Profile";
      let currentKind = profile?.kind ?? "equipment";
      const kindSelect = createSelectField({
        label: "Profile Kind",
        options: [
          { value: "equipment", label: "Equipment (Port Block)" },
          { value: "fixture", label: "Fixture (Lighting Symbol + DMX)" }
        ],
        value: currentKind,
        onChange: (val) => {
          currentKind = val === "fixture" ? "fixture" : "equipment";
          equipmentSection.hidden = currentKind !== "equipment";
          fixtureSection.hidden = currentKind !== "fixture";
          if (currentKind === "fixture" && categoryField.select.value !== "lighting") {
            categoryField.select.value = "lighting";
          }
        }
      });
      const categoryField = createSelectField({
        label: "Category",
        options: [
          { value: "video", label: "Video" },
          { value: "audio", label: "Audio" },
          { value: "lighting", label: "Lighting" },
          { value: "network", label: "Network" },
          { value: "other", label: "Other" }
        ],
        value: profile?.category ?? "video"
      });
      const makeField = createTextField({
        label: "Make *",
        value: profile?.make ?? "",
        placeholder: "e.g. Ross Video, Chauvet"
      });
      const modelField = createTextField({
        label: "Model *",
        value: profile?.model ?? "",
        placeholder: "e.g. Carbonite Ultra, Maverick MK3"
      });
      const defaultRoleField = createTextField({
        label: "Default Role",
        value: profile?.defaultRole ?? "",
        placeholder: "e.g. Production Switcher, Key Wash"
      });
      const wattageField = createTextField({
        label: "Wattage",
        type: "number",
        min: 0,
        step: "any",
        unitHint: "W",
        value: String(profile?.wattage ?? 0)
      });
      const weightField = createTextField({
        label: "Weight",
        type: "number",
        min: 0,
        step: "any",
        value: String(profile?.weight ?? 0)
      });
      const colorId = uid("av-prof-color");
      const colorInput = h("input", {
        id: colorId,
        type: "color",
        className: "av-color-picker",
        value: normalizeHexColor2(profile?.color, "#dbeafe")
      });
      const strokeId = uid("av-prof-stroke");
      const strokeInput = h("input", {
        id: strokeId,
        type: "color",
        className: "av-color-picker",
        value: normalizeHexColor2(profile?.strokeColor, "#475569")
      });
      const colorRow = h(
        "div",
        { className: "av-grid-2" },
        h(
          "div",
          { className: "av-field" },
          h("label", { htmlFor: colorId, className: "av-label" }, "Fill / Lane Color"),
          colorInput
        ),
        h(
          "div",
          { className: "av-field" },
          h("label", { htmlFor: strokeId, className: "av-label" }, "Stroke Color"),
          strokeInput
        )
      );
      const portsInField = createTextField({
        label: "Input Ports (shorthand or comma list)",
        value: profile?.portsIn.join(", ") ?? "",
        placeholder: "e.g. 4x SDI In, 2x HDMI In"
      });
      const portsOutField = createTextField({
        label: "Output Ports (shorthand or comma list)",
        value: profile?.portsOut.join(", ") ?? "",
        placeholder: "e.g. 2x PGM, Multiview"
      });
      const equipmentSection = h(
        "div",
        { className: "av-stack-sm", hidden: currentKind !== "equipment" },
        portsInField.root,
        portsOutField.root
      );
      const shapeSelect = createSelectField({
        label: "Symbol Shape",
        options: FIXTURE_SHAPES.map((s) => ({ value: s.value, label: s.label })),
        value: profile?.fixtureShape ?? "ellipse"
      });
      const workingModes = profile?.dmxModes && profile.dmxModes.length > 0 ? profile.dmxModes.map((m) => ({ ...m })) : [{ name: "Standard", footprint: 16 }];
      let defaultModeIdx = Math.max(
        0,
        workingModes.findIndex((m) => m.name === profile?.defaultDmxMode)
      );
      const modesListEl = h("div", { className: "av-stack-sm" });
      const modesErrorEl = h("div", { className: "av-field-error", hidden: true });
      const renderModeRows = () => {
        clearChildren(modesListEl);
        workingModes.forEach((modeItem, idx) => {
          const nameInput = h("input", {
            type: "text",
            className: "av-input",
            placeholder: "Mode name",
            value: modeItem.name,
            aria: { label: `DMX Mode ${idx + 1} name` },
            onInput: () => {
              modeItem.name = nameInput.value;
            }
          });
          const fpInput = h("input", {
            type: "number",
            className: "av-input",
            style: { width: "64px", flexShrink: "0" },
            min: 1,
            max: 512,
            step: 1,
            value: String(modeItem.footprint),
            aria: { label: `DMX Mode ${idx + 1} footprint` },
            onInput: () => {
              modeItem.footprint = Number(fpInput.value) || 1;
            }
          });
          const defaultBtn = h(
            "button",
            {
              className: idx === defaultModeIdx ? "av-chip is-active" : "av-chip",
              title: "Set as default DMX Mode",
              onClick: () => {
                defaultModeIdx = idx;
                renderModeRows();
              }
            },
            idx === defaultModeIdx ? "Default" : "Set Def"
          );
          const removeModeBtn = h(
            "button",
            {
              className: "av-btn av-btn-danger av-btn-icon av-btn-sm",
              disabled: workingModes.length <= 1,
              title: "Remove DMX Mode",
              aria: { label: `Remove DMX Mode ${modeItem.name}` },
              onClick: () => {
                workingModes.splice(idx, 1);
                if (defaultModeIdx >= workingModes.length) {
                  defaultModeIdx = Math.max(0, workingModes.length - 1);
                }
                renderModeRows();
              }
            },
            "×"
          );
          modesListEl.appendChild(
            h("div", { className: "av-port-row" }, nameInput, fpInput, defaultBtn, removeModeBtn)
          );
        });
      };
      renderModeRows();
      const fixtureSection = h(
        "div",
        { className: "av-stack-sm", hidden: currentKind !== "fixture" },
        shapeSelect.root,
        h(
          "div",
          { className: "av-row-between" },
          h("span", { className: "av-label" }, "DMX Modes & Footprints"),
          h(
            "button",
            {
              className: "av-btn av-btn-sm",
              onClick: () => {
                workingModes.push({
                  name: `Mode ${workingModes.length + 1}`,
                  footprint: 16
                });
                renderModeRows();
              }
            },
            "+ Add Mode"
          )
        ),
        modesListEl,
        modesErrorEl
      );
      const handleSaveProfile = () => {
        makeField.clearError();
        modelField.clearError();
        wattageField.clearError();
        weightField.clearError();
        modesErrorEl.hidden = true;
        let invalid = false;
        const make = makeField.input.value.trim();
        const model = modelField.input.value.trim();
        if (!make) {
          makeField.setError("Make is required.");
          invalid = true;
        }
        if (!model) {
          modelField.setError("Model is required.");
          invalid = true;
        }
        const wattage = Number(wattageField.input.value || "0");
        if (!Number.isFinite(wattage) || wattage < 0) {
          wattageField.setError("Wattage must be >= 0.");
          invalid = true;
        }
        const weight = Number(weightField.input.value || "0");
        if (!Number.isFinite(weight) || weight < 0) {
          weightField.setError("Weight must be >= 0.");
          invalid = true;
        }
        const cleanedModes = [];
        if (currentKind === "fixture") {
          for (const m of workingModes) {
            const name = m.name.trim();
            const fp = Math.round(Number(m.footprint));
            if (!name || !Number.isInteger(fp) || fp < 1 || fp > 512) {
              modesErrorEl.textContent = "Every DMX Mode needs a name and footprint between 1 and 512.";
              modesErrorEl.hidden = false;
              invalid = true;
              break;
            }
            cleanedModes.push({ name, footprint: fp });
          }
          if (cleanedModes.length === 0) {
            modesErrorEl.textContent = "Add at least one DMX Mode.";
            modesErrorEl.hidden = false;
            invalid = true;
          }
        }
        if (invalid) {
          this.ctx.showToast("Please fix errors in the Device Profile form.", "error");
          return;
        }
        const parsedIn = currentKind === "equipment" ? this.ctx.engine.parsePortShorthand(portsInField.input.value, "in").map((p) => p.name) : [];
        const parsedOut = currentKind === "equipment" ? this.ctx.engine.parsePortShorthand(portsOutField.input.value, "out").map((p) => p.name) : [];
        const defaultModeName = currentKind === "fixture" ? cleanedModes[defaultModeIdx]?.name ?? cleanedModes[0]?.name : void 0;
        const saved = this.ctx.engine.saveProfile({
          id: profile?.id,
          category: categoryField.select.value,
          kind: currentKind,
          make,
          model,
          defaultRole: defaultRoleField.input.value.trim() || model,
          wattage,
          weight,
          color: colorInput.value,
          strokeColor: strokeInput.value,
          portsIn: parsedIn,
          portsOut: parsedOut,
          dmxModes: currentKind === "fixture" ? cleanedModes : void 0,
          defaultDmxMode: defaultModeName,
          fixtureShape: currentKind === "fixture" ? shapeSelect.select.value : void 0,
          builtIn: profile?.builtIn
        });
        this.editingProfileId = null;
        this.profileEditorDetails.open = false;
        this.renderProfileEditorForm(null);
        this.renderProfileList();
        this.ctx.showToast(`Saved Device Profile "${saved.make} ${saved.model}".`, "success");
      };
      const formContent = h(
        "div",
        { className: "av-stack-sm" },
        h("div", { className: "av-grid-2" }, kindSelect.root, categoryField.root),
        h("div", { className: "av-grid-2" }, makeField.root, modelField.root),
        defaultRoleField.root,
        h("div", { className: "av-grid-2" }, wattageField.root, weightField.root),
        colorRow,
        equipmentSection,
        fixtureSection,
        h(
          "div",
          { className: "av-row" },
          h(
            "button",
            {
              className: "av-btn av-btn-primary av-btn-block",
              onClick: handleSaveProfile
            },
            profile ? "Save Profile Changes" : "Create Device Profile"
          ),
          h(
            "button",
            {
              className: "av-btn",
              onClick: () => {
                this.editingProfileId = null;
                this.profileEditorDetails.open = false;
                this.renderProfileEditorForm(null);
              }
            },
            "Cancel"
          )
        )
      );
      bindKeyboardFormActions(formContent, {
        onSubmit: handleSaveProfile,
        onCancel: () => {
          this.editingProfileId = null;
          this.profileEditorDetails.open = false;
          this.renderProfileEditorForm(null);
        }
      });
      this.profileEditorBody.appendChild(formContent);
    }
    buildQuickBlockBuilder() {
      const roleField = createTextField({
        label: "Role *",
        placeholder: "e.g. Camera CCU 1"
      });
      const makeField = createTextField({
        label: "Make",
        placeholder: "e.g. Sony"
      });
      const modelField = createTextField({
        label: "Model",
        placeholder: "e.g. HDCU-3500"
      });
      const wattageField = createTextField({
        label: "Wattage",
        type: "number",
        min: 0,
        step: "any",
        unitHint: "W",
        value: "0"
      });
      const weightField = createTextField({
        label: "Weight",
        type: "number",
        min: 0,
        step: "any",
        value: "0"
      });
      const ipField = createTextField({
        label: "IP Address",
        placeholder: "Optional IPv4"
      });
      const laneColorId = uid("av-qb-color");
      const laneColorPicker = h("input", {
        id: laneColorId,
        type: "color",
        className: "av-color-picker",
        value: "#e2e8f0"
      });
      const portsInId = uid("av-qb-in");
      const portsInArea = h("textarea", {
        id: portsInId,
        className: "av-textarea",
        rows: 2,
        placeholder: "e.g. SMPTE Fiber, Ref In, Intercom"
      });
      const portsOutId = uid("av-qb-out");
      const portsOutArea = h("textarea", {
        id: portsOutId,
        className: "av-textarea",
        rows: 2,
        placeholder: "e.g. 4x 12G-SDI Out, Return"
      });
      const categorySelect = createSelectField({
        label: "Catalog Category",
        options: [
          { value: "video", label: "Video" },
          { value: "audio", label: "Audio" },
          { value: "lighting", label: "Lighting" },
          { value: "network", label: "Network" },
          { value: "other", label: "Other" }
        ],
        value: "video"
      });
      categorySelect.root.hidden = true;
      const saveToCatalogCheck = createCheckboxField({
        label: "Also save to Device Catalog",
        checked: false,
        onChange: (checked) => {
          categorySelect.root.hidden = !checked;
        }
      });
      const handleBuild = () => {
        roleField.clearError();
        ipField.clearError();
        const role = roleField.input.value.trim();
        const rawIp = ipField.input.value.trim();
        let hasErr = false;
        if (!role) {
          roleField.setError("Role is required to generate an Equipment block.");
          hasErr = true;
        }
        if (rawIp && !isValidIpv4(rawIp)) {
          ipField.setError("Enter a valid IPv4 address (e.g. 192.168.1.10).");
          hasErr = true;
        }
        if (hasErr) {
          return;
        }
        const buildInput = {
          role,
          make: makeField.input.value.trim() || "Custom",
          model: modelField.input.value.trim() || role,
          wattage: Math.max(0, Number(wattageField.input.value) || 0),
          weight: Math.max(0, Number(weightField.input.value) || 0),
          ip: rawIp || void 0,
          laneColor: laneColorPicker.value,
          portsInText: portsInArea.value,
          portsOutText: portsOutArea.value,
          saveToCatalog: saveToCatalogCheck.input.checked,
          category: categorySelect.select.value
        };
        this.ctx.engine.buildCustomEquipmentBlock(buildInput);
        this.ctx.refreshHeaderAudit();
        this.renderProfileList();
        this.ctx.showToast(`Placed custom Equipment "${role}".`, "success");
      };
      const body = h(
        "div",
        { className: "av-disclosure-body av-stack-sm" },
        roleField.root,
        h("div", { className: "av-grid-2" }, makeField.root, modelField.root),
        h("div", { className: "av-grid-2" }, wattageField.root, weightField.root),
        h(
          "div",
          { className: "av-row", style: { alignItems: "flex-end" } },
          h("div", { style: { flex: "1 1 auto" } }, ipField.root),
          h(
            "div",
            { className: "av-field" },
            h("label", { htmlFor: laneColorId, className: "av-label" }, "Color"),
            laneColorPicker
          )
        ),
        h(
          "div",
          { className: "av-field" },
          h("label", { htmlFor: portsInId, className: "av-label" }, "Input Ports"),
          portsInArea
        ),
        h(
          "div",
          { className: "av-field" },
          h("label", { htmlFor: portsOutId, className: "av-label" }, "Output Ports"),
          portsOutArea
        ),
        saveToCatalogCheck.root,
        categorySelect.root,
        h(
          "button",
          {
            className: "av-btn av-btn-primary av-btn-block",
            onClick: handleBuild
          },
          "Build & Place Equipment"
        )
      );
      return h(
        "details",
        { className: "av-disclosure" },
        h("summary", null, "Custom Quick Block Builder"),
        body
      );
    }
    buildCatalogFooter() {
      const modeSelectId = uid("av-cat-import-mode");
      const modeSelect = h(
        "select",
        {
          id: modeSelectId,
          className: "av-select",
          style: { width: "auto", fontSize: "11px", padding: "4px 6px" },
          aria: { label: "Catalog JSON import mode" },
          onChange: () => {
            this.importMode = modeSelect.value === "replace" ? "replace" : "merge";
          }
        },
        h("option", { value: "merge", selected: true }, "Merge"),
        h("option", { value: "replace" }, "Replace")
      );
      const resetBtn = h(
        "button",
        {
          className: "av-btn av-btn-sm",
          onClick: () => {
            if (!this.confirmResetPending) {
              this.confirmResetPending = true;
              resetBtn.textContent = "Confirm Reset?";
              resetBtn.classList.add("av-btn-danger");
              setTimeout(() => {
                if (this.confirmResetPending) {
                  this.confirmResetPending = false;
                  resetBtn.textContent = "Reset Built-ins";
                  resetBtn.classList.remove("av-btn-danger");
                }
              }, 3500);
              return;
            }
            this.confirmResetPending = false;
            resetBtn.textContent = "Reset Built-ins";
            resetBtn.classList.remove("av-btn-danger");
            this.ctx.engine.resetBuiltInProfiles();
            this.renderProfileList();
            this.ctx.showToast("Built-in Device Profiles restored.", "success");
          }
        },
        "Reset Built-ins"
      );
      return h(
        "div",
        { className: "av-card av-stack-sm" },
        h("div", { className: "av-label" }, "Catalog Management"),
        h(
          "div",
          { className: "av-row-wrap" },
          modeSelect,
          h(
            "button",
            {
              className: "av-btn av-btn-sm",
              onClick: async () => {
                const picked = await pickJsonFile();
                if (!picked) return;
                try {
                  const res = this.ctx.engine.importCatalogJson(picked.text, this.importMode);
                  this.renderProfileList();
                  this.ctx.showToast(
                    `Imported ${res.imported} Device Profile${res.imported === 1 ? "" : "s"} from ${picked.filename}.`,
                    "success"
                  );
                } catch (err) {
                  const msg = err instanceof Error ? err.message : "Invalid catalog JSON file.";
                  this.ctx.showToast(`Import failed: ${msg}`, "error");
                }
              }
            },
            "Import JSON"
          ),
          h(
            "button",
            {
              className: "av-btn av-btn-sm",
              onClick: () => {
                const json = this.ctx.engine.exportCatalogJson();
                downloadTextFile(
                  "drawio-av-catalog.json",
                  json,
                  "application/json;charset=utf-8;"
                );
                this.ctx.showToast("Exported Device Catalog JSON.", "success");
              }
            },
            "Export JSON"
          ),
          resetBtn
        )
      );
    }
  };

  // src/ui/tabs/inspector-tab.ts
  function hasMixedField(mixedFields, ...candidates) {
    for (const key of candidates) {
      if (mixedFields.includes(key)) {
        return true;
      }
    }
    return false;
  }
  function makeSelectionKey(state) {
    return `${state.mode}|${state.cellIds.join(",")}`;
  }
  var InspectorTab = class {
    constructor(ctx) {
      __publicField(this, "id", "inspector");
      __publicField(this, "root");
      __publicField(this, "ctx");
      __publicField(this, "lastSelectionKey", "");
      __publicField(this, "lastDataFingerprint", "");
      __publicField(this, "hasDirtyEdits", false);
      this.ctx = ctx;
      this.root = h("div", { className: "av-stack" });
      this.refresh();
    }
    refresh(_options) {
      const state = this.ctx.engine.getSelectionInspectorState();
      const settings = this.ctx.engine.getSettings();
      const selectionKey = makeSelectionKey(state);
      const signalKeys = state.mode === "cable" ? this.ctx.engine.getSignalTypes().map((s) => `${s.key}:${s.label}:${s.color}`) : null;
      const fixtureCatalogModes = state.mode === "fixture" && state.equipmentValues ? this.ctx.engine.getCatalog().find(
        (p) => p.kind === "fixture" && p.model.toLowerCase() === state.equipmentValues.model.trim().toLowerCase()
      )?.dmxModes ?? null : null;
      const dataFingerprint = JSON.stringify({
        state,
        unit: settings.unit,
        signalKeys,
        fixtureCatalogModes
      });
      if (this.root.childElementCount > 0 && selectionKey === this.lastSelectionKey && dataFingerprint === this.lastDataFingerprint) {
        return;
      }
      this.lastSelectionKey = selectionKey;
      this.lastDataFingerprint = dataFingerprint;
      this.hasDirtyEdits = false;
      clearChildren(this.root);
      switch (state.mode) {
        case "empty":
          this.renderEmptyState();
          break;
        case "unprovisioned":
          this.renderUnprovisionedState(state);
          break;
        case "heterogeneous":
          this.renderHeterogeneousState(state);
          break;
        case "equipment":
        case "fixture":
          this.renderEquipmentOrFixtureForm(state);
          break;
        case "cable":
          this.renderCableForm(state);
          break;
      }
    }
    renderEmptyState() {
      const empty = h(
        "div",
        { className: "av-empty-state" },
        h("p", { className: "av-empty-title" }, "No Selection on Diagram"),
        h(
          "p",
          { className: "av-empty-desc" },
          "Select Equipment, Fixtures, Cables, or standard Draw.io shapes on the canvas to inspect, provision, or batch-edit."
        ),
        h(
          "div",
          { className: "av-stack-sm" },
          h(
            "button",
            {
              className: "av-btn av-btn-primary av-btn-block",
              onClick: () => this.ctx.openTab("catalog")
            },
            "Open Device Catalog"
          ),
          h(
            "div",
            { className: "av-grid-2" },
            h(
              "button",
              {
                className: "av-btn av-btn-block",
                onClick: () => this.ctx.openTab("cables")
              },
              "Cable Tools"
            ),
            h(
              "button",
              {
                className: "av-btn av-btn-block",
                onClick: () => this.ctx.openTab("schedules")
              },
              "Open Schedules"
            )
          )
        )
      );
      this.root.appendChild(empty);
    }
    renderUnprovisionedState(state) {
      const count = state.selectedCount;
      const noun = count === 1 ? "Shape" : "Shapes";
      const card = h(
        "div",
        { className: "av-card av-stack-sm" },
        h(
          "div",
          { className: "av-card-header" },
          h("h3", { className: "av-card-title" }, "Unprovisioned Selection"),
          h("span", { className: "av-badge av-badge-info" }, `${count} ${noun}`)
        ),
        h(
          "p",
          { className: "av-card-subtitle" },
          "Convert selected Draw.io shapes into tracked AV entities to appear on Schedules and Audits."
        ),
        h(
          "button",
          {
            className: "av-btn av-btn-primary av-btn-block",
            onClick: () => {
              const updated = this.ctx.engine.provisionSelection("equipment", false);
              this.ctx.showToast(
                `Provisioned ${updated} Equipment item${updated === 1 ? "" : "s"}.`,
                updated > 0 ? "success" : "warning"
              );
              this.lastDataFingerprint = "";
              this.refresh();
            }
          },
          "Provision as Equipment"
        ),
        h(
          "button",
          {
            className: "av-btn av-btn-block",
            disabled: count < 2,
            title: count < 2 ? "Select at least 2 shapes to group into a single Equipment item" : "Group selected shapes and provision as one Equipment item",
            onClick: () => {
              const updated = this.ctx.engine.provisionSelection("equipment", true);
              this.ctx.showToast(
                updated > 0 ? "Grouped and provisioned as single Equipment." : "Could not group selection.",
                updated > 0 ? "success" : "warning"
              );
              this.lastDataFingerprint = "";
              this.refresh();
            }
          },
          "Group & Provision as Single Equipment"
        ),
        h(
          "button",
          {
            className: "av-btn av-btn-block",
            onClick: () => {
              const updated = this.ctx.engine.provisionSelection("fixture", false);
              this.ctx.showToast(
                `Provisioned ${updated} Fixture${updated === 1 ? "" : "s"}.`,
                updated > 0 ? "success" : "warning"
              );
              this.lastDataFingerprint = "";
              this.refresh();
            }
          },
          "Provision as Fixture"
        )
      );
      this.root.appendChild(card);
    }
    renderHeterogeneousState(state) {
      const card = h(
        "div",
        { className: "av-card av-stack-sm" },
        h(
          "div",
          { className: "av-card-header" },
          h("h3", { className: "av-card-title" }, "Mixed Entity Types Selected"),
          h("span", { className: "av-badge av-badge-warning" }, `${state.selectedCount} Selected`)
        ),
        h(
          "div",
          { className: "av-banner av-banner-warning" },
          "Your selection combines incompatible types (for example Equipment, Cables, or unprovisioned shapes). Narrow your selection to a single entity kind to batch-edit properties."
        ),
        h(
          "div",
          { className: "av-grid-2" },
          h(
            "button",
            {
              className: "av-btn av-btn-sm",
              onClick: () => this.ctx.openTab("cables")
            },
            "Cable Batch Tools"
          ),
          h(
            "button",
            {
              className: "av-btn av-btn-sm",
              onClick: () => this.ctx.openTab("lighting")
            },
            "Lighting Patch Tools"
          )
        )
      );
      this.root.appendChild(card);
    }
    renderEquipmentOrFixtureForm(state) {
      const eq = state.equipmentValues;
      if (!eq) return;
      const isFixture = state.mode === "fixture";
      const fx = state.fixtureValues;
      const isBatch = state.selectedCount > 1;
      const entityLabel = isFixture ? "Fixture" : "Equipment";
      const dirtyFields = /* @__PURE__ */ new Set();
      const clearedMixedFields = /* @__PURE__ */ new Set();
      const markEqDirty = (field) => {
        clearedMixedFields.delete(field);
        dirtyFields.add(field);
        this.hasDirtyEdits = true;
      };
      const markEqCleared = (field) => {
        clearedMixedFields.add(field);
        dirtyFields.add(field);
        this.hasDirtyEdits = true;
      };
      const roleMixed = hasMixedField(state.mixedFields, "role", "eq-role", "label");
      const makeMixed = hasMixedField(state.mixedFields, "make", "eq-make");
      const modelMixed = hasMixedField(state.mixedFields, "model", "eq-model");
      const wattageMixed = hasMixedField(state.mixedFields, "wattage", "eq-wattage");
      const weightMixed = hasMixedField(state.mixedFields, "weight", "eq-weight");
      const ipMixed = hasMixedField(state.mixedFields, "ip", "eq-ip");
      const colorMixed = hasMixedField(state.mixedFields, "laneColor", "eq-lane-color");
      const captionMixed = hasMixedField(state.mixedFields, "showCaption", "av-caption");
      const fidMixed = hasMixedField(state.mixedFields, "fixtureId", "fixture-id");
      const dmxModeMixed = hasMixedField(state.mixedFields, "dmxMode", "dmx-mode");
      const footprintMixed = hasMixedField(state.mixedFields, "dmxFootprint", "dmx-footprint");
      const universeMixed = hasMixedField(state.mixedFields, "dmxUniverse", "dmx-universe");
      const channelMixed = hasMixedField(state.mixedFields, "dmxChannel", "dmx-channel");
      const roleField = createTextField({
        label: "Role",
        value: eq.role,
        placeholder: isFixture ? "e.g. Key Light, Front Wash" : "e.g. Program Switcher, FOH Switch",
        mixed: roleMixed,
        allowClearMixed: true,
        onClearMixed: () => markEqCleared("role"),
        onInput: () => markEqDirty("role")
      });
      const makeField = createTextField({
        label: "Make",
        value: eq.make,
        placeholder: "e.g. Blackmagic, Yamaha",
        mixed: makeMixed,
        allowClearMixed: true,
        onClearMixed: () => markEqCleared("make"),
        onInput: () => markEqDirty("make")
      });
      const modelField = createTextField({
        label: "Model",
        value: eq.model,
        placeholder: "e.g. ATEM 2 M/E, QL5",
        mixed: modelMixed,
        allowClearMixed: true,
        onClearMixed: () => markEqCleared("model"),
        onInput: () => markEqDirty("model")
      });
      const wattageField = createTextField({
        label: "Wattage",
        type: "number",
        min: 0,
        step: "any",
        unitHint: "W",
        value: eq.wattage,
        placeholder: "0",
        mixed: wattageMixed,
        onInput: () => markEqDirty("wattage")
      });
      const weightField = createTextField({
        label: "Weight",
        type: "number",
        min: 0,
        step: "any",
        value: eq.weight,
        placeholder: "0",
        mixed: weightMixed,
        onInput: () => markEqDirty("weight")
      });
      const ipField = createTextField({
        label: "IP Address",
        value: eq.ip,
        placeholder: "e.g. 192.168.10.20",
        mixed: ipMixed,
        allowClearMixed: true,
        onClearMixed: () => markEqCleared("ip"),
        onInput: () => markEqDirty("ip")
      });
      const colorId = uid("av-eq-color");
      const initialHex = normalizeHexColor2(eq.laneColor, "#dbeafe");
      const colorHexInput = h("input", {
        type: "text",
        className: colorMixed ? "av-input is-mixed" : "av-input",
        value: colorMixed ? "" : initialHex,
        placeholder: colorMixed ? MIXED_PLACEHOLDER : "#dbeafe",
        aria: { label: "Color hex value" },
        onInput: () => {
          colorHexInput.classList.remove("is-mixed", "is-invalid");
          markEqDirty("laneColor");
          if (/^#[0-9a-fA-F]{6}$/.test(colorHexInput.value.trim())) {
            colorPicker.value = colorHexInput.value.trim().toLowerCase();
          }
        }
      });
      const colorPicker = h("input", {
        id: colorId,
        type: "color",
        className: "av-color-picker",
        value: initialHex,
        onInput: () => {
          markEqDirty("laneColor");
          colorHexInput.classList.remove("is-mixed", "is-invalid");
          colorHexInput.value = colorPicker.value;
        }
      });
      const colorFieldRoot = h(
        "div",
        { className: "av-field" },
        h(
          "label",
          { htmlFor: colorId, className: "av-label" },
          h("span", null, isFixture ? "Symbol Fill Color" : "Header / Lane Color"),
          colorMixed ? h("span", { className: "av-field-hint" }, "(Mixed)") : null
        ),
        h("div", { className: "av-color-control" }, colorPicker, colorHexInput)
      );
      const captionCheckbox = eq.origin === "custom" ? createCheckboxField({
        label: "Show Dynamic Caption",
        checked: eq.showCaption,
        indeterminate: captionMixed,
        onChange: () => markEqDirty("showCaption")
      }) : null;
      const fidField = isFixture && fx ? createTextField({
        label: "Fixture ID",
        value: fx.fixtureId,
        placeholder: "e.g. 101",
        mixed: fidMixed,
        allowClearMixed: true,
        onClearMixed: () => markEqCleared("fixtureId"),
        onInput: () => markEqDirty("fixtureId")
      }) : null;
      const footprintField = isFixture && fx ? createTextField({
        label: "DMX Footprint",
        type: "number",
        min: 1,
        max: 512,
        step: 1,
        unitHint: "ch",
        value: fx.dmxFootprint,
        placeholder: "1",
        mixed: footprintMixed,
        onInput: () => markEqDirty("dmxFootprint")
      }) : null;
      const dmxModeField = isFixture && fx ? createTextField({
        label: "DMX Mode",
        value: fx.dmxMode,
        placeholder: "e.g. Standard 16-bit",
        mixed: dmxModeMixed,
        allowClearMixed: true,
        onClearMixed: () => markEqCleared("dmxMode"),
        onInput: () => markEqDirty("dmxMode")
      }) : null;
      let dmxModePresetsRow = null;
      if (isFixture && fx && dmxModeField && footprintField && !modelMixed) {
        const catalogMatch = this.ctx.engine.getCatalog().find(
          (p) => p.kind === "fixture" && p.model.toLowerCase() === eq.model.trim().toLowerCase() && (p.dmxModes?.length ?? 0) > 0
        );
        if (catalogMatch?.dmxModes && catalogMatch.dmxModes.length > 0) {
          dmxModePresetsRow = h(
            "div",
            { className: "av-row-wrap" },
            catalogMatch.dmxModes.map(
              (modeSpec) => h(
                "button",
                {
                  className: !dmxModeMixed && fx.dmxMode === modeSpec.name ? "av-chip is-active" : "av-chip",
                  title: `Apply ${modeSpec.name} (${modeSpec.footprint} DMX addresses)`,
                  onClick: () => {
                    dmxModeField.input.value = modeSpec.name;
                    dmxModeField.input.classList.remove("is-mixed");
                    footprintField.input.value = String(modeSpec.footprint);
                    footprintField.input.classList.remove("is-mixed");
                    markEqDirty("dmxMode");
                    markEqDirty("dmxFootprint");
                  }
                },
                `${modeSpec.name} (${modeSpec.footprint}ch)`
              )
            )
          );
        }
      }
      const universeField = isFixture && fx ? createTextField({
        label: "Universe",
        type: "number",
        min: 1,
        step: 1,
        value: fx.dmxUniverse,
        placeholder: "1",
        mixed: universeMixed,
        onInput: () => markEqDirty("dmxUniverse")
      }) : null;
      const addressField = isFixture && fx ? createTextField({
        label: "Address",
        type: "number",
        min: 1,
        max: 512,
        step: 1,
        unitHint: "1–512",
        value: fx.dmxChannel,
        placeholder: "1",
        mixed: channelMixed,
        onInput: () => markEqDirty("dmxChannel")
      }) : null;
      const handleApply = () => {
        roleField.clearError();
        makeField.clearError();
        modelField.clearError();
        wattageField.clearError();
        weightField.clearError();
        ipField.clearError();
        footprintField?.clearError();
        universeField?.clearError();
        addressField?.clearError();
        const patch = {};
        let hasValidationError = false;
        if (dirtyFields.has("role")) {
          const val = roleField.input.value;
          if (clearedMixedFields.has("role") || !(roleMixed && val.trim() === "")) {
            patch.role = val.trim();
          }
        }
        if (dirtyFields.has("make")) {
          const val = makeField.input.value;
          if (clearedMixedFields.has("make") || !(makeMixed && val.trim() === "")) {
            patch.make = val.trim();
          }
        }
        if (dirtyFields.has("model")) {
          const val = modelField.input.value;
          if (clearedMixedFields.has("model") || !(modelMixed && val.trim() === "")) {
            patch.model = val.trim();
          }
        }
        if (dirtyFields.has("wattage")) {
          const raw = wattageField.input.value.trim();
          if (!(wattageMixed && raw === "")) {
            const num = raw === "" ? 0 : Number(raw);
            if (!Number.isFinite(num) || num < 0) {
              wattageField.setError("Wattage must be 0 or greater.");
              hasValidationError = true;
            } else {
              patch.wattage = num;
            }
          }
        }
        if (dirtyFields.has("weight")) {
          const raw = weightField.input.value.trim();
          if (!(weightMixed && raw === "")) {
            const num = raw === "" ? 0 : Number(raw);
            if (!Number.isFinite(num) || num < 0) {
              weightField.setError("Weight must be 0 or greater.");
              hasValidationError = true;
            } else {
              patch.weight = num;
            }
          }
        }
        if (dirtyFields.has("ip")) {
          const raw = ipField.input.value.trim();
          if (clearedMixedFields.has("ip")) {
            patch.ip = "";
          } else if (!(ipMixed && raw === "")) {
            if (raw !== "" && !isValidIpv4(raw)) {
              ipField.setError("Enter a valid IPv4 address (e.g. 192.168.1.10).");
              hasValidationError = true;
            } else {
              patch.ip = raw;
            }
          }
        }
        if (dirtyFields.has("laneColor")) {
          const raw = colorHexInput.value.trim();
          if (!(colorMixed && raw === "")) {
            if (!/^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(raw)) {
              colorHexInput.classList.add("is-invalid");
              hasValidationError = true;
            } else {
              patch.laneColor = normalizeHexColor2(raw, initialHex);
            }
          }
        }
        if (dirtyFields.has("showCaption") && captionCheckbox && !captionCheckbox.input.indeterminate) {
          patch.showCaption = captionCheckbox.input.checked;
        }
        if (isFixture) {
          if (dirtyFields.has("fixtureId") && fidField) {
            const raw = fidField.input.value.trim();
            if (clearedMixedFields.has("fixtureId") || !(fidMixed && raw === "")) {
              patch.fixtureId = raw;
            }
          }
          if (dirtyFields.has("dmxMode") && dmxModeField) {
            const raw = dmxModeField.input.value.trim();
            if (clearedMixedFields.has("dmxMode") || !(dmxModeMixed && raw === "")) {
              patch.dmxMode = raw;
            }
          }
          if (dirtyFields.has("dmxFootprint") && footprintField) {
            const raw = footprintField.input.value.trim();
            if (!(footprintMixed && raw === "")) {
              const num = Number(raw);
              if (!Number.isInteger(num) || num < 1 || num > 512) {
                footprintField.setError("Footprint must be 1–512.");
                hasValidationError = true;
              } else {
                patch.dmxFootprint = num;
              }
            }
          }
          if (dirtyFields.has("dmxUniverse") && universeField) {
            const raw = universeField.input.value.trim();
            if (!(universeMixed && raw === "")) {
              const num = Number(raw);
              if (!Number.isInteger(num) || num < 1) {
                universeField.setError("Universe must be >= 1.");
                hasValidationError = true;
              } else {
                patch.dmxUniverse = num;
              }
            }
          }
          if (dirtyFields.has("dmxChannel") && addressField) {
            const raw = addressField.input.value.trim();
            if (!(channelMixed && raw === "")) {
              const num = Number(raw);
              if (!Number.isInteger(num) || num < 1 || num > 512) {
                addressField.setError("Address must be 1–512.");
                hasValidationError = true;
              } else {
                patch.dmxChannel = num;
              }
            }
          }
        }
        if (hasValidationError) {
          this.ctx.showToast("Please fix highlighted validation errors.", "error");
          return;
        }
        if (Object.keys(patch).length === 0) {
          this.ctx.showToast("No modified fields to apply.", "warning");
          return;
        }
        this.hasDirtyEdits = false;
        this.ctx.engine.applyEquipmentPatch(state.cellIds, patch);
        this.ctx.refreshHeaderAudit();
        this.ctx.showToast(
          isBatch ? `Updated ${state.selectedCount} ${entityLabel}${state.selectedCount === 1 ? "" : "s"}.` : `${entityLabel} updated.`,
          "success"
        );
        this.lastDataFingerprint = "";
        this.refresh();
      };
      const formCard = h(
        "div",
        { className: "av-card av-stack-sm" },
        h(
          "div",
          { className: "av-card-header" },
          h(
            "h3",
            { className: "av-card-title" },
            isBatch ? `Batch Edit ${entityLabel}s` : `Edit ${entityLabel}`
          ),
          h(
            "span",
            { className: isBatch ? "av-badge av-badge-warning" : "av-badge av-badge-info" },
            isBatch ? `${state.selectedCount} Selected` : "Single"
          )
        ),
        isBatch ? h(
          "div",
          { className: "av-banner" },
          "Batch Edit: Only fields you modify will be applied across selected items. Leave (Mixed) fields blank to preserve existing values."
        ) : null,
        roleField.root,
        h("div", { className: "av-grid-2" }, makeField.root, modelField.root),
        h("div", { className: "av-grid-2" }, wattageField.root, weightField.root),
        ipField.root,
        colorFieldRoot,
        captionCheckbox ? captionCheckbox.root : null,
        isFixture && fidField && dmxModeField && footprintField && universeField && addressField ? h(
          "div",
          { className: "av-stack-sm" },
          h("hr", { className: "av-divider" }),
          h("div", { className: "av-label" }, "Lighting & DMX Patch"),
          h("div", { className: "av-grid-2" }, fidField.root, footprintField.root),
          dmxModeField.root,
          dmxModePresetsRow,
          h("div", { className: "av-grid-2" }, universeField.root, addressField.root)
        ) : null,
        h(
          "div",
          { className: "av-row" },
          h(
            "button",
            {
              className: "av-btn av-btn-primary av-btn-block",
              onClick: handleApply
            },
            isBatch ? `Apply to ${state.selectedCount} Selected` : "Apply Changes"
          ),
          h(
            "button",
            {
              className: "av-btn",
              title: "Discard unsaved edits (Escape)",
              onClick: () => {
                this.hasDirtyEdits = false;
                this.lastDataFingerprint = "";
                this.refresh();
              }
            },
            "Reset"
          )
        )
      );
      bindKeyboardFormActions(formCard, {
        onSubmit: handleApply,
        onCancel: () => {
          this.hasDirtyEdits = false;
          this.lastDataFingerprint = "";
          this.refresh();
        }
      });
      this.root.appendChild(formCard);
      const singleCellId = state.cellIds[0];
      if (state.selectedCount === 1 && singleCellId && eq.origin === "block") {
        this.root.appendChild(
          this.buildPortEditorCard(singleCellId, eq.portsIn, eq.portsOut)
        );
      }
    }
    buildPortEditorCard(cellId, initialIn, initialOut) {
      const workingIn = initialIn.map((p) => ({ ...p }));
      const workingOut = initialOut.map((p) => ({ ...p }));
      let portsDirty = false;
      const inListEl = h("div", { className: "av-stack-sm" });
      const outListEl = h("div", { className: "av-stack-sm" });
      const applyPortsBtn = h(
        "button",
        {
          className: "av-btn av-btn-primary av-btn-block",
          disabled: true,
          onClick: () => commitPorts()
        },
        "Apply Port Layout"
      );
      const markPortsDirty = () => {
        portsDirty = true;
        this.hasDirtyEdits = true;
        applyPortsBtn.disabled = false;
      };
      const ensureUniquePortIds = (incoming, direction) => {
        const usedIds = /* @__PURE__ */ new Set([
          ...workingIn.map((p) => p.id),
          ...workingOut.map((p) => p.id)
        ]);
        return incoming.map((spec, idx) => {
          let candidateId = spec.id || `${direction}-${Date.now()}-${idx + 1}`;
          let suffix = 1;
          while (usedIds.has(candidateId)) {
            candidateId = `${direction}-${Date.now()}-${idx + 1}-${suffix}`;
            suffix += 1;
          }
          usedIds.add(candidateId);
          return {
            id: candidateId,
            name: spec.name,
            direction
          };
        });
      };
      const renderPortList = (listEl, items, dirLabel) => {
        clearChildren(listEl);
        if (items.length === 0) {
          listEl.appendChild(
            h("div", { className: "av-field-hint" }, `No ${dirLabel} Ports configured.`)
          );
          return;
        }
        items.forEach((port, index) => {
          const nameInput = h("input", {
            type: "text",
            className: "av-input",
            value: port.name,
            aria: { label: `${dirLabel} Port ${index + 1} name` },
            onInput: () => {
              port.name = nameInput.value;
              markPortsDirty();
            },
            onKeyDown: (ev) => {
              if (ev.key === "Enter") {
                ev.preventDefault();
                commitPorts();
              }
            }
          });
          const upBtn = h(
            "button",
            {
              className: "av-btn av-btn-icon av-btn-sm",
              disabled: index === 0,
              title: "Move Port up",
              aria: { label: `Move ${port.name} up` },
              onClick: () => {
                const prev = items[index - 1];
                const curr = items[index];
                if (!prev || !curr) return;
                items[index - 1] = curr;
                items[index] = prev;
                markPortsDirty();
                renderPortList(listEl, items, dirLabel);
              }
            },
            "↑"
          );
          const downBtn = h(
            "button",
            {
              className: "av-btn av-btn-icon av-btn-sm",
              disabled: index === items.length - 1,
              title: "Move Port down",
              aria: { label: `Move ${port.name} down` },
              onClick: () => {
                const next = items[index + 1];
                const curr = items[index];
                if (!next || !curr) return;
                items[index + 1] = curr;
                items[index] = next;
                markPortsDirty();
                renderPortList(listEl, items, dirLabel);
              }
            },
            "↓"
          );
          const removeBtn = h(
            "button",
            {
              className: "av-btn av-btn-danger av-btn-icon av-btn-sm",
              title: "Remove Port",
              aria: { label: `Remove ${port.name}` },
              onClick: () => {
                items.splice(index, 1);
                markPortsDirty();
                renderPortList(listEl, items, dirLabel);
              }
            },
            "×"
          );
          listEl.appendChild(
            h("div", { className: "av-port-row" }, nameInput, upBtn, downBtn, removeBtn)
          );
        });
      };
      const buildAddShorthandRow = (direction, items, listEl, dirLabel, placeholder) => {
        const addInputId = uid(`av-port-add-${direction}`);
        const shorthandInput = h("input", {
          id: addInputId,
          type: "text",
          className: "av-input",
          placeholder,
          onKeyDown: (ev) => {
            if (ev.key === "Enter") {
              ev.preventDefault();
              handleAdd();
            }
          }
        });
        const handleAdd = () => {
          const raw = shorthandInput.value.trim();
          if (!raw) return;
          const parsed = this.ctx.engine.parsePortShorthand(raw, direction);
          if (parsed.length === 0) return;
          const uniqueSpecs = ensureUniquePortIds(parsed, direction);
          items.push(...uniqueSpecs);
          shorthandInput.value = "";
          markPortsDirty();
          renderPortList(listEl, items, dirLabel);
        };
        return h(
          "div",
          { className: "av-field" },
          h("label", { htmlFor: addInputId, className: "av-label" }, `${dirLabel} Ports`),
          h(
            "div",
            { className: "av-row" },
            shorthandInput,
            h(
              "button",
              {
                className: "av-btn av-btn-sm",
                onClick: handleAdd
              },
              "+ Add"
            )
          )
        );
      };
      const commitPorts = () => {
        if (!portsDirty) return;
        const cleanedIn = workingIn.map((p) => ({ ...p, name: p.name.trim() })).filter((p) => p.name.length > 0);
        const cleanedOut = workingOut.map((p) => ({ ...p, name: p.name.trim() })).filter((p) => p.name.length > 0);
        this.hasDirtyEdits = false;
        this.ctx.engine.updateEquipmentPorts(cellId, cleanedIn, cleanedOut);
        this.ctx.showToast(
          `Updated Ports (${cleanedIn.length} In / ${cleanedOut.length} Out).`,
          "success"
        );
        this.lastDataFingerprint = "";
        this.refresh();
      };
      renderPortList(inListEl, workingIn, "Input");
      renderPortList(outListEl, workingOut, "Output");
      return h(
        "div",
        { className: "av-card av-stack-sm" },
        h(
          "div",
          { className: "av-card-header" },
          h("h3", { className: "av-card-title" }, "Input & Output Ports"),
          h(
            "span",
            { className: "av-badge" },
            `${workingIn.length} In / ${workingOut.length} Out`
          )
        ),
        h(
          "p",
          { className: "av-card-subtitle" },
          'Add via shorthand (e.g. "4x SDI, HDMI In"), rename inline, or reorder without breaking attached Cables.'
        ),
        buildAddShorthandRow("in", workingIn, inListEl, "Input", "e.g. 4x SDI In, Ref"),
        inListEl,
        h("hr", { className: "av-divider" }),
        buildAddShorthandRow("out", workingOut, outListEl, "Output", "e.g. 2x PGM Out, MV"),
        outListEl,
        applyPortsBtn
      );
    }
    renderCableForm(state) {
      const cable = state.cableValues;
      if (!cable) return;
      const isBatch = state.selectedCount > 1;
      const settings = this.ctx.engine.getSettings();
      const signalTypes = this.ctx.engine.getSignalTypes();
      const presets = this.ctx.engine.getStockLengthPresets();
      const idMixed = hasMixedField(state.mixedFields, "cableId", "cable-id");
      const signalMixed = hasMixedField(
        state.mixedFields,
        "signalType",
        "signal-type",
        "line-type"
      );
      const lengthMixed = hasMixedField(
        state.mixedFields,
        "lengthInput",
        "cableLength",
        "cable-length",
        "lengthValue"
      );
      const dirtyFields = /* @__PURE__ */ new Set();
      const clearedCableFields = /* @__PURE__ */ new Set();
      const markCableDirty = (field) => {
        clearedCableFields.delete(field);
        dirtyFields.add(field);
        this.hasDirtyEdits = true;
      };
      const markCableCleared = (field) => {
        clearedCableFields.add(field);
        dirtyFields.add(field);
        this.hasDirtyEdits = true;
      };
      const cableIdField = createTextField({
        label: "Cable ID",
        value: cable.cableId,
        placeholder: isBatch ? "Use Cables tab for Auto-Numbering" : "e.g. SDI-001",
        mixed: idMixed,
        allowClearMixed: true,
        onClearMixed: () => markCableCleared("cableId"),
        onInput: () => markCableDirty("cableId")
      });
      const signalOptions = signalTypes.map((s) => ({
        value: s.key,
        label: `${s.label} (${s.key})`
      }));
      if (!signalMixed && cable.signalType && !signalOptions.some((o) => o.value === cable.signalType)) {
        signalOptions.unshift({ value: cable.signalType, label: cable.signalType });
      }
      const swatchEl = h("span", { className: "av-swatch" });
      const updateSignalSwatch = (sigKey) => {
        const match = signalTypes.find((s) => s.key === sigKey);
        swatchEl.style.backgroundColor = match ? normalizeHexColor2(match.color, "#64748b") : "#94a3b8";
      };
      updateSignalSwatch(signalMixed ? "" : cable.signalType);
      const signalField = createSelectField({
        label: "Signal Type",
        options: signalOptions,
        value: cable.signalType,
        mixed: signalMixed,
        onChange: (val) => {
          markCableDirty("signalType");
          updateSignalSwatch(val);
        }
      });
      const lengthField = createTextField({
        label: "Length",
        unitHint: `Default unit: ${settings.unit}`,
        value: cable.lengthInput,
        placeholder: `e.g. 25 or 25${settings.unit}`,
        mixed: lengthMixed,
        allowClearMixed: true,
        onClearMixed: () => markCableCleared("lengthInput"),
        onInput: () => markCableDirty("lengthInput")
      });
      const handleApplyCable = () => {
        lengthField.clearError();
        const patch = {};
        if (dirtyFields.has("cableId")) {
          const val = cableIdField.input.value;
          if (clearedCableFields.has("cableId") || !(idMixed && val.trim() === "")) {
            patch.cableId = val.trim();
          }
        }
        if (dirtyFields.has("signalType") && signalField.select.value !== "__av_mixed__") {
          patch.signalType = signalField.select.value;
        }
        if (dirtyFields.has("lengthInput")) {
          const val = lengthField.input.value.trim();
          if (clearedCableFields.has("lengthInput")) {
            patch.lengthInput = "";
          } else if (!(lengthMixed && val === "")) {
            if (val !== "" && parseLengthInput(val, settings.unit) === null) {
              lengthField.setError(
                `Enter a positive length (e.g. 25, 25${settings.unit}, or 10m).`
              );
              this.ctx.showToast("Please fix highlighted validation errors.", "error");
              return;
            }
            patch.lengthInput = val;
          }
        }
        if (Object.keys(patch).length === 0) {
          this.ctx.showToast("No modified Cable fields to apply.", "warning");
          return;
        }
        this.hasDirtyEdits = false;
        this.ctx.engine.applyCablePatch(state.cellIds, patch);
        this.ctx.refreshHeaderAudit();
        this.ctx.showToast(
          isBatch ? `Updated ${state.selectedCount} Cables.` : "Cable updated.",
          "success"
        );
        this.lastDataFingerprint = "";
        this.refresh();
      };
      const card = h(
        "div",
        { className: "av-card av-stack-sm" },
        h(
          "div",
          { className: "av-card-header" },
          h("h3", { className: "av-card-title" }, isBatch ? "Batch Edit Cables" : "Edit Cable"),
          h(
            "span",
            { className: isBatch ? "av-badge av-badge-warning" : "av-badge av-badge-info" },
            isBatch ? `${state.selectedCount} Selected` : "Single"
          )
        ),
        cableIdField.root,
        h(
          "div",
          { className: "av-row", style: { alignItems: "flex-end" } },
          h("div", { style: { flex: "1 1 auto" } }, signalField.root),
          h(
            "div",
            {
              style: {
                paddingBottom: "8px",
                display: "flex",
                alignItems: "center"
              },
              title: "Signal Type color"
            },
            swatchEl
          )
        ),
        lengthField.root,
        presets.length > 0 ? h(
          "div",
          { className: "av-field" },
          h("span", { className: "av-field-hint" }, `Quick Stock Lengths (${settings.unit}):`),
          h(
            "div",
            { className: "av-row-wrap" },
            presets.map(
              (len) => h(
                "button",
                {
                  className: "av-chip",
                  onClick: () => {
                    const count = this.ctx.engine.applyStockLengthToSelection(len);
                    this.ctx.refreshHeaderAudit();
                    this.ctx.showToast(
                      `Applied ${len}${settings.unit} to ${count} Cable${count === 1 ? "" : "s"}.`,
                      "success"
                    );
                    this.hasDirtyEdits = false;
                    this.lastDataFingerprint = "";
                    this.refresh();
                  }
                },
                `${len}${settings.unit}`
              )
            )
          )
        ) : null,
        h(
          "div",
          { className: "av-row" },
          h(
            "button",
            {
              className: "av-btn av-btn-primary av-btn-block",
              onClick: handleApplyCable
            },
            isBatch ? `Apply to ${state.selectedCount} Cables` : "Apply Cable Changes"
          ),
          h(
            "button",
            {
              className: "av-btn",
              onClick: () => {
                this.hasDirtyEdits = false;
                this.lastDataFingerprint = "";
                this.refresh();
              }
            },
            "Reset"
          )
        )
      );
      bindKeyboardFormActions(card, {
        onSubmit: handleApplyCable,
        onCancel: () => {
          this.hasDirtyEdits = false;
          this.lastDataFingerprint = "";
          this.refresh();
        }
      });
      this.root.appendChild(card);
    }
  };

  // src/ui/tabs/lighting-tab.ts
  var LIGHTING_AUDIT_CATEGORIES = /* @__PURE__ */ new Set([
    "dmx-overlap",
    "dmx-overflow",
    "duplicate-fid"
  ]);
  function formatLightingCategory(cat) {
    switch (cat) {
      case "dmx-overlap":
        return "DMX Overlap";
      case "dmx-overflow":
        return "Universe Overflow (>512)";
      case "duplicate-fid":
        return "Duplicate Fixture ID";
      default:
        return cat;
    }
  }
  var LightingTab = class {
    constructor(ctx) {
      __publicField(this, "id", "lighting");
      __publicField(this, "root");
      __publicField(this, "ctx");
      __publicField(this, "sortMode", "spatial");
      __publicField(this, "quickFixturesListEl");
      __publicField(this, "selectionBadge");
      __publicField(this, "auditCountBadge");
      __publicField(this, "auditListEl");
      this.ctx = ctx;
      this.quickFixturesListEl = h("div", { className: "av-stack-sm" });
      const quickCard = h(
        "div",
        { className: "av-card av-stack-sm" },
        h(
          "div",
          { className: "av-card-header" },
          h("h3", { className: "av-card-title" }, "Quick-Drop Fixtures"),
          h(
            "button",
            {
              className: "av-btn av-btn-ghost av-btn-sm",
              onClick: () => this.ctx.openTab("catalog")
            },
            "Manage Catalog"
          )
        ),
        this.quickFixturesListEl
      );
      this.selectionBadge = h("span", { className: "av-badge" }, "0 Fixtures");
      const sortField = createSelectField({
        label: "Fixture Processing Order",
        options: [
          { value: "spatial", label: "Left-to-Right / Top-Down" },
          { value: "selection", label: "Selection Order" }
        ],
        value: this.sortMode,
        onChange: (val) => {
          this.sortMode = val === "selection" ? "selection" : "spatial";
        }
      });
      const sortCard = h(
        "div",
        { className: "av-card av-stack-sm" },
        h(
          "div",
          { className: "av-card-header" },
          h("h3", { className: "av-card-title" }, "Sort Order"),
          this.selectionBadge
        ),
        sortField.root
      );
      const fidPrefixField = createTextField({
        label: "Prefix",
        value: "",
        placeholder: "Optional (e.g. LX-)"
      });
      const fidStartField = createTextField({
        label: "Start #",
        type: "number",
        min: 1,
        step: 1,
        value: "1"
      });
      const handleAutoId = () => {
        fidStartField.clearError();
        const startNum = Number(fidStartField.input.value);
        if (!Number.isInteger(startNum) || startNum < 1) {
          fidStartField.setError("Start # must be an integer >= 1.");
          return;
        }
        const count = this.ctx.engine.autoNumberLightingIds({
          prefix: fidPrefixField.input.value.trim(),
          startNumber: startNum,
          sortMode: this.sortMode
        });
        this.ctx.refreshHeaderAudit();
        this.refresh({ preserveFocus: true });
        if (count === 0) {
          this.ctx.showToast("Select Fixtures on the plot first to assign Fixture IDs.", "warning");
        } else {
          this.ctx.showToast(
            `Assigned Fixture IDs to ${count} Fixture${count === 1 ? "" : "s"}.`,
            "success"
          );
        }
      };
      const autoIdCard = h(
        "div",
        { className: "av-card av-stack-sm" },
        h("h3", { className: "av-card-title" }, "Auto-Number Fixture IDs"),
        h("div", { className: "av-grid-2" }, fidPrefixField.root, fidStartField.root),
        h(
          "button",
          {
            className: "av-btn av-btn-primary av-btn-block",
            onClick: handleAutoId
          },
          "Run Auto-Number"
        )
      );
      bindKeyboardFormActions(autoIdCard, { onSubmit: handleAutoId });
      const startUnivField = createTextField({
        label: "Start Universe",
        type: "number",
        min: 1,
        step: 1,
        value: "1"
      });
      const startChanField = createTextField({
        label: "Start Channel",
        type: "number",
        min: 1,
        max: 512,
        step: 1,
        unitHint: "1–512",
        value: "1"
      });
      const gapField = createTextField({
        label: "Channel Gap",
        type: "number",
        min: 0,
        max: 511,
        step: 1,
        value: "0"
      });
      const newUniverseCheck = createCheckboxField({
        label: "Start New Universe per Location",
        checked: false
      });
      const handleAutoPatch = () => {
        startUnivField.clearError();
        startChanField.clearError();
        gapField.clearError();
        const startUniverse = Number(startUnivField.input.value);
        const startChannel = Number(startChanField.input.value);
        const channelGap = Number(gapField.input.value || "0");
        let hasError = false;
        if (!Number.isInteger(startUniverse) || startUniverse < 1) {
          startUnivField.setError("Universe must be >= 1.");
          hasError = true;
        }
        if (!Number.isInteger(startChannel) || startChannel < 1 || startChannel > 512) {
          startChanField.setError("Channel must be 1–512.");
          hasError = true;
        }
        if (!Number.isInteger(channelGap) || channelGap < 0 || channelGap > 511) {
          gapField.setError("Gap must be 0–511.");
          hasError = true;
        }
        if (hasError) return;
        const patchedCount = this.ctx.engine.autoPatchDmx({
          startUniverse,
          startChannel,
          channelGap,
          newUniversePerLocation: newUniverseCheck.input.checked,
          sortMode: this.sortMode
        });
        this.ctx.refreshHeaderAudit();
        this.refresh({ preserveFocus: true });
        if (patchedCount === 0) {
          this.ctx.showToast("Select Fixtures on the plot first to execute DMX Auto-Patch.", "warning");
        } else {
          this.ctx.showToast(
            `Auto-patched ${patchedCount} Fixture${patchedCount === 1 ? "" : "s"}.`,
            "success"
          );
        }
      };
      const autoPatchCard = h(
        "div",
        { className: "av-card av-stack-sm" },
        h("h3", { className: "av-card-title" }, "DMX Auto-Patch"),
        h("div", { className: "av-grid-3" }, startUnivField.root, startChanField.root, gapField.root),
        newUniverseCheck.root,
        h(
          "button",
          {
            className: "av-btn av-btn-primary av-btn-block",
            onClick: handleAutoPatch
          },
          "Execute DMX Auto-Patch"
        )
      );
      bindKeyboardFormActions(autoPatchCard, { onSubmit: handleAutoPatch });
      this.auditCountBadge = h("span", { className: "av-badge av-badge-success" }, "Clean");
      this.auditListEl = h("div", { className: "av-stack-sm" });
      const auditCard = h(
        "div",
        { className: "av-card av-stack-sm" },
        h(
          "div",
          { className: "av-card-header" },
          h("h3", { className: "av-card-title" }, "Lighting & DMX Conflict Audit"),
          this.auditCountBadge
        ),
        this.auditListEl
      );
      this.root = h(
        "div",
        { className: "av-stack" },
        quickCard,
        sortCard,
        autoIdCard,
        autoPatchCard,
        auditCard
      );
      this.refresh();
    }
    refresh(options) {
      const inspector = this.ctx.engine.getSelectionInspectorState();
      const allFixtures = this.ctx.engine.getFixtures();
      if (inspector.mode === "fixture") {
        this.selectionBadge.textContent = `${inspector.selectedCount} Selected`;
        this.selectionBadge.className = "av-badge av-badge-info";
      } else {
        this.selectionBadge.textContent = `${allFixtures.length} on Plot`;
        this.selectionBadge.className = "av-badge";
      }
      if (!(options?.preserveFocus && isInputFocusedWithin(this.quickFixturesListEl))) {
        this.renderQuickFixtures();
      }
      this.renderLightingAudit(allFixtures.length);
    }
    renderQuickFixtures() {
      clearChildren(this.quickFixturesListEl);
      const fixtureProfiles = this.ctx.engine.getCatalog().filter((p) => p.kind === "fixture");
      if (fixtureProfiles.length === 0) {
        this.quickFixturesListEl.appendChild(
          h(
            "div",
            { className: "av-empty-state" },
            h("p", { className: "av-empty-title" }, "No Fixture Profiles in Catalog"),
            h(
              "p",
              { className: "av-empty-desc" },
              "Create a Fixture profile in the Device Catalog to quick-drop symbols onto your plot."
            ),
            h(
              "button",
              {
                className: "av-btn av-btn-primary av-btn-sm",
                onClick: () => this.ctx.openTab("catalog")
              },
              "Open Catalog"
            )
          )
        );
        return;
      }
      for (const profile of fixtureProfiles) {
        const modes = profile.dmxModes ?? [];
        const defaultMode = modes.find((m) => m.name === profile.defaultDmxMode) ?? modes[0];
        let modeSelect = null;
        if (modes.length > 1) {
          modeSelect = h(
            "select",
            {
              className: "av-select",
              style: { width: "auto", maxWidth: "108px", padding: "3px 5px", fontSize: "11px" },
              aria: { label: `DMX Mode for ${profile.model}` }
            },
            modes.map(
              (m) => h(
                "option",
                {
                  value: m.name,
                  selected: m.name === defaultMode?.name
                },
                `${m.name} (${m.footprint}ch)`
              )
            )
          );
        }
        this.quickFixturesListEl.appendChild(
          h(
            "div",
            { className: "av-row-between" },
            h(
              "div",
              { className: "av-row av-truncate" },
              h("span", {
                className: "av-swatch",
                style: { backgroundColor: normalizeHexColor2(profile.color, "#94a3b8") }
              }),
              h(
                "span",
                {
                  className: "av-truncate",
                  title: `${profile.make} ${profile.model} (${profile.wattage}W)`
                },
                `${profile.model}${modes.length <= 1 && defaultMode ? ` (${defaultMode.footprint}ch)` : ""}`
              )
            ),
            h(
              "div",
              { className: "av-row" },
              modeSelect,
              h(
                "button",
                {
                  className: "av-btn av-btn-sm",
                  onClick: () => {
                    const chosenMode = modeSelect?.value ?? defaultMode?.name;
                    const cellId = this.ctx.engine.placeFromProfile(
                      profile.id,
                      chosenMode ? { dmxMode: chosenMode } : void 0
                    );
                    if (cellId) {
                      this.ctx.refreshHeaderAudit();
                      this.refresh({ preserveFocus: true });
                      this.ctx.showToast(`Placed Fixture ${profile.model}.`, "success");
                    }
                  }
                },
                "+ Drop"
              )
            )
          )
        );
      }
    }
    renderLightingAudit(totalFixtures) {
      clearChildren(this.auditListEl);
      const findings = this.ctx.engine.runAudit().filter((f) => LIGHTING_AUDIT_CATEGORIES.has(f.category));
      if (findings.length === 0) {
        this.auditCountBadge.textContent = "0 Conflicts";
        this.auditCountBadge.className = "av-badge av-badge-success";
        this.auditListEl.appendChild(
          h(
            "div",
            { className: "av-banner av-banner-success" },
            `✓ Zero DMX/FID conflicts${totalFixtures > 0 ? ` across ${totalFixtures} Fixture${totalFixtures === 1 ? "" : "s"}` : ""}.`
          )
        );
        return;
      }
      const hasError = findings.some((f) => f.severity === "error");
      this.auditCountBadge.textContent = `${findings.length} Conflict${findings.length === 1 ? "" : "s"}`;
      this.auditCountBadge.className = hasError ? "av-badge av-badge-error" : "av-badge av-badge-warning";
      for (const finding of findings) {
        this.auditListEl.appendChild(
          h(
            "button",
            {
              className: `av-audit-item ${finding.severity === "error" ? "is-error" : "is-warning"}`,
              title: "Click to select and highlight offending Fixtures on canvas",
              onClick: () => {
                this.ctx.engine.selectAndHighlightCells(finding.cellIds);
                this.ctx.showToast(
                  `Highlighted ${finding.cellIds.length} Fixture${finding.cellIds.length === 1 ? "" : "s"} on canvas.`,
                  finding.severity === "error" ? "error" : "warning"
                );
              }
            },
            h(
              "div",
              { className: "av-row-between", style: { width: "100%" } },
              h(
                "span",
                {
                  className: finding.severity === "error" ? "av-badge av-badge-error" : "av-badge av-badge-warning"
                },
                formatLightingCategory(finding.category)
              ),
              h("span", { className: "av-field-hint" }, `${finding.cellIds.length} Fixture(s)`)
            ),
            h("span", { className: "av-audit-msg" }, finding.message)
          )
        );
      }
    }
  };

  // src/ui/tabs/schedules-tab.ts
  function formatAuditDomain(cat) {
    switch (cat) {
      case "dmx-overlap":
        return { domain: "Lighting", title: "DMX Overlap" };
      case "dmx-overflow":
        return { domain: "Lighting", title: "DMX Overflow" };
      case "duplicate-fid":
        return { domain: "Lighting", title: "Duplicate Fixture ID" };
      case "duplicate-ip":
        return { domain: "Network", title: "Duplicate IP" };
      case "invalid-ip":
        return { domain: "Network", title: "Invalid IP" };
      case "missing-cable-length":
        return { domain: "Cables", title: "Missing Cable Length" };
    }
  }
  var SchedulesTab = class {
    constructor(ctx) {
      __publicField(this, "id", "schedules");
      __publicField(this, "root");
      __publicField(this, "ctx");
      __publicField(this, "settingsContainer");
      __publicField(this, "schedulesContainer");
      __publicField(this, "auditSummaryBadge");
      __publicField(this, "auditContainer");
      this.ctx = ctx;
      this.settingsContainer = h("div", { className: "av-card av-stack-sm" });
      this.schedulesContainer = h("div", { className: "av-stack-sm" });
      this.auditSummaryBadge = h("span", { className: "av-badge av-badge-success" }, "Clean");
      this.auditContainer = h("div", { className: "av-stack-sm" });
      const auditSectionCard = h(
        "div",
        { className: "av-card av-stack-sm" },
        h(
          "div",
          { className: "av-card-header" },
          h("h3", { className: "av-card-title" }, "Full Diagram Audit"),
          this.auditSummaryBadge
        ),
        this.auditContainer
      );
      this.root = h(
        "div",
        { className: "av-stack" },
        this.settingsContainer,
        this.schedulesContainer,
        auditSectionCard
      );
      this.refresh();
    }
    refresh(options) {
      if (!(options?.preserveFocus && isInputFocusedWithin(this.settingsContainer))) {
        this.renderDiagramSettings();
      }
      this.renderScheduleCards();
      this.renderFullAudit();
    }
    renderDiagramSettings() {
      clearChildren(this.settingsContainer);
      const settings = this.ctx.engine.getSettings();
      const unitSelect = createSelectField({
        label: "Length Unit",
        options: [
          { value: "ft", label: "Feet (ft)" },
          { value: "m", label: "Meters (m)" }
        ],
        value: settings.unit,
        onChange: (val) => {
          this.ctx.engine.updateSettings({ unit: val === "m" ? "m" : "ft" });
          this.refresh();
          this.ctx.showToast(`Length unit set to ${val}.`, "success");
        }
      });
      const voltageSelect = createSelectField({
        label: "Nominal Voltage",
        options: [
          { value: "120", label: "120V AC" },
          { value: "208", label: "208V AC" },
          { value: "230", label: "230V AC" },
          { value: "240", label: "240V AC" }
        ],
        value: String(settings.nominalVoltage),
        onChange: (val) => {
          const num = Number(val);
          this.ctx.engine.updateSettings({ nominalVoltage: num });
          this.refresh();
          this.ctx.showToast(`Nominal Voltage set to ${num}V.`, "success");
        }
      });
      const dmxFormatSelect = createSelectField({
        label: "DMX Notation",
        options: [
          { value: "dot", label: "1.1 (Universe.Address)" },
          { value: "slash", label: "1/001 (Universe/Address)" }
        ],
        value: settings.dmxFormat,
        onChange: (val) => {
          const fmt = val === "slash" ? "slash" : "dot";
          this.ctx.engine.updateSettings({ dmxFormat: fmt });
          this.refresh();
          this.ctx.showToast(
            `DMX notation set to ${fmt === "slash" ? "1/001" : "1.1"}.`,
            "success"
          );
        }
      });
      const groupByLocationToggle = createCheckboxField({
        label: "Group Schedules by Location",
        checked: settings.groupByLocation,
        onChange: (checked) => {
          this.ctx.engine.updateSettings({ groupByLocation: checked });
          this.refresh();
        }
      });
      const autoUpdateToggle = createCheckboxField({
        label: "Auto-Update Canvas Schedules",
        checked: settings.autoUpdateSchedules,
        onChange: (checked) => {
          this.ctx.engine.updateSettings({ autoUpdateSchedules: checked });
          if (checked) {
            this.ctx.engine.refreshAllActiveSchedules();
          }
          this.refresh();
        }
      });
      this.settingsContainer.append(
        h("h3", { className: "av-card-title", style: { marginBottom: "2px" } }, "Diagram Settings"),
        h("div", { className: "av-grid-2" }, unitSelect.root, voltageSelect.root),
        dmxFormatSelect.root,
        groupByLocationToggle.root,
        autoUpdateToggle.root
      );
    }
    renderScheduleCards() {
      clearChildren(this.schedulesContainer);
      const settings = this.ctx.engine.getSettings();
      const activeKinds = new Set(this.ctx.engine.getActiveScheduleKinds());
      const sectionHeader = h(
        "div",
        { className: "av-row-between", style: { padding: "0 2px" } },
        h("span", { className: "av-label" }, "Schedules & CSV Export"),
        activeKinds.size > 0 ? h(
          "button",
          {
            className: "av-btn av-btn-sm",
            onClick: () => {
              this.ctx.engine.refreshAllActiveSchedules();
              this.ctx.showToast(
                `Refreshed ${activeKinds.size} active Schedule${activeKinds.size === 1 ? "" : "s"} on canvas.`,
                "success"
              );
              this.refresh({ preserveFocus: true });
            }
          },
          "Refresh All Active"
        ) : null
      );
      this.schedulesContainer.appendChild(sectionHeader);
      const buildActionRow = (kind, label) => h(
        "div",
        { className: "av-grid-2" },
        h(
          "button",
          {
            className: "av-btn av-btn-primary av-btn-sm",
            onClick: () => {
              this.ctx.engine.insertOrRefreshSchedule(kind);
              this.ctx.showToast(`Inserted / refreshed ${label} on canvas.`, "success");
              this.refresh({ preserveFocus: true });
            }
          },
          activeKinds.has(kind) ? "Refresh on Canvas" : "Insert / Refresh"
        ),
        h(
          "button",
          {
            className: "av-btn av-btn-sm",
            onClick: () => {
              const exported = this.ctx.engine.exportScheduleCsv(kind);
              downloadCsvFile(exported.filename, exported.csv);
              this.ctx.showToast(`Exported ${exported.filename}.`, "success");
            }
          },
          "Export CSV"
        )
      );
      this.schedulesContainer.appendChild(
        this.buildStandardScheduleCard(
          "Bill of Materials (BOM)",
          "Aggregated Make, Model, Role, and quantity counts.",
          "bom",
          activeKinds.has("bom"),
          null,
          buildActionRow("bom", "Bill of Materials")
        )
      );
      this.schedulesContainer.appendChild(
        this.buildStandardScheduleCard(
          "Power Schedule",
          `Wattage & estimated amperage @ ${settings.nominalVoltage}V Nominal Voltage.`,
          "power",
          activeKinds.has("power"),
          null,
          buildActionRow("power", "Power Schedule")
        )
      );
      this.schedulesContainer.appendChild(
        this.buildStandardScheduleCard(
          "IP Schedule",
          "Networked Equipment roles, Make/Model, Location, and IP addresses.",
          "ip",
          activeKinds.has("ip"),
          null,
          buildActionRow("ip", "IP Schedule")
        )
      );
      const activeCableKind = settings.cableScheduleMode === "run" ? "cable-run" : "cable-pull";
      const cableScheduleLabel = activeCableKind === "cable-run" ? "Cable Run Schedule" : "Cable Pull Summary";
      const isCableActive = activeKinds.has(activeCableKind);
      const cableModeChips = h(
        "div",
        { className: "av-row-wrap", role: "group", aria: { label: "Cable Schedule View Mode" } },
        h(
          "button",
          {
            className: settings.cableScheduleMode === "pull" ? "av-chip is-active" : "av-chip",
            aria: { pressed: settings.cableScheduleMode === "pull" },
            onClick: () => {
              this.setCableMode("pull");
            }
          },
          activeKinds.has("cable-pull") ? "Pull Summary ●" : "Cable Pull Summary"
        ),
        h(
          "button",
          {
            className: settings.cableScheduleMode === "run" ? "av-chip is-active" : "av-chip",
            aria: { pressed: settings.cableScheduleMode === "run" },
            onClick: () => {
              this.setCableMode("run");
            }
          },
          activeKinds.has("cable-run") ? "Run Schedule ●" : "Cable Run Schedule"
        )
      );
      this.schedulesContainer.appendChild(
        this.buildStandardScheduleCard(
          "Cable Schedule",
          settings.cableScheduleMode === "pull" ? "Warehouse prep counts grouped by Signal Type and length." : "Point-to-point Cable ID, Signal Type, length, and source/destination Ports.",
          activeCableKind,
          isCableActive,
          cableModeChips,
          buildActionRow(activeCableKind, cableScheduleLabel)
        )
      );
      const dmxSortChips = h(
        "div",
        { className: "av-row-wrap", role: "group", aria: { label: "DMX Patch Sort Order" } },
        h("span", { className: "av-field-hint" }, "Sort by:"),
        h(
          "button",
          {
            className: settings.dmxScheduleSort === "address" ? "av-chip is-active" : "av-chip",
            aria: { pressed: settings.dmxScheduleSort === "address" },
            onClick: () => this.setDmxSort("address")
          },
          "DMX Address"
        ),
        h(
          "button",
          {
            className: settings.dmxScheduleSort === "fixtureId" ? "av-chip is-active" : "av-chip",
            aria: { pressed: settings.dmxScheduleSort === "fixtureId" },
            onClick: () => this.setDmxSort("fixtureId")
          },
          "Fixture ID"
        )
      );
      this.schedulesContainer.appendChild(
        this.buildStandardScheduleCard(
          "DMX Patch Schedule",
          "Universe/Address patch, Fixture ID, Make/Model, DMX Mode, and Footprint.",
          "dmx-patch",
          activeKinds.has("dmx-patch"),
          dmxSortChips,
          buildActionRow("dmx-patch", "DMX Patch Schedule")
        )
      );
    }
    setCableMode(mode) {
      this.ctx.engine.updateSettings({ cableScheduleMode: mode });
      this.refresh({ preserveFocus: true });
    }
    setDmxSort(sort) {
      this.ctx.engine.updateSettings({ dmxScheduleSort: sort });
      this.refresh({ preserveFocus: true });
    }
    buildStandardScheduleCard(title, description, _kind, isActiveOnCanvas, extraControls, actionsRow) {
      return h(
        "div",
        { className: "av-card av-stack-sm" },
        h(
          "div",
          { className: "av-row-between" },
          h("h4", { className: "av-card-title" }, title),
          isActiveOnCanvas ? h("span", { className: "av-badge av-badge-success" }, "Active on Canvas") : null
        ),
        h("p", { className: "av-card-subtitle", style: { marginBottom: "2px" } }, description),
        extraControls,
        actionsRow
      );
    }
    renderFullAudit() {
      clearChildren(this.auditContainer);
      const findings = this.ctx.engine.runAudit();
      if (findings.length === 0) {
        this.auditSummaryBadge.textContent = "0 Issues";
        this.auditSummaryBadge.className = "av-badge av-badge-success";
        this.auditContainer.appendChild(
          h(
            "div",
            { className: "av-banner av-banner-success" },
            "✓ Zero conflicts or missing parameters across Equipment, Cables, and Lighting."
          )
        );
        return;
      }
      const errors = findings.filter((f) => f.severity === "error").length;
      const warnings = findings.length - errors;
      this.auditSummaryBadge.textContent = errors > 0 ? `${errors} Err · ${warnings} Warn` : `${warnings} Warning${warnings === 1 ? "" : "s"}`;
      this.auditSummaryBadge.className = errors > 0 ? "av-badge av-badge-error" : "av-badge av-badge-warning";
      for (const finding of findings) {
        const meta = formatAuditDomain(finding.category);
        this.auditContainer.appendChild(
          h(
            "button",
            {
              className: `av-audit-item ${finding.severity === "error" ? "is-error" : "is-warning"}`,
              title: "Click to select and highlight affected items on canvas",
              onClick: () => {
                this.ctx.engine.selectAndHighlightCells(finding.cellIds);
                this.ctx.showToast(
                  `Highlighted ${finding.cellIds.length} affected item${finding.cellIds.length === 1 ? "" : "s"} on canvas.`,
                  finding.severity === "error" ? "error" : "warning"
                );
              }
            },
            h(
              "div",
              { className: "av-row-between", style: { width: "100%" } },
              h(
                "div",
                { className: "av-row" },
                h(
                  "span",
                  {
                    className: finding.severity === "error" ? "av-badge av-badge-error" : "av-badge av-badge-warning"
                  },
                  meta.title
                ),
                h("span", { className: "av-badge" }, meta.domain)
              ),
              h("span", { className: "av-field-hint" }, `${finding.cellIds.length} cell(s)`)
            ),
            h("span", { className: "av-audit-msg" }, finding.message)
          )
        );
      }
    }
  };

  // src/ui/av-workspace.ts
  var AvWorkspace = class {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(drawIoUi, engine) {
      __publicField(this, "engine");
      __publicField(this, "shell");
      __publicField(this, "tabs");
      __publicField(this, "cablesTab");
      __publicField(this, "unsubscribeEngine");
      __publicField(this, "cleanupPointerGuards");
      __publicField(this, "isPointerDownInShell", false);
      __publicField(this, "pendingRefreshWhilePressed", false);
      __publicField(this, "destroyed", false);
      this.engine = engine;
      const isElectronRuntime = Boolean(globalThis["mxIsElectron"]) && drawIoUi && typeof drawIoUi.saveData === "function";
      if (isElectronRuntime) {
        const boundSave = (filename, format, data, mimeType, base64Encoded) => drawIoUi.saveData(filename, format, data, mimeType, base64Encoded);
        setHostSaveDataHandler(boundSave);
      }
      this.shell = new AvDockShell(drawIoUi, {
        onTabSelected: (tab) => {
          if (this.destroyed) return;
          this.tabs.get(tab)?.refresh({ preserveFocus: false });
        },
        onToggleRequested: (open) => {
          this.togglePanel(open);
        },
        onAuditBadgeClick: () => {
          const findings = this.engine.runAudit();
          const allLighting = findings.length > 0 && findings.every(
            (f) => f.category === "dmx-overlap" || f.category === "dmx-overflow" || f.category === "duplicate-fid"
          );
          this.openTab(allLighting ? "lighting" : "schedules");
        }
      });
      const tabContext = {
        engine: this.engine,
        openTab: (tab) => this.openTab(tab),
        showToast: (message, tone) => this.showToast(message, tone),
        refreshHeaderAudit: () => this.refreshAuditIndicator()
      };
      const inspectorTab = new InspectorTab(tabContext);
      const catalogTab = new CatalogTab(tabContext);
      this.cablesTab = new CablesTab(tabContext);
      const lightingTab = new LightingTab(tabContext);
      const schedulesTab = new SchedulesTab(tabContext);
      const map = /* @__PURE__ */ new Map([
        ["inspector", inspectorTab],
        ["catalog", catalogTab],
        ["cables", this.cablesTab],
        ["lighting", lightingTab],
        ["schedules", schedulesTab]
      ]);
      this.tabs = map;
      for (const [id, view] of this.tabs.entries()) {
        this.shell.getTabPanel(id).appendChild(view.root);
      }
      this.refreshAuditIndicator();
      const onShellMouseDown = () => {
        this.isPointerDownInShell = true;
      };
      const releasePointerGuard = () => {
        if (!this.isPointerDownInShell) return;
        this.isPointerDownInShell = false;
        if (this.pendingRefreshWhilePressed) {
          this.pendingRefreshWhilePressed = false;
          queueMicrotask(() => {
            if (this.destroyed || !this.shell.isOpen()) return;
            const preserveFocus = isInputFocusedWithin(this.shell.root);
            const activeTab = this.shell.getActiveTab();
            this.tabs.get(activeTab)?.refresh({ preserveFocus });
          });
        }
      };
      this.shell.root.addEventListener("mousedown", onShellMouseDown, true);
      window.addEventListener("mouseup", releasePointerGuard, true);
      window.addEventListener("dragend", releasePointerGuard, true);
      window.addEventListener("blur", releasePointerGuard);
      this.cleanupPointerGuards = () => {
        this.shell.root.removeEventListener("mousedown", onShellMouseDown, true);
        window.removeEventListener("mouseup", releasePointerGuard, true);
        window.removeEventListener("dragend", releasePointerGuard, true);
        window.removeEventListener("blur", releasePointerGuard);
      };
      this.unsubscribeEngine = this.engine.subscribe(() => {
        if (this.destroyed) return;
        this.refreshAuditIndicator();
        if (!this.shell.isOpen()) return;
        if (this.isPointerDownInShell) {
          this.pendingRefreshWhilePressed = true;
          return;
        }
        const preserveFocus = isInputFocusedWithin(this.shell.root);
        const activeTab = this.shell.getActiveTab();
        this.tabs.get(activeTab)?.refresh({ preserveFocus });
      });
    }
    togglePanel(forceOpen) {
      if (this.destroyed) return;
      const nextOpen = forceOpen ?? !this.shell.isOpen();
      this.shell.setOpen(nextOpen);
      if (nextOpen) {
        this.refreshAuditIndicator();
        const active = this.shell.getActiveTab();
        this.tabs.get(active)?.refresh({ preserveFocus: true });
      }
    }
    openTab(tab) {
      if (this.destroyed) return;
      if (!this.shell.isOpen()) {
        this.shell.setOpen(true);
      }
      this.shell.setActiveTab(tab, true);
      this.refreshAuditIndicator();
    }
    isOpen() {
      return !this.destroyed && this.shell.isOpen();
    }
    getActiveTab() {
      return this.shell.getActiveTab();
    }
    onSelectionChanged() {
      if (this.destroyed || !this.shell.isOpen()) {
        return;
      }
      if (this.isPointerDownInShell) {
        this.pendingRefreshWhilePressed = true;
        return;
      }
      const typingInPanel = isInputFocusedWithin(this.shell.root);
      const activeTab = this.shell.getActiveTab();
      this.tabs.get("inspector")?.refresh({ preserveFocus: typingInPanel });
      if (activeTab !== "inspector") {
        this.tabs.get(activeTab)?.refresh({ preserveFocus: true });
      }
    }
    getActiveCableMode() {
      return this.cablesTab.getActiveCableMode();
    }
    showToast(message, tone = "success") {
      if (this.destroyed) return;
      this.shell.showToast(message, tone);
    }
    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      this.cleanupPointerGuards();
      this.unsubscribeEngine();
      setHostSaveDataHandler(null);
      for (const view of this.tabs.values()) {
        view.destroy?.();
      }
      this.shell.destroy();
    }
    refreshAuditIndicator() {
      if (this.destroyed) return;
      const findings = this.engine.runAudit();
      this.shell.updateAuditBadge(findings);
    }
  };

  // src/index.ts
  function getCellAttr(cell, attrName) {
    const val = cell.value;
    if (typeof val === "object" && val !== null && "getAttribute" in val && typeof val.getAttribute === "function") {
      return val.getAttribute(attrName) ?? "";
    }
    return "";
  }
  function isAlreadyProvisionedCable(cell) {
    if (getCellAttr(cell, AV_ATTRS.kind).toLowerCase() === "cable") {
      return true;
    }
    if (getCellAttr(cell, AV_ATTRS.signalType) !== "" || getCellAttr(cell, LEGACY_ATTRS.lineType) !== "" || getCellAttr(cell, AV_ATTRS.cableId) !== "" || getCellAttr(cell, AV_ATTRS.cableLength) !== "") {
      return true;
    }
    const tags = getCellAttr(cell, AV_ATTRS.tags).toLowerCase();
    return tags.split(/[\s,;]+/).includes("cable");
  }
  function installDrawIoAvPlugin(ui) {
    if (!ui || !ui.editor || !ui.editor.graph) {
      return null;
    }
    if (ui.__drawIoAvInstalled) {
      return null;
    }
    ui.__drawIoAvInstalled = true;
    const globals = globalThis;
    const mxEvent = globals.mxEvent ?? {
      CHANGE: "change",
      CELLS_ADDED: "cellsAdded"
    };
    const adapter = new MxGraphAdapter(ui);
    const storage = new BrowserStorageAdapter();
    const engine = new AvEngine(adapter, storage);
    const workspace = new AvWorkspace(ui, engine);
    const disposeAdapterEvents = adapter.bindEngineEvents(engine);
    const graph = ui.editor.graph;
    const model = graph.getModel();
    const graphWithEdgeDefaults = graph;
    const applyAvEdgeDefaults = (target) => {
      if (!target) {
        return () => {
        };
      }
      const snapshot = /* @__PURE__ */ new Map();
      const keys = [
        "edgeStyle",
        "libavoidRouting",
        "rounded",
        "curved",
        "noEdgeStyle",
        "labelBackgroundColor",
        "defaultLabelBackgroundColor"
      ];
      for (const k of keys) {
        snapshot.set(k, {
          hadKey: Object.prototype.hasOwnProperty.call(target, k),
          value: target[k]
        });
      }
      target["edgeStyle"] = "orthogonalEdgeStyle";
      target["libavoidRouting"] = "1";
      target["rounded"] = "1";
      delete target["curved"];
      delete target["noEdgeStyle"];
      target["labelBackgroundColor"] = "none";
      delete target["defaultLabelBackgroundColor"];
      return () => {
        for (const [k, prev] of snapshot.entries()) {
          if (prev.hadKey) {
            target[k] = prev.value;
          } else {
            delete target[k];
          }
        }
      };
    };
    const restoreEdgeDefaultFns = [
      applyAvEdgeDefaults(globals.Graph?.prototype?.defaultEdgeStyle),
      applyAvEdgeDefaults(
        graphWithEdgeDefaults.defaultEdgeStyle !== globals.Graph?.prototype?.defaultEdgeStyle ? graphWithEdgeDefaults.defaultEdgeStyle : void 0
      ),
      applyAvEdgeDefaults(graphWithEdgeDefaults.currentEdgeStyle),
      applyAvEdgeDefaults(graphWithEdgeDefaults.getStylesheet?.()?.getDefaultEdgeStyle?.())
    ];
    const onSelectionChange = () => {
      if (adapter.isExecutingTransaction()) {
        return;
      }
      if (!workspace.isOpen()) {
        return;
      }
      const sel = engine.getSelectionInspectorState();
      workspace.onSelectionChanged();
      if (sel.mode === "equipment") {
        if (workspace.getActiveTab() !== "inspector") {
          workspace.openTab("inspector");
        }
      } else if (sel.mode === "fixture") {
        const activeTab = workspace.getActiveTab();
        if (activeTab !== "lighting" && activeTab !== "inspector") {
          workspace.openTab("inspector");
        }
      } else if (sel.mode === "cable") {
        const activeTab = workspace.getActiveTab();
        if (activeTab !== "cables" && activeTab !== "inspector") {
          workspace.openTab("inspector");
        }
      }
    };
    graph.getSelectionModel().addListener?.(mxEvent.CHANGE, onSelectionChange);
    const graphWithEvents = graph;
    const onCellsAdded = (_sender, evt) => {
      if (adapter.isExecutingTransaction() || adapter.isUndoOrRedoInProgress()) {
        return;
      }
      const cableMode = workspace.getActiveCableMode();
      if (!cableMode.enabled) {
        return;
      }
      const rawCells = evt?.getProperty?.("cells");
      if (!Array.isArray(rawCells) || rawCells.length === 0) {
        return;
      }
      const newUntaggedEdgeIds = [];
      for (const cell of rawCells) {
        if (cell && model.isEdge(cell) && !isAlreadyProvisionedCable(cell)) {
          newUntaggedEdgeIds.push(String(cell.id));
        }
      }
      if (newUntaggedEdgeIds.length > 0) {
        engine.autoTagNewEdges(
          newUntaggedEdgeIds,
          cableMode.signalType,
          cableMode.defaultLength
        );
      }
    };
    graphWithEvents.addListener?.(mxEvent.CELLS_ADDED, onCellsAdded);
    const openTabAction = (tab) => () => workspace.openTab(tab);
    const registerActions = () => {
      if (!ui.actions) return;
      ui.actions.addAction("avTogglePanel", () => workspace.togglePanel(), true, null, "Ctrl+Shift+A");
      ui.actions.addAction("avOpenInspector", openTabAction("inspector"), true, null, "Ctrl+Shift+E");
      ui.actions.addAction("avOpenCatalog", openTabAction("catalog"), true, null);
      ui.actions.addAction("avOpenCables", openTabAction("cables"), true, null, "Ctrl+Shift+C");
      ui.actions.addAction("avOpenLighting", openTabAction("lighting"), true, null, "Ctrl+Shift+L");
      ui.actions.addAction("avOpenSchedules", openTabAction("schedules"), true, null);
      ui.actions.addAction("avRefreshSchedules", () => {
        engine.refreshAllActiveSchedules();
        workspace.showToast("Refreshed all active Schedules.", "success");
      });
      ui.actions.addAction("avRunAudit", () => {
        const findings = engine.runAudit();
        workspace.openTab("schedules");
        workspace.showToast(
          findings.length === 0 ? "Diagram audit passed with zero conflicts." : `Audit found ${findings.length} issue(s).`,
          findings.length === 0 ? "success" : "warning"
        );
      });
    };
    registerActions();
    if (ui.keyHandler) {
      ui.keyHandler.bindAction(65, true, "avTogglePanel", true);
      ui.keyHandler.bindAction(69, true, "avOpenInspector", true);
      ui.keyHandler.bindAction(67, true, "avOpenCables", true);
      ui.keyHandler.bindAction(76, true, "avOpenLighting", true);
    }
    const populateAvMenu = (menu, parent) => {
      const toggleLabel = workspace.isOpen() ? "Hide DrawIO AV Panel (Ctrl+Shift+A)" : "Show DrawIO AV Panel (Ctrl+Shift+A)";
      menu.addItem(toggleLabel, null, () => workspace.togglePanel(), parent);
      menu.addSeparator(parent);
      menu.addItem("Inspector & Equipment (Ctrl+Shift+E)", null, openTabAction("inspector"), parent);
      menu.addItem("Device Catalog & Builder", null, openTabAction("catalog"), parent);
      menu.addItem("Cables & Signal Presets (Ctrl+Shift+C)", null, openTabAction("cables"), parent);
      menu.addItem("Lighting & DMX Patcher (Ctrl+Shift+L)", null, openTabAction("lighting"), parent);
      menu.addItem("Schedules, CSV & Settings", null, openTabAction("schedules"), parent);
      menu.addSeparator(parent);
      menu.addItem("Refresh All Active Schedules", null, () => {
        engine.refreshAllActiveSchedules();
        workspace.showToast("Refreshed all active Schedules.", "success");
      }, parent);
      menu.addItem("Run Full Diagram Audit", null, () => {
        const findings = engine.runAudit();
        workspace.openTab("schedules");
        workspace.showToast(
          findings.length === 0 ? "Diagram audit passed with zero conflicts." : `Audit found ${findings.length} issue(s).`,
          findings.length === 0 ? "success" : "warning"
        );
      }, parent);
    };
    let addedMenuBarEl = null;
    let patchedViewMenuRef = null;
    let origViewMenuFunct = null;
    if (ui.menus) {
      const menuEntry = typeof globals.Menu === "function" ? new globals.Menu(populateAvMenu, true) : { funct: populateAvMenu, enabled: true, isEnabled: () => true };
      ui.menus.put?.("avTools", menuEntry);
      if (ui.menubar?.addMenu) {
        const helpEl = ui.menubar.container?.lastElementChild ?? null;
        addedMenuBarEl = ui.menubar.addMenu("AV Tools", menuEntry.funct, helpEl);
      }
      const viewMenu = ui.menus.get("view");
      if (viewMenu) {
        const origViewFunct = viewMenu.funct;
        patchedViewMenuRef = viewMenu;
        origViewMenuFunct = origViewFunct;
        viewMenu.funct = function patchedViewMenu(menu, parent) {
          origViewFunct.call(this, menu, parent);
          menu.addSeparator(parent);
          menu.addItem("DrawIO AV Panel (Ctrl+Shift+A)", null, () => workspace.togglePanel(), parent);
        };
      }
    }
    return {
      engine,
      workspace,
      adapter,
      destroy() {
        for (const restore of restoreEdgeDefaultFns) {
          restore();
        }
        graph.getSelectionModel().removeListener?.(onSelectionChange);
        graphWithEvents.removeListener?.(onCellsAdded);
        disposeAdapterEvents();
        if (patchedViewMenuRef && origViewMenuFunct) {
          patchedViewMenuRef.funct = origViewMenuFunct;
        }
        if (addedMenuBarEl?.parentNode) {
          addedMenuBarEl.parentNode.removeChild(addedMenuBarEl);
        }
        workspace.destroy();
        ui.__drawIoAvInstalled = false;
      }
    };
  }
  var runtimeGlobals = globalThis;
  if (runtimeGlobals.Draw && typeof runtimeGlobals.Draw.loadPlugin === "function") {
    runtimeGlobals.Draw.loadPlugin((ui) => {
      installDrawIoAvPlugin(ui);
    });
  }
})();
