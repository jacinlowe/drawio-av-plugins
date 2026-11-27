import type {
  CellGeometrySnapshot,
  GraphAdapter,
  GraphCellSnapshot,
  InsertVertexSpec,
  StorageAdapter
} from '../seam/graph-adapter';
import { parseStyle, serializeStyle, toEvaluatedStyleMap } from '../domain/utils';

export interface InsertEdgeSpec {
  id?: string;
  parentId?: string;
  sourceId?: string | null;
  targetId?: string | null;
  label?: string;
  attributes?: Record<string, string>;
  style?: string;
}

interface InternalCell {
  id: string;
  isVertex: boolean;
  isEdge: boolean;
  parentId: string | null;
  childIds: string[];
  sourceId: string | null;
  targetId: string | null;
  valueText: string;
  hasXmlNode: boolean;
  attributes: Record<string, string>;
  style: string;
  geometry: CellGeometrySnapshot;
}

interface UndoSnapshot {
  cells: Map<string, InternalCell>;
  diagramAttrs: Record<string, string>;
}

/**
 * Deterministic in-memory StorageAdapter for unit and seam tests.
 */
export class MemoryStorageAdapter implements StorageAdapter {
  private readonly store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  clear(): void {
    this.store.clear();
  }
}

/**
 * Deterministic in-memory GraphAdapter mirroring Draw.io / mxGraph semantics for fast seam tests.
 */
export class InMemoryGraphAdapter implements GraphAdapter {
  private readonly rootId = '0';
  private readonly defaultParentId = '1';
  private readonly cells = new Map<string, InternalCell>();
  private diagramAttributes: Record<string, string> = {};
  private selectedCellIds: string[] = [];
  private highlightedCellIds: string[] = [];
  private highlightColor: string | null = null;
  private viewportInsertPoint: { x: number; y: number } = { x: 100, y: 100 };
  private nextIdCounter = 2;
  private transactionDepth = 0;
  private readonly undoHistory: UndoSnapshot[] = [];
  private pendingPreTransactionSnapshot: UndoSnapshot | null = null;

  constructor() {
    this.cells.set(this.rootId, {
      id: this.rootId,
      isVertex: false,
      isEdge: false,
      parentId: null,
      childIds: [this.defaultParentId],
      sourceId: null,
      targetId: null,
      valueText: '',
      hasXmlNode: false,
      attributes: {},
      style: '',
      geometry: { x: 0, y: 0, width: 0, height: 0 }
    });

    this.cells.set(this.defaultParentId, {
      id: this.defaultParentId,
      isVertex: false,
      isEdge: false,
      parentId: this.rootId,
      childIds: [],
      sourceId: null,
      targetId: null,
      valueText: '',
      hasXmlNode: false,
      attributes: {},
      style: '',
      geometry: { x: 0, y: 0, width: 0, height: 0 }
    });
  }

  getDefaultParentId(): string {
    return this.defaultParentId;
  }

  getDiagramAttributes(): Record<string, string> {
    return { ...this.diagramAttributes };
  }

  setDiagramAttributes(attrs: Record<string, string>): void {
    this.batchTransaction(() => {
      for (const [k, v] of Object.entries(attrs)) {
        this.diagramAttributes[k] = v;
      }
    });
  }

  getAllPageCells(): GraphCellSnapshot[] {
    const result: GraphCellSnapshot[] = [];
    const defaultParent = this.cells.get(this.defaultParentId);
    if (!defaultParent) return result;

    const visit = (parentId: string): void => {
      const parent = this.cells.get(parentId);
      if (!parent) return;
      for (const childId of parent.childIds) {
        const child = this.cells.get(childId);
        if (!child) continue;
        result.push(this.toSnapshot(child));
        visit(child.id);
      }
    };

    visit(this.defaultParentId);
    return result;
  }

  getCell(cellId: string): GraphCellSnapshot | null {
    const cell = this.cells.get(cellId);
    return cell ? this.toSnapshot(cell) : null;
  }

