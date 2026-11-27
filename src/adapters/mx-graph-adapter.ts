import type {
  CellGeometrySnapshot,
  GraphAdapter,
  GraphCellSnapshot,
  InsertVertexSpec,
  StorageAdapter
} from '../seam/graph-adapter';
import { parseStyle, serializeStyle, toEvaluatedStyleMap } from '../domain/utils';

export interface MxGeometryLike {
  x: number;
  y: number;
  width: number;
  height: number;
  clone(): MxGeometryLike;
}

export interface MxCellLike {
  id: string;
  value?: unknown;
  style?: string;
  vertex?: boolean;
  edge?: boolean;
  parent?: MxCellLike | null;
  children?: MxCellLike[] | null;
  source?: MxCellLike | null;
  target?: MxCellLike | null;
  geometry?: MxGeometryLike | null;
}

export interface MxUndoChangeLike {
  execute(): void;
}

export interface MxUndoableEditLike {
  source: unknown;
  changes: MxUndoChangeLike[];
  undone?: boolean;
  redone?: boolean;
}

export interface MxUndoManagerLike {
  history: MxUndoableEditLike[];
  indexOfNextAdd: number;
  undoableEditHappened(edit: MxUndoableEditLike): void;
  addListener?(eventName: string, handler: (sender: unknown, evt: unknown) => void): void;
  removeListener?(handler: (sender: unknown, evt: unknown) => void): void;
}

export interface MxGraphModelLike {
  cells?: Record<string, MxCellLike>;
  getRoot(): MxCellLike;
  getCell(id: string): MxCellLike | undefined;
  isVertex(cell: MxCellLike | null | undefined): boolean;
  isEdge(cell: MxCellLike | null | undefined): boolean;
  getParent(cell: MxCellLike): MxCellLike | null;
  getChildCount(cell: MxCellLike): number;
  getChildAt(cell: MxCellLike, index: number): MxCellLike;
  getTerminal(cell: MxCellLike, isSource: boolean): MxCellLike | null;
  getValue(cell: MxCellLike): unknown;
  setValue(cell: MxCellLike, value: unknown): void;
  getStyle(cell: MxCellLike): string | null | undefined;
  setStyle(cell: MxCellLike, style: string): void;
  getGeometry(cell: MxCellLike): MxGeometryLike | null | undefined;
  setGeometry(cell: MxCellLike, geometry: MxGeometryLike): void;
  add(parent: MxCellLike, child: MxCellLike, index?: number): MxCellLike;
  beginUpdate(): void;
  endUpdate(): void;
  addListener?(eventName: string, handler: (sender: unknown, evt: unknown) => void): void;
  removeListener?(handler: (sender: unknown, evt: unknown) => void): void;
}

export interface MxGraphViewLike {
  scale: number;
  translate: { x: number; y: number };
  getState(cell: MxCellLike): unknown;
}

export interface MxSelectionModelLike {
  addListener?(eventName: string, handler: (sender: unknown, evt: unknown) => void): void;
  removeListener?(handler: (sender: unknown, evt: unknown) => void): void;
}

export interface MxGraphLike {
  container?: HTMLElement | null;
  view: MxGraphViewLike;
  getModel(): MxGraphModelLike;
  getDefaultParent(): MxCellLike;
  getSelectionCells(): MxCellLike[];
  setSelectionCells(cells: MxCellLike[]): void;
  getSelectionModel(): MxSelectionModelLike;
  getCellStyle?(cell: MxCellLike): Record<string, unknown>;
  getInsertPoint?(): { x: number; y: number };
  snap?(value: number): number;
  insertVertex(
    parent: MxCellLike,
    id: string | null,
    value: unknown,
    x: number,
    y: number,
    width: number,
    height: number,
    style?: string
  ): MxCellLike;
  removeCells(cells: MxCellLike[], includeEdges?: boolean): MxCellLike[];
  groupCells(group: MxCellLike | null, border: number, cells: MxCellLike[]): MxCellLike;
  setCellStyles(key: string, value: string | null, cells: MxCellLike[]): void;
  updateCellSize(cell: MxCellLike, ignoreChildren?: boolean): void;
}

