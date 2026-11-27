import type {
  CablePatchInput,
  EquipmentPatchInput,
  PortSpec,
  SelectionInspectorState
} from '../../domain/types';
import { isValidIpv4, parseLengthInput } from '../../domain/utils';
import {
  MIXED_PLACEHOLDER,
  bindKeyboardFormActions,
  clearChildren,
  createCheckboxField,
  createSelectField,
  createTextField,
  h,
  normalizeHexColor,
  uid
} from '../dom';
import type { AvTabContext, AvTabView } from './tab-types';

function hasMixedField(mixedFields: readonly string[], ...candidates: string[]): boolean {
  for (const key of candidates) {
    if (mixedFields.includes(key)) {
      return true;
    }
  }
  return false;
}

function makeSelectionKey(state: SelectionInspectorState): string {
  return `${state.mode}|${state.cellIds.join(',')}`;
}

export class InspectorTab implements AvTabView {
  public readonly id = 'inspector' as const;
  public readonly root: HTMLElement;
  private readonly ctx: AvTabContext;
  private lastSelectionKey = '';
  private lastDataFingerprint = '';
  private hasDirtyEdits = false;

  constructor(ctx: AvTabContext) {
    this.ctx = ctx;
    this.root = h('div', { className: 'av-stack' });
    this.refresh();
  }

  public refresh(_options?: { preserveFocus?: boolean }): void {
    const state = this.ctx.engine.getSelectionInspectorState();
    const settings = this.ctx.engine.getSettings();
    const selectionKey = makeSelectionKey(state);

    const signalKeys =
      state.mode === 'cable'
        ? this.ctx.engine.getSignalTypes().map((s) => `${s.key}:${s.label}:${s.color}`)
        : null;
    const fixtureCatalogModes =
      state.mode === 'fixture' && state.equipmentValues
        ? (this.ctx.engine
            .getCatalog()
            .find(
              (p) =>
                p.kind === 'fixture' &&
                p.model.toLowerCase() === state.equipmentValues!.model.trim().toLowerCase()
            )?.dmxModes ?? null)
        : null;

    const dataFingerprint = JSON.stringify({
      state,
      unit: settings.unit,
      signalKeys,
      fixtureCatalogModes
    });

    if (
      this.root.childElementCount > 0 &&
      selectionKey === this.lastSelectionKey &&
      dataFingerprint === this.lastDataFingerprint
    ) {
      return;
    }

    this.lastSelectionKey = selectionKey;
    this.lastDataFingerprint = dataFingerprint;
    this.hasDirtyEdits = false;
    clearChildren(this.root);

    switch (state.mode) {
      case 'empty':
        this.renderEmptyState();
        break;
      case 'unprovisioned':
        this.renderUnprovisionedState(state);
        break;
      case 'heterogeneous':
        this.renderHeterogeneousState(state);
        break;
      case 'equipment':
      case 'fixture':
        this.renderEquipmentOrFixtureForm(state);
        break;
      case 'cable':
        this.renderCableForm(state);
        break;
    }
  }

  private renderEmptyState(): void {
    const empty = h(
      'div',
      { className: 'av-empty-state' },
      h('p', { className: 'av-empty-title' }, 'No Selection on Diagram'),
      h(
        'p',
        { className: 'av-empty-desc' },
        'Select Equipment, Fixtures, Cables, or standard Draw.io shapes on the canvas to inspect, provision, or batch-edit.'
      ),
      h(
        'div',
        { className: 'av-stack-sm' },
        h(
          'button',
          {
            className: 'av-btn av-btn-primary av-btn-block',
            onClick: () => this.ctx.openTab('catalog')
          },
          'Open Device Catalog'
        ),
        h(
          'div',
          { className: 'av-grid-2' },
          h(
            'button',
            {
              className: 'av-btn av-btn-block',
              onClick: () => this.ctx.openTab('cables')
            },
            'Cable Tools'
          ),
          h(
            'button',
            {
              className: 'av-btn av-btn-block',
              onClick: () => this.ctx.openTab('schedules')
            },
            'Open Schedules'
          )
        )
      )
    );
    this.root.appendChild(empty);
  }