  getSelectedCellIds(): string[] {
    return [...this.selectedCellIds];
  }

  setSelectedCellIds(cellIds: string[]): void {
    this.selectedCellIds = cellIds.filter((id) => this.cells.has(id));
  }

  highlightCells(cellIds: string[], colorHex = '#ef4444'): void {
    this.highlightedCellIds = cellIds.filter((id) => this.cells.has(id));
    this.highlightColor = this.highlightedCellIds.length > 0 ? colorHex : null;
  }

  clearHighlights(): void {
    this.highlightedCellIds = [];
    this.highlightColor = null;
  }

  getHighlightedCellIds(): string[] {
    return [...this.highlightedCellIds];
  }

  getHighlightColor(): string | null {
    return this.highlightColor;
  }

  getViewportInsertPoint(): { x: number; y: number } {
    return { ...this.viewportInsertPoint };
  }

  setViewportInsertPoint(point: { x: number; y: number }): void {
    this.viewportInsertPoint = { ...point };
  }

  batchTransaction<T>(fn: () => T): T {
    if (this.transactionDepth === 0) {
      this.pendingPreTransactionSnapshot = this.captureUndoSnapshot();
    }
    this.transactionDepth += 1;
    try {
      const res = fn();
      if (this.transactionDepth === 1 && this.pendingPreTransactionSnapshot) {
        this.undoHistory.push(this.pendingPreTransactionSnapshot);
        this.pendingPreTransactionSnapshot = null;
      }
      return res;
    } finally {
      this.transactionDepth -= 1;
      if (this.transactionDepth === 0) {
        this.pendingPreTransactionSnapshot = null;
      }
    }
  }

  /**
   * Executes mutations while merging them into the most recent undoable step (if one exists),
   * matching MxGraphAdapter's undo-safe native canvas piggybacking semantics.
   */
  batchPiggybackTransaction<T>(fn: () => T): T {
    this.transactionDepth += 1;
    try {
      return fn();
    } finally {
      this.transactionDepth -= 1;
    }
  }

  getUndoStackDepth(): number {
    return this.undoHistory.length;
  }

  undoLastTransaction(): boolean {
    const prev = this.undoHistory.pop();
    if (!prev) return false;
    this.cells.clear();
    for (const [id, cell] of prev.cells.entries()) {
      this.cells.set(id, this.cloneInternalCell(cell));
    }
    this.diagramAttributes = { ...prev.diagramAttrs };
    this.selectedCellIds = this.selectedCellIds.filter((id) => this.cells.has(id));
    this.highlightedCellIds = this.highlightedCellIds.filter((id) => this.cells.has(id));
    return true;
  }

  insertVertex(spec: InsertVertexSpec): string {
    return this.batchTransaction(() => {
      const id = spec.id ?? this.allocateId();
      if (this.cells.has(id)) {
        throw new Error(`Cell with ID '${id}' already exists.`);
      }
      const parentId = spec.parentId ?? this.defaultParentId;
      const parent = this.cells.get(parentId);
      if (!parent) {
        throw new Error(`Parent cell '${parentId}' does not exist.`);
      }

      const hasAttrs = spec.attributes !== undefined;
      const attrs: Record<string, string> = {};
      if (spec.attributes) {
        for (const [k, v] of Object.entries(spec.attributes)) {
          attrs[k] = v;
        }
      }
      if (hasAttrs) {
        attrs['label'] = spec.label;
      }

      const cell: InternalCell = {
        id,
        isVertex: true,
        isEdge: false,
        parentId,
        childIds: [],
        sourceId: null,
        targetId: null,
        valueText: spec.label,
        hasXmlNode: hasAttrs,
        attributes: attrs,
        style: spec.style,
        geometry: {
          x: spec.x,
          y: spec.y,
          width: spec.width,
          height: spec.height
        }
      };

      this.cells.set(id, cell);
      parent.childIds.push(id);
      return id;
    });
  }

