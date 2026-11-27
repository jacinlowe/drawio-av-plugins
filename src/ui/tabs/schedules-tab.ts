import type {
  AuditCategory,
  AuditFinding,
  CableScheduleMode,
  DmxFormat,
  DmxScheduleSort,
  LengthUnit,
  NominalVoltage,
  ScheduleKind
} from '../../domain/types';
import {
  clearChildren,
  createCheckboxField,
  createSelectField,
  downloadCsvFile,
  h,
  isInputFocusedWithin
} from '../dom';
import type { AvTabContext, AvTabView } from './tab-types';

function formatAuditDomain(cat: AuditCategory): { domain: string; title: string } {
  switch (cat) {
    case 'dmx-overlap':
      return { domain: 'Lighting', title: 'DMX Overlap' };
    case 'dmx-overflow':
      return { domain: 'Lighting', title: 'DMX Overflow' };
    case 'duplicate-fid':
      return { domain: 'Lighting', title: 'Duplicate Fixture ID' };
    case 'duplicate-ip':
      return { domain: 'Network', title: 'Duplicate IP' };
    case 'invalid-ip':
      return { domain: 'Network', title: 'Invalid IP' };
    case 'missing-cable-length':
      return { domain: 'Cables', title: 'Missing Cable Length' };
  }
}

export class SchedulesTab implements AvTabView {
  public readonly id = 'schedules' as const;
  public readonly root: HTMLElement;
  private readonly ctx: AvTabContext;

  private readonly settingsContainer: HTMLElement;
  private readonly schedulesContainer: HTMLElement;
  private readonly auditSummaryBadge: HTMLElement;
  private readonly auditContainer: HTMLElement;

  constructor(ctx: AvTabContext) {
    this.ctx = ctx;

    this.settingsContainer = h('div', { className: 'av-card av-stack-sm' });
    this.schedulesContainer = h('div', { className: 'av-stack-sm' });

    this.auditSummaryBadge = h('span', { className: 'av-badge av-badge-success' }, 'Clean');
    this.auditContainer = h('div', { className: 'av-stack-sm' });

    const auditSectionCard = h(
      'div',
      { className: 'av-card av-stack-sm' },
      h(
        'div',
        { className: 'av-card-header' },
        h('h3', { className: 'av-card-title' }, 'Full Diagram Audit'),
        this.auditSummaryBadge
      ),
      this.auditContainer
    );

    this.root = h(
      'div',
      { className: 'av-stack' },
      this.settingsContainer,
      this.schedulesContainer,
      auditSectionCard
    );

    this.refresh();
  }

  public refresh(options?: { preserveFocus?: boolean }): void {
    if (!(options?.preserveFocus && isInputFocusedWithin(this.settingsContainer))) {
      this.renderDiagramSettings();
    }
    this.renderScheduleCards();
    this.renderFullAudit();
  }