  private renderUnprovisionedState(state: SelectionInspectorState): void {
    const count = state.selectedCount;
    const noun = count === 1 ? 'Shape' : 'Shapes';

    const card = h(
      'div',
      { className: 'av-card av-stack-sm' },
      h(
        'div',
        { className: 'av-card-header' },
        h('h3', { className: 'av-card-title' }, 'Unprovisioned Selection'),
        h('span', { className: 'av-badge av-badge-info' }, `${count} ${noun}`)
      ),
      h(
        'p',
        { className: 'av-card-subtitle' },
        'Convert selected Draw.io shapes into tracked AV entities to appear on Schedules and Audits.'
      ),
      h(
        'button',
        {
          className: 'av-btn av-btn-primary av-btn-block',
          onClick: () => {
            const updated = this.ctx.engine.provisionSelection('equipment', false);
            this.ctx.showToast(
              `Provisioned ${updated} Equipment item${updated === 1 ? '' : 's'}.`,
              updated > 0 ? 'success' : 'warning'
            );
            this.lastDataFingerprint = '';
            this.refresh();
          }
        },
        'Provision as Equipment'
      ),
      h(
        'button',
        {
          className: 'av-btn av-btn-block',
          disabled: count < 2,
          title:
            count < 2
              ? 'Select at least 2 shapes to group into a single Equipment item'
              : 'Group selected shapes and provision as one Equipment item',
          onClick: () => {
            const updated = this.ctx.engine.provisionSelection('equipment', true);
            this.ctx.showToast(
              updated > 0
                ? 'Grouped and provisioned as single Equipment.'
                : 'Could not group selection.',
              updated > 0 ? 'success' : 'warning'
            );
            this.lastDataFingerprint = '';
            this.refresh();
          }
        },
        'Group & Provision as Single Equipment'
      ),
      h(
        'button',
        {
          className: 'av-btn av-btn-block',
          onClick: () => {
            const updated = this.ctx.engine.provisionSelection('fixture', false);
            this.ctx.showToast(
              `Provisioned ${updated} Fixture${updated === 1 ? '' : 's'}.`,
              updated > 0 ? 'success' : 'warning'
            );
            this.lastDataFingerprint = '';
            this.refresh();
          }
        },
        'Provision as Fixture'
      )
    );

    this.root.appendChild(card);
  }

  private renderHeterogeneousState(state: SelectionInspectorState): void {
    const card = h(
      'div',
      { className: 'av-card av-stack-sm' },
      h(
        'div',
        { className: 'av-card-header' },
        h('h3', { className: 'av-card-title' }, 'Mixed Entity Types Selected'),
        h('span', { className: 'av-badge av-badge-warning' }, `${state.selectedCount} Selected`)
      ),
      h(
        'div',
        { className: 'av-banner av-banner-warning' },
        'Your selection combines incompatible types (for example Equipment, Cables, or unprovisioned shapes). Narrow your selection to a single entity kind to batch-edit properties.'
      ),
      h(
        'div',
        { className: 'av-grid-2' },
        h(
          'button',
          {
            className: 'av-btn av-btn-sm',
            onClick: () => this.ctx.openTab('cables')
          },
          'Cable Batch Tools'
        ),
        h(
          'button',
          {
            className: 'av-btn av-btn-sm',
            onClick: () => this.ctx.openTab('lighting')
          },
          'Lighting Patch Tools'
        )
      )
    );
    this.root.appendChild(card);
  }

