import type { AuditCategory, AuditFinding, DmxSortMode } from '../../domain/types';
import {
  bindKeyboardFormActions,
  clearChildren,
  createCheckboxField,
  createSelectField,
  createTextField,
  h,
  isInputFocusedWithin,
  normalizeHexColor
} from '../dom';
import type { AvTabContext, AvTabView } from './tab-types';

const LIGHTING_AUDIT_CATEGORIES: ReadonlySet<AuditCategory> = new Set<AuditCategory>([
  'dmx-overlap',
  'dmx-overflow',
  'duplicate-fid'
]);

function formatLightingCategory(cat: AuditCategory): string {
  switch (cat) {
    case 'dmx-overlap':
      return 'DMX Overlap';
    case 'dmx-overflow':
      return 'Universe Overflow (>512)';
    case 'duplicate-fid':
      return 'Duplicate Fixture ID';
    default:
      return cat;
  }
}

export class LightingTab implements AvTabView {
  public readonly id = 'lighting' as const;
  public readonly root: HTMLElement;
  private readonly ctx: AvTabContext;

  private sortMode: DmxSortMode = 'spatial';
  private readonly quickFixturesListEl: HTMLElement;
  private readonly selectionBadge: HTMLElement;
  private readonly auditCountBadge: HTMLElement;
  private readonly auditListEl: HTMLElement;

