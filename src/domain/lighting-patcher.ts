import type { GraphAdapter } from '../seam/graph-adapter';
import { syncEntityShape } from './shape-sync';
import type {
  AutoIdOptions,
  AutoPatchOptions,
  DiagramSettings,
  DmxSortMode,
  EquipmentEntity
} from './types';

export const SPATIAL_Y_BAND_PX = 40;

/**
 * Sorts Fixtures either spatially (`40px` Y-band Top-Down / Left-to-Right)
 * or in exact `selection` order.
 */
export function sortFixturesForPatching(
  fixtures: readonly EquipmentEntity[],
  sortMode: DmxSortMode,
  selectedCellIds: readonly string[]
): EquipmentEntity[] {
  if (sortMode === 'selection') {
    const orderIndex = new Map<string, number>();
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

/**
 * Resolves target Fixtures from current selection (or all page Fixtures if canvas selection is empty).
 */
export function resolveTargetFixtures(
  allFixtures: readonly EquipmentEntity[],
  selectedCellIds: readonly string[],
  ownerEquipmentIdByChildId: ReadonlyMap<string, string>
): EquipmentEntity[] {
  if (allFixtures.length === 0) return [];
  if (selectedCellIds.length === 0) {
    return [...allFixtures];
  }

  const fixtureById = new Map<string, EquipmentEntity>();
  for (const f of allFixtures) {
    fixtureById.set(f.cellId, f);
  }

  const resolvedSelectionIds: string[] = [];
  const seen = new Set<string>();
  for (const rawId of selectedCellIds) {
    const targetId = ownerEquipmentIdByChildId.get(rawId) ?? rawId;
    if (!seen.has(targetId) && fixtureById.has(targetId)) {
      seen.add(targetId);
      resolvedSelectionIds.push(targetId);
    }
  }

  return resolvedSelectionIds
    .map((id) => fixtureById.get(id))
    .filter((f): f is EquipmentEntity => f !== undefined);
}

/**
 * Sequentially assigns Fixture IDs (`${prefix}${startNumber + index}`) across target Fixtures.
 */
export function executeAutoNumberLightingIds(
  graph: GraphAdapter,
  targetFixtures: readonly EquipmentEntity[],
  selectedCellIds: readonly string[],
  options: AutoIdOptions,
  settings: DiagramSettings
): number {
  if (targetFixtures.length === 0) return 0;

  const sorted = sortFixturesForPatching(targetFixtures, options.sortMode, selectedCellIds);
  const startNum = Number.isFinite(options.startNumber)
    ? Math.trunc(options.startNumber)
    : 1;
  const prefix = options.prefix ?? '';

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

/**
 * Sequentially patches DMX Universe & Channel across target Fixtures:
 * - Rolls over to `universe + 1, channel = 1` whenever `channel + footprint - 1 > 512`
 * - Applies `channelGap` between consecutive fixtures within the same universe
 * - Starts a fresh universe (`currentUniverse + 1, channel = 1`) per Location when `newUniversePerLocation` is true
 */
export function executeAutoPatchDmx(
  graph: GraphAdapter,
  targetFixtures: readonly EquipmentEntity[],
  selectedCellIds: readonly string[],
  options: AutoPatchOptions,
  settings: DiagramSettings
): number {
  if (targetFixtures.length === 0) return 0;

  const sorted = sortFixturesForPatching(targetFixtures, options.sortMode, selectedCellIds);
  const startUniverse =
    Number.isFinite(options.startUniverse) && options.startUniverse >= 1
      ? Math.trunc(options.startUniverse)
      : 1;
  const startChannel = Number.isFinite(options.startChannel)
    ? Math.min(512, Math.max(1, Math.trunc(options.startChannel)))
    : 1;
  const gap =
    Number.isFinite(options.channelGap) && options.channelGap >= 0
      ? Math.trunc(options.channelGap)
      : 0;

  const normalizeFootprint = (rawFp: number): number =>
    Number.isFinite(rawFp) && rawFp >= 1 ? Math.trunc(rawFp) : 1;

  graph.batchTransaction(() => {
    if (!options.newUniversePerLocation) {
      let currentUniverse = startUniverse;
      let currentChannel = startChannel;
      let patchedInUniverse = 0;

      for (const fixture of sorted) {
        const fp = normalizeFootprint(fixture.dmxFootprint);
        if (
          currentChannel > 1 &&
          currentChannel + fp - 1 > 512 &&
          (patchedInUniverse > 0 || fp <= 512)
        ) {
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
      return;
    }

    // Group by Location preserving first-seen Location order from the sorted fixtures
    const locationGroups: Array<{ locationPath: string; items: EquipmentEntity[] }> = [];
    const groupByPath = new Map<string, EquipmentEntity[]>();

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
        if (
          currentChannel > 1 &&
          currentChannel + fp - 1 > 512 &&
          (patchedInUniverse > 0 || fp <= 512)
        ) {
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
