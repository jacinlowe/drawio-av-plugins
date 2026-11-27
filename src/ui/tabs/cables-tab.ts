import type { ArrowKind, SignalTypeStyle } from '../../domain/types';
import { parseLengthInput } from '../../domain/utils';
import {
  clearChildren,
  createCheckboxField,
  createSelectField,
  createTextField,
  h,
  isInputFocusedWithin,
  normalizeHexColor,
  uid
} from '../dom';
import type { AvTabContext, AvTabView } from './tab-types';

export interface ActiveCableModeState {
  enabled: boolean;
  signalType: string;
  defaultLength: string;
}

const ARROW_OPTIONS: ReadonlyArray<{ value: ArrowKind; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'classic', label: 'Classic Arrow' },
  { value: 'block', label: 'Block Arrow' },
  { value: 'oval', label: 'Oval / Dot' },
  { value: 'diamond', label: 'Diamond' }
];

export class CablesTab implements AvTabView {
  public readonly id = 'cables' as const;
  public readonly root: HTMLElement;
  private readonly ctx: AvTabContext;

  private activeMode: ActiveCableModeState = {
    enabled: false,
    signalType: 'SDI',
    defaultLength: ''
  };

  private readonly activeCard: HTMLElement;
  private readonly activeSelect: HTMLSelectElement;
  private readonly activeSwatch: HTMLElement;
  private readonly defaultLenUnitSpan: HTMLElement;

  private readonly selectionBadge: HTMLElement;
  private readonly batchSignalSelect: HTMLSelectElement;
  private readonly batchSignalSwatch: HTMLElement;
  private readonly presetsWrap: HTMLElement;
  private readonly customLenUnitSpan: HTMLElement;

  private readonly customSignalsListEl: HTMLElement;
  private readonly customSignalDetails: HTMLDetailsElement;
  private readonly summaryListEl: HTMLElement;

  private sigKeyInput!: HTMLInputElement;
  private sigLabelInput!: HTMLInputElement;
  private sigColorInput!: HTMLInputElement;
  private sigStartArrowSelect!: HTMLSelectElement;
  private sigEndArrowSelect!: HTMLSelectElement;
  private sigStartFillCheck!: HTMLInputElement;
  private sigEndFillCheck!: HTMLInputElement;
  private sigDashedCheck!: HTMLInputElement;