  private renderEquipmentOrFixtureForm(state: SelectionInspectorState): void {
    const eq = state.equipmentValues;
    if (!eq) return;

    const isFixture = state.mode === 'fixture';
    const fx = state.fixtureValues;
    const isBatch = state.selectedCount > 1;
    const entityLabel = isFixture ? 'Fixture' : 'Equipment';
    const dirtyFields = new Set<keyof EquipmentPatchInput>();
    const clearedMixedFields = new Set<keyof EquipmentPatchInput>();
    const markEqDirty = (field: keyof EquipmentPatchInput): void => {
      clearedMixedFields.delete(field);
      dirtyFields.add(field);
      this.hasDirtyEdits = true;
    };
    const markEqCleared = (field: keyof EquipmentPatchInput): void => {
      clearedMixedFields.add(field);
      dirtyFields.add(field);
      this.hasDirtyEdits = true;
    };

    const roleMixed = hasMixedField(state.mixedFields, 'role', 'eq-role', 'label');
    const makeMixed = hasMixedField(state.mixedFields, 'make', 'eq-make');
    const modelMixed = hasMixedField(state.mixedFields, 'model', 'eq-model');
    const wattageMixed = hasMixedField(state.mixedFields, 'wattage', 'eq-wattage');
    const weightMixed = hasMixedField(state.mixedFields, 'weight', 'eq-weight');
    const ipMixed = hasMixedField(state.mixedFields, 'ip', 'eq-ip');
    const colorMixed = hasMixedField(state.mixedFields, 'laneColor', 'eq-lane-color');
    const captionMixed = hasMixedField(state.mixedFields, 'showCaption', 'av-caption');

    const fidMixed = hasMixedField(state.mixedFields, 'fixtureId', 'fixture-id');
    const dmxModeMixed = hasMixedField(state.mixedFields, 'dmxMode', 'dmx-mode');
    const footprintMixed = hasMixedField(state.mixedFields, 'dmxFootprint', 'dmx-footprint');
    const universeMixed = hasMixedField(state.mixedFields, 'dmxUniverse', 'dmx-universe');
    const channelMixed = hasMixedField(state.mixedFields, 'dmxChannel', 'dmx-channel');

    const roleField = createTextField({
      label: 'Role',
      value: eq.role,
      placeholder: isFixture ? 'e.g. Key Light, Front Wash' : 'e.g. Program Switcher, FOH Switch',
      mixed: roleMixed,
      allowClearMixed: true,
      onClearMixed: () => markEqCleared('role'),
      onInput: () => markEqDirty('role')
    });

    const makeField = createTextField({
      label: 'Make',
      value: eq.make,
      placeholder: 'e.g. Blackmagic, Yamaha',
      mixed: makeMixed,
      allowClearMixed: true,
      onClearMixed: () => markEqCleared('make'),
      onInput: () => markEqDirty('make')
    });

    const modelField = createTextField({
      label: 'Model',
      value: eq.model,
      placeholder: 'e.g. ATEM 2 M/E, QL5',
      mixed: modelMixed,
      allowClearMixed: true,
      onClearMixed: () => markEqCleared('model'),
      onInput: () => markEqDirty('model')
    });

    const wattageField = createTextField({
      label: 'Wattage',
      type: 'number',
      min: 0,
      step: 'any',
      unitHint: 'W',
      value: eq.wattage,
      placeholder: '0',
      mixed: wattageMixed,
      onInput: () => markEqDirty('wattage')
    });

    const weightField = createTextField({
      label: 'Weight',
      type: 'number',
      min: 0,
      step: 'any',
      value: eq.weight,
      placeholder: '0',
      mixed: weightMixed,
      onInput: () => markEqDirty('weight')
    });

    const ipField = createTextField({
      label: 'IP Address',
      value: eq.ip,
      placeholder: 'e.g. 192.168.10.20',
      mixed: ipMixed,
      allowClearMixed: true,
      onClearMixed: () => markEqCleared('ip'),
      onInput: () => markEqDirty('ip')
    });

    // Color field with explicit dirty tracking so (Mixed) colors are preserved until modified
    const colorId = uid('av-eq-color');
    const initialHex = normalizeHexColor(eq.laneColor, '#dbeafe');
    const colorHexInput = h('input', {
      type: 'text',
      className: colorMixed ? 'av-input is-mixed' : 'av-input',
      value: colorMixed ? '' : initialHex,
      placeholder: colorMixed ? MIXED_PLACEHOLDER : '#dbeafe',
      aria: { label: 'Color hex value' },
      onInput: () => {
        colorHexInput.classList.remove('is-mixed', 'is-invalid');
        markEqDirty('laneColor');
        if (/^#[0-9a-fA-F]{6}$/.test(colorHexInput.value.trim())) {
          colorPicker.value = colorHexInput.value.trim().toLowerCase();
        }
      }
    });

    const colorPicker = h('input', {
      id: colorId,
      type: 'color',
      className: 'av-color-picker',
      value: initialHex,
      onInput: () => {
        markEqDirty('laneColor');
        colorHexInput.classList.remove('is-mixed', 'is-invalid');
        colorHexInput.value = colorPicker.value;
      }
    });

    const colorFieldRoot = h(
      'div',
      { className: 'av-field' },
      h(
        'label',
        { htmlFor: colorId, className: 'av-label' },
        h('span', null, isFixture ? 'Symbol Fill Color' : 'Header / Lane Color'),
        colorMixed ? h('span', { className: 'av-field-hint' }, '(Mixed)') : null
      ),
      h('div', { className: 'av-color-control' }, colorPicker, colorHexInput)
    );

    const captionCheckbox =
      eq.origin === 'custom'
        ? createCheckboxField({
            label: 'Show Dynamic Caption',
            checked: eq.showCaption,
            indeterminate: captionMixed,
            onChange: () => markEqDirty('showCaption')
          })
        : null;

    // Fixture-only fields
    const fidField =
      isFixture && fx
        ? createTextField({
            label: 'Fixture ID',
            value: fx.fixtureId,
            placeholder: 'e.g. 101',
            mixed: fidMixed,
            allowClearMixed: true,
            onClearMixed: () => markEqCleared('fixtureId'),
            onInput: () => markEqDirty('fixtureId')
          })
        : null;

    const footprintField =
      isFixture && fx
        ? createTextField({
            label: 'DMX Footprint',
            type: 'number',
            min: 1,
            max: 512,
            step: 1,
            unitHint: 'ch',
            value: fx.dmxFootprint,
            placeholder: '1',
            mixed: footprintMixed,
            onInput: () => markEqDirty('dmxFootprint')
          })
        : null;

    const dmxModeField =
      isFixture && fx
        ? createTextField({
            label: 'DMX Mode',
            value: fx.dmxMode,
            placeholder: 'e.g. Standard 16-bit',
            mixed: dmxModeMixed,
            allowClearMixed: true,
            onClearMixed: () => markEqCleared('dmxMode'),
            onInput: () => markEqDirty('dmxMode')
          })
        : null;

    // Check catalog for matching Fixture DMX Mode quick-select chips
    let dmxModePresetsRow: HTMLElement | null = null;
    if (isFixture && fx && dmxModeField && footprintField && !modelMixed) {
      const catalogMatch = this.ctx.engine
        .getCatalog()
        .find(
          (p) =>
            p.kind === 'fixture' &&
            p.model.toLowerCase() === eq.model.trim().toLowerCase() &&
            (p.dmxModes?.length ?? 0) > 0
        );
      if (catalogMatch?.dmxModes && catalogMatch.dmxModes.length > 0) {
        dmxModePresetsRow = h(
          'div',
          { className: 'av-row-wrap' },
          catalogMatch.dmxModes.map((modeSpec) =>
            h(
              'button',
              {
                className:
                  !dmxModeMixed && fx.dmxMode === modeSpec.name
                    ? 'av-chip is-active'
                    : 'av-chip',
                title: `Apply ${modeSpec.name} (${modeSpec.footprint} DMX addresses)`,
                onClick: () => {
                  dmxModeField.input.value = modeSpec.name;
                  dmxModeField.input.classList.remove('is-mixed');
                  footprintField.input.value = String(modeSpec.footprint);
                  footprintField.input.classList.remove('is-mixed');
                  markEqDirty('dmxMode');
                  markEqDirty('dmxFootprint');
                }
              },
              `${modeSpec.name} (${modeSpec.footprint}ch)`
            )
          )
        );
      }
    }

    const universeField =
      isFixture && fx
        ? createTextField({
            label: 'Universe',
            type: 'number',
            min: 1,
            step: 1,
            value: fx.dmxUniverse,
            placeholder: '1',
            mixed: universeMixed,
            onInput: () => markEqDirty('dmxUniverse')
          })
        : null;

    const addressField =
      isFixture && fx
        ? createTextField({
            label: 'Address',
            type: 'number',
            min: 1,
            max: 512,
            step: 1,
            unitHint: '1–512',
            value: fx.dmxChannel,
            placeholder: '1',
            mixed: channelMixed,
            onInput: () => markEqDirty('dmxChannel')
          })
        : null;

    const handleApply = (): void => {
      roleField.clearError();
      makeField.clearError();
      modelField.clearError();
      wattageField.clearError();
      weightField.clearError();
      ipField.clearError();
      footprintField?.clearError();
      universeField?.clearError();
      addressField?.clearError();

      const patch: EquipmentPatchInput = {};
      let hasValidationError = false;

      if (dirtyFields.has('role')) {
        const val = roleField.input.value;
        if (clearedMixedFields.has('role') || !(roleMixed && val.trim() === '')) {
          patch.role = val.trim();
        }
      }
      if (dirtyFields.has('make')) {
        const val = makeField.input.value;
        if (clearedMixedFields.has('make') || !(makeMixed && val.trim() === '')) {
          patch.make = val.trim();
        }
      }
      if (dirtyFields.has('model')) {
        const val = modelField.input.value;
        if (clearedMixedFields.has('model') || !(modelMixed && val.trim() === '')) {
          patch.model = val.trim();
        }
      }
      if (dirtyFields.has('wattage')) {
        const raw = wattageField.input.value.trim();
        if (!(wattageMixed && raw === '')) {
          const num = raw === '' ? 0 : Number(raw);
          if (!Number.isFinite(num) || num < 0) {
            wattageField.setError('Wattage must be 0 or greater.');
            hasValidationError = true;
          } else {
            patch.wattage = num;
          }
        }
      }
      if (dirtyFields.has('weight')) {
        const raw = weightField.input.value.trim();
        if (!(weightMixed && raw === '')) {
          const num = raw === '' ? 0 : Number(raw);
          if (!Number.isFinite(num) || num < 0) {
            weightField.setError('Weight must be 0 or greater.');
            hasValidationError = true;
          } else {
            patch.weight = num;
          }
        }
      }
      if (dirtyFields.has('ip')) {
        const raw = ipField.input.value.trim();
        if (clearedMixedFields.has('ip')) {
          patch.ip = '';
        } else if (!(ipMixed && raw === '')) {
          if (raw !== '' && !isValidIpv4(raw)) {
            ipField.setError('Enter a valid IPv4 address (e.g. 192.168.1.10).');
            hasValidationError = true;
          } else {
            patch.ip = raw;
          }
        }
      }
      if (dirtyFields.has('laneColor')) {
        const raw = colorHexInput.value.trim();
        if (!(colorMixed && raw === '')) {
          if (!/^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(raw)) {
            colorHexInput.classList.add('is-invalid');
            hasValidationError = true;
          } else {
            patch.laneColor = normalizeHexColor(raw, initialHex);
          }
        }
      }
      if (dirtyFields.has('showCaption') && captionCheckbox && !captionCheckbox.input.indeterminate) {
        patch.showCaption = captionCheckbox.input.checked;
      }

      if (isFixture) {
        if (dirtyFields.has('fixtureId') && fidField) {
          const raw = fidField.input.value.trim();
          if (clearedMixedFields.has('fixtureId') || !(fidMixed && raw === '')) {
            patch.fixtureId = raw;
          }
        }
        if (dirtyFields.has('dmxMode') && dmxModeField) {
          const raw = dmxModeField.input.value.trim();
          if (clearedMixedFields.has('dmxMode') || !(dmxModeMixed && raw === '')) {
            patch.dmxMode = raw;
          }
        }
        if (dirtyFields.has('dmxFootprint') && footprintField) {
          const raw = footprintField.input.value.trim();
          if (!(footprintMixed && raw === '')) {
            const num = Number(raw);
            if (!Number.isInteger(num) || num < 1 || num > 512) {
              footprintField.setError('Footprint must be 1–512.');
              hasValidationError = true;
            } else {
              patch.dmxFootprint = num;
            }
          }
        }
        if (dirtyFields.has('dmxUniverse') && universeField) {
          const raw = universeField.input.value.trim();
          if (!(universeMixed && raw === '')) {
            const num = Number(raw);
            if (!Number.isInteger(num) || num < 1) {
              universeField.setError('Universe must be >= 1.');
              hasValidationError = true;
            } else {
              patch.dmxUniverse = num;
            }
          }
        }
        if (dirtyFields.has('dmxChannel') && addressField) {
          const raw = addressField.input.value.trim();
          if (!(channelMixed && raw === '')) {
            const num = Number(raw);
            if (!Number.isInteger(num) || num < 1 || num > 512) {
              addressField.setError('Address must be 1–512.');
              hasValidationError = true;
            } else {
              patch.dmxChannel = num;
            }
          }
        }
      }

      if (hasValidationError) {
        this.ctx.showToast('Please fix highlighted validation errors.', 'error');
        return;
      }

      if (Object.keys(patch).length === 0) {
        this.ctx.showToast('No modified fields to apply.', 'warning');
        return;
      }

      this.hasDirtyEdits = false;
      this.ctx.engine.applyEquipmentPatch(state.cellIds, patch);
      this.ctx.refreshHeaderAudit();
      this.ctx.showToast(
        isBatch
          ? `Updated ${state.selectedCount} ${entityLabel}${state.selectedCount === 1 ? '' : 's'}.`
          : `${entityLabel} updated.`,
        'success'
      );
      this.lastDataFingerprint = '';
      this.refresh();
    };

    const formCard = h(
      'div',
      { className: 'av-card av-stack-sm' },
      h(
        'div',
        { className: 'av-card-header' },
        h(
          'h3',
          { className: 'av-card-title' },
          isBatch ? `Batch Edit ${entityLabel}s` : `Edit ${entityLabel}`
        ),
        h(
          'span',
          { className: isBatch ? 'av-badge av-badge-warning' : 'av-badge av-badge-info' },
          isBatch ? `${state.selectedCount} Selected` : 'Single'
        )
      ),
      isBatch
        ? h(
            'div',
            { className: 'av-banner' },
            'Batch Edit: Only fields you modify will be applied across selected items. Leave (Mixed) fields blank to preserve existing values.'
          )
        : null,
      roleField.root,
      h('div', { className: 'av-grid-2' }, makeField.root, modelField.root),
      h('div', { className: 'av-grid-2' }, wattageField.root, weightField.root),
      ipField.root,
      colorFieldRoot,
      captionCheckbox ? captionCheckbox.root : null,
      isFixture && fidField && dmxModeField && footprintField && universeField && addressField
        ? h(
            'div',
            { className: 'av-stack-sm' },
            h('hr', { className: 'av-divider' }),
            h('div', { className: 'av-label' }, 'Lighting & DMX Patch'),
            h('div', { className: 'av-grid-2' }, fidField.root, footprintField.root),
            dmxModeField.root,
            dmxModePresetsRow,
            h('div', { className: 'av-grid-2' }, universeField.root, addressField.root)
          )
        : null,
      h(
        'div',
        { className: 'av-row' },
        h(
          'button',
          {
            className: 'av-btn av-btn-primary av-btn-block',
            onClick: handleApply
          },
          isBatch ? `Apply to ${state.selectedCount} Selected` : 'Apply Changes'
        ),
        h(
          'button',
          {
            className: 'av-btn',
            title: 'Discard unsaved edits (Escape)',
            onClick: () => {
              this.hasDirtyEdits = false;
              this.lastDataFingerprint = '';
              this.refresh();
            }
          },
          'Reset'
        )
      )
    );

    bindKeyboardFormActions(formCard, {
      onSubmit: handleApply,
      onCancel: () => {
        this.hasDirtyEdits = false;
        this.lastDataFingerprint = '';
        this.refresh();
      }
    });

    this.root.appendChild(formCard);

    // Single-selection Equipment Block Port Editor
    const singleCellId = state.cellIds[0];
    if (state.selectedCount === 1 && singleCellId && eq.origin === 'block') {
      this.root.appendChild(
        this.buildPortEditorCard(singleCellId, eq.portsIn, eq.portsOut)
      );
    }
  }

