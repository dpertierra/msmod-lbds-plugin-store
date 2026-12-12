import type { FichaType } from "@la-base-de-sky/catalog-core";

import { apiRequest } from "./api.js";
import { isSpanish, tr } from "./i18n.js";
import type { SessionStore } from "./session-store.js";
import { ensureStyles } from "./styles.js";
import type { ModContext } from "./vendor/mod-api.js";

const MY_URL = "https://recursos.labasedesky.es/mis-recursos/";

function typeLabel(type: FichaType | "external"): string {
  switch (type) {
    case "plugin":
      return tr("Plugin");
    case "graphics":
      return tr("Graphics");
    case "audio":
      return tr("Audio");
    case "external":
      return tr("External tool");
  }
}

export type MyResourceType = FichaType | "external";

export interface MyResource {
  id: string;
  name: string;
  type: MyResourceType;
  catalog_url: string;
  repo_url: string;
  tag: string | null;
  can_manage: boolean;
  linkable: boolean;
}

export type SubmissionStatus =
  | "review"
  | "processing"
  | "published"
  | "incomplete"
  | "rejected";

export interface MySubmission {
  iid: number;
  kind: string;
  title: string;
  status: SubmissionStatus;
  status_text: string;
  issue_url: string;
  created_at: string;
  resource_id: string | null;
  reason: string | null;
}

export interface MyResponse {
  user: unknown;
  discord: unknown;
  resources: MyResource[];
  submissions: MySubmission[];
}

export interface MyViewOptions {
  onUploadVersion(resourceId: string): void;
}

export interface MyView {
  dispose(): void;
  relocalize(): void;
  requestClose(proceed: () => void): boolean;
}

type ViewState = "loading" | "error" | "ready";

function paragraph(
  doc: Document,
  text: string,
  className = "",
): HTMLParagraphElement {
  const element = doc.createElement("p");
  element.textContent = text;
  if (className !== "") {
    element.className = className;
  }
  return element;
}

function button(
  doc: Document,
  label: string,
  className = "ms-btn",
): HTMLButtonElement {
  const element = doc.createElement("button");
  element.type = "button";
  element.className = className;
  element.textContent = label;
  return element;
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function searchText(resource: MyResource): string {
  return normalize(
    [
      resource.name,
      resource.id,
      typeLabel(resource.type),
    ].join(" "),
  );
}

function matchesQuery(text: string, query: string): boolean {
  const normalized = normalize(query);
  if (normalized === "") {
    return true;
  }
  return normalized.split(" ").every((word) => text.includes(word));
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(isSpanish() ? "es-ES" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Madrid",
  }).format(new Date(iso));
}

function statusClass(status: SubmissionStatus): string {
  switch (status) {
    case "published":
      return " ms-pill-success";
    case "rejected":
      return " ms-pill-danger";
    case "incomplete":
      return " ms-pill-warning";
    default:
      return "";
  }
}