  constructor(ctx: AvTabContext) {
    this.ctx = ctx;

    const initialSignals = this.ctx.engine.getSignalTypes();
    if (initialSignals[0]) {
      this.activeMode.signalType = initialSignals[0].key;
    }

    // 1. Active Cable Mode Card
    const activeSwitchId = uid('av-cable-mode-toggle');
    const activeToggleInput = h('input', {
      id: activeSwitchId,
      type: 'checkbox',
      checked: this.activeMode.enabled,
      onChange: () => {
        this.activeMode.enabled = activeToggleInput.checked;
        this.activeCard.classList.toggle('is-highlighted', this.activeMode.enabled);
        modeStatusBadge.textContent = this.activeMode.enabled ? 'ON' : 'OFF';
        modeStatusBadge.className = this.activeMode.enabled
          ? 'av-badge av-badge-success'
          : 'av-badge';
      }
    });

    const modeStatusBadge = h('span', { className: 'av-badge' }, 'OFF');

    const activeSelectId = uid('av-active-sig');
    this.activeSwatch = h('span', { className: 'av-swatch' });
    this.activeSelect = h('select', {
      id: activeSelectId,
      className: 'av-select',
      onChange: () => {
        this.activeMode.signalType = this.activeSelect.value;
        this.syncSwatchColor(this.activeSwatch, this.activeMode.signalType);
      }
    });

    const defLenId = uid('av-active-def-len');
    this.defaultLenUnitSpan = h('span', { className: 'av-field-hint' }, 'ft');
    const defLenInput = h('input', {
      id: defLenId,
      type: 'text',
      className: 'av-input',
      placeholder: 'Optional (e.g. 25)',
      onInput: () => {
        this.activeMode.defaultLength = defLenInput.value.trim();
      }
    });

    this.activeCard = h(
      'div',
      { className: 'av-card av-stack-sm' },
      h(
        'div',
        { className: 'av-card-header' },
        h(
          'label',
          { htmlFor: activeSwitchId, className: 'av-checkbox-row', style: { fontWeight: '700' } },
          activeToggleInput,
          h('span', null, 'Active Cable Mode')
        ),
        modeStatusBadge
      ),
      h(
        'p',
        { className: 'av-card-subtitle' },
        'When enabled, newly drawn connections are automatically styled and tagged with the active Signal Type.'
      ),
      h(
        'div',
        { className: 'av-field' },
        h('label', { htmlFor: activeSelectId, className: 'av-label' }, 'Active Signal Type'),
        h(
          'div',
          { className: 'av-row' },
          this.activeSwatch,
          this.activeSelect
        )
      ),
      h(
        'div',
        { className: 'av-field' },
        h(
          'label',
          { htmlFor: defLenId, className: 'av-label' },
          h('span', null, 'Default Length'),
          this.defaultLenUnitSpan
        ),
        defLenInput
      )
    );

    // 2. Batch Actions Card for Selected Cables
    this.selectionBadge = h('span', { className: 'av-badge' }, '0 Selected');
    const batchSigId = uid('av-batch-sig');
    this.batchSignalSwatch = h('span', { className: 'av-swatch' });
    this.batchSignalSelect = h('select', {
      id: batchSigId,
      className: 'av-select',
      onChange: () => {
        this.syncSwatchColor(this.batchSignalSwatch, this.batchSignalSelect.value);
      }
    });

    this.presetsWrap = h('div', { className: 'av-row-wrap' });

    const customLenId = uid('av-batch-custom-len');
    this.customLenUnitSpan = h('span', { className: 'av-field-hint' }, 'ft');
    const customLenInput = h('input', {
      id: customLenId,
      type: 'text',
      className: 'av-input',
      placeholder: 'Custom length (Enter to apply)',
      onKeyDown: (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          applyCustomLength();
        }
      }
    });

    const getSelectedCableIds = (): string[] => {
      const state = this.ctx.engine.getSelectionInspectorState();
      if (state.cellIds.length === 0) return [];
      const cableIdSet = new Set(this.ctx.engine.getCables().map((c) => c.cellId));
      return state.cellIds.filter((id) => cableIdSet.has(id));
    };

    const applyCustomLength = (): void => {
      const targetCableIds = getSelectedCableIds();
      if (targetCableIds.length === 0) {
        this.ctx.showToast('Select one or more Cables on the diagram first.', 'warning');
        return;
      }
      const raw = customLenInput.value.trim();
      const currentUnit = this.ctx.engine.getSettings().unit;
      if (raw !== '' && parseLengthInput(raw, currentUnit) === null) {
        this.ctx.showToast(
          `Enter a valid positive length (e.g. 25, 25${currentUnit}, or 10m).`,
          'error'
        );
        return;
      }
      this.ctx.engine.applyCablePatch(targetCableIds, { lengthInput: raw });
      this.ctx.refreshHeaderAudit();
      this.refresh({ preserveFocus: true });
      this.ctx.showToast(
        raw
          ? `Applied length "${raw}" to ${targetCableIds.length} Cable${targetCableIds.length === 1 ? '' : 's'}.`
          : 'Cleared length on selected Cables.',
        'success'
      );
    };

    const prefixField = createTextField({
      label: 'ID Prefix',
      value: 'C-',
      placeholder: 'e.g. SDI-'
    });
    const startNumField = createTextField({
      label: 'Start #',
      type: 'number',
      min: 1,
      step: 1,
      value: '1'
    });

    const handleAutoNumber = (): void => {
      const prefix = prefixField.input.value.trim();
      const startNum = Math.max(1, Math.floor(Number(startNumField.input.value) || 1));
      const count = this.ctx.engine.autoNumberSelectedCables(prefix, startNum);
      if (count === 0) {
        this.ctx.showToast('Select Cables on the diagram to auto-number.', 'warning');
        return;
      }
      this.ctx.showToast(`Auto-numbered ${count} Cable${count === 1 ? '' : 's'}.`, 'success');
      this.refresh({ preserveFocus: true });
    };

