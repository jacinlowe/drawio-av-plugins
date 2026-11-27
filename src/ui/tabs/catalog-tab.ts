import type {
  CustomEquipmentBuildInput,
  DeviceCategory,
  DeviceProfile,
  DmxModeSpec,
  FixtureShapeKind
} from '../../domain/types';
import { isValidIpv4 } from '../../domain/utils';
import {
  bindKeyboardFormActions,
  clearChildren,
  createCheckboxField,
  createSelectField,
  createTextField,
  downloadTextFile,
  h,
  isInputFocusedWithin,
  normalizeHexColor,
  pickJsonFile,
  uid
} from '../dom';
import type { AvTabContext, AvTabView } from './tab-types';

type CategoryFilter = 'all' | DeviceCategory;

const CATEGORY_FILTERS: ReadonlyArray<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
  { id: 'lighting', label: 'Lighting' },
  { id: 'network', label: 'Network' },
  { id: 'other', label: 'Other' }
];

const FIXTURE_SHAPES: ReadonlyArray<{ value: FixtureShapeKind; label: string }> = [
  { value: 'ellipse', label: 'Circle / Spot (Ellipse)' },
  { value: 'trapezoid', label: 'Leko / Par (Trapezoid)' },
  { value: 'hexagon', label: 'Wash / Strobe (Hexagon)' },
  { value: 'rhombus', label: 'Mover (Rhombus)' },
  { value: 'triangle', label: 'Blinder / Wedge (Triangle)' },
  { value: 'rectangle', label: 'Linear / Cyc Bar (Rectangle)' }
];

function formatCategoryLabel(cat: DeviceCategory): string {
  return cat.charAt(0).toUpperCase() + cat.slice(1);
}

export class CatalogTab implements AvTabView {
  public readonly id = 'catalog' as const;
  public readonly root: HTMLElement;
  private readonly ctx: AvTabContext;

  private activeCategory: CategoryFilter = 'all';
  private searchQuery = '';
  private editingProfileId: string | null = null;
  private importMode: 'merge' | 'replace' = 'merge';
  private confirmResetPending = false;

  private readonly chipsContainer: HTMLElement;
  private readonly searchInput: HTMLInputElement;
  private readonly clearSearchBtn: HTMLButtonElement;
  private readonly profileListContainer: HTMLElement;
  private readonly profileEditorDetails: HTMLDetailsElement;
  private readonly profileEditorSummaryTitle: HTMLElement;
  private readonly profileEditorBody: HTMLElement;
  private readonly quickBuilderDetails: HTMLDetailsElement;