  /**
   * Seam test helper for inserting edges (connecting Equipment, Fixtures, Ports, or floating).
   */
  insertEdge(spec: InsertEdgeSpec): string {
    return this.batchTransaction(() => {
      const id = spec.id ?? this.allocateId();
      if (this.cells.has(id)) {
        throw new Error(`Cell with ID '${id}' already exists.`);
      }
      const parentId = spec.parentId ?? this.defaultParentId;
      const parent = this.cells.get(parentId);
      if (!parent) {
        throw new Error(`Parent cell '${parentId}' does not exist.`);
      }

      const label = spec.label ?? '';
      const hasAttrs = spec.attributes !== undefined;
      const attrs: Record<string, string> = {};
      if (spec.attributes) {
        for (const [k, v] of Object.entries(spec.attributes)) {
          attrs[k] = v;
        }
      }
      if (hasAttrs) {
        attrs['label'] = label;
      }

      const cell: InternalCell = {
        id,
        isVertex: false,
        isEdge: true,
        parentId,
        childIds: [],
        sourceId: spec.sourceId ?? null,
        targetId: spec.targetId ?? null,
        valueText: label,
        hasXmlNode: hasAttrs,
        attributes: attrs,
        style: spec.style ?? 'edgeStyle=orthogonalEdgeStyle;rounded=1;',
        geometry: { x: 0, y: 0, width: 0, height: 0 }
      };

      this.cells.set(id, cell);
      parent.childIds.push(id);
      return id;
    });
  }

  /**
   * Seam test helper for reconnecting an existing edge's source or target terminal.
   */
  setEdgeTerminals(edgeId: string, sourceId: string | null, targetId: string | null): void {
    this.batchTransaction(() => {
      const edge = this.cells.get(edgeId);
      if (!edge || !edge.isEdge) return;
      edge.sourceId = sourceId;
      edge.targetId = targetId;
    });
  }

  /**
   * Seam test helper for reparenting a cell (e.g. dragging an Equipment block into a Location).
   */
  reparentCell(cellId: string, newParentId: string, newGeometry?: Partial<CellGeometrySnapshot>): void {
    this.batchTransaction(() => {
      const cell = this.cells.get(cellId);
      const newParent = this.cells.get(newParentId);
      if (!cell || !newParent || cell.id === newParentId) return;

      if (cell.parentId) {
        const oldParent = this.cells.get(cell.parentId);
        if (oldParent) {
          oldParent.childIds = oldParent.childIds.filter((id) => id !== cellId);
        }
      }
      cell.parentId = newParentId;
      newParent.childIds.push(cellId);
      if (newGeometry) {
        cell.geometry = {
          x: newGeometry.x ?? cell.geometry.x,
          y: newGeometry.y ?? cell.geometry.y,
          width: newGeometry.width ?? cell.geometry.width,
          height: newGeometry.height ?? cell.geometry.height
        };
      }
    });
  }

  removeCells(cellIds: string[], includeEdges = true): void {
    this.batchTransaction(() => {
      const toRemove = new Set<string>();
      const collectDescendants = (id: string): void => {
        if (id === this.rootId || id === this.defaultParentId) return;
        const cell = this.cells.get(id);
        if (!cell || toRemove.has(id)) return;
        toRemove.add(id);
        for (const childId of cell.childIds) {
          collectDescendants(childId);
        }
      };

      for (const id of cellIds) {
        collectDescendants(id);
      }

      if (includeEdges) {
        let addedEdge = true;
        while (addedEdge) {
          addedEdge = false;
          for (const cell of this.cells.values()) {
            if (cell.isEdge && !toRemove.has(cell.id)) {
              const srcRemoved = cell.sourceId !== null && toRemove.has(cell.sourceId);
              const tgtRemoved = cell.targetId !== null && toRemove.has(cell.targetId);
              if (srcRemoved || tgtRemoved) {
                collectDescendants(cell.id);
                addedEdge = true;
              }
            }
          }
        }
      } else {
        for (const cell of this.cells.values()) {
          if (cell.isEdge && !toRemove.has(cell.id)) {
            if (cell.sourceId !== null && toRemove.has(cell.sourceId)) {
              cell.sourceId = null;
            }
            if (cell.targetId !== null && toRemove.has(cell.targetId)) {
              cell.targetId = null;
            }
          }
        }
      }

      for (const removedId of toRemove) {
        const cell = this.cells.get(removedId);
        if (cell?.parentId) {
          const parent = this.cells.get(cell.parentId);
          if (parent) {
            parent.childIds = parent.childIds.filter((id) => id !== removedId);
          }
        }
        this.cells.delete(removedId);
      }

      this.selectedCellIds = this.selectedCellIds.filter((id) => !toRemove.has(id));
      this.highlightedCellIds = this.highlightedCellIds.filter((id) => !toRemove.has(id));
      if (this.highlightedCellIds.length === 0) {
        this.highlightColor = null;
      }
    });
  }