    prefixField.input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        handleAutoNumber();
      }
    });
    startNumField.input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        handleAutoNumber();
      }
    });

    const batchCard = h(
      'div',
      { className: 'av-card av-stack-sm' },
      h(
        'div',
        { className: 'av-card-header' },
        h('h3', { className: 'av-card-title' }, 'Selected Cable Actions'),
        this.selectionBadge
      ),
      h(
        'div',
        { className: 'av-field' },
        h('label', { htmlFor: batchSigId, className: 'av-label' }, 'Signal Type'),
        h(
          'div',
          { className: 'av-row' },
          this.batchSignalSwatch,
          this.batchSignalSelect,
          h(
            'button',
            {
              className: 'av-btn av-btn-sm',
              onClick: () => {
                const targetCableIds = getSelectedCableIds();
                if (targetCableIds.length === 0) {
                  this.ctx.showToast('Select one or more Cables on the diagram first.', 'warning');
                  return;
                }
                const sig = this.batchSignalSelect.value;
                this.ctx.engine.applyCablePatch(targetCableIds, { signalType: sig });
                this.ctx.refreshHeaderAudit();
                this.refresh({ preserveFocus: true });
                this.ctx.showToast(
                  `Applied ${sig} to ${targetCableIds.length} Cable${targetCableIds.length === 1 ? '' : 's'}.`,
                  'success'
                );
              }
            },
            'Apply'
          )
        )
      ),
      h(
        'div',
        { className: 'av-field' },
        h('span', { className: 'av-label' }, 'Stock Length Presets'),
        this.presetsWrap
      ),
      h(
        'div',
        { className: 'av-field' },
        h(
          'label',
          { htmlFor: customLenId, className: 'av-label' },
          h('span', null, 'Custom Length'),
          this.customLenUnitSpan
        ),
        h(
          'div',
          { className: 'av-row' },
          customLenInput,
          h(
            'button',
            {
              className: 'av-btn av-btn-sm',
              onClick: applyCustomLength
            },
            'Apply'
          )
        )
      ),
      h('hr', { className: 'av-divider' }),
      h('div', { className: 'av-label' }, 'Auto-Number Cable IDs'),
      h('div', { className: 'av-grid-2' }, prefixField.root, startNumField.root),
      h(
        'button',
        {
          className: 'av-btn av-btn-block',
          onClick: handleAutoNumber
        },
        'Auto-Number Selected Cables'
      ),
      h(
        'button',
        {
          className: 'av-btn av-btn-block',
          onClick: () => this.handleSelectUnassignedCables()
        },
        'Select Unassigned Cables'
      )
    );

    // 3. Collapsible Custom Signal Type Creator / Manager
    this.customSignalsListEl = h('div', { className: 'av-stack-sm' });
    this.customSignalDetails = this.buildCustomSignalDisclosure();

    // 4. Live Project Cable Summary
    this.summaryListEl = h('div', { className: 'av-stack-sm' });
    const summaryCard = h(
      'div',
      { className: 'av-card av-stack-sm' },
      h(
        'div',
        { className: 'av-card-header' },
        h('h3', { className: 'av-card-title' }, 'Project Cable Summary'),
        h('span', { className: 'av-field-hint' }, 'Click row to highlight')
      ),
      this.summaryListEl
    );

    this.root = h(
      'div',
      { className: 'av-stack' },
      this.activeCard,
      batchCard,
      this.customSignalDetails,
      summaryCard
    );

    this.refresh();
  }

  public getActiveCableMode(): ActiveCableModeState {
    return { ...this.activeMode };
  }

  public refresh(options?: { preserveFocus?: boolean }): void {
    const settings = this.ctx.engine.getSettings();
    const signalTypes = this.ctx.engine.getSignalTypes();
    const inspector = this.ctx.engine.getSelectionInspectorState();

    this.defaultLenUnitSpan.textContent = `Unit: ${settings.unit}`;
    this.customLenUnitSpan.textContent = `Unit: ${settings.unit}`;

    if (inspector.mode === 'cable') {
      this.selectionBadge.textContent = `${inspector.selectedCount} Cable${inspector.selectedCount === 1 ? '' : 's'}`;
      this.selectionBadge.className = 'av-badge av-badge-info';
    } else if (inspector.selectedCount > 0) {
      this.selectionBadge.textContent = `${inspector.selectedCount} Selected`;
      this.selectionBadge.className = 'av-badge';
    } else {
      this.selectionBadge.textContent = 'None Selected';
      this.selectionBadge.className = 'av-badge';
    }

    if (!signalTypes.some((s) => s.key === this.activeMode.signalType) && signalTypes[0]) {
      this.activeMode.signalType = signalTypes[0].key;
    }

    if (!(options?.preserveFocus && document.activeElement === this.activeSelect)) {
      this.populateSignalDropdown(this.activeSelect, signalTypes, this.activeMode.signalType);
    }
    this.syncSwatchColor(this.activeSwatch, this.activeMode.signalType, signalTypes);

    const prevBatchVal = this.batchSignalSelect.value || this.activeMode.signalType;
    const nextBatchVal = signalTypes.some((s) => s.key === prevBatchVal)
      ? prevBatchVal
      : (signalTypes[0]?.key ?? '');
    if (!(options?.preserveFocus && document.activeElement === this.batchSignalSelect)) {
      this.populateSignalDropdown(this.batchSignalSelect, signalTypes, nextBatchVal);
    }
    this.syncSwatchColor(this.batchSignalSwatch, nextBatchVal, signalTypes);

    this.renderStockPresets(settings.unit);
    this.renderCustomSignalsList(signalTypes);
    this.renderCableSummary(settings.unit);
  }

  private populateSignalDropdown(
    selectEl: HTMLSelectElement,
    signals: readonly SignalTypeStyle[],
    selectedKey: string
  ): void {
    clearChildren(selectEl);
    for (const sig of signals) {
      selectEl.appendChild(
        h(
          'option',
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

  private syncSwatchColor(
    swatch: HTMLElement,
    sigKey: string,
    signals?: readonly SignalTypeStyle[]
  ): void {
    const list = signals ?? this.ctx.engine.getSignalTypes();
    const match = list.find((s) => s.key === sigKey);
    swatch.style.backgroundColor = match
      ? normalizeHexColor(match.color, '#64748b')
      : '#94a3b8';
  }

  private renderStockPresets(unit: string): void {
    clearChildren(this.presetsWrap);
    const presets = this.ctx.engine.getStockLengthPresets();
    for (const len of presets) {
      this.presetsWrap.appendChild(
        h(
          'button',
          {
            className: 'av-chip',
            title: `Apply ${len}${unit} to selected Cables`,
            onClick: () => {
              const count = this.ctx.engine.applyStockLengthToSelection(len);
              if (count === 0) {
                this.ctx.showToast('Select one or more Cables on the diagram first.', 'warning');
                return;
              }
              this.ctx.refreshHeaderAudit();
              this.refresh({ preserveFocus: true });
              this.ctx.showToast(
                `Applied ${len}${unit} to ${count} Cable${count === 1 ? '' : 's'}.`,
                'success'
              );
            }
          },
          `${len}${unit}`
        )
      );
    }
  }

  private handleSelectUnassignedCables(): void {
    const unassignedSet = new Set<string>();
    for (const cable of this.ctx.engine.getCables()) {
      if (cable.lengthValue === null || !cable.formattedLength.trim() || !cable.signalType.trim()) {
        unassignedSet.add(cable.cellId);
      }
    }
    for (const finding of this.ctx.engine.runAudit()) {
      if (finding.category === 'missing-cable-length') {
        for (const id of finding.cellIds) {
          unassignedSet.add(id);
        }
      }
    }

    const ids = Array.from(unassignedSet);
    if (ids.length === 0) {
      this.ctx.showToast('All Cables have an assigned Signal Type and length.', 'success');
      return;
    }

    this.ctx.engine.selectAndHighlightCells(ids);
    this.ctx.showToast(
      `Selected ${ids.length} unassigned Cable${ids.length === 1 ? '' : 's'}.`,
      'warning'
    );
  }

  private buildCustomSignalDisclosure(): HTMLDetailsElement {
    const keyField = createTextField({
      label: 'Key *',
      placeholder: 'e.g. DANTE, TRUE1'
    });
    const labelField = createTextField({
      label: 'Display Label',
      placeholder: 'e.g. Dante Primary'
    });
    this.sigKeyInput = keyField.input;
    this.sigLabelInput = labelField.input;

    const colorId = uid('av-custom-sig-color');
    this.sigColorInput = h('input', {
      id: colorId,
      type: 'color',
      className: 'av-color-picker',
      value: '#0ea5e9'
    });

    const startArrow = createSelectField({
      label: 'Start Arrow',
      options: ARROW_OPTIONS.map((a) => ({ value: a.value, label: a.label })),
      value: 'none'
    });
    const endArrow = createSelectField({
      label: 'End Arrow',
      options: ARROW_OPTIONS.map((a) => ({ value: a.value, label: a.label })),
      value: 'classic'
    });
    this.sigStartArrowSelect = startArrow.select;
    this.sigEndArrowSelect = endArrow.select;

    const startFill = createCheckboxField({ label: 'Fill Start', checked: false });
    const endFill = createCheckboxField({ label: 'Fill End', checked: true });
    const dashed = createCheckboxField({ label: 'Dashed Line', checked: false });
    this.sigStartFillCheck = startFill.input;
    this.sigEndFillCheck = endFill.input;
    this.sigDashedCheck = dashed.input;

    const handleSaveSignal = (): void => {
      keyField.clearError();
      const normalizedKey = keyField.input.value
        .trim()
        .toUpperCase()
        .replace(/\s+/g, '_');

      if (!normalizedKey) {
        keyField.setError('Signal Type key is required.');
        return;
      }

      const style: SignalTypeStyle = {
        key: normalizedKey,
        label: labelField.input.value.trim() || normalizedKey,
        color: this.sigColorInput.value.toUpperCase(),
        startArrow: startArrow.select.value as ArrowKind,
        endArrow: endArrow.select.value as ArrowKind,
        startFill: startFill.input.checked ? 1 : 0,
        endFill: endFill.input.checked ? 1 : 0,
        dashed: dashed.input.checked,
        builtIn: false
      };

      this.ctx.engine.saveCustomSignalType(style);
      this.activeMode.signalType = style.key;
      keyField.input.value = '';
      labelField.input.value = '';
      this.refresh();
      this.ctx.showToast(`Saved custom Signal Type "${style.key}".`, 'success');
    };

    return h(
      'details',
      { className: 'av-disclosure' },
      h('summary', null, 'Custom Signal Types'),
      h(
        'div',
        { className: 'av-disclosure-body av-stack-sm' },
        this.customSignalsListEl,
        h('hr', { className: 'av-divider' }),
        h('div', { className: 'av-grid-2' }, keyField.root, labelField.root),
        h(
          'div',
          { className: 'av-row', style: { alignItems: 'flex-end' } },
          h(
            'div',
            { className: 'av-field' },
            h('label', { htmlFor: colorId, className: 'av-label' }, 'Color'),
            this.sigColorInput
          ),
          h('div', { style: { flex: '1 1 auto' } }, dashed.root)
        ),
        h('div', { className: 'av-grid-2' }, startArrow.root, endArrow.root),
        h('div', { className: 'av-grid-2' }, startFill.root, endFill.root),
        h(
          'button',
          {
            className: 'av-btn av-btn-primary av-btn-block',
            onClick: handleSaveSignal
          },
          'Save Custom Signal Type'
        )
      )
    );
  }

  private renderCustomSignalsList(signals: readonly SignalTypeStyle[]): void {
    if (isInputFocusedWithin(this.customSignalsListEl)) {
      return;
    }
    clearChildren(this.customSignalsListEl);
    const overriddenKeys = new Set(Object.keys(this.ctx.engine.getSettings().customSignalTypes));
    const customList = signals.filter((s) => !s.builtIn || overriddenKeys.has(s.key));

    if (customList.length === 0) {
      this.customSignalsListEl.appendChild(
        h('div', { className: 'av-field-hint' }, 'No custom Signal Types defined on this diagram.')
      );
      return;
    }

    for (const sig of customList) {
      this.customSignalsListEl.appendChild(
        h(
          'div',
          { className: 'av-row-between' },
          h(
            'div',
            { className: 'av-row av-truncate' },
            h('span', {
              className: 'av-swatch',
              style: { backgroundColor: normalizeHexColor(sig.color, '#64748b') }
            }),
            h(
              'span',
              { className: 'av-truncate', title: `${sig.label} (${sig.key})` },
              `${sig.label} (${sig.key})${sig.dashed ? ' · dashed' : ''}`
            )
          ),
          h(
            'div',
            { className: 'av-row' },
            h(
              'button',
              {
                className: 'av-btn av-btn-sm',
                onClick: () => {
                  this.sigKeyInput.value = sig.key;
                  this.sigLabelInput.value = sig.label;
                  this.sigColorInput.value = normalizeHexColor(sig.color, '#0ea5e9');
                  this.sigStartArrowSelect.value = sig.startArrow;
                  this.sigEndArrowSelect.value = sig.endArrow;
                  this.sigStartFillCheck.checked = sig.startFill === 1;
                  this.sigEndFillCheck.checked = sig.endFill === 1;
                  this.sigDashedCheck.checked = Boolean(sig.dashed);
                  this.sigKeyInput.focus();
                }
              },
              'Edit'
            ),
            h(
              'button',
              {
                className: 'av-btn av-btn-danger av-btn-sm',
                onClick: () => {
                  this.ctx.engine.deleteCustomSignalType(sig.key);
                  this.refresh();
                  this.ctx.showToast(
                    sig.builtIn
                      ? `Reset Signal Type "${sig.key}" to default.`
                      : `Deleted Signal Type "${sig.key}".`,
                    'success'
                  );
                }
              },
              sig.builtIn ? 'Reset' : 'Delete'
            )
          )
        )
      );
    }
  }

  private renderCableSummary(unit: string): void {
    clearChildren(this.summaryListEl);
    const buckets = this.ctx.engine.getCablePullBuckets();

    if (buckets.length === 0) {
      this.summaryListEl.appendChild(
        h(
          'div',
          { className: 'av-empty-state' },
          h('p', { className: 'av-empty-title' }, 'No Cables on Diagram'),
          h(
            'p',
            { className: 'av-empty-desc', style: { marginBottom: '0' } },
            'Enable Active Cable Mode or assign Signal Types and lengths to connections.'
          )
        )
      );
      return;
    }

    for (const bucket of buckets) {
      const groupEl = h('div', { className: 'av-summary-group' });

      const headerBtn = h(
        'button',
        {
          className: 'av-summary-header',
          title: `Select all ${bucket.signalType} Cables on canvas`,
          onClick: () => {
            const count = this.ctx.engine.selectAndHighlightCables(bucket.signalType);
            this.ctx.showToast(
              `Highlighted ${count} ${bucket.signalType} Cable${count === 1 ? '' : 's'}.`,
              'success'
            );
          }
        },
        h(
          'span',
          { className: 'av-row av-truncate' },
          h('span', {
            className: 'av-swatch',
            style: { backgroundColor: normalizeHexColor(bucket.color, '#64748b') }
          }),
          h('span', { className: 'av-truncate' }, bucket.signalType)
        ),
        h(
          'span',
          { className: 'av-badge' },
          `${bucket.totalCount}× · ${bucket.totalLength}${unit}`
        )
      );
      groupEl.appendChild(headerBtn);

      for (const item of bucket.byLength) {
        const lenRowBtn = h(
          'button',
          {
            className: 'av-summary-row',
            title: `Select ${bucket.signalType} (${item.formattedLength}) Cables`,
            onClick: () => {
              const count = this.ctx.engine.selectAndHighlightCables(
                bucket.signalType,
                item.formattedLength
              );
              this.ctx.showToast(
                `Highlighted ${count}× ${bucket.signalType} (${item.formattedLength}).`,
                'success'
              );
            }
          },
          h('span', null, `↳ ${item.count}× ${item.formattedLength}`),
          h('span', null, `${item.subtotalLength}${unit}`)
        );
        groupEl.appendChild(lenRowBtn);
      }

      this.summaryListEl.appendChild(groupEl);
    }
  }
}
