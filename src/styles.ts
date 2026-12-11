export const STYLE_ID = "lbds-store-styles";

export const CSS = `
.lbds-store {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  color: var(--text-primary);
  font-size: 13px;
}

.lbds-header {
  display: flex;
  flex-shrink: 0;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-secondary);
}

.lbds-header-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.lbds-project {
  overflow: hidden;
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lbds-version {
  color: var(--text-secondary);
  font-size: 12px;
}

.lbds-filters {
  flex-wrap: wrap;
  align-items: flex-end;
}

.lbds-filters .ms-field {
  flex: 1 1 130px;
}

.lbds-filters .lbds-search {
  flex-basis: 100%;
}

.lbds-filters input,
.lbds-filters select {
  width: 100%;
  box-sizing: border-box;
}

.lbds-count {
  flex-shrink: 0;
  margin: 0;
  padding: 8px 16px 0;
  color: var(--text-secondary);
  font-size: 12px;
}

.lbds-message {
  padding: 12px 16px;
}

.lbds-message:empty {
  display: none;
}

.lbds-retry {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.lbds-retry .ms-notice {
  width: 100%;
  box-sizing: border-box;
}

.lbds-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  flex: 1;
  gap: 8px;
  align-content: start;
  min-height: 0;
  padding: 12px 16px;
  overflow: auto;
}

.lbds-list > :not(.lbds-card) {
  grid-column: 1 / -1;
}

.lbds-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.lbds-card-head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.lbds-card-title {
  flex: 1;
  min-width: 0;
  margin: 0;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.lbds-card-meta {
  margin: 0;
  color: var(--text-tertiary);
  font-size: 12px;
}

.lbds-card-description {
  margin: 0;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.lbds-card-description.lbds-muted {
  color: var(--text-tertiary);
  font-style: italic;
}

.lbds-card-label {
  margin: 0;
  color: var(--text-secondary);
}

.lbds-card-note {
  margin: 0;
  color: var(--text-tertiary);
  font-size: 12px;
}

.lbds-card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: auto;
}

.lbds-dialog h3.lbds-dialog-title {
  margin: 0 0 12px;
  color: var(--text-primary);
  font-size: 15px;
}

.lbds-dialog p,
.lbds-dialog ul {
  margin: 0 0 10px;
  color: var(--text-secondary);
}

.lbds-dialog ul {
  padding-left: 20px;
}

.lbds-dialog li {
  margin-bottom: 2px;
}

.lbds-dialog p.lbds-dialog-progress {
  color: var(--accent);
}

.lbds-dialog-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}
`;

/** Injects the panel stylesheet, refreshing it when it is out of date. */
export function ensureStyles(doc: Document): void {
  let style = doc.getElementById(STYLE_ID);
  if (style === null) {
    style = doc.createElement("style");
    style.id = STYLE_ID;
    doc.head.append(style);
  }
  if (style.textContent !== CSS) {
    style.textContent = CSS;
  }
}

/** Removes the panel stylesheet from the document, if present. */
export function removeStyles(doc: Document): void {
  doc.getElementById(STYLE_ID)?.remove();
}