  private renderDiagramSettings(): void {
    clearChildren(this.settingsContainer);
    const settings = this.ctx.engine.getSettings();

    const unitSelect = createSelectField({
      label: 'Length Unit',
      options: [
        { value: 'ft', label: 'Feet (ft)' },
        { value: 'm', label: 'Meters (m)' }
      ],
      value: settings.unit,
      onChange: (val) => {
        this.ctx.engine.updateSettings({ unit: (val === 'm' ? 'm' : 'ft') as LengthUnit });
        this.refresh();
        this.ctx.showToast(`Length unit set to ${val}.`, 'success');
      }
    });

    const voltageSelect = createSelectField({
      label: 'Nominal Voltage',
      options: [
        { value: '120', label: '120V AC' },
        { value: '208', label: '208V AC' },
        { value: '230', label: '230V AC' },
        { value: '240', label: '240V AC' }
      ],
      value: String(settings.nominalVoltage),
      onChange: (val) => {
        const num = Number(val) as NominalVoltage;
        this.ctx.engine.updateSettings({ nominalVoltage: num });
        this.refresh();
        this.ctx.showToast(`Nominal Voltage set to ${num}V.`, 'success');
      }
    });

    const dmxFormatSelect = createSelectField({
      label: 'DMX Notation',
      options: [
        { value: 'dot', label: '1.1 (Universe.Address)' },
        { value: 'slash', label: '1/001 (Universe/Address)' }
      ],
      value: settings.dmxFormat,
      onChange: (val) => {
        const fmt: DmxFormat = val === 'slash' ? 'slash' : 'dot';
        this.ctx.engine.updateSettings({ dmxFormat: fmt });
        this.refresh();
        this.ctx.showToast(
          `DMX notation set to ${fmt === 'slash' ? '1/001' : '1.1'}.`,
          'success'
        );
      }
    });

    const groupByLocationToggle = createCheckboxField({
      label: 'Group Schedules by Location',
      checked: settings.groupByLocation,
      onChange: (checked) => {
        this.ctx.engine.updateSettings({ groupByLocation: checked });
        this.refresh();
      }
    });

    const autoUpdateToggle = createCheckboxField({
      label: 'Auto-Update Canvas Schedules',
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
      h('h3', { className: 'av-card-title', style: { marginBottom: '2px' } }, 'Diagram Settings'),
      h('div', { className: 'av-grid-2' }, unitSelect.root, voltageSelect.root),
      dmxFormatSelect.root,
      groupByLocationToggle.root,
      autoUpdateToggle.root
    );
  }

  private renderScheduleCards(): void {
    clearChildren(this.schedulesContainer);
    const settings = this.ctx.engine.getSettings();
    const activeKinds = new Set<ScheduleKind>(this.ctx.engine.getActiveScheduleKinds());

    const sectionHeader = h(
      'div',
      { className: 'av-row-between', style: { padding: '0 2px' } },
      h('span', { className: 'av-label' }, 'Schedules & CSV Export'),
      activeKinds.size > 0
        ? h(
            'button',
            {
              className: 'av-btn av-btn-sm',
              onClick: () => {
                this.ctx.engine.refreshAllActiveSchedules();
                this.ctx.showToast(
                  `Refreshed ${activeKinds.size} active Schedule${activeKinds.size === 1 ? '' : 's'} on canvas.`,
                  'success'
                );
                this.refresh({ preserveFocus: true });
              }
            },
            'Refresh All Active'
          )
        : null
    );
    this.schedulesContainer.appendChild(sectionHeader);

    const buildActionRow = (kind: ScheduleKind, label: string): HTMLElement =>
      h(
        'div',
        { className: 'av-grid-2' },
        h(
          'button',
          {
            className: 'av-btn av-btn-primary av-btn-sm',
            onClick: () => {
              this.ctx.engine.insertOrRefreshSchedule(kind);
              this.ctx.showToast(`Inserted / refreshed ${label} on canvas.`, 'success');
              this.refresh({ preserveFocus: true });
            }
          },
          activeKinds.has(kind) ? 'Refresh on Canvas' : 'Insert / Refresh'
        ),
        h(
          'button',
          {
            className: 'av-btn av-btn-sm',
            onClick: () => {
              const exported = this.ctx.engine.exportScheduleCsv(kind);
              downloadCsvFile(exported.filename, exported.csv);
              this.ctx.showToast(`Exported ${exported.filename}.`, 'success');
            }
          },
          'Export CSV'
        )
      );

    // 1. Bill of Materials (BOM)
    this.schedulesContainer.appendChild(
      this.buildStandardScheduleCard(
        'Bill of Materials (BOM)',
        'Aggregated Make, Model, Role, and quantity counts.',
        'bom',
        activeKinds.has('bom'),
        null,
        buildActionRow('bom', 'Bill of Materials')
      )
    );

    // 2. Power Schedule
    this.schedulesContainer.appendChild(
      this.buildStandardScheduleCard(
        'Power Schedule',
        `Wattage & estimated amperage @ ${settings.nominalVoltage}V Nominal Voltage.`,
        'power',
        activeKinds.has('power'),
        null,
        buildActionRow('power', 'Power Schedule')
      )
    );

    // 3. IP Schedule
    this.schedulesContainer.appendChild(
      this.buildStandardScheduleCard(
        'IP Schedule',
        'Networked Equipment roles, Make/Model, Location, and IP addresses.',
        'ip',
        activeKinds.has('ip'),
        null,
        buildActionRow('ip', 'IP Schedule')
      )
    );

    // 4. Cable Schedule (Pull Summary vs Run Schedule mode toggle)
    const activeCableKind: ScheduleKind =
      settings.cableScheduleMode === 'run' ? 'cable-run' : 'cable-pull';
    const cableScheduleLabel =
      activeCableKind === 'cable-run' ? 'Cable Run Schedule' : 'Cable Pull Summary';
    const isCableActive = activeKinds.has(activeCableKind);

    const cableModeChips = h(
      'div',
      { className: 'av-row-wrap', role: 'group', aria: { label: 'Cable Schedule View Mode' } },
      h(
        'button',
        {
          className: settings.cableScheduleMode === 'pull' ? 'av-chip is-active' : 'av-chip',
          aria: { pressed: settings.cableScheduleMode === 'pull' },
          onClick: () => {
            this.setCableMode('pull');
          }
        },
        activeKinds.has('cable-pull') ? 'Pull Summary ●' : 'Cable Pull Summary'
      ),
      h(
        'button',
        {
          className: settings.cableScheduleMode === 'run' ? 'av-chip is-active' : 'av-chip',
          aria: { pressed: settings.cableScheduleMode === 'run' },
          onClick: () => {
            this.setCableMode('run');
          }
        },
        activeKinds.has('cable-run') ? 'Run Schedule ●' : 'Cable Run Schedule'
      )
    );

    this.schedulesContainer.appendChild(
      this.buildStandardScheduleCard(
        'Cable Schedule',
        settings.cableScheduleMode === 'pull'
          ? 'Warehouse prep counts grouped by Signal Type and length.'
          : 'Point-to-point Cable ID, Signal Type, length, and source/destination Ports.',
        activeCableKind,
        isCableActive,
        cableModeChips,
        buildActionRow(activeCableKind, cableScheduleLabel)
      )
    );

    // 5. DMX Patch Schedule (with DMX Address vs Fixture ID sort toggle)
    const dmxSortChips = h(
      'div',
      { className: 'av-row-wrap', role: 'group', aria: { label: 'DMX Patch Sort Order' } },
      h('span', { className: 'av-field-hint' }, 'Sort by:'),
      h(
        'button',
        {
          className: settings.dmxScheduleSort === 'address' ? 'av-chip is-active' : 'av-chip',
          aria: { pressed: settings.dmxScheduleSort === 'address' },
          onClick: () => this.setDmxSort('address')
        },
        'DMX Address'
      ),
      h(
        'button',
        {
          className: settings.dmxScheduleSort === 'fixtureId' ? 'av-chip is-active' : 'av-chip',
          aria: { pressed: settings.dmxScheduleSort === 'fixtureId' },
          onClick: () => this.setDmxSort('fixtureId')
        },
        'Fixture ID'
      )
    );

    this.schedulesContainer.appendChild(
      this.buildStandardScheduleCard(
        'DMX Patch Schedule',
        'Universe/Address patch, Fixture ID, Make/Model, DMX Mode, and Footprint.',
        'dmx-patch',
        activeKinds.has('dmx-patch'),
        dmxSortChips,
        buildActionRow('dmx-patch', 'DMX Patch Schedule')
      )
    );
  }

  private setCableMode(mode: CableScheduleMode): void {
    this.ctx.engine.updateSettings({ cableScheduleMode: mode });
    this.refresh({ preserveFocus: true });
  }

  private setDmxSort(sort: DmxScheduleSort): void {
    this.ctx.engine.updateSettings({ dmxScheduleSort: sort });
    this.refresh({ preserveFocus: true });
  }

  private buildStandardScheduleCard(
    title: string,
    description: string,
    _kind: ScheduleKind,
    isActiveOnCanvas: boolean,
    extraControls: HTMLElement | null,
    actionsRow: HTMLElement
  ): HTMLElement {
    return h(
      'div',
      { className: 'av-card av-stack-sm' },
      h(
        'div',
        { className: 'av-row-between' },
        h('h4', { className: 'av-card-title' }, title),
        isActiveOnCanvas
          ? h('span', { className: 'av-badge av-badge-success' }, 'Active on Canvas')
          : null
      ),
      h('p', { className: 'av-card-subtitle', style: { marginBottom: '2px' } }, description),
      extraControls,
      actionsRow
    );
  }

  private renderFullAudit(): void {
    clearChildren(this.auditContainer);
    const findings: AuditFinding[] = this.ctx.engine.runAudit();

    if (findings.length === 0) {
      this.auditSummaryBadge.textContent = '0 Issues';
      this.auditSummaryBadge.className = 'av-badge av-badge-success';
      this.auditContainer.appendChild(
        h(
          'div',
          { className: 'av-banner av-banner-success' },
          '✓ Zero conflicts or missing parameters across Equipment, Cables, and Lighting.'
        )
      );
      return;
    }

    const errors = findings.filter((f) => f.severity === 'error').length;
    const warnings = findings.length - errors;

    this.auditSummaryBadge.textContent =
      errors > 0 ? `${errors} Err · ${warnings} Warn` : `${warnings} Warning${warnings === 1 ? '' : 's'}`;
    this.auditSummaryBadge.className =
      errors > 0 ? 'av-badge av-badge-error' : 'av-badge av-badge-warning';

    for (const finding of findings) {
      const meta = formatAuditDomain(finding.category);
      this.auditContainer.appendChild(
        h(
          'button',
          {
            className: `av-audit-item ${finding.severity === 'error' ? 'is-error' : 'is-warning'}`,
            title: 'Click to select and highlight affected items on canvas',
            onClick: () => {
              this.ctx.engine.selectAndHighlightCells(finding.cellIds);
              this.ctx.showToast(
                `Highlighted ${finding.cellIds.length} affected item${finding.cellIds.length === 1 ? '' : 's'} on canvas.`,
                finding.severity === 'error' ? 'error' : 'warning'
              );
            }
          },
          h(
            'div',
            { className: 'av-row-between', style: { width: '100%' } },
            h(
              'div',
              { className: 'av-row' },
              h(
                'span',
                {
                  className:
                    finding.severity === 'error'
                      ? 'av-badge av-badge-error'
                      : 'av-badge av-badge-warning'
                },
                meta.title
              ),
              h('span', { className: 'av-badge' }, meta.domain)
            ),
            h('span', { className: 'av-field-hint' }, `${finding.cellIds.length} cell(s)`)
          ),
          h('span', { className: 'av-audit-msg' }, finding.message)
        )
      );
    }
  }
}