export function mountMyView(
  ctx: ModContext,
  sessions: SessionStore,
  host: HTMLElement,
  options: MyViewOptions,
): MyView {
  const doc = host.ownerDocument;
  ensureStyles(doc);
  host.classList.add("lbds-store");

  let state: ViewState = "loading";
  let error: string | null = null;
  let data: MyResponse | null = null;
  let disposed = false;
  let searchQuery = "";

  function openUrl(url: string): void {
    if (url === "") {
      return;
    }
    void ctx.ui.openUrl(url);
  }

  function createCard(resource: MyResource): HTMLElement {
    const card = doc.createElement("article");
    card.className = "ms-card lbds-card ms-my-card";
    card.dataset["search"] = searchText(resource);

    const title = doc.createElement("h3");
    title.className = "lbds-card-title";
    title.textContent = resource.name;
    card.append(title);

    const metaParts = [typeLabel(resource.type)];
    if (resource.tag !== null && resource.tag !== "") {
      metaParts.push(`v${resource.tag}`);
    }
    const meta = paragraph(doc, metaParts.join(" · "), "lbds-card-meta");
    card.append(meta);

    const actions = doc.createElement("div");
    actions.className = "lbds-card-actions lbds-my-actions";

    if (resource.type !== "external") {
      const upload = button(doc, tr("Upload new version"), "ms-btn primary");
      upload.addEventListener("click", () => {
        options.onUploadVersion(resource.id);
      });
      actions.append(upload);
    }

    const edit = button(doc, tr("Edit entry"));
    edit.addEventListener("click", () => {
      openUrl(MY_URL);
    });
    actions.append(edit);

    const catalog = button(doc, tr("View in the catalog"));
    catalog.addEventListener("click", () => {
      openUrl(resource.catalog_url);
    });
    actions.append(catalog);

    const repo = button(doc, tr("Repository"));
    repo.addEventListener("click", () => {
      openUrl(resource.repo_url);
    });
    actions.append(repo);

    card.append(actions);
    return card;
  }

  function createSubmission(submission: MySubmission): HTMLElement {
    const row = doc.createElement("li");
    row.className = "ms-submission";

    const main = doc.createElement("div");
    main.className = "ms-submission-main";

    const title = doc.createElement("span");
    title.className = "ms-submission-title";
    title.textContent = submission.title;

    const pill = doc.createElement("span");
    pill.className = `ms-pill${statusClass(submission.status)}`;
    pill.textContent = submission.status_text;

    const date = doc.createElement("time");
    date.dateTime = submission.created_at;
    date.textContent = formatDate(submission.created_at);

    const link = button(doc, tr("View the request"), "ms-btn ghost");
    link.addEventListener("click", () => {
      openUrl(submission.issue_url);
    });

    main.append(title, pill, date, link);
    row.append(main);

    if (submission.reason !== null && submission.reason !== "") {
      row.append(
        paragraph(
          doc,
          tr("Reason: {reason}", { reason: submission.reason }),
          "ms-submission-reason",
        ),
      );
    }

    return row;
  }

  function createLinkNotice(resources: MyResource[]): HTMLElement | null {
    const count = resources.filter((resource) => resource.linkable).length;
    if (count === 0) {
      return null;
    }
    const notice = doc.createElement("div");
    notice.className = "ms-notice ms-my-link";
    notice.append(
      paragraph(
        doc,
        tr(
          "Resources you submitted with Discord can move to your GitLab account. You will be a Maintainer of their repositories and can upload changes directly.",
        ),
      ),
    );
    const open = button(
      doc,
      count === 1
        ? tr("Link 1 resource and become a Maintainer")
        : tr("Link {count} resources and become a Maintainer", { count }),
    );
    open.addEventListener("click", () => {
      openUrl(MY_URL);
    });
    notice.append(open);
    return notice;
  }

  function createResourcesSection(resources: MyResource[]): HTMLElement {
    const section = doc.createElement("section");
    section.className = "ms-my-section";

    const heading = doc.createElement("h3");
    heading.textContent = tr("Your resources");
    section.append(heading);

    if (resources.length === 0) {
      section.append(
        paragraph(
          doc,
          tr(
            "You have no published resources. If you maintain a resource on GitLab, sign in with that account.",
          ),
          "ms-empty",
        ),
      );
      return section;
    }

    const list = doc.createElement("div");
    list.className = "lbds-list ms-my-list";
    for (const resource of resources) {
      list.append(createCard(resource));
    }
    section.append(list);

    if (resources.length > 6) {
      const search = doc.createElement("div");
      search.className = "ms-my-search";

      const input = doc.createElement("input");
      input.type = "search";
      input.id = "ms-my-search";
      input.autocomplete = "off";
      input.placeholder = tr("Resource name…");
      input.setAttribute("aria-describedby", "ms-my-search-count");

      const label = doc.createElement("label");
      label.className = "ms-field";
      const caption = doc.createElement("span");
      caption.className = "ms-label";
      caption.textContent = tr("Search in your resources");
      label.append(caption, input);

      const count = paragraph(doc, "", "ms-my-count");
      count.id = "ms-my-search-count";
      count.setAttribute("aria-live", "polite");

      const noMatch = paragraph(doc, "", "ms-empty");
      noMatch.hidden = true;

      input.value = searchQuery;
      const update = (): void => {
        const query = searchQuery;
        const hasQuery = normalize(query) !== "";
        let visible = 0;
        for (const card of list.querySelectorAll<HTMLElement>(".ms-my-card")) {
          const matches = matchesQuery(card.dataset["search"] ?? "", query);
          card.hidden = !matches;
          if (matches) {
            visible += 1;
          }
        }
        count.textContent = hasQuery
          ? tr("{visible} of {total} resources", {
              visible,
              total: resources.length,
            })
          : tr("{count} resources", { count: resources.length });
        noMatch.textContent =
          hasQuery && visible === 0
            ? tr("No resource matches «{query}».", { query })
            : "";
        noMatch.hidden = !(hasQuery && visible === 0);
      };
      input.addEventListener("input", () => {
        searchQuery = input.value;
        update();
      });
      update();
      search.append(label, count, noMatch);
      section.insertBefore(search, list);
    }

    return section;
  }

  function createSubmissionsSection(
    submissions: MySubmission[],
  ): HTMLElement {
    const section = doc.createElement("section");
    section.className = "ms-my-section";

    const heading = doc.createElement("h3");
    heading.textContent = tr("Your requests");
    section.append(heading);

    if (submissions.length === 0) {
      section.append(paragraph(doc, tr("You have no requests."), "ms-empty"));
      return section;
    }

    const list = doc.createElement("ul");
    list.className = "ms-submissions";
    for (const submission of submissions) {
      list.append(createSubmission(submission));
    }
    section.append(list);
    return section;
  }

  function render(): void {
    if (disposed) {
      return;
    }
    host.replaceChildren();

    const root = doc.createElement("div");
    root.className = "ms-my";
    host.append(root);

    const header = doc.createElement("header");
    header.className = "ms-my-header";
    const heading = doc.createElement("h2");
    heading.className = "ms-my-title";
    heading.textContent = tr("My resources");
    const refresh = button(doc, tr("Refresh"));
    refresh.disabled = state === "loading";
    refresh.addEventListener("click", () => {
      void load();
    });
    header.append(heading, refresh);
    root.append(header);

    if (state === "loading") {
      root.append(paragraph(doc, tr("Loading your resources…"), "ms-empty"));
      return;
    }

    if (state === "error" || data === null) {
      const notice = doc.createElement("div");
      notice.className = "ms-notice danger";
      notice.textContent = error ?? "";
      const retry = button(doc, tr("Try again"));
      retry.addEventListener("click", () => {
        void load();
      });
      const wrapper = doc.createElement("div");
      wrapper.className = "lbds-retry";
      wrapper.append(notice, retry);
      root.append(wrapper);
      return;
    }

    const linkNotice = createLinkNotice(data.resources);
    if (linkNotice !== null) {
      root.append(linkNotice);
    }
    root.append(createResourcesSection(data.resources));
    root.append(createSubmissionsSection(data.submissions));
  }

  async function load(): Promise<void> {
    const session = sessions.current();
    if (session === null) {
      return;
    }
    state = "loading";
    error = null;
    render();

    const result = await apiRequest<MyResponse>("/my", {
      token: session.token,
    });
    if (disposed) {
      return;
    }
    if (!result.ok) {
      if (result.status === 401) {
        await sessions.clear();
        return;
      }
      state = "error";
      error = result.error;
      render();
      return;
    }

    data = result.data;
    state = "ready";
    render();
  }

  void load();

  return {
    relocalize(): void {
      render();
    },
    dispose(): void {
      disposed = true;
      host.classList.remove("lbds-store");
      host.replaceChildren();
    },
    requestClose(_proceed: () => void): boolean {
      return true;
    },
  };
}