export interface MxEditorUiLike {
  editor: {
    graph: MxGraphLike;
    undoManager?: MxUndoManagerLike;
  };
}

interface MxCellHighlightInstance {
  highlight(state: unknown): void;
  destroy(): void;
}

interface MxGlobals {
  mxUtils?: {
    isNode(value: unknown): value is Element;
    createXmlDocument(): XMLDocument;
  };
  mxCellHighlight?: new (
    graph: MxGraphLike,
    color: string,
    strokeWidth: number
  ) => MxCellHighlightInstance;
  mxGeometry?: new (x: number, y: number, width: number, height: number) => MxGeometryLike;
  mxEvent?: {
    CHANGE: string;
    UNDO: string;
    REDO: string;
  };
  LibavoidRouting?: {
    autoReroute?(graph: MxGraphLike, edgeCells: MxCellLike[]): void;
  };
}

function getMxGlobals(): MxGlobals {
  return globalThis as unknown as MxGlobals;
}

function isDomElement(value: unknown): value is Element {
  const globals = getMxGlobals();
  if (globals.mxUtils?.isNode) {
    return globals.mxUtils.isNode(value);
  }
  return (
    typeof value === 'object' &&
    value !== null &&
    'nodeType' in value &&
    (value as { nodeType: unknown }).nodeType === 1 &&
    typeof (value as Element).getAttribute === 'function'
  );
}

function createXmlObjectNode(tagName = 'object'): Element {
  const globals = getMxGlobals();
  if (globals.mxUtils?.createXmlDocument) {
    return globals.mxUtils.createXmlDocument().createElement(tagName);
  }
  if (typeof document !== 'undefined' && typeof document.implementation?.createDocument === 'function') {
    const doc = document.implementation.createDocument(null, null, null);
    return doc.createElement(tagName);
  }
  throw new Error('XML document factory is unavailable in current environment.');
}

/**
 * Production browser StorageAdapter backed by window.localStorage with safe fallback if sandboxed.
 */
export class BrowserStorageAdapter implements StorageAdapter {
  private readonly fallback = new Map<string, string>();

  getItem(key: string): string | null {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch {
      // Restricted iframe / storage disabled; fall back to memory map
    }
    return this.fallback.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.fallback.set(key, value);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    } catch {
      // Restricted iframe / quota exceeded; memory fallback already updated
    }
  }
}

/**
 * Production GraphAdapter bridging Draw.io's EditorUi / mxGraph / mxGraphModel / mxUndoManager.
 */
export class MxGraphAdapter implements GraphAdapter {
  private readonly ui: MxEditorUiLike;
  private readonly graph: MxGraphLike;
  private readonly model: MxGraphModelLike;
  private activeHighlights: MxCellHighlightInstance[] = [];
  private transactionDepth = 0;
  private undoRedoDepth = 0;
  private pendingTargetEdit: MxUndoableEditLike | null = null;

  constructor(ui: MxEditorUiLike) {
    this.ui = ui;
    this.graph = ui.editor.graph;
    this.model = this.graph.getModel();
  }

  /**
   * Returns true while DrawIO AV is inside an internal graph transaction (standard or piggybacked).
   */
  isExecutingTransaction(): boolean {
    return this.transactionDepth > 0;
  }

  /**
   * Returns true while Draw.io's undoManager is actively executing an Undo or Redo operation.
   */
  isUndoOrRedoInProgress(): boolean {
    return this.undoRedoDepth > 0;
  }

