import type {
  InstallRecord,
  Release,
  Resource,
  ResourceType,
} from "@la-base-de-sky/catalog-schema";
import type { ProjectState } from "@la-base-de-sky/catalog-core";
import { describe, expect, it } from "vitest";

import {
  filterResources,
  matchesQuery,
  normalize,
  searchText,
} from "../src/filters.js";

const HASH = "a".repeat(64);

function release(tag: string, date = "2026-01-01T00:00:00Z"): Release {
  return {
    tag,
    date,
    notes: "",
    zip: {
      url: `https://example.com/${tag}.zip`,
      sha256: HASH,
      size: 100,
    },
  };
}

function resource(
  id: string,
  name: string,
  type: ResourceType = "plugin",
  extra: Partial<Resource> = {},
): Resource {
  return {
    id,
    type,
    name,
    description: "",
    tags: [],
    credits: [],
    license: null,
    website: null,
    url: type === "external" ? "https://example.com" : null,
    incomplete: false,
    repo_url: null,
    project_id: null,
    gitlab_user: null,
    discord_id: null,
    maintainers: [],
    screenshots: [],
    cover: "https://example.com/cover.png",
    instructions_html: null,
    readme_html: null,
    lbds_min: null,
    release: type === "external" ? null : release("1.0.0"),
    plugins: [],
    roots: [],
    extras: [],
    ...extra,
  };
}

function record(id: string, tag: string): InstallRecord {
  return {
    format: 1,
    id,
    tag,
    sha256: HASH,
    installed_at: "2026-01-01T00:00:00Z",
    complete: true,
    plugins: [],
    files: [],
  };
}

function state(partial: Partial<ProjectState> = {}): ProjectState {
  return {
    lbdsVersion: "21.1",
    plugins: [],
    records: [],
    warnings: [],
    ...partial,
  };
}

const everything = {
  query: "",
  status: "all" as const,
  type: "all" as const,
  sort: "name" as const,
};

describe("normalize and matchesQuery", () => {
  it("ignores case, accents and extra whitespace", () => {
    expect(normalize("  Pokémon  Esencial ")).toBe("pokemon esencial");
    expect(matchesQuery(normalize("Pokémon Esencial"), "POKEMON")).toBe(true);
    expect(matchesQuery("audio de combate", "combate audio")).toBe(true);
    expect(matchesQuery("audio de combate", "combate musica")).toBe(false);
  });
});

describe("searchText", () => {
  it("includes name, description, tags and authors", () => {
    const item = resource("foo", "Foo", "plugin", {
      description: "Un plugin de mapas",
      tags: ["gráficos"],
      credits: ["José"],
      maintainers: ["Ana"],
    });
    const text = searchText(item);

    expect(text).toContain("foo");
    expect(text).toContain("mapas");
    expect(text).toContain("graficos");
    expect(text).toContain("jose");
    expect(text).toContain("ana");
  });
});

describe("filterResources", () => {
  const installed = resource("installed", "Instalado", "plugin");
  const updatable = resource("updatable", "Actualizable", "graphics");
  const fresh = resource("fresh", "Nuevo", "audio");
  const external = resource("external", "Herramienta", "external");

  const projectState = state({
    records: [record("installed", "1.0.0"), record("updatable", "0.9.0")],
  });
  const resources = [installed, updatable, fresh, external];

  it("filters resources installed and up to date", () => {
    const result = filterResources(resources, projectState, {
      ...everything,
      status: "installed",
    });
    expect(result.map((item) => item.id)).toEqual(["installed"]);
  });

  it("filters only resources with a pending update", () => {
    const result = filterResources(resources, projectState, {
      ...everything,
      status: "update",
    });
    expect(result.map((item) => item.id)).toEqual(["updatable"]);
  });

  it("filters not-installed resources and leaves out not-applicable ones", () => {
    const result = filterResources(resources, projectState, {
      ...everything,
      status: "not-installed",
    });
    expect(result.map((item) => item.id)).toEqual(["fresh"]);
  });

  it("filters by type", () => {
    expect(
      filterResources(resources, projectState, {
        ...everything,
        type: "plugin",
      }).map((item) => item.id),
    ).toEqual(["installed"]);
    expect(
      filterResources(resources, projectState, {
        ...everything,
        type: "graphics",
      }).map((item) => item.id),
    ).toEqual(["updatable"]);
    expect(
      filterResources(resources, projectState, {
        ...everything,
        type: "audio",
      }).map((item) => item.id),
    ).toEqual(["fresh"]);
  });

  it("keeps every resource, including external ones, in the all type", () => {
    expect(
      filterResources(resources, projectState, everything).map(
        (item) => item.id,
      ),
    ).toEqual(["updatable", "external", "installed", "fresh"]);
  });

  it("sorts by name in Spanish", () => {
    const sorted = filterResources(
      [
        resource("z", "Zorro"),
        resource("a", "abeja"),
        resource("m", "Mula"),
      ],
      projectState,
      everything,
    );
    expect(sorted.map((item) => item.name)).toEqual(["abeja", "Mula", "Zorro"]);
  });

  it("sorts by most recent release and leaves undated resources last", () => {
    const sorted = filterResources(
      [
        resource("old", "Viejo", "plugin", {
          release: release("1.0.0", "2025-01-01T00:00:00Z"),
        }),
        resource("external", "Herramienta", "external"),
        resource("new", "Nuevo", "plugin", {
          release: release("2.0.0", "2026-06-01T00:00:00Z"),
        }),
        resource("tie", "Empate", "audio", {
          release: release("1.1.0", "2026-06-01T00:00:00Z"),
        }),
      ],
      projectState,
      { ...everything, sort: "recent" },
    );
    expect(sorted.map((item) => item.id)).toEqual([
      "tie",
      "new",
      "old",
      "external",
    ]);
  });

  it("hides resources with an AI declaration when asked", () => {
    const aiResource = resource("ai", "Con IA", "plugin", {
      ai: ["code", "graphics"],
    });
    const result = filterResources(
      [aiResource, ...resources],
      projectState,
      { ...everything, hideAi: true },
    );
    expect(result.map((item) => item.id)).toEqual([
      "updatable",
      "external",
      "installed",
      "fresh",
    ]);
    expect(
      filterResources([aiResource, ...resources], projectState, everything).map(
        (item) => item.id,
      ),
    ).toContain("ai");
  });

  it("combines text and status filters", () => {
    const result = filterResources(resources, projectState, {
      query: "nuevo",
      status: "not-installed",
      type: "audio",
      sort: "name",
    });
    expect(result.map((item) => item.id)).toEqual(["fresh"]);
  });
});