  constructor(ctx: AvTabContext) {
    this.ctx = ctx;

    // 1. Quick-Drop Fixtures Card
    this.quickFixturesListEl = h('div', { className: 'av-stack-sm' });
    const quickCard = h(
      'div',
      { className: 'av-card av-stack-sm' },
      h(
        'div',
        { className: 'av-card-header' },
        h('h3', { className: 'av-card-title' }, 'Quick-Drop Fixtures'),
        h(
          'button',
          {
            className: 'av-btn av-btn-ghost av-btn-sm',
            onClick: () => this.ctx.openTab('catalog')
          },
          'Manage Catalog'
        )
      ),
      this.quickFixturesListEl
    );

    // 2. Shared Sort Order Card
    this.selectionBadge = h('span', { className: 'av-badge' }, '0 Fixtures');
    const sortField = createSelectField({
      label: 'Fixture Processing Order',
      options: [
        { value: 'spatial', label: 'Left-to-Right / Top-Down' },
        { value: 'selection', label: 'Selection Order' }
      ],
      value: this.sortMode,
      onChange: (val) => {
        this.sortMode = val === 'selection' ? 'selection' : 'spatial';
      }
    });

    const sortCard = h(
      'div',
      { className: 'av-card av-stack-sm' },
      h(
        'div',
        { className: 'av-card-header' },
        h('h3', { className: 'av-card-title' }, 'Sort Order'),
        this.selectionBadge
      ),
      sortField.root
    );

    // 3. Auto-Number Fixture IDs Card
    const fidPrefixField = createTextField({
      label: 'Prefix',
      value: '',
      placeholder: 'Optional (e.g. LX-)'
    });
    const fidStartField = createTextField({
      label: 'Start #',
      type: 'number',
      min: 1,
      step: 1,
      value: '1'
    });

    const handleAutoId = (): void => {
      fidStartField.clearError();
      const startNum = Number(fidStartField.input.value);
      if (!Number.isInteger(startNum) || startNum < 1) {
        fidStartField.setError('Start # must be an integer >= 1.');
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
        this.ctx.showToast('Select Fixtures on the plot first to assign Fixture IDs.', 'warning');
      } else {
        this.ctx.showToast(
          `Assigned Fixture IDs to ${count} Fixture${count === 1 ? '' : 's'}.`,
          'success'
        );
      }
    };

    const autoIdCard = h(
      'div',
      { className: 'av-card av-stack-sm' },
      h('h3', { className: 'av-card-title' }, 'Auto-Number Fixture IDs'),
      h('div', { className: 'av-grid-2' }, fidPrefixField.root, fidStartField.root),
      h(
        'button',
        {
          className: 'av-btn av-btn-primary av-btn-block',
          onClick: handleAutoId
        },
        'Run Auto-Number'
      )
    );
    bindKeyboardFormActions(autoIdCard, { onSubmit: handleAutoId });

    // 4. DMX Auto-Patch Card
    const startUnivField = createTextField({
      label: 'Start Universe',
      type: 'number',
      min: 1,
      step: 1,
      value: '1'
    });
    const startChanField = createTextField({
      label: 'Start Channel',
      type: 'number',
      min: 1,
      max: 512,
      step: 1,
      unitHint: '1–512',
      value: '1'
    });
    const gapField = createTextField({
      label: 'Channel Gap',
      type: 'number',
      min: 0,
      max: 511,
      step: 1,
      value: '0'
    });
    const newUniverseCheck = createCheckboxField({
      label: 'Start New Universe per Location',
      checked: false
    });

    const handleAutoPatch = (): void => {
      startUnivField.clearError();
      startChanField.clearError();
      gapField.clearError();

      const startUniverse = Number(startUnivField.input.value);
      const startChannel = Number(startChanField.input.value);
      const channelGap = Number(gapField.input.value || '0');
      let hasError = false;

      if (!Number.isInteger(startUniverse) || startUniverse < 1) {
        startUnivField.setError('Universe must be >= 1.');
        hasError = true;
      }
      if (!Number.isInteger(startChannel) || startChannel < 1 || startChannel > 512) {
        startChanField.setError('Channel must be 1–512.');
        hasError = true;
      }
      if (!Number.isInteger(channelGap) || channelGap < 0 || channelGap > 511) {
        gapField.setError('Gap must be 0–511.');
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
        this.ctx.showToast('Select Fixtures on the plot first to execute DMX Auto-Patch.', 'warning');
      } else {
        this.ctx.showToast(
          `Auto-patched ${patchedCount} Fixture${patchedCount === 1 ? '' : 's'}.`,
          'success'
        );
      }
    };

    const autoPatchCard = h(
      'div',
      { className: 'av-card av-stack-sm' },
      h('h3', { className: 'av-card-title' }, 'DMX Auto-Patch'),
      h('div', { className: 'av-grid-3' }, startUnivField.root, startChanField.root, gapField.root),
      newUniverseCheck.root,
      h(
        'button',
        {
          className: 'av-btn av-btn-primary av-btn-block',
          onClick: handleAutoPatch
        },
        'Execute DMX Auto-Patch'
      )
    );
    bindKeyboardFormActions(autoPatchCard, { onSubmit: handleAutoPatch });

    // 5. Live Lighting & DMX Conflict Audit
    this.auditCountBadge = h('span', { className: 'av-badge av-badge-success' }, 'Clean');
    this.auditListEl = h('div', { className: 'av-stack-sm' });

    const auditCard = h(
      'div',
      { className: 'av-card av-stack-sm' },
      h(
        'div',
        { className: 'av-card-header' },
        h('h3', { className: 'av-card-title' }, 'Lighting & DMX Conflict Audit'),
        this.auditCountBadge
      ),
      this.auditListEl
    );

    this.root = h(
      'div',
      { className: 'av-stack' },
      quickCard,
      sortCard,
      autoIdCard,
      autoPatchCard,
      auditCard
    );

    this.refresh();
  }

  public refresh(options?: { preserveFocus?: boolean }): void {
    const inspector = this.ctx.engine.getSelectionInspectorState();
    const allFixtures = this.ctx.engine.getFixtures();

    if (inspector.mode === 'fixture') {
      this.selectionBadge.textContent = `${inspector.selectedCount} Selected`;
      this.selectionBadge.className = 'av-badge av-badge-info';
    } else {
      this.selectionBadge.textContent = `${allFixtures.length} on Plot`;
      this.selectionBadge.className = 'av-badge';
    }

    if (!(options?.preserveFocus && isInputFocusedWithin(this.quickFixturesListEl))) {
      this.renderQuickFixtures();
    }
    this.renderLightingAudit(allFixtures.length);
  }

