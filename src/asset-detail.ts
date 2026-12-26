import type { Asset, AssetKind } from "@la-base-de-sky/catalog-schema";

import { aiBadgeLabel, aiNote, hasAi } from "./ai.js";
import {
  assetInstallView,
  findAssetRecord,
} from "./asset-install-view.js";
import { isSpanish, tr } from "./i18n.js";
import type { StoreSnapshot } from "./store.js";

const PIXELATED_MAX_DIMENSION = 256;

export interface AssetDetailDraft {
  dest: string;
  name: string;
}

export interface AssetDetailOptions {
  snapshot: StoreSnapshot;
  draft: AssetDetailDraft;
  onDraftChange(dest: string, name: string): void;
  onInstall(): void;
  onUninstall(): void;
  onBack(): void;
  onEdit?: () => void;
  openUrl(url: string): void;
  actionBusy: boolean;
}

function kindLabel(kind: AssetKind): string {
  return kind === "image" ? tr("Image") : tr("Audio");
}

function formatDecimal(value: number): string {
  return new Intl.NumberFormat(isSpanish() ? "es-ES" : "en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) {
    return `${formatDecimal(kilobytes)} KB`;
  }
  return `${formatDecimal(kilobytes / 1024)} MB`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  try {
    return new Intl.DateTimeFormat(isSpanish() ? "es-ES" : "en-US", {
      dateStyle: "medium",
    }).format(date);
  } catch {
    return iso;
  }
}

function bankUrl(asset: Asset): string {
  return `https://recursos.labasedesky.es/kecleon/${encodeURIComponent(asset.id)}/`;
}

function appendFact(
  doc: Document,
  list: HTMLElement,
  label: string,
  value: string,
): void {
  const term = doc.createElement("dt");
  term.textContent = label;
  const description = doc.createElement("dd");
  description.textContent = value;
  list.append(term, description);
}

function createButton(
  doc: Document,
  label: string,
  className: string,
): HTMLButtonElement {
  const button = doc.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  return button;
}

function createNotice(doc: Document, text: string): HTMLElement {
  const notice = doc.createElement("div");
  notice.className = "ms-notice";
  notice.textContent = text;
  return notice;
}

function createInstallSection(
  doc: Document,
  asset: Asset,
  options: AssetDetailOptions,
): HTMLElement {
  const section = doc.createElement("section");
  section.className = "lbds-detail-section lbds-asset-install";
  const heading = doc.createElement("h3");
  heading.textContent = tr("Add to my project");
  section.append(heading);

  const snapshot = options.snapshot;
  if (!snapshot.loaded) {
    section.append(createNotice(doc, tr("Loading project…")));
    return section;
  }
  if (snapshot.gameRoot === null) {
    section.append(
      createNotice(
        doc,
        tr(
          "No project is open. Open a La Base de Sky project to use the store.",
        ),
      ),
    );
    return section;
  }
  if (!snapshot.isLbdsProject) {
    section.append(
      createNotice(
        doc,
        tr(
          "This project is not from La Base de Sky. The store only works with LBDS projects.",
        ),
      ),
    );
    return section;
  }
  if (snapshot.projectState === null) {
    section.append(
      createNotice(
        doc,
        snapshot.projectStateError ?? tr("Loading project…"),
      ),
    );
    return section;
  }

  const record = findAssetRecord(
    snapshot.projectState.records,
    asset.id,
  );
  const view = assetInstallView(asset, record);

  const label = doc.createElement("p");
  label.className = "lbds-asset-install-label";
  label.textContent = view.label;
  section.append(label);

  const fields = doc.createElement("div");
  fields.className = "lbds-asset-install-fields";

  const destInput = doc.createElement("input");
  destInput.type = "text";
  destInput.id = "lbds-asset-dest";
  destInput.autocomplete = "off";
  destInput.value = options.draft.dest;
  destInput.disabled = options.actionBusy;

  const nameInput = doc.createElement("input");
  nameInput.type = "text";
  nameInput.id = "lbds-asset-name";
  nameInput.autocomplete = "off";
  nameInput.value = options.draft.name;
  nameInput.disabled = options.actionBusy;

  const onInput = (): void => {
    options.onDraftChange(destInput.value, nameInput.value);
  };
  destInput.addEventListener("input", onInput);
  nameInput.addEventListener("input", onInput);

  const destField = doc.createElement("label");
  destField.className = "ms-field";
  const destCaption = doc.createElement("span");
  destCaption.className = "ms-label";
  destCaption.textContent = tr("Folder");
  destField.append(destCaption, destInput);

  const nameField = doc.createElement("label");
  nameField.className = "ms-field";
  const nameCaption = doc.createElement("span");
  nameCaption.className = "ms-label";
  nameCaption.textContent = tr("File name");
  nameField.append(nameCaption, nameInput);

  fields.append(destField, nameField);
  section.append(fields);

  const actions = doc.createElement("div");
  actions.className = "lbds-detail-actions lbds-asset-install-actions";
  for (const action of view.actions) {
    const button = createButton(
      doc,
      action.text,
      action.kind === "uninstall" ? "ms-btn" : "ms-btn primary",
    );
    button.disabled = options.actionBusy;
    button.addEventListener("click", () => {
      if (action.kind === "uninstall") {
        options.onUninstall();
      } else {
        options.onInstall();
      }
    });
    actions.append(button);
  }
  section.append(actions);
  return section;
}