  reorderChild(parentId: string, childId: string, targetIndex: number): void {
    this.batchTransaction(() => {
      const parent = this.cells.get(parentId);
      const child = this.cells.get(childId);
      if (!parent || !child) return;

      if (child.parentId) {
        const oldParent = this.cells.get(child.parentId);
        if (oldParent) {
          oldParent.childIds = oldParent.childIds.filter((id) => id !== childId);
        }
      }

      child.parentId = parentId;
      const clampedIndex = Math.max(0, Math.min(targetIndex, parent.childIds.length));
      parent.childIds.splice(clampedIndex, 0, childId);
    });
  }

  groupCells(cellIds: string[]): string {
    return this.batchTransaction(() => {
      const validCells = cellIds
        .map((id) => this.cells.get(id))
        .filter((c): c is InternalCell => c !== undefined && c.id !== this.rootId && c.id !== this.defaultParentId);

      if (validCells.length === 0) {
        return this.insertVertex({
          label: '',
          style: 'group',
          x: 0,
          y: 0,
          width: 100,
          height: 100
        });
      }

      const firstCell = validCells[0]!;
      const groupParentId = firstCell.parentId ?? this.defaultParentId;

      let minX = Number.POSITIVE_INFINITY;
      let minY = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      let maxY = Number.NEGATIVE_INFINITY;

      for (const c of validCells) {
        if (c.isVertex) {
          minX = Math.min(minX, c.geometry.x);
          minY = Math.min(minY, c.geometry.y);
          maxX = Math.max(maxX, c.geometry.x + c.geometry.width);
          maxY = Math.max(maxY, c.geometry.y + c.geometry.height);
        }
      }

      if (!Number.isFinite(minX)) {
        minX = 0;
        minY = 0;
        maxX = 100;
        maxY = 100;
      }

      const groupId = this.insertVertex({
        parentId: groupParentId,
        label: '',
        style: 'group',
        x: minX,
        y: minY,
        width: Math.max(20, maxX - minX),
        height: Math.max(20, maxY - minY)
      });

      const groupCell = this.cells.get(groupId)!;

      for (const c of validCells) {
        if (c.parentId) {
          const oldParent = this.cells.get(c.parentId);
          if (oldParent) {
            oldParent.childIds = oldParent.childIds.filter((id) => id !== c.id);
          }
        }
        c.parentId = groupId;
        groupCell.childIds.push(c.id);
        if (c.isVertex) {
          c.geometry = {
            ...c.geometry,
            x: c.geometry.x - minX,
            y: c.geometry.y - minY
          };
        }
      }

      return groupId;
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
      const cell = this.cells.get(cellId);
      if (!cell) return;

      if (!cell.hasXmlNode) {
        cell.hasXmlNode = true;
        cell.attributes['label'] = cell.valueText;
      }

      if (options.label !== undefined) {
        cell.valueText = options.label;
        cell.attributes['label'] = options.label;
      }

      if (options.attributes) {
        for (const [k, v] of Object.entries(options.attributes)) {
          if (v === null) {
            delete cell.attributes[k];
            if (k === 'label') {
              cell.valueText = '';
            }
          } else {
            cell.attributes[k] = v;
            if (k === 'label') {
              cell.valueText = v;
            }
          }
        }
      }
    });
  }

