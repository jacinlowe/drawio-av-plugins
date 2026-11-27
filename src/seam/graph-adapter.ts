export interface CellGeometrySnapshot {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GraphCellSnapshot {
  id: string;
  isVertex: boolean;
  isEdge: boolean;
  parentId: string | null;
  childIds: string[];
  sourceId: string | null;
  targetId: string | null;
  valueText: string;
  attributes: Record<string, string>;
  style: string;
  styleMap: Record<string, string>;
  geometry: CellGeometrySnapshot;
}

export interface InsertVertexSpec {
  id?: string;
  parentId?: string;
  label: string;
  attributes?: Record<string, string>;
  style: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GraphAdapter {
  /** Returns ID of the active page's default parent layer */
  getDefaultParentId(): string;

  /** Reads diagram-level attributes stored on the active page root */
  getDiagramAttributes(): Record<string, string>;

  /** Updates diagram-level attributes on the active page root */
  setDiagramAttributes(attrs: Record<string, string>): void;

  /** Returns snapshots of all cells reachable on the active page */
  getAllPageCells(): GraphCellSnapshot[];

  /** Looks up a single cell snapshot by ID */
  getCell(cellId: string): GraphCellSnapshot | null;

  /** Returns currently selected cell IDs */
  getSelectedCellIds(): string[];

  /** Sets currently selected cell IDs */
  setSelectedCellIds(cellIds: string[]): void;

  /** Temporarily highlights cells on canvas (e.g. for audits or cable filtering) */
  highlightCells(cellIds: string[], colorHex?: string): void;

  /** Clears active temporary highlights */
  clearHighlights(): void;

  /** Returns viewport-aware insertion coordinates on the active page */
  getViewportInsertPoint(): { x: number; y: number };

  /** Executes mutations atomically inside a single undoable transaction */
  batchTransaction<T>(fn: () => T): T;

  /** Inserts a vertex and returns its new cell ID */
  insertVertex(spec: InsertVertexSpec): string;

  /** Removes cells by ID (keeping or detaching edges based on removeEdges) */
  removeCells(cellIds: string[], includeEdges?: boolean): void;

  /** Reorders a child cell to a specific index inside its parent */
  reorderChild(parentId: string, childId: string, targetIndex: number): void;

  /** Groups given cell IDs into a new parent group cell and returns the group's ID */
  groupCells(cellIds: string[]): string;

  /** Sets label + XML attributes on a cell (creating XML object node if plain string) */
  setCellData(
    cellId: string,
    options: {
      label?: string;
      attributes?: Record<string, string | null>;
    }
  ): void;

  /** Replaces the raw style string of a cell */
  setCellStyleString(cellId: string, style: string): void;

  /** Sets individual key/value pairs in a cell's style */
  setCellStyleValues(cellId: string, styles: Record<string, string | number | null>): void;

  /** Updates cell geometry and optionally triggers auto-size recalculation */
  setCellGeometry(
    cellId: string,
    patch: Partial<CellGeometrySnapshot>,
    autoSize?: boolean
  ): void;

  /** Triggers auto-size layout recalculation on a cell */
  updateCellSize(cellId: string): void;
}

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