/** Builds the content of the in-editor detail view of a bank asset. */
export function createAssetDetail(
  doc: Document,
  asset: Asset,
  options: AssetDetailOptions,
): HTMLElement {
  const container = doc.createElement("div");
  container.className = "lbds-detail-content lbds-asset-detail-content";

  const header = doc.createElement("div");
  header.className = "lbds-detail-header";
  const back = createButton(doc, tr("Back"), "ms-btn secondary");
  back.addEventListener("click", () => {
    options.onBack();
  });
  const web = doc.createElement("a");
  web.className = "ms-btn";
  const url = bankUrl(asset);
  web.href = url;
  web.textContent = tr("View on the web");
  web.rel = "noopener noreferrer";
  web.addEventListener("click", (event) => {
    event.preventDefault();
    options.openUrl(url);
  });
  header.append(back);
  if (options.onEdit !== undefined) {
    const edit = createButton(doc, tr("Edit"), "ms-btn");
    edit.addEventListener("click", () => {
      options.onEdit?.();
    });
    header.append(edit);
  }
  header.append(web);
  container.append(header);

  const title = doc.createElement("h2");
  title.id = "lbds-kecleon-detail-title";
  title.className = "lbds-detail-title";
  title.textContent = asset.name;
  container.append(title);

  if (hasAi(asset)) {
    const aiBadge = doc.createElement("span");
    aiBadge.className = "ms-badge lbds-detail-ai-badge ai-badge";
    aiBadge.textContent = aiBadgeLabel();
    container.append(aiBadge);
  }

  const meta = doc.createElement("p");
  meta.className = "lbds-detail-meta";
  meta.textContent = [
    kindLabel(asset.kind),
    `r${asset.rev}`,
    tr("Updated on {date}", { date: formatDate(asset.updated_at) }),
  ].join(" · ");
  container.append(meta);

  const description = doc.createElement("p");
  description.className = "lbds-detail-description";
  description.textContent =
    asset.description === "" ? tr("No description") : asset.description;
  container.append(description);

  const preview = doc.createElement("div");
  preview.className = "lbds-asset-preview";
  if (asset.kind === "image") {
    const image = doc.createElement("img");
    image.className = "lbds-asset-image";
    const width = asset.file.width;
    const height = asset.file.height;
    if (
      width !== null &&
      height !== null &&
      Math.max(width, height) <= PIXELATED_MAX_DIMENSION
    ) {
      image.classList.add("lbds-pixelated");
    }
    if (width !== null) {
      image.width = width;
    }
    if (height !== null) {
      image.height = height;
    }
    image.src = asset.file.url;
    image.alt = asset.name;
    image.loading = "lazy";
    preview.append(image);
  } else {
    const audio = doc.createElement("audio");
    audio.className = "lbds-asset-audio";
    audio.controls = true;
    audio.preload = "none";
    audio.src = asset.file.url;
    audio.setAttribute(
      "aria-label",
      tr("Listen to {name}", { name: asset.name }),
    );
    preview.append(audio);
  }
  container.append(preview);

  if (asset.tags.length > 0) {
    const tags = doc.createElement("ul");
    tags.className = "lbds-detail-tags";
    for (const tag of asset.tags) {
      const item = doc.createElement("li");
      item.textContent = tag;
      tags.append(item);
    }
    container.append(tags);
  }

  const creditsSection = doc.createElement("section");
  creditsSection.className = "lbds-detail-section";
  const creditsHeading = doc.createElement("h3");
  creditsHeading.textContent = tr("Credits");
  const credits = doc.createElement("p");
  credits.textContent = asset.credits.join(", ");
  creditsSection.append(creditsHeading, credits);
  container.append(creditsSection);

  const license = doc.createElement("p");
  license.className = "lbds-asset-license";
  license.textContent = tr("License: {license}", { license: asset.license });
  container.append(license);

  const aiLine = aiNote(asset.ai);
  if (aiLine !== null) {
    const note = doc.createElement("p");
    note.className = "lbds-asset-ai ai-note";
    note.textContent = aiLine;
    container.append(note);
  }

  container.append(createInstallSection(doc, asset, options));

  const info = doc.createElement("section");
  info.className = "lbds-detail-section";
  const infoHeading = doc.createElement("h3");
  infoHeading.textContent = tr("Information");
  const facts = doc.createElement("dl");
  facts.className = "lbds-detail-facts";
  appendFact(doc, facts, tr("Type"), kindLabel(asset.kind));
  const width = asset.file.width;
  const height = asset.file.height;
  if (width !== null && height !== null) {
    appendFact(doc, facts, tr("Dimensions"), `${width} × ${height} px`);
  }
  appendFact(doc, facts, tr("Size"), formatSize(asset.file.size));
  appendFact(doc, facts, tr("Revision"), String(asset.rev));
  appendFact(doc, facts, tr("Created"), formatDate(asset.created_at));
  appendFact(doc, facts, tr("Updated"), formatDate(asset.updated_at));
  appendFact(doc, facts, tr("Suggested folder"), asset.dest);
  appendFact(doc, facts, tr("Suggested file name"), asset.filename);
  info.append(infoHeading, facts);
  container.append(info);

  return container;
}
