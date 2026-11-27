import type {
  AuditFinding,
  CableEntity,
  DiagramSettings,
  EquipmentEntity
} from './types';
import { formatDmxRange, parseIpv4 } from './utils';

function describeEntity(entity: EquipmentEntity): string {
  if (entity.kind === 'fixture') {
    const fid = entity.fixtureId.trim() ? `FID ${entity.fixtureId.trim()}` : 'Unnamed Fixture';
    const model = entity.model.trim();
    return model ? `${model} (${fid})` : fid;
  }
  if (entity.role.trim()) {
    return entity.role.trim();
  }
  const makeModel = [entity.make.trim(), entity.model.trim()].filter(Boolean).join(' ');
  return makeModel || `Equipment ${entity.cellId}`;
}

function describeCable(cable: CableEntity): string {
  const idPart = cable.cableId.trim() ? `Cable "${cable.cableId.trim()}"` : `Cable (${cable.signalType})`;
  const endpoints =
    cable.fromEquipment || cable.toEquipment
      ? ` [${cable.fromEquipment || '?'} -> ${cable.toEquipment || '?'}]`
      : '';
  return `${idPart}${endpoints}`;
}

/**
 * Runs deterministic system-wide AV engineering audits across Equipment, Fixtures, and Cables:
 * - `dmx-overflow`: channel < 1 or universe < 1 or channel + footprint - 1 > 512
 * - `dmx-overlap`: interval overlap within the same DMX universe
 * - `duplicate-fid`: duplicate non-empty Fixture IDs
 * - `invalid-ip`: malformed IPv4 addresses
 * - `duplicate-ip`: duplicate valid IPv4 addresses
 * - `missing-cable-length`: Cables without a valid assigned length
 */
export function auditDiagramEntities(
  equipment: readonly EquipmentEntity[],
  cables: readonly CableEntity[],
  settings: DiagramSettings
): AuditFinding[] {
  const findings: AuditFinding[] = [];
  const fixtures = equipment.filter((e) => e.kind === 'fixture');

  // 1. DMX Overflow (`channel < 1` or `universe < 1` or `channel + footprint - 1 > 512`)
  for (const fixture of fixtures) {
    const fp = Math.max(1, Math.trunc(fixture.dmxFootprint || 1));
    const endChannel = fixture.dmxChannel + fp - 1;
    if (fixture.dmxUniverse < 1 || fixture.dmxChannel < 1 || endChannel > 512) {
      const reason =
        fixture.dmxUniverse < 1 || fixture.dmxChannel < 1
          ? `has invalid start address (${fixture.dmxUniverse}.${fixture.dmxChannel})`
          : `exceeds 512 channels (${formatDmxRange(
              fixture.dmxUniverse,
              fixture.dmxChannel,
              fp,
              settings.dmxFormat
            )})`;
      findings.push({
        id: `dmx-overflow:${fixture.cellId}`,
        severity: 'error',
        category: 'dmx-overflow',
        message: `${describeEntity(fixture)} ${reason}.`,
        cellIds: [fixture.cellId]
      });
    }
  }

  // 2. DMX Overlap (interval overlap within the same universe)
  const byUniverse = new Map<
    number,
    Array<{ fixture: EquipmentEntity; start: number; end: number }>
  >();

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
    const intervals = byUniverse.get(universe)!;
    intervals.sort((a, b) => (a.start !== b.start ? a.start - b.start : a.end - b.end));

    let clusterIndex = 0;
    let i = 0;
    while (i < intervals.length) {
      const first = intervals[i]!;
      let maxEnd = first.end;
      const cluster = [first];
      let j = i + 1;
      while (j < intervals.length && intervals[j]!.start <= maxEnd) {
        const current = intervals[j]!;
        cluster.push(current);
        if (current.end > maxEnd) {
          maxEnd = current.end;
        }
        j += 1;
      }

      if (cluster.length > 1) {
        clusterIndex += 1;
        const names = cluster
          .map(
            (item) =>
              `${describeEntity(item.fixture)} (${formatDmxRange(
                universe,
                item.start,
                item.end - item.start + 1,
                settings.dmxFormat
              )})`
          )
          .join(', ');
        findings.push({
          id: `dmx-overlap:u${universe}:${clusterIndex}`,
          severity: 'error',
          category: 'dmx-overlap',
          message: `Universe ${universe} DMX address collision: ${names}.`,
          cellIds: cluster.map((item) => item.fixture.cellId)
        });
      }

      i = j;
    }
  }

  // 3. Duplicate Fixture IDs (`duplicate-fid`)
  const byFid = new Map<string, EquipmentEntity[]>();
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
      const displayFid = group[0]!.fixtureId.trim();
      findings.push({
        id: `duplicate-fid:${normFid}`,
        severity: 'error',
        category: 'duplicate-fid',
        message: `Duplicate Fixture ID "${displayFid}" assigned to ${group.length} fixtures.`,
        cellIds: group.map((f) => f.cellId)
      });
    }
  }

  // 4. Invalid IPv4 & 5. Duplicate IPv4 across all Equipment + Fixtures
  const byNumericIp = new Map<number, EquipmentEntity[]>();
  for (const entity of equipment) {
    const rawIp = entity.ip.trim();
    if (!rawIp) continue;
    const numericIp = parseIpv4(rawIp);
    if (numericIp === null) {
      findings.push({
        id: `invalid-ip:${entity.cellId}`,
        severity: 'error',
        category: 'invalid-ip',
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
    const group = byNumericIp.get(numIp)!;
    if (group.length > 1) {
      const displayIp = group[0]!.ip.trim();
      const labels = group.map(describeEntity).join(', ');
      findings.push({
        id: `duplicate-ip:${displayIp}`,
        severity: 'error',
        category: 'duplicate-ip',
        message: `Duplicate IP address ${displayIp} shared by: ${labels}.`,
        cellIds: group.map((e) => e.cellId)
      });
    }
  }

  // 6. Missing Cable Length (`missing-cable-length`)
  for (const cable of cables) {
    if (cable.lengthValue === null || cable.lengthValue <= 0) {
      findings.push({
        id: `missing-cable-length:${cable.cellId}`,
        severity: 'warning',
        category: 'missing-cable-length',
        message: `${describeCable(cable)} is missing a cable length.`,
        cellIds: [cable.cellId]
      });
    }
  }

  return findings;
}