  /**
   * Binds Draw.io model/selection/undo listeners to notify an AvEngine cleanly without undo loops.
   * Returns a deterministic disposer function.
   */
  bindEngineEvents(engine: {
    notifyExternalGraphChange(options?: { isUndoOrRedo?: boolean }): void;
  }): () => void {
    const mxEvent = getMxGlobals().mxEvent ?? {
      CHANGE: 'change',
      UNDO: 'undo',
      REDO: 'redo'
    };

    const undoManager = this.ui.editor.undoManager;
    let lastWasUndoRedo = false;
    let disposed = false;
    let microtaskQueued = false;
    let queuedIsUndoRedo = false;
    let queuedTargetEdit: MxUndoableEditLike | null = null;

    const extractEventEdit = (evt: unknown): MxUndoableEditLike | null => {
      if (typeof evt === 'object' && evt !== null && 'getProperty' in evt) {
        const getProp = (evt as { getProperty?: (k: string) => unknown }).getProperty;
        if (typeof getProp === 'function') {
          const edit = getProp.call(evt, 'edit') as MxUndoableEditLike | undefined;
          if (edit && Array.isArray(edit.changes)) {
            return edit;
          }
        }
      }
      return null;
    };

    const onUndoOrRedo = (): void => {
      lastWasUndoRedo = true;
      engine.notifyExternalGraphChange({ isUndoOrRedo: true });
    };

    const onModelChange = (_sender: unknown, evt: unknown): void => {
      if (this.transactionDepth > 0) {
        return;
      }
      const isUndo = this.undoRedoDepth > 0 || lastWasUndoRedo;
      if (lastWasUndoRedo) {
        lastWasUndoRedo = false;
      }

      const incomingEdit = extractEventEdit(evt);
      const modelState = this.model as unknown as {
        endingUpdate?: boolean;
        updateLevel?: number;
      };
      const isModelMidUpdate =
        modelState.endingUpdate === true || (modelState.updateLevel ?? 0) > 0;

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

    const onSelectionChange = (): void => {
      this.clearHighlights();
      if (this.transactionDepth > 0) {
        return;
      }
      engine.notifyExternalGraphChange({ isUndoOrRedo: true });
    };

    // Wrap undoManager.undo / redo if present to bracket model CHANGE events fired during undo/redo
    const rawUndoMgr = undoManager as unknown as
      | { undo?: () => void; redo?: () => void }
      | undefined;
    const origUndo = rawUndoMgr?.undo;
    const origRedo = rawUndoMgr?.redo;

    if (rawUndoMgr && typeof origUndo === 'function') {
      rawUndoMgr.undo = (...args: []): void => {
        this.undoRedoDepth += 1;
        try {
          origUndo.apply(rawUndoMgr, args);
        } finally {
          this.undoRedoDepth -= 1;
        }
      };
    }

    if (rawUndoMgr && typeof origRedo === 'function') {
      rawUndoMgr.redo = (...args: []): void => {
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

  getDefaultParentId(): string {
    const parent = this.graph.getDefaultParent();
    return String(parent.id);
  }

  getDiagramAttributes(): Record<string, string> {
    const root = this.model.getRoot();
    const rootAttrs = this.extractCellAttributes(root);
    if (Object.keys(rootAttrs).length > 0) {
      return rootAttrs;
    }
    const defaultParent = this.graph.getDefaultParent();
    return this.extractCellAttributes(defaultParent);
  }

  setDiagramAttributes(attrs: Record<string, string>): void {
    this.batchTransaction(() => {
      const root = this.model.getRoot();
      const currentVal = this.model.getValue(root);
      const node = isDomElement(currentVal)
        ? (currentVal.cloneNode(true) as Element)
        : createXmlObjectNode('object');

      if (!isDomElement(currentVal) && typeof currentVal === 'string' && currentVal) {
        node.setAttribute('label', currentVal);
      }

      for (const [k, v] of Object.entries(attrs)) {
        node.setAttribute(k, v);
      }
      this.model.setValue(root, node);
    });
  }

  getAllPageCells(): GraphCellSnapshot[] {
    const snapshots: GraphCellSnapshot[] = [];
    const defaultParent = this.graph.getDefaultParent();

    const traverse = (parent: MxCellLike): void => {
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

  getCell(cellId: string): GraphCellSnapshot | null {
    const cell = this.model.getCell(cellId);
    if (!cell) return null;
    return this.snapshotCell(cell);
  }

  getSelectedCellIds(): string[] {
    return this.graph
      .getSelectionCells()
      .filter((c): c is MxCellLike => Boolean(c && c.id !== undefined))
      .map((c) => String(c.id));
  }

  setSelectedCellIds(cellIds: string[]): void {
    const cells: MxCellLike[] = [];
    for (const id of cellIds) {
      const cell = this.model.getCell(id);
      if (cell) {
        cells.push(cell);
      }
    }
    this.graph.setSelectionCells(cells);
  }

  highlightCells(cellIds: string[], colorHex = '#ef4444'): void {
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

  clearHighlights(): void {
    for (const hl of this.activeHighlights) {
      try {
        hl.destroy();
      } catch {
        // Ignore already-disposed highlight handles
      }
    }
    this.activeHighlights = [];
  }

  getViewportInsertPoint(): { x: number; y: number } {
    let baseX = 80;
    let baseY = 80;

    if (typeof this.graph.getInsertPoint === 'function') {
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

    const snap = (v: number): number =>
      typeof this.graph.snap === 'function' ? this.graph.snap(v) : Math.round(v / 10) * 10;

    return this.staggerNonOverlapping(snap(baseX), snap(baseY));
  }

  batchTransaction<T>(fn: () => T): T {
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
  batchPiggybackTransaction<T>(fn: () => T): T {
    const undoManager = this.ui.editor.undoManager;
    if (!undoManager || this.transactionDepth > 0) {
      return this.batchTransaction(fn);
    }

    const prevEditIndex = undoManager.indexOfNextAdd - 1;
    const targetEdit =
      this.pendingTargetEdit ??
      (prevEditIndex >= 0 ? undoManager.history[prevEditIndex] : undefined);

    const capturedEdits: MxUndoableEditLike[] = [];
    const originalUndoableEditHappened = undoManager.undoableEditHappened;

    this.transactionDepth += 1;
    undoManager.undoableEditHappened = (incomingEdit: MxUndoableEditLike): void => {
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

  insertVertex(spec: InsertVertexSpec): string {
    return this.batchTransaction(() => {
      const parent = spec.parentId
        ? (this.model.getCell(spec.parentId) ?? this.graph.getDefaultParent())
        : this.graph.getDefaultParent();

      let value: unknown = spec.label;
      if (spec.attributes !== undefined) {
        const obj = createXmlObjectNode('object');
        obj.setAttribute('label', spec.label);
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

  removeCells(cellIds: string[], includeEdges = true): void {
    this.batchTransaction(() => {
      const cells: MxCellLike[] = [];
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

  reorderChild(parentId: string, childId: string, targetIndex: number): void {
    this.batchTransaction(() => {
      const parent = this.model.getCell(parentId);
      const child = this.model.getCell(childId);
      if (!parent || !child) return;
      const count = this.model.getChildCount(parent);
      const clamped = Math.max(0, Math.min(targetIndex, count));
      this.model.add(parent, child, clamped);
    });
  }

  groupCells(cellIds: string[]): string {
    return this.batchTransaction(() => {
      const cells: MxCellLike[] = [];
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

  setCellData(
    cellId: string,
    options: {
      label?: string;
      attributes?: Record<string, string | null>;
    }
  ): void {
    this.batchTransaction(() => {
      const cell = this.model.getCell(cellId);
      if (!cell) return;

      const currentVal = this.model.getValue(cell);
      let node: Element;
      if (isDomElement(currentVal)) {
        node = currentVal.cloneNode(true) as Element;
      } else {
        node = createXmlObjectNode('object');
        const existingLabel = currentVal == null ? '' : String(currentVal);
        node.setAttribute('label', existingLabel);
      }

      if (options.label !== undefined) {
        node.setAttribute('label', options.label);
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

  setCellStyleString(cellId: string, style: string): void {
    this.batchTransaction(() => {
      const cell = this.model.getCell(cellId);
      if (!cell) return;
      this.model.setStyle(cell, style);
    });
  }

  setCellStyleValues(cellId: string, styles: Record<string, string | number | null>): void {
    this.batchTransaction(() => {
      const cell = this.model.getCell(cellId);
      if (!cell) return;

      if (typeof this.graph.setCellStyles === 'function') {
        for (const [key, val] of Object.entries(styles)) {
          this.graph.setCellStyles(key, val === null ? null : String(val), [cell]);
        }
      } else {
        const currentStyle = this.model.getStyle(cell) ?? '';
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

      if (
        this.model.isEdge(cell) &&
        String(styles['libavoidRouting'] ?? '') === '1'
      ) {
        getMxGlobals().LibavoidRouting?.autoReroute?.(this.graph, [cell]);
      }
    });
  }

  setCellGeometry(
    cellId: string,
    patch: Partial<CellGeometrySnapshot>,
    autoSize?: boolean
  ): void {
    this.batchTransaction(() => {
      const cell = this.model.getCell(cellId);
      if (!cell) return;
      const existing = this.model.getGeometry(cell);
      const GeometryCtor = getMxGlobals().mxGeometry;

      let nextGeo: MxGeometryLike | null = null;
      if (existing && typeof existing.clone === 'function') {
        nextGeo = existing.clone();
        if (patch.x !== undefined) nextGeo.x = patch.x;
        if (patch.y !== undefined) nextGeo.y = patch.y;
        if (patch.width !== undefined) nextGeo.width = patch.width;
        if (patch.height !== undefined) nextGeo.height = patch.height;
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

  updateCellSize(cellId: string): void {
    this.batchTransaction(() => {
      const cell = this.model.getCell(cellId);
      if (!cell) return;
      this.graph.updateCellSize(cell);
    });
  }

  private staggerNonOverlapping(startX: number, startY: number): { x: number; y: number } {
    const defaultParent = this.graph.getDefaultParent();
    const childCount = this.model.getChildCount(defaultParent);
    const occupied: Array<{ x: number; y: number }> = [];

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

  private extractCellAttributes(cell: MxCellLike): Record<string, string> {
    const attrs: Record<string, string> = {};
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

  private snapshotCell(cell: MxCellLike): GraphCellSnapshot {
    const val = this.model.getValue(cell);
    const attributes = this.extractCellAttributes(cell);
    let valueText = '';
    if (isDomElement(val)) {
      valueText = val.getAttribute('label') ?? '';
    } else if (val != null) {
      valueText = String(val);
    }

    const parent = this.model.getParent(cell);
    const childCount = this.model.getChildCount(cell);
    const childIds: string[] = [];
    for (let i = 0; i < childCount; i++) {
      const child = this.model.getChildAt(cell, i);
      if (child && child.id !== undefined) {
        childIds.push(String(child.id));
      }
    }

    const isEdge = Boolean(this.model.isEdge(cell));
    const isVertex = Boolean(this.model.isVertex(cell));
    const source = isEdge ? this.model.getTerminal(cell, true) : null;
    const target = isEdge ? this.model.getTerminal(cell, false) : null;

    const rawStyle = this.model.getStyle(cell) ?? '';
    const styleMap = toEvaluatedStyleMap(rawStyle);
    if (typeof this.graph.getCellStyle === 'function') {
      try {
        const evaluated = this.graph.getCellStyle(cell);
        if (evaluated && typeof evaluated === 'object') {
          for (const [k, v] of Object.entries(evaluated)) {
            if (v !== undefined && v !== null && styleMap[k] === undefined) {
              styleMap[k] = String(v);
            }
          }
        }
      } catch {
        // Fallback to parsed styleMap if view state unavailable
      }
    }

    const geo = this.model.getGeometry(cell);
    const geometry: CellGeometrySnapshot = {
      x: geo?.x ?? 0,
      y: geo?.y ?? 0,
      width: geo?.width ?? 0,
      height: geo?.height ?? 0
    };

    return {
      id: String(cell.id),
      isVertex,
      isEdge,
      parentId: parent && parent.id !== undefined ? String(parent.id) : null,
      childIds,
      sourceId: source && source.id !== undefined ? String(source.id) : null,
      targetId: target && target.id !== undefined ? String(target.id) : null,
      valueText,
      attributes,
      style: rawStyle,
      styleMap,
      geometry
    };
  }
}
