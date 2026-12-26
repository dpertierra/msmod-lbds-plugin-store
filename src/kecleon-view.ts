import {
  installAsset,
  planAssetInstall,
  uninstallAsset,
} from "@la-base-de-sky/catalog-core";
import type { DialogBlock } from "@la-base-de-sky/catalog-core";
import type { Asset, AssetKind } from "@la-base-de-sky/catalog-schema";

import { aiBadgeLabel, hasAi } from "./ai.js";
import { createAssetDetail } from "./asset-detail.js";
import type { AssetDetailDraft } from "./asset-detail.js";
import { filterAssets, listAssetTags } from "./asset-filters.js";
import {
  findAssetRecord,
  recordTarget,
} from "./asset-install-view.js";
import type { AssetStore, AssetSnapshot } from "./asset-store.js";
import { createSheetUi } from "./dialog.js";
import type { SheetUi } from "./dialog.js";
import { tr } from "./i18n.js";
import { createSessionStore } from "./session-store.js";
import type { SessionStore } from "./session-store.js";
import { ensureStyles } from "./styles.js";
import type { Store } from "./store.js";
import type { ModContext } from "./vendor/mod-api.js";

function kindLabel(kind: AssetKind): string {
  return kind === "image" ? tr("Image") : tr("Audio");
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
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

function setSelectOptions(
  select: HTMLSelectElement,
  options: ReadonlyArray<{ value: string; label: string }>,
): void {
  const value = select.value;
  select.replaceChildren();
  for (const option of options) {
    const entry = select.ownerDocument.createElement("option");
    entry.value = option.value;
    entry.textContent = option.label;
    select.append(entry);
  }
  select.value = options.some((option) => option.value === value)
    ? value
    : (options[0]?.value ?? "");
}

function createField(
  doc: Document,
  label: string,
  control: HTMLElement,
  className = "",
): HTMLLabelElement {
  const field = doc.createElement("label");
  field.className = `ms-field ${className}`.trim();
  const caption = doc.createElement("span");
  caption.className = "ms-label";
  caption.textContent = label;
  field.append(caption, control);
  return field;
}

function createNotice(
  doc: Document,
  text: string,
  variant?: "danger" | "warning",
): HTMLElement {
  const notice = doc.createElement("div");
  notice.className = variant === undefined ? "ms-notice" : `ms-notice ${variant}`;
  notice.textContent = text;
  return notice;
}

export interface KecleonView {
  dispose(): void;
  relocalize(): void;
  requestClose(proceed: () => void): boolean;
}

export interface KecleonViewOptions {
  sessions?: SessionStore;
  onEditAsset?(assetId: string): void;
}

export function mountKecleonView(
  ctx: ModContext,
  store: Store,
  assets: AssetStore,
  host: HTMLElement,
  options: KecleonViewOptions = {},
): KecleonView {
  const doc = host.ownerDocument;
  ensureStyles(doc);
  host.classList.add("lbds-store", "lbds-kecleon");
  const sheet: SheetUi = createSheetUi(host);
  const sessions = options.sessions ?? createSessionStore(ctx);
  if (options.sessions === undefined) {
    void sessions.load();
  }

  let query = "";
  let tagFilter = "";
  let hideAiFilter = false;
  let actionBusy = false;
  let detailAssetId: string | null = null;
  let detailLayer: HTMLElement | null = null;
  let detailReturnFocus: HTMLElement | null = null;
  let detailPrefillKey: string | null = null;
  let detailDraft: AssetDetailDraft = { dest: "", name: "" };

  const header = doc.createElement("header");
  header.className = "lbds-header";
  const headerText = doc.createElement("div");
  headerText.className = "lbds-header-text";
  const title = doc.createElement("div");
  title.className = "lbds-project";
  headerText.append(title);
  const refresh = createButton(doc, "", "ms-btn");
  refresh.addEventListener("click", () => {
    void assets.load();
  });
  header.append(headerText, refresh);

  const search = doc.createElement("input");
  search.type = "search";
  search.placeholder = "";
  search.autocomplete = "off";
  search.addEventListener("input", () => {
    query = search.value;
    render();
  });

  const tagSelect = doc.createElement("select");
  tagSelect.addEventListener("change", () => {
    tagFilter = tagSelect.value;
    render();
  });

  const aiFilter = doc.createElement("input");
  aiFilter.type = "checkbox";
  aiFilter.setAttribute("role", "switch");
  aiFilter.id = "lbds-kecleon-ai-filter";
  aiFilter.addEventListener("change", () => {
    hideAiFilter = aiFilter.checked;
    render();
  });
  const aiFilterLabel = doc.createElement("label");
  aiFilterLabel.className = "ms-checkbox lbds-ai-filter";
  aiFilterLabel.htmlFor = "lbds-kecleon-ai-filter";
  const aiFilterText = doc.createElement("span");
  aiFilterLabel.append(aiFilter, aiFilterText);

  const searchField = createField(doc, "", search, "lbds-search");
  const tagField = createField(doc, "", tagSelect);
  const toolbar = doc.createElement("div");
  toolbar.className = "ms-toolbar lbds-filters";
  toolbar.append(searchField, tagField, aiFilterLabel);

  const count = doc.createElement("p");
  count.className = "lbds-count";

  const message = doc.createElement("div");
  message.className = "lbds-message";

  const list = doc.createElement("div");
  list.className = "lbds-list lbds-kecleon-list";

  host.append(header, toolbar, count, message, list);

  function setFieldLabel(field: HTMLLabelElement, label: string): void {
    const caption = field.querySelector(".ms-label");
    if (caption !== null) {
      caption.textContent = label;
    }
  }

  function showNotice(text: string, variant?: "danger" | "warning"): void {
    message.replaceChildren(createNotice(doc, text, variant));
  }

  function showRetry(text: string): void {
    const notice = createNotice(doc, text, "danger");
    const retry = createButton(doc, tr("Retry"), "ms-btn");
    retry.addEventListener("click", () => {
      void assets.load();
    });
    const wrapper = doc.createElement("div");
    wrapper.className = "lbds-retry";
    wrapper.append(notice, retry);
    message.replaceChildren(wrapper);
  }

  function showEmpty(text: string): void {
    const empty = doc.createElement("p");
    empty.className = "ms-empty";
    empty.textContent = text;
    list.replaceChildren(empty);
  }

  function createCard(asset: Asset): HTMLElement {
    const card = doc.createElement("article");
    card.className = "ms-card lbds-card lbds-asset-card";

    const media = doc.createElement("div");
    media.className = "lbds-asset-media";
    if (asset.kind === "image") {
      const image = doc.createElement("img");
      image.className = "lbds-asset-thumb";
      image.src = asset.thumb?.url ?? asset.file.url;
      image.alt = asset.name;
      image.loading = "lazy";
      media.append(image);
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
      media.append(audio);
    }
    card.append(media);

    const head = doc.createElement("div");
    head.className = "lbds-card-head";
    const heading = doc.createElement("h3");
    heading.className = "lbds-card-title";
    const open = createButton(doc, asset.name, "lbds-card-open");
    open.title = asset.name;
    open.addEventListener("click", () => {
      detailReturnFocus = open;
      openDetail(asset.id);
    });
    heading.append(open);
    head.append(heading);
    card.append(head);
    if (hasAi(asset)) {
      const aiBadge = doc.createElement("span");
      aiBadge.className = "ms-badge lbds-ai-badge ai-badge";
      aiBadge.textContent = aiBadgeLabel();
      card.append(aiBadge);
    }

    const meta = doc.createElement("p");
    meta.className = "lbds-card-meta";
    const metaParts = [kindLabel(asset.kind), `r${asset.rev}`];
    if (asset.kind === "image" && asset.file.width !== null && asset.file.height !== null) {
      metaParts.push(`${asset.file.width} × ${asset.file.height} px`);
    }
    meta.textContent = metaParts.join(" · ");
    card.append(meta);

    const description = doc.createElement("p");
    description.className =
      asset.description === ""
        ? "lbds-card-description lbds-muted"
        : "lbds-card-description";
    description.textContent =
      asset.description === "" ? tr("No description") : asset.description;
    card.append(description);

    const credits = doc.createElement("p");
    credits.className = "lbds-card-credits";
    credits.textContent = tr("Credits: {list}", {
      list: asset.credits.join(", "),
    });
    card.append(credits);

    if (asset.tags.length > 0) {
      const tags = doc.createElement("ul");
      tags.className = "lbds-detail-tags";
      for (const tag of asset.tags) {
        const item = doc.createElement("li");
        item.textContent = tag;
        tags.append(item);
      }
      card.append(tags);
    }

    return card;
  }

  function closeDetail(): void {
    if (detailLayer !== null) {
      detailLayer.remove();
      detailLayer = null;
    }
    detailAssetId = null;
    detailPrefillKey = null;
    const target = detailReturnFocus;
    detailReturnFocus = null;
    if (target !== null && target.isConnected) {
      target.focus();
    }
  }

  function prefillDraft(asset: Asset, record: ReturnType<typeof findAssetRecord>): void {
    const key =
      record === null
        ? `none:${asset.id}:${asset.rev}`
        : `${record.id}:${record.tag}:${record.files[0]?.path ?? ""}`;
    if (detailPrefillKey === key) {
      return;
    }
    detailPrefillKey = key;
    detailDraft = recordTarget(record, asset);
  }

  function isAuthor(asset: Asset): boolean {
    const session = sessions.current();
    const username =
      session?.account.user?.username.trim().toLowerCase() ?? "";
    if (username === "" || asset.gitlab_user === null) {
      return false;
    }
    return asset.gitlab_user.trim().toLowerCase() === username;
  }

  function renderDetail(): void {
    if (detailAssetId === null || detailLayer === null) {
      return;
    }
    const snapshot = assets.snapshot;
    const asset = snapshot.index?.assets.find(
      (item) => item.id === detailAssetId,
    );
    if (asset === undefined) {
      closeDetail();
      return;
    }
    const storeSnapshot = store.snapshot;
    const record =
      storeSnapshot.projectState === null
        ? null
        : findAssetRecord(storeSnapshot.projectState.records, asset.id);
    prefillDraft(asset, record);
    const content = createAssetDetail(doc, asset, {
      snapshot: storeSnapshot,
      draft: detailDraft,
      onDraftChange(nextDest: string, nextName: string): void {
        detailDraft = { dest: nextDest, name: nextName };
      },
      onInstall(): void {
        void runInstall(asset);
      },
      onUninstall(): void {
        void runUninstall(asset);
      },
      onBack: closeDetail,
      ...(isAuthor(asset)
        ? {
            onEdit(): void {
              closeDetail();
              options.onEditAsset?.(asset.id);
            },
          }
        : {}),
      openUrl(url: string): void {
        void ctx.ui.openUrl(url);
      },
      actionBusy,
    });
    detailLayer.replaceChildren(content);
  }

  function openDetail(id: string): void {
    const asset = assets.snapshot.index?.assets.find((item) => item.id === id);
    if (asset === undefined) {
      return;
    }
    if (detailLayer !== null) {
      detailLayer.remove();
      detailLayer = null;
    }
    detailAssetId = id;
    detailPrefillKey = null;
    const layer = doc.createElement("div");
    layer.className = "lbds-sheet lbds-detail lbds-asset-detail";
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-modal", "true");
    layer.setAttribute("aria-labelledby", "lbds-kecleon-detail-title");
    layer.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeDetail();
      }
    });
    detailLayer = layer;
    host.append(layer);
    renderDetail();
    const heading = layer.querySelector<HTMLElement>("#lbds-kecleon-detail-title");
    heading?.setAttribute("tabindex", "-1");
    heading?.focus({ preventScroll: true });
  }

  async function showMessage(
    dialogTitle: string,
    blocks: DialogBlock[],
  ): Promise<void> {
    await sheet.ask({
      title: dialogTitle,
      blocks,
      buttons: [{ label: tr("Close"), value: "close" }],
    });
    sheet.close();
  }

  async function downloadFile(asset: Asset): Promise<Uint8Array> {
    const response = await fetch(asset.file.url);
    if (!response.ok) {
      throw new Error(
        tr("Could not download the file (HTTP {status}).", {
          status: response.status,
        }),
      );
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  async function runInstall(asset: Asset): Promise<void> {
    if (actionBusy) {
      return;
    }
    const snapshot = store.snapshot;
    if (
      snapshot.gameRoot === null ||
      !snapshot.isLbdsProject ||
      snapshot.projectState === null
    ) {
      return;
    }
    actionBusy = true;
    render();
    const dest = detailDraft.dest;
    const name = detailDraft.name;
    try {
      const plan = await planAssetInstall(store.fs, asset, { dest, name });
      if (!plan.ok) {
        await showMessage(tr("Cannot add"), [
          { kind: "text", text: plan.error },
        ]);
        return;
      }

      let overwrite = false;
      if (plan.state === "conflict") {
        const answer = await sheet.ask({
          title: tr("Replace file"),
          blocks: [
            {
              kind: "text",
              text: tr(
                "There is already a different file at {path}. Do you want to replace it?",
                { path: plan.path },
              ),
            },
          ],
          buttons: [
            { label: tr("Replace"), value: "overwrite" },
            { label: tr("Cancel"), value: "cancel", secondary: true },
          ],
        });
        if (answer !== "overwrite") {
          sheet.close();
          return;
        }
        overwrite = true;
      }

      const busyTitle =
        plan.state === "update" ? tr("Update file") : tr("Add file");
      sheet.busy(busyTitle, tr("Downloading…"), []);
      const bytes = await downloadFile(asset);
      sheet.progress(tr("Adding…"));
      const result = await installAsset(store.fs, asset, bytes, {
        dest,
        name,
        overwrite,
      });
      await store.reloadProjectState();
      if (!result.ok) {
        await showMessage(tr("Not completed"), [
          { kind: "text", text: result.error },
        ]);
        return;
      }

      let text: string;
      if (result.state === "update") {
        text = tr("Updated {name} at {path}.", {
          name: asset.name,
          path: result.path,
        });
      } else if (result.state === "same") {
        text = tr("The file was already at {path}.", { path: result.path });
      } else {
        text = tr("Added {name} at {path}.", {
          name: asset.name,
          path: result.path,
        });
      }
      await showMessage(tr("Done"), [{ kind: "text", text }]);
    } catch (error) {
      try {
        await store.reloadProjectState();
      } catch {
        // Keep the original error.
      }
      await showMessage(tr("An error occurred"), [
        { kind: "text", text: errorMessage(error) },
      ]);
    } finally {
      sheet.close();
      actionBusy = false;
      render();
    }
  }

  async function runUninstall(asset: Asset): Promise<void> {
    if (actionBusy) {
      return;
    }
    if (store.snapshot.projectState === null) {
      return;
    }
    actionBusy = true;
    render();
    const dialogTitle = tr("Remove {name}", { name: asset.name });
    try {
      const choice = await sheet.ask({
        title: dialogTitle,
        blocks: [
          {
            kind: "text",
            text: tr("The file you added to your project will be deleted."),
          },
        ],
        buttons: [
          { label: tr("Remove"), value: "confirm" },
          { label: tr("Cancel"), value: "cancel", secondary: true },
        ],
      });
      if (choice !== "confirm") {
        sheet.close();
        return;
      }

      sheet.busy(dialogTitle, tr("Removing…"), []);
      let cancelled = false;
      const result = await uninstallAsset(store.fs, asset.id, {
        async confirmDeleteModified(paths: string[]) {
          const answer = await sheet.ask({
            title: dialogTitle,
            blocks: [
              {
                kind: "text",
                text: tr("You changed these files after adding them:"),
              },
              { kind: "list", items: paths },
            ],
            buttons: [
              { label: tr("Delete them too"), value: "delete" },
              { label: tr("Keep them"), value: "keep" },
              { label: tr("Cancel"), value: "cancel", secondary: true },
            ],
          });
          if (answer === "cancel") {
            cancelled = true;
            sheet.close();
            return "cancel";
          }
          sheet.busy(dialogTitle, tr("Removing…"), []);
          return answer === "keep" ? "keep" : "delete";
        },
      });
      await store.reloadProjectState();
      if (!result.ok) {
        if (cancelled) {
          sheet.close();
        } else {
          await showMessage(tr("Not completed"), [
            { kind: "text", text: result.error },
          ]);
        }
        return;
      }

      const blocks: DialogBlock[] = [];
      if (result.kept > 0) {
        blocks.push({
          kind: "text",
          text:
            result.kept === 1
              ? tr("Kept 1 file that you had changed.")
              : tr("Kept {count} files that you had changed.", {
                  count: result.kept,
                }),
        });
      }
      if (result.warnings.length > 0) {
        blocks.push(
          { kind: "text", text: tr("Keep in mind:") },
          { kind: "list", items: result.warnings },
        );
      }
      await showMessage(tr("Removed"), blocks);
    } catch (error) {
      try {
        await store.reloadProjectState();
      } catch {
        // Keep the original error.
      }
      await showMessage(tr("An error occurred"), [
        { kind: "text", text: errorMessage(error) },
      ]);
    } finally {
      sheet.close();
      actionBusy = false;
      render();
    }
  }

  function render(): void {
    title.textContent = tr("El Rincón de Kecleon");
    refresh.textContent = tr("Refresh list");
    refresh.disabled = assets.snapshot.loading || actionBusy;
    search.placeholder = tr("Name, description, tag or author");
    setFieldLabel(searchField, tr("Search"));
    setFieldLabel(tagField, tr("Tag"));
    aiFilterText.textContent = tr("Hide AI content");
    aiFilter.checked = hideAiFilter;

    const index = assets.snapshot.index;
    const allAssets = index?.assets ?? [];
    const tags = listAssetTags(allAssets);
    if (tagFilter !== "" && !tags.includes(tagFilter)) {
      tagFilter = "";
    }
    setSelectOptions(tagSelect, [
      { value: "", label: tr("All") },
      ...tags.map((tag) => ({ value: tag, label: tag })),
    ]);
    tagSelect.value = tagFilter;

    message.replaceChildren();
    list.replaceChildren();
    count.hidden = true;

    const snapshot: AssetSnapshot = assets.snapshot;
    if (snapshot.error !== null) {
      showRetry(snapshot.error);
      renderDetail();
      return;
    }
    if (snapshot.index === null) {
      showEmpty(tr("Loading El Rincón de Kecleon…"));
      renderDetail();
      return;
    }
    if (snapshot.index.assets.length === 0) {
      showEmpty(tr("There are no files in El Rincón de Kecleon yet."));
      renderDetail();
      return;
    }

    const visible = filterAssets(snapshot.index.assets, {
      query,
      tag: tagFilter === "" ? null : tagFilter,
      hideAi: hideAiFilter,
    });
    count.hidden = false;
    count.textContent =
      visible.length === 1
        ? tr("1 file")
        : tr("{count} files", { count: visible.length });
    if (visible.length === 0) {
      showEmpty(tr("No files match the search."));
      renderDetail();
      return;
    }
    for (const asset of visible) {
      list.append(createCard(asset));
    }
    renderDetail();
  }

  const unsubscribeAssets = assets.subscribe(render);
  const unsubscribeStore = store.subscribe(render);
  const unsubscribeSessions = sessions.subscribe(render);
  void store.load();
  void assets.load();
  render();

  const timer = setInterval(() => {
    if (ctx.editor.gameRoot() !== store.snapshot.gameRoot) {
      void store.load();
    }
  }, 2000);

  return {
    relocalize(): void {
      render();
    },
    dispose(): void {
      unsubscribeAssets();
      unsubscribeStore();
      unsubscribeSessions();
      clearInterval(timer);
      sheet.close();
      detailLayer?.remove();
      detailLayer = null;
      detailAssetId = null;
      detailReturnFocus = null;
      detailPrefillKey = null;
      host.classList.remove("lbds-store", "lbds-kecleon");
      host.replaceChildren();
    },
    requestClose(_proceed: () => void): boolean {
      if (sheet.isOpen()) {
        return sheet.requestClose();
      }
      if (detailLayer !== null) {
        closeDetail();
        return false;
      }
      return true;
    },
  };
}
