export type DomChild = Node | string | number | boolean | null | undefined | DomChild[];

export interface DomAttrs {
  id?: string;
  className?: string;
  title?: string;
  style?: Partial<CSSStyleDeclaration> | string;
  hidden?: boolean;
  tabIndex?: number;
  role?: string;
  htmlFor?: string;
  type?: string;
  name?: string;
  value?: string;
  placeholder?: string;
  checked?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  selected?: boolean;
  min?: string | number;
  max?: string | number;
  step?: string | number;
  rows?: number;
  accept?: string;
  open?: boolean;
  dataset?: Record<string, string | undefined>;
  aria?: Record<string, string | boolean | undefined>;
  onClick?: (ev: MouseEvent) => void;
  onInput?: (ev: Event) => void;
  onChange?: (ev: Event) => void;
  onKeyDown?: (ev: KeyboardEvent) => void;
  onFocus?: (ev: FocusEvent) => void;
  onBlur?: (ev: FocusEvent) => void;
  onSubmit?: (ev: SubmitEvent) => void;
}

let idCounter = 0;

export function uid(prefix = 'av-ui'): string {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

function appendChildren(parent: Node, children: DomChild[]): void {
  for (const child of children) {
    if (child === null || child === undefined || typeof child === 'boolean') {
      continue;
    }
    if (Array.isArray(child)) {
      appendChildren(parent, child);
    } else if (child instanceof Node) {
      parent.appendChild(child);
    } else {
      parent.appendChild(document.createTextNode(String(child)));
    }
  }
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: DomAttrs | null,
  ...children: DomChild[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);

  if (attrs) {
    if (attrs.id !== undefined) element.id = attrs.id;
    if (attrs.className !== undefined) element.className = attrs.className;
    if (attrs.title !== undefined) element.title = attrs.title;
    if (attrs.hidden !== undefined) element.hidden = attrs.hidden;
    if (attrs.tabIndex !== undefined) element.tabIndex = attrs.tabIndex;
    if (attrs.role !== undefined) element.setAttribute('role', attrs.role);

    if (attrs.style !== undefined) {
      if (typeof attrs.style === 'string') {
        element.style.cssText = attrs.style;
      } else {
        Object.assign(element.style, attrs.style);
      }
    }

    if (attrs.htmlFor !== undefined && element instanceof HTMLLabelElement) {
      element.htmlFor = attrs.htmlFor;
    }
    if (attrs.open !== undefined && element instanceof HTMLDetailsElement) {
      element.open = attrs.open;
    }

    if (
      element instanceof HTMLInputElement ||
      element instanceof HTMLSelectElement ||
      element instanceof HTMLTextAreaElement ||
      element instanceof HTMLButtonElement ||
      element instanceof HTMLOptionElement
    ) {
      if (attrs.disabled !== undefined && !(element instanceof HTMLOptionElement)) {
        element.disabled = attrs.disabled;
      }
      if (attrs.name !== undefined && !(element instanceof HTMLOptionElement)) {
        element.name = attrs.name;
      }
    }

    if (element instanceof HTMLButtonElement) {
      element.type = (attrs.type as 'button' | 'submit' | 'reset' | undefined) ?? 'button';
    } else if (element instanceof HTMLInputElement && attrs.type !== undefined) {
      element.type = attrs.type;
    }

    if (
      element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement ||
      element instanceof HTMLSelectElement ||
      element instanceof HTMLOptionElement
    ) {
      if (attrs.value !== undefined) {
        element.value = attrs.value;
      }
    }

    if (element instanceof HTMLInputElement) {
      if (attrs.placeholder !== undefined) element.placeholder = attrs.placeholder;
      if (attrs.checked !== undefined) element.checked = attrs.checked;
      if (attrs.readOnly !== undefined) element.readOnly = attrs.readOnly;
      if (attrs.required !== undefined) element.required = attrs.required;
      if (attrs.min !== undefined) element.min = String(attrs.min);
      if (attrs.max !== undefined) element.max = String(attrs.max);
      if (attrs.step !== undefined) element.step = String(attrs.step);
      if (attrs.accept !== undefined) element.accept = attrs.accept;
    }

    if (element instanceof HTMLTextAreaElement) {
      if (attrs.placeholder !== undefined) element.placeholder = attrs.placeholder;
      if (attrs.readOnly !== undefined) element.readOnly = attrs.readOnly;
      if (attrs.required !== undefined) element.required = attrs.required;
      if (attrs.rows !== undefined) element.rows = attrs.rows;
    }

    if (element instanceof HTMLOptionElement && attrs.selected !== undefined) {
      element.selected = attrs.selected;
    }

    if (attrs.dataset) {
      for (const [k, v] of Object.entries(attrs.dataset)) {
        if (v !== undefined) {
          element.dataset[k] = v;
        }
      }
    }

    if (attrs.aria) {
      for (const [k, v] of Object.entries(attrs.aria)) {
        if (v !== undefined) {
          element.setAttribute(`aria-${k}`, String(v));
        }
      }
    }

    const htmlEl: HTMLElement = element;
    if (attrs.onClick) htmlEl.addEventListener('click', attrs.onClick);
    if (attrs.onInput) htmlEl.addEventListener('input', attrs.onInput);
    if (attrs.onChange) htmlEl.addEventListener('change', attrs.onChange);
    if (attrs.onKeyDown) htmlEl.addEventListener('keydown', attrs.onKeyDown);
    if (attrs.onFocus) htmlEl.addEventListener('focus', attrs.onFocus);
    if (attrs.onBlur) htmlEl.addEventListener('blur', attrs.onBlur);
    if (attrs.onSubmit && element instanceof HTMLFormElement) {
      element.addEventListener('submit', attrs.onSubmit);
    }
  }

  appendChildren(element, children);
  return element;
}

export const el = h;

export function clearChildren(node: HTMLElement): void {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export interface TextFieldOptions {
  label: string;
  value?: string;
  placeholder?: string;
  type?: 'text' | 'number' | 'search';
  min?: number;
  max?: number;
  step?: number | 'any';
  mixed?: boolean;
  mixedPlaceholder?: string;
  allowClearMixed?: boolean;
  onClearMixed?: () => void;
  unitHint?: string;
  hint?: string;
  onInput?: (value: string) => void;
  onEnter?: (value: string) => void;
  onEscape?: () => void;
}

export interface TextFieldHandle {
  root: HTMLDivElement;
  input: HTMLInputElement;
  errorEl: HTMLDivElement;
  setError: (message: string) => void;
  clearError: () => void;
}

export const MIXED_PLACEHOLDER = '(Mixed — leave blank to keep)';

export function createTextField(opts: TextFieldOptions): TextFieldHandle {
  const inputId = uid('av-input');
  const errorId = `${inputId}-err`;
  const isMixed = Boolean(opts.mixed);
  const defaultPlaceholder = opts.placeholder ?? '';
  const initialPlaceholder = isMixed
    ? (opts.mixedPlaceholder ?? MIXED_PLACEHOLDER)
    : defaultPlaceholder;

  const errorEl = h('div', {
    id: errorId,
    className: 'av-field-error',
    role: 'alert',
    hidden: true
  });

  const input = h('input', {
    id: inputId,
    type: opts.type ?? 'text',
    className: isMixed ? 'av-input is-mixed' : 'av-input',
    value: isMixed ? '' : (opts.value ?? ''),
    placeholder: initialPlaceholder,
    min: opts.min,
    max: opts.max,
    step: opts.step,
    aria: { describedby: errorId },
    onInput: () => {
      input.classList.remove('is-mixed', 'is-invalid');
      input.placeholder = isMixed ? initialPlaceholder : defaultPlaceholder;
      errorEl.hidden = true;
      opts.onInput?.(input.value);
    },
    onKeyDown: (ev) => {
      if (ev.isComposing) return;
      if (ev.key === 'Enter' && opts.onEnter) {
        ev.preventDefault();
        opts.onEnter(input.value);
      } else if (ev.key === 'Escape') {
        ev.stopPropagation();
        if (opts.onEscape) {
          opts.onEscape();
        } else {
          input.blur();
        }
      }
    }
  });

  const clearMixedBtn =
    isMixed && opts.allowClearMixed
      ? h(
          'button',
          {
            className: 'av-btn av-btn-sm',
            title: `Clear ${opts.label} across all selected items`,
            aria: { label: `Clear ${opts.label}` },
            onClick: () => {
              input.value = '';
              input.classList.remove('is-mixed', 'is-invalid');
              input.placeholder = '(Cleared — click Apply)';
              errorEl.hidden = true;
              opts.onClearMixed?.();
            }
          },
          'Clear'
        )
      : null;

  const labelEl = h(
    'label',
    { htmlFor: inputId, className: 'av-label' },
    h('span', null, opts.label),
    opts.unitHint ? h('span', { className: 'av-field-hint' }, opts.unitHint) : null
  );

  const root = h(
    'div',
    { className: 'av-field' },
    labelEl,
    clearMixedBtn ? h('div', { className: 'av-row' }, input, clearMixedBtn) : input,
    opts.hint ? h('div', { className: 'av-field-hint' }, opts.hint) : null,
    errorEl
  );

  return {
    root,
    input,
    errorEl,
    setError(message: string) {
      input.classList.add('is-invalid');
      errorEl.textContent = message;
      errorEl.hidden = false;
    },
    clearError() {
      input.classList.remove('is-invalid');
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
  };
}

export interface SelectOptionItem {
  value: string;
  label: string;
}

export interface SelectFieldOptions {
  label: string;
  options: SelectOptionItem[];
  value?: string;
  mixed?: boolean;
  mixedLabel?: string;
  onChange?: (value: string) => void;
}

export interface SelectFieldHandle {
  root: HTMLDivElement;
  select: HTMLSelectElement;
}

export function createSelectField(opts: SelectFieldOptions): SelectFieldHandle {
  const selectId = uid('av-select');
  const isMixed = Boolean(opts.mixed);
  const MIXED_SENTINEL = '__av_mixed__';

  const optionNodes: HTMLOptionElement[] = [];
  if (isMixed) {
    optionNodes.push(
      h(
        'option',
        { value: MIXED_SENTINEL, selected: true },
        opts.mixedLabel ?? '(Mixed — keep current)'
      )
    );
  }

  for (const item of opts.options) {
    optionNodes.push(
      h(
        'option',
        {
          value: item.value,
          selected: !isMixed && opts.value === item.value
        },
        item.label
      )
    );
  }

  const select = h(
    'select',
    {
      id: selectId,
      className: isMixed ? 'av-select is-mixed' : 'av-select',
      onChange: () => {
        if (select.value !== MIXED_SENTINEL) {
          select.classList.remove('is-mixed');
          opts.onChange?.(select.value);
        }
      },
      onKeyDown: (ev) => {
        if (ev.key === 'Escape') {
          ev.stopPropagation();
          select.blur();
        }
      }
    },
    optionNodes
  );

  if (!isMixed && opts.value !== undefined) {
    select.value = opts.value;
  }

  const root = h(
    'div',
    { className: 'av-field' },
    h('label', { htmlFor: selectId, className: 'av-label' }, opts.label),
    select
  );

  return { root, select };
}

export interface CheckboxFieldOptions {
  label: string;
  checked?: boolean;
  indeterminate?: boolean;
  onChange?: (checked: boolean) => void;
}

export interface CheckboxFieldHandle {
  root: HTMLLabelElement;
  input: HTMLInputElement;
}

export function createCheckboxField(opts: CheckboxFieldOptions): CheckboxFieldHandle {
  const inputId = uid('av-check');
  const input = h('input', {
    id: inputId,
    type: 'checkbox',
    checked: Boolean(opts.checked),
    onChange: () => {
      input.indeterminate = false;
      opts.onChange?.(input.checked);
    }
  });
  if (opts.indeterminate) {
    input.indeterminate = true;
  }

  const root = h(
    'label',
    { htmlFor: inputId, className: 'av-checkbox-row' },
    input,
    h('span', null, opts.label)
  );

  return { root, input };
}

export function bindKeyboardFormActions(
  container: HTMLElement,
  handlers: { onSubmit?: () => void; onCancel?: () => void }
): void {
  container.addEventListener('keydown', (ev: KeyboardEvent) => {
    if (ev.isComposing) return;
    const target = ev.target;
    if (
      ev.key === 'Enter' &&
      handlers.onSubmit &&
      target instanceof HTMLInputElement &&
      target.type !== 'checkbox' &&
      target.type !== 'color' &&
      target.type !== 'file'
    ) {
      ev.preventDefault();
      handlers.onSubmit();
    } else if (ev.key === 'Escape' && handlers.onCancel) {
      ev.preventDefault();
      ev.stopPropagation();
      handlers.onCancel();
    }
  });
}

export function isInputFocusedWithin(container: HTMLElement): boolean {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !container.contains(active)) {
    return false;
  }
  const tag = active.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    active.isContentEditable
  );
}

export function normalizeHexColor(color: string | undefined, fallback = '#dbeafe'): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  const hex6 = /^#?([0-9a-fA-F]{6})$/.exec(trimmed);
  if (hex6?.[1]) {
    return `#${hex6[1].toLowerCase()}`;
  }
  const hex3 = /^#?([0-9a-fA-F]{3})$/.exec(trimmed);
  if (hex3?.[1]) {
    const [r, g, b] = hex3[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export type HostSaveDataFn = (
  filename: string,
  format: string,
  data: string,
  mimeType?: string,
  base64Encoded?: boolean
) => unknown;

let registeredElectronSaveData: HostSaveDataFn | null = null;

export function setHostSaveDataHandler(fn: HostSaveDataFn | null): void {
  registeredElectronSaveData = fn;
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8;'
): void {
  if (registeredElectronSaveData) {
    const dotIdx = filename.lastIndexOf('.');
    const ext = dotIdx >= 0 ? filename.slice(dotIdx + 1).toLowerCase() : 'txt';
    registeredElectronSaveData(filename, ext, content, mimeType, false);
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = h('a', { style: { display: 'none' } });
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const safeName = filename.toLowerCase().endsWith('.csv') ? filename : `${filename}.csv`;
  const utf8WithBom = csvContent.startsWith('\uFEFF') ? csvContent : `\uFEFF${csvContent}`;
  downloadTextFile(safeName, utf8WithBom, 'text/csv;charset=utf-8;');
}

export function pickJsonFile(): Promise<{ filename: string; text: string } | null> {
  return new Promise((resolve) => {
    const fileInput = h('input', {
      type: 'file',
      accept: '.json,application/json',
      style: { display: 'none' }
    });

    let settled = false;
    const finish = (result: { filename: string; text: string } | null) => {
      if (settled) return;
      settled = true;
      if (fileInput.parentNode) {
        fileInput.parentNode.removeChild(fileInput);
      }
      resolve(result);
    };

    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (!file) {
        finish(null);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        finish({
          filename: file.name,
          text: typeof reader.result === 'string' ? reader.result : ''
        });
      };
      reader.onerror = () => finish(null);
      reader.readAsText(file);
    });

    fileInput.addEventListener('cancel', () => finish(null));

    document.body.appendChild(fileInput);
    fileInput.click();
  });
}