  private renderQuickFixtures(): void {
    clearChildren(this.quickFixturesListEl);
    const fixtureProfiles = this.ctx.engine
      .getCatalog()
      .filter((p) => p.kind === 'fixture');

    if (fixtureProfiles.length === 0) {
      this.quickFixturesListEl.appendChild(
        h(
          'div',
          { className: 'av-empty-state' },
          h('p', { className: 'av-empty-title' }, 'No Fixture Profiles in Catalog'),
          h(
            'p',
            { className: 'av-empty-desc' },
            'Create a Fixture profile in the Device Catalog to quick-drop symbols onto your plot.'
          ),
          h(
            'button',
            {
              className: 'av-btn av-btn-primary av-btn-sm',
              onClick: () => this.ctx.openTab('catalog')
            },
            'Open Catalog'
          )
        )
      );
      return;
    }

    for (const profile of fixtureProfiles) {
      const modes = profile.dmxModes ?? [];
      const defaultMode =
        modes.find((m) => m.name === profile.defaultDmxMode) ?? modes[0];

      let modeSelect: HTMLSelectElement | null = null;
      if (modes.length > 1) {
        modeSelect = h(
          'select',
          {
            className: 'av-select',
            style: { width: 'auto', maxWidth: '108px', padding: '3px 5px', fontSize: '11px' },
            aria: { label: `DMX Mode for ${profile.model}` }
          },
          modes.map((m) =>
            h(
              'option',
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
          'div',
          { className: 'av-row-between' },
          h(
            'div',
            { className: 'av-row av-truncate' },
            h('span', {
              className: 'av-swatch',
              style: { backgroundColor: normalizeHexColor(profile.color, '#94a3b8') }
            }),
            h(
              'span',
              {
                className: 'av-truncate',
                title: `${profile.make} ${profile.model} (${profile.wattage}W)`
              },
              `${profile.model}${modes.length <= 1 && defaultMode ? ` (${defaultMode.footprint}ch)` : ''}`
            )
          ),
          h(
            'div',
            { className: 'av-row' },
            modeSelect,
            h(
              'button',
              {
                className: 'av-btn av-btn-sm',
                onClick: () => {
                  const chosenMode = modeSelect?.value ?? defaultMode?.name;
                  const cellId = this.ctx.engine.placeFromProfile(
                    profile.id,
                    chosenMode ? { dmxMode: chosenMode } : undefined
                  );
                  if (cellId) {
                    this.ctx.refreshHeaderAudit();
                    this.refresh({ preserveFocus: true });
                    this.ctx.showToast(`Placed Fixture ${profile.model}.`, 'success');
                  }
                }
              },
              '+ Drop'
            )
          )
        )
      );
    }
  }

  private renderLightingAudit(totalFixtures: number): void {
    clearChildren(this.auditListEl);
    const findings: AuditFinding[] = this.ctx.engine
      .runAudit()
      .filter((f) => LIGHTING_AUDIT_CATEGORIES.has(f.category));

    if (findings.length === 0) {
      this.auditCountBadge.textContent = '0 Conflicts';
      this.auditCountBadge.className = 'av-badge av-badge-success';
      this.auditListEl.appendChild(
        h(
          'div',
          { className: 'av-banner av-banner-success' },
          `✓ Zero DMX/FID conflicts${totalFixtures > 0 ? ` across ${totalFixtures} Fixture${totalFixtures === 1 ? '' : 's'}` : ''}.`
        )
      );
      return;
    }

    const hasError = findings.some((f) => f.severity === 'error');
    this.auditCountBadge.textContent = `${findings.length} Conflict${findings.length === 1 ? '' : 's'}`;
    this.auditCountBadge.className = hasError
      ? 'av-badge av-badge-error'
      : 'av-badge av-badge-warning';

    for (const finding of findings) {
      this.auditListEl.appendChild(
        h(
          'button',
          {
            className: `av-audit-item ${finding.severity === 'error' ? 'is-error' : 'is-warning'}`,
            title: 'Click to select and highlight offending Fixtures on canvas',
            onClick: () => {
              this.ctx.engine.selectAndHighlightCells(finding.cellIds);
              this.ctx.showToast(
                `Highlighted ${finding.cellIds.length} Fixture${finding.cellIds.length === 1 ? '' : 's'} on canvas.`,
                finding.severity === 'error' ? 'error' : 'warning'
              );
            }
          },
          h(
            'div',
            { className: 'av-row-between', style: { width: '100%' } },
            h(
              'span',
              {
                className:
                  finding.severity === 'error'
                    ? 'av-badge av-badge-error'
                    : 'av-badge av-badge-warning'
              },
              formatLightingCategory(finding.category)
            ),
            h('span', { className: 'av-field-hint' }, `${finding.cellIds.length} Fixture(s)`)
          ),
          h('span', { className: 'av-audit-msg' }, finding.message)
        )
      );
    }
  }
}
