export const AV_PANEL_WIDTH = 312;
export const AV_STYLE_ID = 'drawio-av-dock-styles';

export const AV_STYLESHEET = `
.av-dock-panel {
  --av-panel-width: ${AV_PANEL_WIDTH}px;
  --av-bg-panel: #f8fafc;
  --av-bg-surface: #ffffff;
  --av-bg-subtle: #f1f5f9;
  --av-bg-hover: #e2e8f0;
  --av-bg-input: #ffffff;
  --av-border: #cbd5e1;
  --av-border-subtle: #e2e8f0;
  --av-border-strong: #94a3b8;
  --av-text: #0f172a;
  --av-text-muted: #475569;
  --av-accent: #1d4ed8;
  --av-accent-hover: #1e40af;
  --av-accent-soft: #dbeafe;
  --av-accent-text: #1e3a8a;
  --av-success-bg: #dcfce7;
  --av-success-border: #86efac;
  --av-success-text: #166534;
  --av-warning-bg: #fef3c7;
  --av-warning-border: #fcd34d;
  --av-warning-text: #92400e;
  --av-danger-bg: #fee2e2;
  --av-danger-border: #fca5a5;
  --av-danger-text: #991b1b;
  --av-danger-btn: #b91c1c;
  --av-danger-btn-hover: #991b1b;
  --av-focus-ring: #2563eb;
  --av-shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.06);

  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: var(--av-panel-width);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  background: var(--av-bg-panel);
  color: var(--av-text);
  border-left: 1px solid var(--av-border);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 12px;
  line-height: 1.4;
  z-index: 4;
  user-select: none;
  overflow: hidden;
}

html.geDarkMode .av-dock-panel,
body.geDarkMode .av-dock-panel,
.geDarkMode .av-dock-panel {
  --av-bg-panel: #1e2024;
  --av-bg-surface: #26292f;
  --av-bg-subtle: #2f333b;
  --av-bg-hover: #383d47;
  --av-bg-input: #1b1d21;
  --av-border: #3f4552;
  --av-border-subtle: #323741;
  --av-border-strong: #5a6275;
  --av-text: #f1f5f9;
  --av-text-muted: #cbd5e1;
  --av-accent: #2563eb;
  --av-accent-hover: #3b82f6;
  --av-accent-soft: rgba(59, 130, 246, 0.22);
  --av-accent-text: #93c5fd;
  --av-success-bg: rgba(22, 163, 74, 0.2);
  --av-success-border: #15803d;
  --av-success-text: #86efac;
  --av-warning-bg: rgba(217, 119, 6, 0.22);
  --av-warning-border: #b45309;
  --av-warning-text: #fde68a;
  --av-danger-bg: rgba(220, 38, 38, 0.22);
  --av-danger-border: #b91c1c;
  --av-danger-text: #fca5a5;
  --av-danger-btn: #dc2626;
  --av-danger-btn-hover: #ef4444;
  --av-focus-ring: #60a5fa;
  --av-shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.28);
}

.geEditor.av-has-open-dock {
  --av-panel-width: ${AV_PANEL_WIDTH}px;
  grid-template-columns: min-content min-content 1fr min-content min-content;
}

.geEditor > .av-dock-panel {
  position: relative;
  top: auto;
  right: auto;
  bottom: auto;
  height: 100%;
  min-height: 0;
  min-width: 0;
  grid-column: 5;
  grid-row: 3;
  z-index: 2;
}

.geEditor.geSketch.av-has-open-dock > .geToolbarContainer[style*="right: 12px"],
.geEditor.geSketch.av-has-open-dock > .geToolbarContainer[style*="right:12px"] {
  right: calc(${AV_PANEL_WIDTH}px + 12px) !important;
}

.av-dock-panel[hidden] {
  display: none !important;
}

.av-dock-panel *,
.av-dock-panel *::before,
.av-dock-panel *::after {
  box-sizing: border-box;
}

.av-dock-panel :focus-visible {
  outline: 2px solid var(--av-focus-ring);
  outline-offset: 1px;
}

/* Header */
.av-dock-panel .av-header {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 10px;
  background: var(--av-bg-surface);
  border-bottom: 1px solid var(--av-border);
}

.av-dock-panel .av-header-brand {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}

.av-dock-panel .av-header-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--av-text);
  white-space: nowrap;
}

.av-dock-panel .av-header-hint {
  font-size: 10px;
  color: var(--av-text-muted);
  white-space: nowrap;
}

.av-dock-panel .av-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.av-dock-panel .av-audit-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  border: 1px solid transparent;
  cursor: pointer;
  background: var(--av-success-bg);
  border-color: var(--av-success-border);
  color: var(--av-success-text);
  line-height: 1.3;
}

.av-dock-panel .av-audit-pill.is-warning {
  background: var(--av-warning-bg);
  border-color: var(--av-warning-border);
  color: var(--av-warning-text);
}

.av-dock-panel .av-audit-pill.is-error {
  background: var(--av-danger-bg);
  border-color: var(--av-danger-border);
  color: var(--av-danger-text);
}

/* Tab Bar */
.av-dock-panel .av-tablist {
  flex: 0 0 auto;
  display: flex;
  align-items: stretch;
  background: var(--av-bg-surface);
  border-bottom: 1px solid var(--av-border);
  padding: 0 2px;
}

.av-dock-panel .av-tab {
  flex: 1 1 0;
  min-width: 0;
  appearance: none;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--av-text-muted);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  padding: 8px 2px 7px;
  text-align: center;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.12s ease, background-color 0.12s ease, border-color 0.12s ease;
}

.av-dock-panel .av-tab:hover {
  color: var(--av-text);
  background: var(--av-bg-subtle);
}

.av-dock-panel .av-tab[aria-selected="true"] {
  color: var(--av-accent-text);
  border-bottom-color: var(--av-focus-ring);
  background: var(--av-accent-soft);
}

/* Toast / Status Feedback Bar */
.av-dock-panel .av-toast-bar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  font-size: 11px;
  font-weight: 500;
  border-bottom: 1px solid var(--av-border);
  background: var(--av-success-bg);
  color: var(--av-success-text);
}

.av-dock-panel .av-toast-bar[hidden] {
  display: none !important;
}

.av-dock-panel .av-toast-bar.is-warning {
  background: var(--av-warning-bg);
  color: var(--av-warning-text);
  border-bottom-color: var(--av-warning-border);
}

.av-dock-panel .av-toast-bar.is-error {
  background: var(--av-danger-bg);
  color: var(--av-danger-text);
  border-bottom-color: var(--av-danger-border);
}

.av-dock-panel .av-toast-msg {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

/* Scrollable Tab Viewport */
.av-dock-panel .av-tabpanel-viewport {
  flex: 1 1 auto;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 10px;
  scroll-behavior: smooth;
}

.av-dock-panel .av-tabpanel[hidden] {
  display: none !important;
}

.av-dock-panel .av-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.av-dock-panel .av-stack-sm {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* Cards & Disclosures */
.av-dock-panel .av-card {
  background: var(--av-bg-surface);
  border: 1px solid var(--av-border);
  border-radius: 6px;
  padding: 10px;
  box-shadow: var(--av-shadow-sm);
}

.av-dock-panel .av-card.is-highlighted {
  border-color: var(--av-focus-ring);
}

.av-dock-panel .av-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 8px;
}

.av-dock-panel .av-card-title {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  color: var(--av-text);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.av-dock-panel .av-card-subtitle {
  margin: 0 0 8px;
  font-size: 11px;
  color: var(--av-text-muted);
}

.av-dock-panel details.av-disclosure {
  background: var(--av-bg-surface);
  border: 1px solid var(--av-border);
  border-radius: 6px;
  box-shadow: var(--av-shadow-sm);
  overflow: hidden;
}

.av-dock-panel details.av-disclosure > summary {
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 10px;
  font-size: 12px;
  font-weight: 700;
  color: var(--av-text);
  cursor: pointer;
  background: var(--av-bg-surface);
}

.av-dock-panel details.av-disclosure > summary::-webkit-details-marker {
  display: none;
}

.av-dock-panel details.av-disclosure > summary::after {
  content: "▸";
  font-size: 11px;
  color: var(--av-text-muted);
  transition: transform 0.15s ease;
}

.av-dock-panel details.av-disclosure[open] > summary {
  border-bottom: 1px solid var(--av-border-subtle);
  background: var(--av-bg-subtle);
}

.av-dock-panel details.av-disclosure[open] > summary::after {
  transform: rotate(90deg);
}

.av-dock-panel .av-disclosure-body {
  padding: 10px;
}

/* Forms & Inputs */
.av-dock-panel .av-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.av-dock-panel .av-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.av-dock-panel .av-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.av-dock-panel .av-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.av-dock-panel .av-row-between {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.av-dock-panel .av-row-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.av-dock-panel .av-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--av-text-muted);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.av-dock-panel .av-input,
.av-dock-panel .av-select,
.av-dock-panel .av-textarea {
  width: 100%;
  min-width: 0;
  padding: 5px 7px;
  border-radius: 4px;
  border: 1px solid var(--av-border);
  background: var(--av-bg-input);
  color: var(--av-text);
  font-family: inherit;
  font-size: 12px;
  line-height: 1.35;
}

.av-dock-panel .av-textarea {
  resize: vertical;
  min-height: 52px;
}

.av-dock-panel .av-input::placeholder,
.av-dock-panel .av-textarea::placeholder {
  color: var(--av-text-muted);
  opacity: 0.78;
}

.av-dock-panel .av-input.is-mixed,
.av-dock-panel .av-select.is-mixed {
  border-style: dashed;
  border-color: var(--av-warning-border);
  background: var(--av-bg-subtle);
}

.av-dock-panel .av-input.is-mixed::placeholder {
  font-style: italic;
  color: var(--av-warning-text);
  opacity: 0.95;
}

.av-dock-panel .av-input.is-invalid,
.av-dock-panel .av-select.is-invalid {
  border-color: var(--av-danger-btn);
}

.av-dock-panel .av-field-error {
  font-size: 11px;
  color: var(--av-danger-text);
  min-height: 0;
}

.av-dock-panel .av-field-error[hidden] {
  display: none !important;
}

.av-dock-panel .av-field-hint {
  font-size: 10px;
  color: var(--av-text-muted);
}

.av-dock-panel .av-checkbox-row {
  display: flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  font-size: 12px;
  color: var(--av-text);
  padding: 2px 0;
}

.av-dock-panel .av-checkbox-row input[type="checkbox"] {
  width: 14px;
  height: 14px;
  margin: 0;
  cursor: pointer;
  accent-color: var(--av-accent);
  flex-shrink: 0;
}

.av-dock-panel .av-color-control {
  display: flex;
  align-items: center;
  gap: 6px;
}

.av-dock-panel .av-color-picker {
  width: 28px;
  height: 26px;
  padding: 1px;
  border: 1px solid var(--av-border);
  border-radius: 4px;
  background: var(--av-bg-input);
  cursor: pointer;
  flex-shrink: 0;
}

/* Buttons */
.av-dock-panel .av-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 6px 10px;
  border-radius: 4px;
  border: 1px solid var(--av-border);
  background: var(--av-bg-subtle);
  color: var(--av-text);
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.12s ease, border-color 0.12s ease;
}

.av-dock-panel .av-btn:hover:not(:disabled) {
  background: var(--av-bg-hover);
  border-color: var(--av-border-strong);
}

.av-dock-panel .av-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.av-dock-panel .av-btn-primary {
  background: var(--av-accent);
  border-color: var(--av-accent);
  color: #ffffff;
}

.av-dock-panel .av-btn-primary:hover:not(:disabled) {
  background: var(--av-accent-hover);
  border-color: var(--av-accent-hover);
}

.av-dock-panel .av-btn-danger {
  background: var(--av-danger-bg);
  border-color: var(--av-danger-border);
  color: var(--av-danger-text);
}

.av-dock-panel .av-btn-danger:hover:not(:disabled) {
  background: var(--av-danger-btn);
  border-color: var(--av-danger-btn);
  color: #ffffff;
}

.av-dock-panel .av-btn-ghost {
  background: transparent;
  border-color: transparent;
  color: var(--av-text-muted);
}

.av-dock-panel .av-btn-ghost:hover:not(:disabled) {
  background: var(--av-bg-subtle);
  color: var(--av-text);
}

.av-dock-panel .av-btn-sm {
  padding: 4px 7px;
  font-size: 11px;
}

.av-dock-panel .av-btn-icon {
  width: 24px;
  height: 24px;
  padding: 0;
  font-size: 13px;
  flex-shrink: 0;
}

.av-dock-panel .av-btn-block {
  width: 100%;
}

/* Chips, Badges & Swatches */
.av-dock-panel .av-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid var(--av-border);
  background: var(--av-bg-surface);
  color: var(--av-text-muted);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.av-dock-panel .av-chip:hover {
  background: var(--av-bg-hover);
  color: var(--av-text);
}

.av-dock-panel .av-chip.is-active,
.av-dock-panel .av-chip[aria-pressed="true"] {
  background: var(--av-accent-soft);
  border-color: var(--av-focus-ring);
  color: var(--av-accent-text);
}

.av-dock-panel .av-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 700;
  border: 1px solid var(--av-border);
  background: var(--av-bg-subtle);
  color: var(--av-text-muted);
  white-space: nowrap;
}

.av-dock-panel .av-badge-success {
  background: var(--av-success-bg);
  border-color: var(--av-success-border);
  color: var(--av-success-text);
}

.av-dock-panel .av-badge-warning {
  background: var(--av-warning-bg);
  border-color: var(--av-warning-border);
  color: var(--av-warning-text);
}

.av-dock-panel .av-badge-error {
  background: var(--av-danger-bg);
  border-color: var(--av-danger-border);
  color: var(--av-danger-text);
}

.av-dock-panel .av-badge-info {
  background: var(--av-accent-soft);
  border-color: var(--av-focus-ring);
  color: var(--av-accent-text);
}

.av-dock-panel .av-swatch {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1px solid rgba(15, 23, 42, 0.28);
  flex-shrink: 0;
}

/* Empty States & Banners */
.av-dock-panel .av-empty-state {
  padding: 16px 12px;
  text-align: center;
  border: 1px dashed var(--av-border-strong);
  border-radius: 6px;
  background: var(--av-bg-surface);
  color: var(--av-text-muted);
}

.av-dock-panel .av-empty-title {
  margin: 0 0 4px;
  font-size: 12px;
  font-weight: 700;
  color: var(--av-text);
}

.av-dock-panel .av-empty-desc {
  margin: 0 0 10px;
  font-size: 11px;
  color: var(--av-text-muted);
}

.av-dock-panel .av-banner {
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid var(--av-border);
  background: var(--av-bg-subtle);
  font-size: 11px;
  color: var(--av-text);
}

.av-dock-panel .av-banner-success {
  background: var(--av-success-bg);
  border-color: var(--av-success-border);
  color: var(--av-success-text);
}

.av-dock-panel .av-banner-warning {
  background: var(--av-warning-bg);
  border-color: var(--av-warning-border);
  color: var(--av-warning-text);
}

/* Interactive Rows: Ports, Catalog, Cable Summary, Audits */
.av-dock-panel .av-port-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.av-dock-panel .av-port-row .av-input {
  padding: 3px 6px;
  font-size: 11px;
}

.av-dock-panel .av-profile-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 9px;
  border: 1px solid var(--av-border);
  border-left-width: 4px;
  border-radius: 6px;
  background: var(--av-bg-surface);
}

.av-dock-panel .av-profile-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--av-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.av-dock-panel .av-profile-meta {
  font-size: 11px;
  color: var(--av-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.av-dock-panel .av-summary-group {
  border: 1px solid var(--av-border-subtle);
  border-radius: 5px;
  overflow: hidden;
  background: var(--av-bg-surface);
}

.av-dock-panel .av-summary-header,
.av-dock-panel .av-summary-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  border: none;
  background: transparent;
  color: var(--av-text);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.av-dock-panel .av-summary-header {
  padding: 6px 8px;
  font-size: 12px;
  font-weight: 700;
  background: var(--av-bg-subtle);
}

.av-dock-panel .av-summary-row {
  padding: 4px 8px 4px 20px;
  font-size: 11px;
  color: var(--av-text-muted);
  border-top: 1px solid var(--av-border-subtle);
}

.av-dock-panel .av-summary-header:hover,
.av-dock-panel .av-summary-row:hover {
  background: var(--av-bg-hover);
  color: var(--av-text);
}

.av-dock-panel .av-audit-item {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 7px 9px;
  border-radius: 5px;
  border: 1px solid var(--av-border);
  background: var(--av-bg-surface);
  color: var(--av-text);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.av-dock-panel .av-audit-item:hover {
  background: var(--av-bg-subtle);
  border-color: var(--av-border-strong);
}

.av-dock-panel .av-audit-item.is-error {
  border-left: 3px solid var(--av-danger-btn);
}

.av-dock-panel .av-audit-item.is-warning {
  border-left: 3px solid var(--av-warning-border);
}

.av-dock-panel .av-audit-msg {
  font-size: 11px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.av-dock-panel .av-truncate {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.av-dock-panel .av-divider {
  border: none;
  border-top: 1px solid var(--av-border-subtle);
  margin: 4px 0;
}
`;

export function injectAvStyles(doc: Document = document): HTMLStyleElement {
  const existing = doc.getElementById(AV_STYLE_ID);
  if (existing instanceof HTMLStyleElement) {
    if (existing.textContent !== AV_STYLESHEET) {
      existing.textContent = AV_STYLESHEET;
    }
    return existing;
  }

  const styleEl = doc.createElement('style');
  styleEl.id = AV_STYLE_ID;
  styleEl.textContent = AV_STYLESHEET;
  (doc.head ?? doc.documentElement).appendChild(styleEl);
  return styleEl;
}