  setCellStyleString(cellId: string, style: string): void {
    this.batchTransaction(() => {
      const cell = this.cells.get(cellId);
      if (!cell) return;
      cell.style = style;
    });
  }

  setCellStyleValues(cellId: string, styles: Record<string, string | number | null>): void {
    this.batchTransaction(() => {
      const cell = this.cells.get(cellId);
      if (!cell) return;
      const { baseTokens, map } = parseStyle(cell.style);
      for (const [key, val] of Object.entries(styles)) {
        if (val === null) {
          delete map[key];
        } else {
          map[key] = String(val);
        }
      }
      cell.style = serializeStyle(baseTokens, map);
    });
  }

  setCellGeometry(
    cellId: string,
    patch: Partial<CellGeometrySnapshot>,
    autoSize?: boolean
  ): void {
    this.batchTransaction(() => {
      const cell = this.cells.get(cellId);
      if (!cell) return;
      cell.geometry = {
        x: patch.x ?? cell.geometry.x,
        y: patch.y ?? cell.geometry.y,
        width: patch.width ?? cell.geometry.width,
        height: patch.height ?? cell.geometry.height
      };
      if (autoSize) {
        this.updateCellSize(cellId);
      }
    });
  }

  updateCellSize(cellId: string): void {
    this.batchTransaction(() => {
      const cell = this.cells.get(cellId);
      if (!cell || !cell.isVertex) return;

      const styleMap = toEvaluatedStyleMap(cell.style);
      if (styleMap['childLayout'] === 'stackLayout') {
        const startSize = Number(styleMap['startSize'] ?? 30) || 30;
        let currentY = startSize;
        for (const childId of cell.childIds) {
          const child = this.cells.get(childId);
          if (!child || !child.isVertex) continue;
          this.updateCellSize(child.id);
          child.geometry = {
            ...child.geometry,
            x: 0,
            y: currentY,
            width: cell.geometry.width
          };
          currentY += child.geometry.height;
        }
        cell.geometry = {
          ...cell.geometry,
          height: Math.max(startSize, currentY)
        };
      }
    });
  }

  private allocateId(): string {
    while (this.cells.has(String(this.nextIdCounter))) {
      this.nextIdCounter += 1;
    }
    const id = String(this.nextIdCounter);
    this.nextIdCounter += 1;
    return id;
  }

  private toSnapshot(cell: InternalCell): GraphCellSnapshot {
    return {
      id: cell.id,
      isVertex: cell.isVertex,
      isEdge: cell.isEdge,
      parentId: cell.parentId,
      childIds: [...cell.childIds],
      sourceId: cell.sourceId,
      targetId: cell.targetId,
      valueText: cell.valueText,
      attributes: { ...cell.attributes },
      style: cell.style,
      styleMap: toEvaluatedStyleMap(cell.style),
      geometry: { ...cell.geometry }
    };
  }

  private cloneInternalCell(cell: InternalCell): InternalCell {
    return {
      id: cell.id,
      isVertex: cell.isVertex,
      isEdge: cell.isEdge,
      parentId: cell.parentId,
      childIds: [...cell.childIds],
      sourceId: cell.sourceId,
      targetId: cell.targetId,
      valueText: cell.valueText,
      hasXmlNode: cell.hasXmlNode,
      attributes: { ...cell.attributes },
      style: cell.style,
      geometry: { ...cell.geometry }
    };
  }

  private captureUndoSnapshot(): UndoSnapshot {
    const cloned = new Map<string, InternalCell>();
    for (const [id, cell] of this.cells.entries()) {
      cloned.set(id, this.cloneInternalCell(cell));
    }
    return {
      cells: cloned,
      diagramAttrs: { ...this.diagramAttributes }
    };
  }
}