  constructor(ctx: AvTabContext) {
    this.ctx = ctx;

    this.chipsContainer = h('div', {
      className: 'av-row-wrap',
      role: 'group',
      aria: { label: 'Filter Device Catalog by category' }
    });

    const searchId = uid('av-catalog-search');
    this.searchInput = h('input', {
      id: searchId,
      type: 'search',
      className: 'av-input',
      placeholder: 'Search Make, Model, or Role...',
      onInput: () => {
        this.searchQuery = this.searchInput.value;
        this.clearSearchBtn.hidden = this.searchQuery.length === 0;
        this.renderProfileList();
      },
      onKeyDown: (ev) => {
        if (ev.key === 'Escape' && this.searchQuery.length > 0) {
          ev.stopPropagation();
          this.searchInput.value = '';
          this.searchQuery = '';
          this.clearSearchBtn.hidden = true;
          this.renderProfileList();
        }
      }
    });

    this.clearSearchBtn = h(
      'button',
      {
        className: 'av-btn av-btn-sm',
        hidden: true,
        title: 'Clear search filter',
        onClick: () => {
          this.searchInput.value = '';
          this.searchQuery = '';
          this.clearSearchBtn.hidden = true;
          this.renderProfileList();
          this.searchInput.focus();
        }
      },
      'Clear'
    );

    const filterCard = h(
      'div',
      { className: 'av-card av-stack-sm' },
      h(
        'div',
        { className: 'av-card-header' },
        h('label', { htmlFor: searchId, className: 'av-card-title' }, 'Device Catalog'),
        h(
          'button',
          {
            className: 'av-btn av-btn-primary av-btn-sm',
            onClick: () => this.openProfileEditor(null)
          },
          '+ New Profile'
        )
      ),
      this.chipsContainer,
      h('div', { className: 'av-row' }, this.searchInput, this.clearSearchBtn)
    );

    this.profileListContainer = h('div', { className: 'av-stack-sm' });

    this.profileEditorSummaryTitle = h('span', null, 'New Device Profile');
    this.profileEditorBody = h('div', { className: 'av-disclosure-body av-stack-sm' });
    this.profileEditorDetails = h(
      'details',
      { className: 'av-disclosure' },
      h('summary', null, this.profileEditorSummaryTitle),
      this.profileEditorBody
    );

    this.quickBuilderDetails = this.buildQuickBlockBuilder();
    const footerCard = this.buildCatalogFooter();

    this.root = h(
      'div',
      { className: 'av-stack' },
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

  public refresh(options?: { preserveFocus?: boolean }): void {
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

  private renderCategoryChips(): void {
    clearChildren(this.chipsContainer);
    for (const cat of CATEGORY_FILTERS) {
      const active = this.activeCategory === cat.id;
      this.chipsContainer.appendChild(
        h(
          'button',
          {
            className: active ? 'av-chip is-active' : 'av-chip',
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

  private renderProfileList(): void {
    clearChildren(this.profileListContainer);
    const catalog = this.ctx.engine.getCatalog();
    const q = this.searchQuery.trim().toLowerCase();

    const filtered = catalog.filter((profile) => {
      if (this.activeCategory !== 'all' && profile.category !== this.activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        profile.make.toLowerCase().includes(q) ||
        profile.model.toLowerCase().includes(q) ||
        profile.defaultRole.toLowerCase().includes(q) ||
        profile.category.toLowerCase().includes(q)
      );
    });

    if (filtered.length === 0) {
      this.profileListContainer.appendChild(
        h(
          'div',
          { className: 'av-empty-state' },
          h(
            'p',
            { className: 'av-empty-title' },
            catalog.length === 0 ? 'Device Catalog is Empty' : 'No Matching Device Profiles'
          ),
          h(
            'p',
            { className: 'av-empty-desc' },
            catalog.length === 0
              ? 'Create a Device Profile below or restore the built-in catalog.'
              : 'Try clearing your search query or switching category filters.'
          ),
          catalog.length === 0
            ? h(
                'button',
                {
                  className: 'av-btn av-btn-primary av-btn-sm',
                  onClick: () => {
                    this.ctx.engine.resetBuiltInProfiles();
                    this.ctx.showToast('Restored built-in Device Profiles.', 'success');
                    this.refresh();
                  }
                },
                'Restore Built-ins'
              )
            : h(
                'button',
                {
                  className: 'av-btn av-btn-sm',
                  onClick: () => {
                    this.activeCategory = 'all';
                    this.searchQuery = '';
                    this.searchInput.value = '';
                    this.clearSearchBtn.hidden = true;
                    this.renderCategoryChips();
                    this.renderProfileList();
                  }
                },
                'Reset Filters'
              )
        )
      );
      return;
    }

    for (const profile of filtered) {
      this.profileListContainer.appendChild(this.buildProfileCard(profile));
    }
  }

  private buildProfileCard(profile: DeviceProfile): HTMLElement {
    const borderColor = normalizeHexColor(profile.color, '#94a3b8');
    const isFixture = profile.kind === 'fixture';
    const dmxModes = profile.dmxModes ?? [];

    let specsText = `${profile.wattage}W`;
    let specsTooltip = `${profile.make} ${profile.model} — ${profile.wattage}W`;

    if (isFixture) {
      const defaultMode =
        dmxModes.find((m) => m.name === profile.defaultDmxMode) ?? dmxModes[0];
      if (defaultMode) {
        specsText += ` · DMX: ${defaultMode.name} (${defaultMode.footprint}ch)`;
        specsTooltip += ` | Modes: ${dmxModes.map((m) => `${m.name} (${m.footprint}ch)`).join(', ')}`;
      }
    } else {
      specsText += ` · ${profile.portsIn.length} In / ${profile.portsOut.length} Out`;
      if (profile.portsIn.length > 0 || profile.portsOut.length > 0) {
        specsTooltip += ` | In: ${profile.portsIn.join(', ') || 'None'} | Out: ${profile.portsOut.join(', ') || 'None'}`;
      }
    }

    let modeSelect: HTMLSelectElement | null = null;
    if (isFixture && dmxModes.length > 1) {
      modeSelect = h(
        'select',
        {
          className: 'av-select',
          style: { padding: '3px 5px', fontSize: '11px', maxWidth: '122px' },
          aria: { label: `Select DMX Mode for ${profile.model}` }
        },
        dmxModes.map((m) =>
          h(
            'option',
            {
              value: m.name,
              selected: m.name === (profile.defaultDmxMode ?? dmxModes[0]?.name)
            },
            `${m.name} (${m.footprint}ch)`
          )
        )
      );
    }

    const handlePlace = (): void => {
      const selectedMode = modeSelect?.value ?? profile.defaultDmxMode;
      const cellId = this.ctx.engine.placeFromProfile(
        profile.id,
        isFixture && selectedMode ? { dmxMode: selectedMode } : undefined
      );
      if (cellId) {
        this.ctx.refreshHeaderAudit();
        this.ctx.showToast(`Placed ${profile.make} ${profile.model}.`, 'success');
      } else {
        this.ctx.showToast('Unable to place Device Profile onto canvas.', 'error');
      }
    };

    const handleSync = (): void => {
      const syncedCount = this.ctx.engine.syncCanvasFromProfile(profile.id);
      this.ctx.refreshHeaderAudit();
      this.ctx.showToast(
        syncedCount > 0
          ? `Synced ${syncedCount} diagram item${syncedCount === 1 ? '' : 's'} with ${profile.model}.`
          : `No matching ${profile.model} items found on diagram.`,
        syncedCount > 0 ? 'success' : 'warning'
      );
    };

    return h(
      'div',
      {
        className: 'av-profile-card',
        style: { borderLeftColor: borderColor }
      },
      h(
        'div',
        { className: 'av-row-between' },
        h(
          'div',
          {
            className: 'av-profile-title',
            title: `${profile.make} ${profile.model}`
          },
          `${profile.make} ${profile.model}`
        ),
        h(
          'div',
          { className: 'av-row' },
          isFixture ? h('span', { className: 'av-badge av-badge-info' }, 'Fixture') : null,
          h('span', { className: 'av-badge' }, formatCategoryLabel(profile.category))
        )
      ),
      h(
        'div',
        { className: 'av-profile-meta', title: specsTooltip },
        specsText
      ),
      h(
        'div',
        { className: 'av-row-wrap' },
        modeSelect,
        h(
          'button',
          {
            className: 'av-btn av-btn-primary av-btn-sm',
            onClick: handlePlace
          },
          '+ Place'
        ),
        h(
          'button',
          {
            className: 'av-btn av-btn-sm',
            title: 'Edit Device Profile specification',
            onClick: () => this.openProfileEditor(profile)
          },
          'Edit'
        ),
        h(
          'button',
          {
            className: 'av-btn av-btn-sm',
            title: 'Update matching Make/Model items on active diagram',
            onClick: handleSync
          },
          'Sync Canvas'
        ),
        !profile.builtIn
          ? h(
              'button',
              {
                className: 'av-btn av-btn-danger av-btn-sm',
                title: 'Delete custom Device Profile',
                onClick: () => {
                  this.ctx.engine.deleteProfile(profile.id);
                  if (this.editingProfileId === profile.id) {
                    this.editingProfileId = null;
                    this.profileEditorDetails.open = false;
                    this.renderProfileEditorForm(null);
                  }
                  this.ctx.showToast(`Deleted profile ${profile.model}.`, 'success');
                  this.renderProfileList();
                }
              },
              'Delete'
            )
          : null
      )
    );
  }

  private openProfileEditor(profile: DeviceProfile | null): void {
    this.editingProfileId = profile?.id ?? null;
    this.renderProfileEditorForm(profile);
    this.profileEditorDetails.open = true;
    this.profileEditorDetails.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  private renderProfileEditorForm(profile: DeviceProfile | null): void {
    clearChildren(this.profileEditorBody);
    this.profileEditorSummaryTitle.textContent = profile
      ? `Edit Profile: ${profile.make} ${profile.model}`
      : 'New / Edit Device Profile';

    let currentKind: 'equipment' | 'fixture' = profile?.kind ?? 'equipment';

    const kindSelect = createSelectField({
      label: 'Profile Kind',
      options: [
        { value: 'equipment', label: 'Equipment (Port Block)' },
        { value: 'fixture', label: 'Fixture (Lighting Symbol + DMX)' }
      ],
      value: currentKind,
      onChange: (val) => {
        currentKind = val === 'fixture' ? 'fixture' : 'equipment';
        equipmentSection.hidden = currentKind !== 'equipment';
        fixtureSection.hidden = currentKind !== 'fixture';
        if (currentKind === 'fixture' && categoryField.select.value !== 'lighting') {
          categoryField.select.value = 'lighting';
        }
      }
    });

    const categoryField = createSelectField({
      label: 'Category',
      options: [
        { value: 'video', label: 'Video' },
        { value: 'audio', label: 'Audio' },
        { value: 'lighting', label: 'Lighting' },
        { value: 'network', label: 'Network' },
        { value: 'other', label: 'Other' }
      ],
      value: profile?.category ?? 'video'
    });

    const makeField = createTextField({
      label: 'Make *',
      value: profile?.make ?? '',
      placeholder: 'e.g. Ross Video, Chauvet'
    });

    const modelField = createTextField({
      label: 'Model *',
      value: profile?.model ?? '',
      placeholder: 'e.g. Carbonite Ultra, Maverick MK3'
    });

    const defaultRoleField = createTextField({
      label: 'Default Role',
      value: profile?.defaultRole ?? '',
      placeholder: 'e.g. Production Switcher, Key Wash'
    });

    const wattageField = createTextField({
      label: 'Wattage',
      type: 'number',
      min: 0,
      step: 'any',
      unitHint: 'W',
      value: String(profile?.wattage ?? 0)
    });

    const weightField = createTextField({
      label: 'Weight',
      type: 'number',
      min: 0,
      step: 'any',
      value: String(profile?.weight ?? 0)
    });

    const colorId = uid('av-prof-color');
    const colorInput = h('input', {
      id: colorId,
      type: 'color',
      className: 'av-color-picker',
      value: normalizeHexColor(profile?.color, '#dbeafe')
    });
    const strokeId = uid('av-prof-stroke');
    const strokeInput = h('input', {
      id: strokeId,
      type: 'color',
      className: 'av-color-picker',
      value: normalizeHexColor(profile?.strokeColor, '#475569')
    });

    const colorRow = h(
      'div',
      { className: 'av-grid-2' },
      h(
        'div',
        { className: 'av-field' },
        h('label', { htmlFor: colorId, className: 'av-label' }, 'Fill / Lane Color'),
        colorInput
      ),
      h(
        'div',
        { className: 'av-field' },
        h('label', { htmlFor: strokeId, className: 'av-label' }, 'Stroke Color'),
        strokeInput
      )
    );

    // Equipment-specific Ports inputs
    const portsInField = createTextField({
      label: 'Input Ports (shorthand or comma list)',
      value: profile?.portsIn.join(', ') ?? '',
      placeholder: 'e.g. 4x SDI In, 2x HDMI In'
    });
    const portsOutField = createTextField({
      label: 'Output Ports (shorthand or comma list)',
      value: profile?.portsOut.join(', ') ?? '',
      placeholder: 'e.g. 2x PGM, Multiview'
    });

    const equipmentSection = h(
      'div',
      { className: 'av-stack-sm', hidden: currentKind !== 'equipment' },
      portsInField.root,
      portsOutField.root
    );

    // Fixture-specific Shape & Multi-Mode DMX Editor
    const shapeSelect = createSelectField({
      label: 'Symbol Shape',
      options: FIXTURE_SHAPES.map((s) => ({ value: s.value, label: s.label })),
      value: profile?.fixtureShape ?? 'ellipse'
    });

    const workingModes: DmxModeSpec[] =
      profile?.dmxModes && profile.dmxModes.length > 0
        ? profile.dmxModes.map((m) => ({ ...m }))
        : [{ name: 'Standard', footprint: 16 }];
    let defaultModeIdx = Math.max(
      0,
      workingModes.findIndex((m) => m.name === profile?.defaultDmxMode)
    );

    const modesListEl = h('div', { className: 'av-stack-sm' });
    const modesErrorEl = h('div', { className: 'av-field-error', hidden: true });

    const renderModeRows = (): void => {
      clearChildren(modesListEl);
      workingModes.forEach((modeItem, idx) => {
        const nameInput = h('input', {
          type: 'text',
          className: 'av-input',
          placeholder: 'Mode name',
          value: modeItem.name,
          aria: { label: `DMX Mode ${idx + 1} name` },
          onInput: () => {
            modeItem.name = nameInput.value;
          }
        });
        const fpInput = h('input', {
          type: 'number',
          className: 'av-input',
          style: { width: '64px', flexShrink: '0' },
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
          'button',
          {
            className: idx === defaultModeIdx ? 'av-chip is-active' : 'av-chip',
            title: 'Set as default DMX Mode',
            onClick: () => {
              defaultModeIdx = idx;
              renderModeRows();
            }
          },
          idx === defaultModeIdx ? 'Default' : 'Set Def'
        );
        const removeModeBtn = h(
          'button',
          {
            className: 'av-btn av-btn-danger av-btn-icon av-btn-sm',
            disabled: workingModes.length <= 1,
            title: 'Remove DMX Mode',
            aria: { label: `Remove DMX Mode ${modeItem.name}` },
            onClick: () => {
              workingModes.splice(idx, 1);
              if (defaultModeIdx >= workingModes.length) {
                defaultModeIdx = Math.max(0, workingModes.length - 1);
              }
              renderModeRows();
            }
          },
          '×'
        );

        modesListEl.appendChild(
          h('div', { className: 'av-port-row' }, nameInput, fpInput, defaultBtn, removeModeBtn)
        );
      });
    };
    renderModeRows();

    const fixtureSection = h(
      'div',
      { className: 'av-stack-sm', hidden: currentKind !== 'fixture' },
      shapeSelect.root,
      h(
        'div',
        { className: 'av-row-between' },
        h('span', { className: 'av-label' }, 'DMX Modes & Footprints'),
        h(
          'button',
          {
            className: 'av-btn av-btn-sm',
            onClick: () => {
              workingModes.push({
                name: `Mode ${workingModes.length + 1}`,
                footprint: 16
              });
              renderModeRows();
            }
          },
          '+ Add Mode'
        )
      ),
      modesListEl,
      modesErrorEl
    );

    const handleSaveProfile = (): void => {
      makeField.clearError();
      modelField.clearError();
      wattageField.clearError();
      weightField.clearError();
      modesErrorEl.hidden = true;

      let invalid = false;
      const make = makeField.input.value.trim();
      const model = modelField.input.value.trim();
      if (!make) {
        makeField.setError('Make is required.');
        invalid = true;
      }
      if (!model) {
        modelField.setError('Model is required.');
        invalid = true;
      }

      const wattage = Number(wattageField.input.value || '0');
      if (!Number.isFinite(wattage) || wattage < 0) {
        wattageField.setError('Wattage must be >= 0.');
        invalid = true;
      }
      const weight = Number(weightField.input.value || '0');
      if (!Number.isFinite(weight) || weight < 0) {
        weightField.setError('Weight must be >= 0.');
        invalid = true;
      }

      const cleanedModes: DmxModeSpec[] = [];
      if (currentKind === 'fixture') {
        for (const m of workingModes) {
          const name = m.name.trim();
          const fp = Math.round(Number(m.footprint));
          if (!name || !Number.isInteger(fp) || fp < 1 || fp > 512) {
            modesErrorEl.textContent =
              'Every DMX Mode needs a name and footprint between 1 and 512.';
            modesErrorEl.hidden = false;
            invalid = true;
            break;
          }
          cleanedModes.push({ name, footprint: fp });
        }
        if (cleanedModes.length === 0) {
          modesErrorEl.textContent = 'Add at least one DMX Mode.';
          modesErrorEl.hidden = false;
          invalid = true;
        }
      }

      if (invalid) {
        this.ctx.showToast('Please fix errors in the Device Profile form.', 'error');
        return;
      }

      const parsedIn =
        currentKind === 'equipment'
          ? this.ctx.engine.parsePortShorthand(portsInField.input.value, 'in').map((p) => p.name)
          : [];
      const parsedOut =
        currentKind === 'equipment'
          ? this.ctx.engine.parsePortShorthand(portsOutField.input.value, 'out').map((p) => p.name)
          : [];

      const defaultModeName =
        currentKind === 'fixture'
          ? (cleanedModes[defaultModeIdx]?.name ?? cleanedModes[0]?.name)
          : undefined;

      const saved = this.ctx.engine.saveProfile({
        id: profile?.id,
        category: categoryField.select.value as DeviceCategory,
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
        dmxModes: currentKind === 'fixture' ? cleanedModes : undefined,
        defaultDmxMode: defaultModeName,
        fixtureShape:
          currentKind === 'fixture' ? (shapeSelect.select.value as FixtureShapeKind) : undefined,
        builtIn: profile?.builtIn
      });

      this.editingProfileId = null;
      this.profileEditorDetails.open = false;
      this.renderProfileEditorForm(null);
      this.renderProfileList();
      this.ctx.showToast(`Saved Device Profile "${saved.make} ${saved.model}".`, 'success');
    };

    const formContent = h(
      'div',
      { className: 'av-stack-sm' },
      h('div', { className: 'av-grid-2' }, kindSelect.root, categoryField.root),
      h('div', { className: 'av-grid-2' }, makeField.root, modelField.root),
      defaultRoleField.root,
      h('div', { className: 'av-grid-2' }, wattageField.root, weightField.root),
      colorRow,
      equipmentSection,
      fixtureSection,
      h(
        'div',
        { className: 'av-row' },
        h(
          'button',
          {
            className: 'av-btn av-btn-primary av-btn-block',
            onClick: handleSaveProfile
          },
          profile ? 'Save Profile Changes' : 'Create Device Profile'
        ),
        h(
          'button',
          {
            className: 'av-btn',
            onClick: () => {
              this.editingProfileId = null;
              this.profileEditorDetails.open = false;
              this.renderProfileEditorForm(null);
            }
          },
          'Cancel'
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

  private buildQuickBlockBuilder(): HTMLDetailsElement {
    const roleField = createTextField({
      label: 'Role *',
      placeholder: 'e.g. Camera CCU 1'
    });
    const makeField = createTextField({
      label: 'Make',
      placeholder: 'e.g. Sony'
    });
    const modelField = createTextField({
      label: 'Model',
      placeholder: 'e.g. HDCU-3500'
    });
    const wattageField = createTextField({
      label: 'Wattage',
      type: 'number',
      min: 0,
      step: 'any',
      unitHint: 'W',
      value: '0'
    });
    const weightField = createTextField({
      label: 'Weight',
      type: 'number',
      min: 0,
      step: 'any',
      value: '0'
    });
    const ipField = createTextField({
      label: 'IP Address',
      placeholder: 'Optional IPv4'
    });

    const laneColorId = uid('av-qb-color');
    const laneColorPicker = h('input', {
      id: laneColorId,
      type: 'color',
      className: 'av-color-picker',
      value: '#e2e8f0'
    });

    const portsInId = uid('av-qb-in');
    const portsInArea = h('textarea', {
      id: portsInId,
      className: 'av-textarea',
      rows: 2,
      placeholder: 'e.g. SMPTE Fiber, Ref In, Intercom'
    });

    const portsOutId = uid('av-qb-out');
    const portsOutArea = h('textarea', {
      id: portsOutId,
      className: 'av-textarea',
      rows: 2,
      placeholder: 'e.g. 4x 12G-SDI Out, Return'
    });

    const categorySelect = createSelectField({
      label: 'Catalog Category',
      options: [
        { value: 'video', label: 'Video' },
        { value: 'audio', label: 'Audio' },
        { value: 'lighting', label: 'Lighting' },
        { value: 'network', label: 'Network' },
        { value: 'other', label: 'Other' }
      ],
      value: 'video'
    });
    categorySelect.root.hidden = true;

    const saveToCatalogCheck = createCheckboxField({
      label: 'Also save to Device Catalog',
      checked: false,
      onChange: (checked) => {
        categorySelect.root.hidden = !checked;
      }
    });

    const handleBuild = (): void => {
      roleField.clearError();
      ipField.clearError();
      const role = roleField.input.value.trim();
      const rawIp = ipField.input.value.trim();
      let hasErr = false;
      if (!role) {
        roleField.setError('Role is required to generate an Equipment block.');
        hasErr = true;
      }
      if (rawIp && !isValidIpv4(rawIp)) {
        ipField.setError('Enter a valid IPv4 address (e.g. 192.168.1.10).');
        hasErr = true;
      }
      if (hasErr) {
        return;
      }

      const buildInput: CustomEquipmentBuildInput = {
        role,
        make: makeField.input.value.trim() || 'Custom',
        model: modelField.input.value.trim() || role,
        wattage: Math.max(0, Number(wattageField.input.value) || 0),
        weight: Math.max(0, Number(weightField.input.value) || 0),
        ip: rawIp || undefined,
        laneColor: laneColorPicker.value,
        portsInText: portsInArea.value,
        portsOutText: portsOutArea.value,
        saveToCatalog: saveToCatalogCheck.input.checked,
        category: categorySelect.select.value as DeviceCategory
      };

      this.ctx.engine.buildCustomEquipmentBlock(buildInput);
      this.ctx.refreshHeaderAudit();
      this.renderProfileList();
      this.ctx.showToast(`Placed custom Equipment "${role}".`, 'success');
    };

    const body = h(
      'div',
      { className: 'av-disclosure-body av-stack-sm' },
      roleField.root,
      h('div', { className: 'av-grid-2' }, makeField.root, modelField.root),
      h('div', { className: 'av-grid-2' }, wattageField.root, weightField.root),
      h(
        'div',
        { className: 'av-row', style: { alignItems: 'flex-end' } },
        h('div', { style: { flex: '1 1 auto' } }, ipField.root),
        h(
          'div',
          { className: 'av-field' },
          h('label', { htmlFor: laneColorId, className: 'av-label' }, 'Color'),
          laneColorPicker
        )
      ),
      h(
        'div',
        { className: 'av-field' },
        h('label', { htmlFor: portsInId, className: 'av-label' }, 'Input Ports'),
        portsInArea
      ),
      h(
        'div',
        { className: 'av-field' },
        h('label', { htmlFor: portsOutId, className: 'av-label' }, 'Output Ports'),
        portsOutArea
      ),
      saveToCatalogCheck.root,
      categorySelect.root,
      h(
        'button',
        {
          className: 'av-btn av-btn-primary av-btn-block',
          onClick: handleBuild
        },
        'Build & Place Equipment'
      )
    );

    return h(
      'details',
      { className: 'av-disclosure' },
      h('summary', null, 'Custom Quick Block Builder'),
      body
    );
  }

  private buildCatalogFooter(): HTMLElement {
    const modeSelectId = uid('av-cat-import-mode');
    const modeSelect = h(
      'select',
      {
        id: modeSelectId,
        className: 'av-select',
        style: { width: 'auto', fontSize: '11px', padding: '4px 6px' },
        aria: { label: 'Catalog JSON import mode' },
        onChange: () => {
          this.importMode = modeSelect.value === 'replace' ? 'replace' : 'merge';
        }
      },
      h('option', { value: 'merge', selected: true }, 'Merge'),
      h('option', { value: 'replace' }, 'Replace')
    );

    const resetBtn = h(
      'button',
      {
        className: 'av-btn av-btn-sm',
        onClick: () => {
          if (!this.confirmResetPending) {
            this.confirmResetPending = true;
            resetBtn.textContent = 'Confirm Reset?';
            resetBtn.classList.add('av-btn-danger');
            setTimeout(() => {
              if (this.confirmResetPending) {
                this.confirmResetPending = false;
                resetBtn.textContent = 'Reset Built-ins';
                resetBtn.classList.remove('av-btn-danger');
              }
            }, 3500);
            return;
          }
          this.confirmResetPending = false;
          resetBtn.textContent = 'Reset Built-ins';
          resetBtn.classList.remove('av-btn-danger');
          this.ctx.engine.resetBuiltInProfiles();
          this.renderProfileList();
          this.ctx.showToast('Built-in Device Profiles restored.', 'success');
        }
      },
      'Reset Built-ins'
    );

    return h(
      'div',
      { className: 'av-card av-stack-sm' },
      h('div', { className: 'av-label' }, 'Catalog Management'),
      h(
        'div',
        { className: 'av-row-wrap' },
        modeSelect,
        h(
          'button',
          {
            className: 'av-btn av-btn-sm',
            onClick: async () => {
              const picked = await pickJsonFile();
              if (!picked) return;
              try {
                const res = this.ctx.engine.importCatalogJson(picked.text, this.importMode);
                this.renderProfileList();
                this.ctx.showToast(
                  `Imported ${res.imported} Device Profile${res.imported === 1 ? '' : 's'} from ${picked.filename}.`,
                  'success'
                );
              } catch (err) {
                const msg = err instanceof Error ? err.message : 'Invalid catalog JSON file.';
                this.ctx.showToast(`Import failed: ${msg}`, 'error');
              }
            }
          },
          'Import JSON'
        ),
        h(
          'button',
          {
            className: 'av-btn av-btn-sm',
            onClick: () => {
              const json = this.ctx.engine.exportCatalogJson();
              downloadTextFile(
                'drawio-av-catalog.json',
                json,
                'application/json;charset=utf-8;'
              );
              this.ctx.showToast('Exported Device Catalog JSON.', 'success');
            }
          },
          'Export JSON'
        ),
        resetBtn
      )
    );
  }
}