  private buildPortEditorCard(
    cellId: string,
    initialIn: readonly PortSpec[],
    initialOut: readonly PortSpec[]
  ): HTMLElement {
    const workingIn: PortSpec[] = initialIn.map((p) => ({ ...p }));
    const workingOut: PortSpec[] = initialOut.map((p) => ({ ...p }));
    let portsDirty = false;

    const inListEl = h('div', { className: 'av-stack-sm' });
    const outListEl = h('div', { className: 'av-stack-sm' });
    const applyPortsBtn = h(
      'button',
      {
        className: 'av-btn av-btn-primary av-btn-block',
        disabled: true,
        onClick: () => commitPorts()
      },
      'Apply Port Layout'
    );

    const markPortsDirty = (): void => {
      portsDirty = true;
      this.hasDirtyEdits = true;
      applyPortsBtn.disabled = false;
    };

    const ensureUniquePortIds = (
      incoming: readonly PortSpec[],
      direction: 'in' | 'out'
    ): PortSpec[] => {
      const usedIds = new Set<string>([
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

    const renderPortList = (listEl: HTMLElement, items: PortSpec[], dirLabel: string): void => {
      clearChildren(listEl);
      if (items.length === 0) {
        listEl.appendChild(
          h('div', { className: 'av-field-hint' }, `No ${dirLabel} Ports configured.`)
        );
        return;
      }

      items.forEach((port, index) => {
        const nameInput = h('input', {
          type: 'text',
          className: 'av-input',
          value: port.name,
          aria: { label: `${dirLabel} Port ${index + 1} name` },
          onInput: () => {
            port.name = nameInput.value;
            markPortsDirty();
          },
          onKeyDown: (ev) => {
            if (ev.key === 'Enter') {
              ev.preventDefault();
              commitPorts();
            }
          }
        });

        const upBtn = h(
          'button',
          {
            className: 'av-btn av-btn-icon av-btn-sm',
            disabled: index === 0,
            title: 'Move Port up',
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
          '↑'
        );

        const downBtn = h(
          'button',
          {
            className: 'av-btn av-btn-icon av-btn-sm',
            disabled: index === items.length - 1,
            title: 'Move Port down',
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
          '↓'
        );

        const removeBtn = h(
          'button',
          {
            className: 'av-btn av-btn-danger av-btn-icon av-btn-sm',
            title: 'Remove Port',
            aria: { label: `Remove ${port.name}` },
            onClick: () => {
              items.splice(index, 1);
              markPortsDirty();
              renderPortList(listEl, items, dirLabel);
            }
          },
          '×'
        );

        listEl.appendChild(
          h('div', { className: 'av-port-row' }, nameInput, upBtn, downBtn, removeBtn)
        );
      });
    };

    const buildAddShorthandRow = (
      direction: 'in' | 'out',
      items: PortSpec[],
      listEl: HTMLElement,
      dirLabel: string,
      placeholder: string
    ): HTMLElement => {
      const addInputId = uid(`av-port-add-${direction}`);
      const shorthandInput = h('input', {
        id: addInputId,
        type: 'text',
        className: 'av-input',
        placeholder,
        onKeyDown: (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            handleAdd();
          }
        }
      });

      const handleAdd = (): void => {
        const raw = shorthandInput.value.trim();
        if (!raw) return;
        const parsed = this.ctx.engine.parsePortShorthand(raw, direction);
        if (parsed.length === 0) return;
        const uniqueSpecs = ensureUniquePortIds(parsed, direction);
        items.push(...uniqueSpecs);
        shorthandInput.value = '';
        markPortsDirty();
        renderPortList(listEl, items, dirLabel);
      };

      return h(
        'div',
        { className: 'av-field' },
        h('label', { htmlFor: addInputId, className: 'av-label' }, `${dirLabel} Ports`),
        h(
          'div',
          { className: 'av-row' },
          shorthandInput,
          h(
            'button',
            {
              className: 'av-btn av-btn-sm',
              onClick: handleAdd
            },
            '+ Add'
          )
        )
      );
    };

    const commitPorts = (): void => {
      if (!portsDirty) return;
      const cleanedIn = workingIn
        .map((p) => ({ ...p, name: p.name.trim() }))
        .filter((p) => p.name.length > 0);
      const cleanedOut = workingOut
        .map((p) => ({ ...p, name: p.name.trim() }))
        .filter((p) => p.name.length > 0);

      this.hasDirtyEdits = false;
      this.ctx.engine.updateEquipmentPorts(cellId, cleanedIn, cleanedOut);
      this.ctx.showToast(
        `Updated Ports (${cleanedIn.length} In / ${cleanedOut.length} Out).`,
        'success'
      );
      this.lastDataFingerprint = '';
      this.refresh();
    };

    renderPortList(inListEl, workingIn, 'Input');
    renderPortList(outListEl, workingOut, 'Output');

    return h(
      'div',
      { className: 'av-card av-stack-sm' },
      h(
        'div',
        { className: 'av-card-header' },
        h('h3', { className: 'av-card-title' }, 'Input & Output Ports'),
        h(
          'span',
          { className: 'av-badge' },
          `${workingIn.length} In / ${workingOut.length} Out`
        )
      ),
      h(
        'p',
        { className: 'av-card-subtitle' },
        'Add via shorthand (e.g. "4x SDI, HDMI In"), rename inline, or reorder without breaking attached Cables.'
      ),
      buildAddShorthandRow('in', workingIn, inListEl, 'Input', 'e.g. 4x SDI In, Ref'),
      inListEl,
      h('hr', { className: 'av-divider' }),
      buildAddShorthandRow('out', workingOut, outListEl, 'Output', 'e.g. 2x PGM Out, MV'),
      outListEl,
      applyPortsBtn
    );
  }

  private renderCableForm(state: SelectionInspectorState): void {
    const cable = state.cableValues;
    if (!cable) return;

    const isBatch = state.selectedCount > 1;
    const settings = this.ctx.engine.getSettings();
    const signalTypes = this.ctx.engine.getSignalTypes();
    const presets = this.ctx.engine.getStockLengthPresets();

    const idMixed = hasMixedField(state.mixedFields, 'cableId', 'cable-id');
    const signalMixed = hasMixedField(
      state.mixedFields,
      'signalType',
      'signal-type',
      'line-type'
    );
    const lengthMixed = hasMixedField(
      state.mixedFields,
      'lengthInput',
      'cableLength',
      'cable-length',
      'lengthValue'
    );

    const dirtyFields = new Set<keyof CablePatchInput>();
    const clearedCableFields = new Set<keyof CablePatchInput>();
    const markCableDirty = (field: keyof CablePatchInput): void => {
      clearedCableFields.delete(field);
      dirtyFields.add(field);
      this.hasDirtyEdits = true;
    };
    const markCableCleared = (field: keyof CablePatchInput): void => {
      clearedCableFields.add(field);
      dirtyFields.add(field);
      this.hasDirtyEdits = true;
    };

    const cableIdField = createTextField({
      label: 'Cable ID',
      value: cable.cableId,
      placeholder: isBatch ? 'Use Cables tab for Auto-Numbering' : 'e.g. SDI-001',
      mixed: idMixed,
      allowClearMixed: true,
      onClearMixed: () => markCableCleared('cableId'),
      onInput: () => markCableDirty('cableId')
    });

    const signalOptions = signalTypes.map((s) => ({
      value: s.key,
      label: `${s.label} (${s.key})`
    }));
    if (
      !signalMixed &&
      cable.signalType &&
      !signalOptions.some((o) => o.value === cable.signalType)
    ) {
      signalOptions.unshift({ value: cable.signalType, label: cable.signalType });
    }

    const swatchEl = h('span', { className: 'av-swatch' });
    const updateSignalSwatch = (sigKey: string): void => {
      const match = signalTypes.find((s) => s.key === sigKey);
      swatchEl.style.backgroundColor = match ? normalizeHexColor(match.color, '#64748b') : '#94a3b8';
    };
    updateSignalSwatch(signalMixed ? '' : cable.signalType);

    const signalField = createSelectField({
      label: 'Signal Type',
      options: signalOptions,
      value: cable.signalType,
      mixed: signalMixed,
      onChange: (val) => {
        markCableDirty('signalType');
        updateSignalSwatch(val);
      }
    });

    const lengthField = createTextField({
      label: 'Length',
      unitHint: `Default unit: ${settings.unit}`,
      value: cable.lengthInput,
      placeholder: `e.g. 25 or 25${settings.unit}`,
      mixed: lengthMixed,
      allowClearMixed: true,
      onClearMixed: () => markCableCleared('lengthInput'),
      onInput: () => markCableDirty('lengthInput')
    });

    const handleApplyCable = (): void => {
      lengthField.clearError();
      const patch: CablePatchInput = {};
      if (dirtyFields.has('cableId')) {
        const val = cableIdField.input.value;
        if (clearedCableFields.has('cableId') || !(idMixed && val.trim() === '')) {
          patch.cableId = val.trim();
        }
      }
      if (dirtyFields.has('signalType') && signalField.select.value !== '__av_mixed__') {
        patch.signalType = signalField.select.value;
      }
      if (dirtyFields.has('lengthInput')) {
        const val = lengthField.input.value.trim();
        if (clearedCableFields.has('lengthInput')) {
          patch.lengthInput = '';
        } else if (!(lengthMixed && val === '')) {
          if (val !== '' && parseLengthInput(val, settings.unit) === null) {
            lengthField.setError(
              `Enter a positive length (e.g. 25, 25${settings.unit}, or 10m).`
            );
            this.ctx.showToast('Please fix highlighted validation errors.', 'error');
            return;
          }
          patch.lengthInput = val;
        }
      }

      if (Object.keys(patch).length === 0) {
        this.ctx.showToast('No modified Cable fields to apply.', 'warning');
        return;
      }

      this.hasDirtyEdits = false;
      this.ctx.engine.applyCablePatch(state.cellIds, patch);
      this.ctx.refreshHeaderAudit();
      this.ctx.showToast(
        isBatch
          ? `Updated ${state.selectedCount} Cables.`
          : 'Cable updated.',
        'success'
      );
      this.lastDataFingerprint = '';
      this.refresh();
    };

    const card = h(
      'div',
      { className: 'av-card av-stack-sm' },
      h(
        'div',
        { className: 'av-card-header' },
        h('h3', { className: 'av-card-title' }, isBatch ? 'Batch Edit Cables' : 'Edit Cable'),
        h(
          'span',
          { className: isBatch ? 'av-badge av-badge-warning' : 'av-badge av-badge-info' },
          isBatch ? `${state.selectedCount} Selected` : 'Single'
        )
      ),
      cableIdField.root,
      h(
        'div',
        { className: 'av-row', style: { alignItems: 'flex-end' } },
        h('div', { style: { flex: '1 1 auto' } }, signalField.root),
        h(
          'div',
          {
            style: {
              paddingBottom: '8px',
              display: 'flex',
              alignItems: 'center'
            },
            title: 'Signal Type color'
          },
          swatchEl
        )
      ),
      lengthField.root,
      presets.length > 0
        ? h(
            'div',
            { className: 'av-field' },
            h('span', { className: 'av-field-hint' }, `Quick Stock Lengths (${settings.unit}):`),
            h(
              'div',
              { className: 'av-row-wrap' },
              presets.map((len) =>
                h(
                  'button',
                  {
                    className: 'av-chip',
                    onClick: () => {
                      const count = this.ctx.engine.applyStockLengthToSelection(len);
                      this.ctx.refreshHeaderAudit();
                      this.ctx.showToast(
                        `Applied ${len}${settings.unit} to ${count} Cable${count === 1 ? '' : 's'}.`,
                        'success'
                      );
                      this.hasDirtyEdits = false;
                      this.lastDataFingerprint = '';
                      this.refresh();
                    }
                  },
                  `${len}${settings.unit}`
                )
              )
            )
          )
        : null,
      h(
        'div',
        { className: 'av-row' },
        h(
          'button',
          {
            className: 'av-btn av-btn-primary av-btn-block',
            onClick: handleApplyCable
          },
          isBatch ? `Apply to ${state.selectedCount} Cables` : 'Apply Cable Changes'
        ),
        h(
          'button',
          {
            className: 'av-btn',
            onClick: () => {
              this.hasDirtyEdits = false;
              this.lastDataFingerprint = '';
              this.refresh();
            }
          },
          'Reset'
        )
      )
    );

    bindKeyboardFormActions(card, {
      onSubmit: handleApplyCable,
      onCancel: () => {
        this.hasDirtyEdits = false;
        this.lastDataFingerprint = '';
        this.refresh();
      }
    });

    this.root.appendChild(card);
  }
}
