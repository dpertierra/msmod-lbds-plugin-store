export const STYLE_ID = "lbds-store-styles";

export const CSS = `
.lbds-store-dialog {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.lbds-tabs {
  display: flex;
  flex-shrink: 0;
  gap: 4px;
  padding: 0 12px;
  border-bottom: 1px solid var(--border);
}

.lbds-tab {
  appearance: none;
  padding: 10px 12px;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  cursor: pointer;
}

.lbds-tab:hover {
  color: var(--text-primary);
}

.lbds-tab[aria-selected="true"] {
  border-bottom-color: var(--accent);
  color: var(--text-primary);
}

.lbds-tab:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

.lbds-tabpanel {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.lbds-tabpanel .lbds-store {
  flex: 1;
  min-height: 0;
}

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

.lbds-filters select {
  appearance: none;
  padding-right: 28px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='M2.5 4.5 6 8l3.5-3.5' fill='none' stroke='%23888' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 8px center;
  cursor: pointer;
}

.lbds-store-dialog .ms-field input[list] {
  padding-right: 28px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='M2.5 4.5 6 8l3.5-3.5' fill='none' stroke='%23888' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 8px center;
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
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;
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

.lbds-card-open {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.lbds-card-open:hover,
.lbds-card-open:focus-visible {
  color: var(--accent);
}

.lbds-card-open:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.lbds-card-open::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 6px;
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
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: auto;
}

.lbds-card-actions > .lbds-card-web {
  flex: 0 0 100%;
  justify-content: flex-start;
}

.lbds-my-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.lbds-my-actions > .ms-btn {
  width: 100%;
  justify-content: center;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lbds-my-actions > .ms-btn:last-child:nth-child(odd) {
  grid-column: 1 / -1;
}

.lbds-sheet {
  position: absolute;
  inset: 0;
  overflow: auto;
  padding: 24px 16px;
  background: var(--bg-primary);
  z-index: 1;
}

.lbds-sheet .lbds-dialog {
  max-width: 640px;
  margin: 0 auto;
}

.lbds-sheet.lbds-detail {
  padding: 16px;
  box-sizing: border-box;
}

.lbds-detail-content {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 760px;
  margin: 0 auto;
  color: var(--text-primary);
}

.lbds-detail-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
}

.lbds-detail-header .ms-btn {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
}

.lbds-detail-title {
  margin: 0;
  font-size: 18px;
  overflow-wrap: anywhere;
}

.lbds-detail-meta,
.lbds-detail-description,
.lbds-detail-note {
  margin: 0;
  overflow-wrap: anywhere;
}

.lbds-detail-meta {
  color: var(--text-secondary);
  font-size: 12px;
}

.lbds-detail-note {
  color: var(--text-secondary);
  font-size: 12px;
}

.lbds-detail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.lbds-detail-content img {
  cursor: zoom-in;
}

.lbds-image-viewer {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.82);
  box-sizing: border-box;
}

.lbds-image-viewer figure {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
}

.lbds-image-viewer img {
  display: block;
  max-width: calc(100vw - 64px);
  max-height: 86vh;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-primary);
  cursor: default;
}

.lbds-image-viewer-close {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.65);
  color: #fff;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
}

.lbds-image-viewer-close:hover,
.lbds-image-viewer-close:focus-visible {
  background: rgba(0, 0, 0, 0.85);
}

.lbds-image-viewer-nav {
  position: absolute;
  top: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.65);
  color: #fff;
  cursor: pointer;
  transform: translateY(-50%);
}

.lbds-image-viewer-nav svg {
  display: block;
  width: 22px;
  height: 22px;
}

.lbds-image-viewer-nav:hover,
.lbds-image-viewer-nav:focus-visible {
  background: rgba(0, 0, 0, 0.85);
}

.lbds-image-viewer-prev {
  left: -22px;
}

.lbds-image-viewer-next {
  right: -22px;
}

.lbds-image-viewer-count {
  position: absolute;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  padding: 2px 10px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.65);
  color: #fff;
  font-size: 12px;
}

.lbds-file-image-viewer {
  flex-direction: column;
  gap: 12px;
  overflow: auto;
  padding: 56px 24px;
}

.lbds-file-image-viewer figure {
  max-width: 100%;
}

.lbds-file-viewer-stage {
  display: flex;
  align-items: center;
  justify-content: center;
  max-width: calc(100vw - 96px);
  max-height: calc(100vh - 140px);
  overflow: auto;
}

.lbds-file-image-viewer .lbds-file-viewer-stage img {
  display: block;
  width: auto;
  height: auto;
  max-width: calc(100vw - 128px);
  max-height: calc(100vh - 160px);
  margin: auto;
  border: 1px solid var(--border);
  border-radius: 6px;
  background-color: #f2f2f2;
  background-image: repeating-conic-gradient(#cfcfcf 0% 25%, #f2f2f2 0% 50%);
  background-size: 16px 16px;
  image-rendering: pixelated;
  object-fit: contain;
  cursor: default;
}

.lbds-file-image-viewer:not([data-zoom="fit"]) .lbds-file-viewer-stage img {
  max-width: none;
  max-height: none;
}

.lbds-image-viewer-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.65);
}

.lbds-image-viewer-controls .lbds-image-viewer-count {
  position: static;
  padding: 0;
  background: transparent;
  transform: none;
}

.lbds-image-viewer-controls .lbds-file-zoom .ms-btn {
  border-color: rgba(255, 255, 255, 0.35);
  background: transparent;
  color: #fff;
}

.lbds-image-viewer-controls .lbds-file-zoom .ms-btn[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--bg-primary);
}

.lbds-file-diff-viewer {
  flex-direction: column;
  align-items: stretch;
  justify-content: flex-start;
  gap: 12px;
  padding: 56px 24px 24px;
  box-sizing: border-box;
}

.lbds-file-diff-viewer-toolbar {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding-right: 48px;
}

.lbds-file-diff-viewer-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  color: #fff;
  font-family: ui-monospace, "Cascadia Code", Consolas, monospace;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lbds-file-diff-viewer-toolbar .ms-btn {
  border-color: rgba(255, 255, 255, 0.35);
  background: transparent;
  color: #fff;
}

.lbds-file-diff-viewer-toolbar .ms-btn:hover,
.lbds-file-diff-viewer-toolbar .ms-btn:focus-visible {
  background: rgba(255, 255, 255, 0.15);
}

.lbds-file-diff-viewer-toolbar .lbds-file-diff-layout .ms-btn[aria-pressed="true"] {
  border-color: #fff;
  background: rgba(255, 255, 255, 0.25);
  color: #fff;
}

.lbds-file-diff-viewer-content {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-primary);
  color: var(--text-primary);
}

.lbds-detail-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.lbds-detail-tags li {
  padding: 1px 9px;
  border: 1px solid var(--border);
  border-radius: 999px;
  color: var(--text-secondary);
  font-size: 12px;
}

.lbds-detail-gallery {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 8px;
}

.lbds-detail-gallery img {
  display: block;
  width: 100%;
  height: auto;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--bg-secondary);
}

.lbds-detail-section h3 {
  margin: 0 0 6px;
  color: var(--text-primary);
  font-size: 13px;
}

.lbds-detail-facts {
  display: grid;
  grid-template-columns: minmax(90px, max-content) minmax(0, 1fr);
  gap: 4px 12px;
  margin: 0;
}

.lbds-detail-facts dt {
  color: var(--text-secondary);
}

.lbds-detail-facts dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.lbds-detail-link {
  color: var(--accent);
}

.lbds-detail-plugins {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.lbds-detail-plugin-deps {
  display: block;
  color: var(--text-secondary);
  font-size: 12px;
}

.lbds-detail-html,
.lbds-detail-markdown {
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.lbds-detail-html p,
.lbds-detail-markdown p {
  margin: 0 0 8px;
}

.lbds-detail-html ul,
.lbds-detail-html ol,
.lbds-detail-markdown ul,
.lbds-detail-markdown ol {
  margin: 0 0 8px;
  padding-left: 20px;
}

.lbds-detail-html code,
.lbds-detail-markdown code {
  padding: 1px 4px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: var(--bg-primary);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
}

.lbds-detail-html pre,
.lbds-detail-markdown pre {
  margin: 0 0 8px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--bg-primary);
  overflow: auto;
}

.lbds-detail-html pre code,
.lbds-detail-markdown pre code {
  padding: 0;
  border: none;
  background: transparent;
}

.lbds-detail-html blockquote {
  margin: 0 0 8px;
  padding: 2px 10px;
  border-left: 3px solid var(--border);
  color: var(--text-secondary);
}

.lbds-detail-html img,
.lbds-detail-markdown img {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 4px 0;
  border: 1px solid var(--border);
  border-radius: 4px;
}

.lbds-md-table {
  margin: 0 0 8px;
  overflow-x: auto;
}

.lbds-detail-markdown table,
.lbds-detail-html table,
.ms-preview-instructions table {
  width: 100%;
  margin: 0 0 8px;
  border-collapse: collapse;
  overflow-wrap: normal;
}

.lbds-md-table table {
  margin: 0;
}

.lbds-detail-html table {
  display: block;
  overflow-x: auto;
}

.lbds-detail-markdown th,
.lbds-detail-markdown td,
.lbds-detail-html th,
.lbds-detail-html td,
.ms-preview-instructions th,
.ms-preview-instructions td {
  padding: 4px 8px;
  border: 1px solid var(--border);
  text-align: left;
  vertical-align: top;
  overflow-wrap: normal;
}

.lbds-detail-markdown th,
.lbds-detail-html th,
.ms-preview-instructions th {
  background: var(--bg-primary);
}

.lbds-detail-markdown hr,
.lbds-detail-html hr,
.ms-preview-instructions hr {
  margin: 8px 0;
  border: 0;
  border-top: 1px solid var(--border);
}

.lbds-detail-html a,
.lbds-detail-markdown a {
  color: var(--accent);
}

.lbds-detail-readme {
  padding-top: 10px;
  border-top: 1px solid var(--border);
}

.lbds-detail-readme summary {
  cursor: pointer;
  color: var(--accent);
  font-weight: 600;
}

.lbds-detail-readme > div {
  margin-top: 8px;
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

.lbds-file-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.lbds-file-body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: auto;
}

.lbds-dialog ul.lbds-file-choice-list {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 8px;
  margin: 0 0 12px;
  padding: 0;
  overflow: visible;
  list-style: none;
}

.lbds-sheet.lbds-sheet-files {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 16px;
  box-sizing: border-box;
}

.lbds-sheet.lbds-sheet-files .lbds-dialog {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  max-width: min(1200px, 100%);
  min-height: 0;
  margin: 0 auto;
}

.lbds-sheet.lbds-sheet-files .lbds-dialog > :not(.lbds-file-body) {
  flex-shrink: 0;
}

.lbds-sheet.lbds-sheet-files .lbds-dialog-actions {
  margin-top: 0;
}

.lbds-dialog li.lbds-file-choice {
  min-width: 0;
  margin: 0;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-secondary);
}

.lbds-file-choice-label {
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: 8px;
  align-items: start;
  cursor: pointer;
}

.lbds-file-check {
  margin-top: 2px;
}

.lbds-file-choice-name {
  color: var(--text-primary);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.lbds-file-choice-reason {
  grid-column: 2;
  color: var(--text-secondary);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.lbds-file-choice-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}

.lbds-file-diff-summary {
  color: var(--text-secondary);
  font-family: ui-monospace, "Cascadia Code", Consolas, monospace;
  font-size: 12px;
}

.lbds-file-diff-toggle {
  padding: 2px 8px;
  font-size: 12px;
}

.lbds-dialog .lbds-file-diff {
  display: flex;
  flex-direction: column;
  min-width: 0;
  max-height: 60vh;
  margin-top: 8px;
  padding-top: 6px;
  overflow: hidden;
  border-top: 1px solid var(--border);
  font-family: ui-monospace, "Cascadia Code", Consolas, monospace;
  font-size: 12px;
}

.lbds-dialog .lbds-file-diff[hidden] {
  display: none;
}

.lbds-file-diff-toolbar {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
}

.lbds-file-diff-layout {
  display: inline-flex;
  align-items: stretch;
}

.lbds-file-diff-layout .ms-btn {
  position: relative;
  margin-left: -1px;
  padding: 2px 8px;
  border-radius: 0;
  font-size: 12px;
}

.lbds-file-diff-layout .ms-btn:first-child {
  margin-left: 0;
  border-radius: 4px 0 0 4px;
}

.lbds-file-diff-layout .ms-btn:last-child {
  border-radius: 0 4px 4px 0;
}

.lbds-file-diff-layout .ms-btn[aria-pressed="true"] {
  z-index: 1;
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 18%, transparent);
  color: var(--text-primary);
}

.lbds-file-diff-fullscreen {
  padding: 2px 8px;
  font-size: 12px;
}

.lbds-file-diff-scroll {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow: auto;
}

.lbds-file-diff-lines {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  width: max-content;
  min-width: 100%;
  font-family: ui-monospace, "Cascadia Code", Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
}

.lbds-file-diff-lines.lbds-file-diff-side {
  display: block;
}

.lbds-file-diff-side-table {
  width: 100%;
  min-width: 100%;
  border-collapse: collapse;
  table-layout: auto;
  font-family: ui-monospace, "Cascadia Code", Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
}

.lbds-file-diff-side-table th {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 2px 8px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-primary);
  color: var(--text-secondary);
  font-weight: 600;
  text-align: left;
  white-space: nowrap;
}

.lbds-file-diff-side-cell {
  width: 50%;
  min-width: 340px;
  padding: 0;
  vertical-align: top;
  white-space: pre;
  color: inherit;
}

.lbds-file-diff-side-cell + .lbds-file-diff-side-cell {
  border-left: 1px solid color-mix(in srgb, var(--border) 80%, transparent);
}

.lbds-file-diff-side-content {
  display: flex;
  min-width: 100%;
}

.lbds-file-diff-side-cell.lbds-file-diff-empty {
  background: color-mix(in srgb, var(--border) 16%, transparent);
}

.lbds-file-diff-fold-row .lbds-file-diff-fold-cell {
  padding: 2px 0;
}

.lbds-file-diff-fold-row .lbds-file-diff-fold-toggle {
  margin: 0;
}

.lbds-file-diff-line {
  display: flex;
  min-width: 100%;
  margin: 0;
  padding: 0;
  white-space: pre;
  color: inherit;
}

.lbds-file-diff-num {
  flex: 0 0 3.5em;
  padding: 0 6px;
  border-right: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
  color: var(--text-secondary);
  text-align: right;
  user-select: none;
}

.lbds-file-diff-text {
  flex: 0 0 auto;
  padding: 0 10px 0 8px;
  white-space: pre;
}

.lbds-file-diff-add {
  background: color-mix(in srgb, var(--success, #3fa45b) 16%, transparent);
  color: var(--success, #3fa45b);
}

.lbds-file-diff-del {
  background: color-mix(in srgb, var(--danger, #d9534f) 16%, transparent);
  color: var(--danger, #d9534f);
}

.lbds-file-diff-same {
  color: var(--text-secondary);
}

.lbds-file-diff-change-active {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

.lbds-file-diff-fold-toggle {
  align-self: flex-start;
  margin: 2px 0;
  padding: 2px 8px;
  font-size: 12px;
}

.lbds-file-diff-note {
  margin: 0;
  color: var(--text-secondary);
}

.lbds-file-preview {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.lbds-file-zoom {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.lbds-file-zoom .ms-btn {
  padding: 2px 8px;
  font-size: 12px;
}

.lbds-file-zoom .ms-btn[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--bg-primary);
}

.lbds-file-preview-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.lbds-file-preview-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  margin: 0;
  padding: 6px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--bg-primary);
}

.lbds-file-preview-frame {
  max-width: 100%;
  overflow: auto;
}

.lbds-file-preview-image {
  display: block;
  width: 100%;
  max-width: 100%;
  height: auto;
  margin: 0 auto;
  image-rendering: pixelated;
  cursor: zoom-in;
  background-color: #f2f2f2;
  background-image: repeating-conic-gradient(#cfcfcf 0% 25%, #f2f2f2 0% 50%);
  background-size: 16px 16px;
}

.lbds-file-preview:not([data-zoom="fit"]) .lbds-file-preview-image {
  width: auto;
  max-width: none;
  max-height: none;
  margin: 0;
}

.lbds-file-preview-item figcaption {
  color: var(--text-secondary);
  font-size: 12px;
  text-align: center;
}

@media (max-width: 420px) {
  .lbds-file-preview-grid {
    grid-template-columns: 1fr;
  }
}

.ms-submit {
  flex: 1;
  min-height: 0;
  overflow: auto;
  box-sizing: border-box;
  padding: 16px;
  color: var(--text-primary);
  font-size: 13px;
}

.ms-submit-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border);
}

.ms-account {
  flex: 1;
  margin: 0;
  color: var(--text-secondary);
}

.ms-submit-body,
.ms-login,
.ms-success {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 720px;
}

.ms-submit-mode {
  max-width: 420px;
}

.ms-submit-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ms-submit-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-secondary);
}

.ms-submit-section h3,
.ms-submit-section legend,
.ms-submit-title {
  margin: 0;
  padding: 0;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 600;
}

.ms-submit-section legend {
  padding: 0 4px;
}

.ms-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ms-label {
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.ms-field input,
.ms-field select,
.ms-field textarea {
  box-sizing: border-box;
  width: 100%;
  min-height: 28px;
  padding: 4px 6px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--bg-primary);
  color: var(--text-primary);
  font: inherit;
}

.ms-field textarea {
  min-height: 70px;
  resize: vertical;
}

.ms-field input:focus-visible,
.ms-field select:focus-visible,
.ms-field textarea:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.ms-field input[aria-invalid="true"],
.ms-field select[aria-invalid="true"],
.ms-field textarea[aria-invalid="true"] {
  border-color: var(--danger, #d9534f);
}

.ms-help {
  margin: 0;
  color: var(--text-tertiary);
  font-size: 12px;
}

.ms-error {
  margin: 0;
  color: var(--danger, #d9534f);
  font-size: 12px;
  white-space: pre-line;
}

.ms-summary {
  padding: 10px 12px;
  border: 1px solid var(--danger, #d9534f);
  border-radius: 6px;
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.ms-summary ul,
.ms-zip-errors,
.ms-zip-warnings {
  margin: 0;
  padding-left: 20px;
}

.ms-summary li,
.ms-zip-errors li {
  color: var(--danger, #d9534f);
}

.ms-zip-warnings li {
  color: var(--text-secondary);
}

.ms-notice {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-secondary);
}

.ms-notice.danger {
  border-color: var(--danger, #d9534f);
}

.ms-draft-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.ms-draft-notice p {
  flex: 1;
  min-width: 160px;
  margin: 0;
}

.ms-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ms-btn {
  appearance: none;
  padding: 6px 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--bg-secondary);
  color: var(--text-primary);
  font: inherit;
  cursor: pointer;
}

.ms-btn:hover:not(:disabled) {
  border-color: var(--accent);
}

.ms-btn.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--bg-primary);
}

.ms-btn.secondary,
.ms-btn.ghost {
  background: transparent;
}

.ms-btn.ghost {
  padding: 2px 8px;
  font-size: 12px;
}

.ms-btn:disabled {
  cursor: default;
  opacity: 0.6;
}

.ms-btn:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.ms-radio-group,
.ms-origin {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  margin: 0;
  padding: 0;
  border: none;
}

.ms-origin legend {
  margin-bottom: 4px;
  padding: 0;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.ms-radio {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.ms-paths,
.ms-screenshots {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ms-path,
.ms-capture {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--bg-primary);
}

.ms-path span,
.ms-capture span {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
}

.ms-field.ms-dragover textarea {
  border-color: var(--accent);
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.ms-instructions-insert {
  flex-wrap: wrap;
  align-items: center;
}

.ms-preview {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
}

.ms-preview h3 {
  margin: 0;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.ms-preview-card,
.ms-preview-page {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.ms-preview-card {
  --ms-preview-title: #7ab8e8;
  --ms-preview-type: #7ab8e8;
  --ms-preview-combat: #ff8a80;
  --ms-preview-interface: #7ab8e8;
  --ms-preview-world: #81c784;
  --ms-preview-creative: #b39ddb;
  --ms-preview-progress: #ffb74d;
  --ms-preview-utility: #4db6ac;
  align-self: center;
  width: 100%;
  max-width: 20rem;
  box-sizing: border-box;
  gap: 6px;
  padding: 16px;
  border-radius: 8px;
}

:root[data-theme="light"] .ms-preview-card {
  --ms-preview-title: #2c5f8a;
  --ms-preview-type: #2c5f8a;
  --ms-preview-combat: #b23a2e;
  --ms-preview-interface: #2c5f8a;
  --ms-preview-world: #2e7d32;
  --ms-preview-creative: #6a3fa0;
  --ms-preview-progress: #8a5a00;
  --ms-preview-utility: #00695c;
}

.ms-preview-card[data-type="graphics"] {
  --ms-preview-type: #ffa726;
}

:root[data-theme="light"] .ms-preview-card[data-type="graphics"] {
  --ms-preview-type: #8a5a00;
}

.ms-preview-card[data-type="audio"] {
  --ms-preview-type: #b39ddb;
}

:root[data-theme="light"] .ms-preview-card[data-type="audio"] {
  --ms-preview-type: #6a3fa0;
}

.ms-preview-card[data-type="external"] {
  --ms-preview-type: #a0a8b4;
}

:root[data-theme="light"] .ms-preview-card[data-type="external"] {
  --ms-preview-type: #555555;
}

.ms-preview-card p,
.ms-preview-page p {
  margin: 0;
}

.ms-preview-cover {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  max-height: none;
  box-sizing: border-box;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-primary);
  object-fit: contain;
}

.ms-preview-cover-placeholder {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 4px;
  width: 100%;
  aspect-ratio: 4 / 3;
  box-sizing: border-box;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--ms-preview-type);
  color: var(--bg-primary);
  text-align: left;
  overflow-wrap: anywhere;
}

.ms-preview-name {
  margin: 0;
  color: var(--ms-preview-title);
  font-family: "Trebuchet MS", "Segoe UI", "Helvetica Neue", Arial, sans-serif;
  font-size: 1.1rem;
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}

.ms-preview-type {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--ms-preview-type);
  font-size: 0.85rem;
  line-height: 1.6;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.ms-preview-type-icon {
  flex: none;
  width: 16px;
  height: 16px;
}

.ms-preview-description {
  margin: 0;
  color: var(--text-primary);
  font-size: 14px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.ms-preview-description.is-empty {
  color: var(--text-secondary);
  font-style: italic;
}

.ms-preview-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ms-preview-tags li {
  --ms-tag: var(--ms-preview-title);
  padding: 2px 10px;
  border: 1px solid color-mix(in srgb, var(--ms-tag) 38%, var(--border));
  border-radius: 4px;
  background: color-mix(in srgb, var(--ms-tag) 14%, var(--bg-secondary));
  color: var(--ms-tag);
  font-size: 0.8rem;
  font-weight: 600;
}

.ms-preview-tags li[data-tag="combate"],
.ms-preview-tags li[data-tag="entrenadores"] {
  --ms-tag: var(--ms-preview-combat);
}

.ms-preview-tags li[data-tag="interfaz"],
.ms-preview-tags li[data-tag="menu"],
.ms-preview-tags li[data-tag="utilidad"],
.ms-preview-tags li[data-tag="herramientas"],
.ms-preview-tags li[data-tag="editor"] {
  --ms-tag: var(--ms-preview-interface);
}

.ms-preview-tags li[data-tag="campo"],
.ms-preview-tags li[data-tag="mapas"],
.ms-preview-tags li[data-tag="guardado"],
.ms-preview-tags li[data-tag="actualizaciones"] {
  --ms-tag: var(--ms-preview-world);
}

.ms-preview-tags li[data-tag="graficos"],
.ms-preview-tags li[data-tag="sprites"],
.ms-preview-tags li[data-tag="tiles"],
.ms-preview-tags li[data-tag="audio"] {
  --ms-tag: var(--ms-preview-creative);
}

.ms-preview-tags li[data-tag="progresion"],
.ms-preview-tags li[data-tag="objetos"],
.ms-preview-tags li[data-tag="datos"] {
  --ms-tag: var(--ms-preview-progress);
}

.ms-preview-tags li[data-tag="eventos"],
.ms-preview-tags li[data-tag="android"] {
  --ms-tag: var(--ms-preview-utility);
}

.ms-preview-meta {
  margin: 0;
  color: var(--text-secondary);
  font-size: 14px;
}

.ms-preview-version {
  font-weight: 600;
}

.ms-preview-gallery {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 8px;
}

.ms-preview-gallery img {
  width: 100%;
  border-radius: 4px;
}

.ms-preview-instructions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-wrap: anywhere;
}

.ms-preview-page .ms-preview-instructions p {
  margin: 0;
  line-height: 1.5;
}

.ms-preview-instructions h4,
.ms-preview-instructions h5,
.ms-preview-instructions h6 {
  margin: 8px 0 0;
  color: var(--text-primary);
  font-weight: 600;
}

.ms-preview-instructions > :first-child {
  margin-top: 0;
}

.ms-preview-instructions h4 {
  font-size: 14px;
}

.ms-preview-instructions h5 {
  font-size: 13px;
}

.ms-preview-instructions h6 {
  color: var(--text-secondary);
  font-size: 12px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.ms-preview-instructions ul,
.ms-preview-instructions ol {
  margin: 0;
  padding-left: 20px;
}

.ms-preview-instructions li {
  margin: 2px 0;
  line-height: 1.5;
}

.ms-preview-instructions code {
  padding: 1px 4px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: var(--bg-primary);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
}

.ms-preview-instructions pre {
  margin: 0;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--bg-primary);
  overflow: auto;
}

.ms-preview-instructions pre code {
  padding: 0;
  border: none;
  background: transparent;
  white-space: pre;
}

.ms-preview-instructions blockquote {
  margin: 0;
  padding: 2px 10px;
  border-left: 3px solid var(--border);
  color: var(--text-secondary);
}

.ms-preview-instructions blockquote p {
  margin: 0;
}

.ms-preview-instructions a {
  color: var(--accent);
  text-decoration: underline;
}

.ms-preview-instructions img {
  display: block;
  box-sizing: border-box;
  max-width: 100%;
  height: auto;
  margin: 4px 0;
  border: 1px solid var(--border);
  border-radius: 4px;
}

.ms-preview-page h4 {
  margin: 4px 0 0;
  font-size: 13px;
}

.ms-confirm-message {
  margin: 0;
  padding: 16px 16px 0;
  color: var(--text-primary);
}

.ms-confirm-actions {
  justify-content: flex-end;
  padding: 12px 16px 16px;
}

.ms-discard-btn {
  border: 1px solid var(--danger, #d9534f);
  background: transparent;
  color: var(--danger, #d9534f);
}

.ms-edit-ficha {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
}

.ms-edit-thumb {
  width: 56px;
  height: 42px;
  border-radius: 4px;
  object-fit: cover;
  flex-shrink: 0;
}

.ms-capture.is-removed {
  opacity: 0.45;
}

.ms-code {
  margin: 0;
  color: var(--text-primary);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: 2px;
}

.ms-submit-guide {
  margin: 6px 0 16px;
}

.ms-login-intro,
.ms-resource-name,
.ms-success-message {
  margin: 0;
  color: var(--text-secondary);
}

.ms-success-message {
  color: var(--text-primary);
  font-size: 14px;
}

.ms-my {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 16px;
  min-height: 0;
  overflow: auto;
  box-sizing: border-box;
  padding: 16px;
  color: var(--text-primary);
  font-size: 13px;
}

.ms-my-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border);
}

.ms-my-title {
  flex: 1;
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.ms-my-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ms-my-section h3 {
  margin: 0;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 600;
}

.ms-my-list {
  flex: none;
  padding: 0;
  overflow: visible;
}

.ms-my-search {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 28rem;
}

.ms-my-search .ms-field input {
  width: 100%;
}

.ms-my-count {
  margin: 0;
  color: var(--text-tertiary);
  font-size: 12px;
}

.ms-my-link {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.ms-my-link p {
  margin: 0;
  color: var(--text-secondary);
}

.ms-submissions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ms-submission {
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-secondary);
}

.ms-submission-main {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
}

.ms-submission-title {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.ms-submission-main time {
  color: var(--text-tertiary);
  font-size: 12px;
}

.ms-submission-reason {
  margin: 6px 0 0;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.ms-pill {
  padding: 1px 9px;
  border: 1px solid var(--border);
  border-radius: 999px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.ms-pill-success {
  border-color: var(--success, #3fa45b);
  color: var(--success, #3fa45b);
}

.ms-pill-danger {
  border-color: var(--danger, #d9534f);
  color: var(--danger, #d9534f);
}

.ms-pill-warning {
  border-color: var(--warning, #d9a441);
  color: var(--warning, #d9a441);
}

.lbds-asset-card {
  cursor: default;
}

.lbds-asset-card .lbds-card-open::after {
  display: none;
}

.lbds-asset-media {
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  min-height: 96px;
  max-height: 160px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--bg-primary);
}

.lbds-asset-thumb {
  display: block;
  max-width: 100%;
  max-height: 160px;
  object-fit: contain;
  image-rendering: pixelated;
}

.lbds-asset-audio {
  width: 100%;
}

.lbds-card-credits {
  margin: 0;
  color: var(--text-secondary);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.lbds-asset-detail-content img {
  cursor: default;
}

.lbds-asset-preview {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-primary);
}

.lbds-asset-image {
  display: block;
  max-width: 100%;
  max-height: 360px;
  object-fit: contain;
}

.lbds-asset-image.lbds-pixelated {
  image-rendering: pixelated;
}

.lbds-asset-license {
  margin: 0;
  color: var(--text-secondary);
}

.lbds-asset-install {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-secondary);
}

.lbds-asset-install h3 {
  margin: 0;
}

.lbds-asset-install-label {
  margin: 0;
  color: var(--text-secondary);
}

.lbds-asset-install-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px;
}

.lbds-asset-install-fields .ms-field input {
  width: 100%;
  box-sizing: border-box;
}

.ms-asset-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ms-tag-suggestions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}

.ms-tag-suggestion {
  padding: 2px 8px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-secondary);
  color: var(--text-secondary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.ms-tag-suggestion:hover,
.ms-tag-suggestion:focus-visible {
  border-color: var(--accent);
  color: var(--text-primary);
}

.ms-asset-preview {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-primary);
}

.ms-asset-preview-media {
  display: block;
  max-width: 100%;
  max-height: 240px;
  object-fit: contain;
  image-rendering: pixelated;
}

.ms-asset-preview audio {
  width: 100%;
}

.ms-asset-manage {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
}

.ms-my-asset-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-secondary);
}

.ms-my-asset-thumb {
  display: block;
  max-width: 100%;
  max-height: 120px;
  align-self: flex-start;
  border: 1px solid var(--border);
  border-radius: 4px;
  object-fit: contain;
  image-rendering: pixelated;
}

.ms-checkbox {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
}

/* Also beats the full-width rules for text inputs in forms and filter bars. */
.ms-checkbox input[type="checkbox"] {
  flex: none;
  width: auto;
  min-height: 0;
  margin: 0;
  padding: 0;
}

.lbds-ai-filter {
  flex: 0 0 auto;
  align-self: flex-end;
  gap: 8px;
  min-height: 28px;
  white-space: nowrap;
}

/* The filter is drawn as a switch, level with the selects beside it. */
.lbds-ai-filter input[type="checkbox"] {
  appearance: none;
  position: relative;
  width: 30px;
  height: 16px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-primary);
  cursor: pointer;
}

/* The editor draws a tick on every checked checkbox. */
.lbds-ai-filter input[type="checkbox"]::before {
  content: none;
}

.lbds-ai-filter input[type="checkbox"]::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--text-secondary);
  transition: transform 120ms ease-out;
}

.lbds-ai-filter input[type="checkbox"]:checked {
  border-color: var(--accent);
  background: var(--accent);
}

.lbds-ai-filter input[type="checkbox"]:checked::after {
  background: #fff;
  transform: translateX(14px);
}

.lbds-ai-filter input[type="checkbox"]:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .lbds-ai-filter input[type="checkbox"]::after {
    transition: none;
  }
}

.ms-ai-field {
  gap: 6px;
}

.ms-ai-parts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin: 0;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 6px;
}

.ms-ai-parts legend {
  padding: 0 4px;
  color: var(--text-secondary);
  font-size: 12px;
}

.ai-badge {
  display: inline-flex;
  align-self: flex-start;
  align-items: center;
  padding: 2px 7px;
  border: 1px solid var(--accent);
  border-radius: 999px;
  color: var(--text-primary);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.4;
}

.ai-note {
  margin: 0;
  color: var(--text-secondary);
  font-size: 12px;
}
`;

/** Injects the store stylesheet, refreshing it when it is out of date. */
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

/** Removes the store stylesheet from the document, if present. */
export function removeStyles(doc: Document): void {
  doc.getElementById(STYLE_ID)?.remove();
}
