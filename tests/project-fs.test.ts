import { detectProject, readProjectState } from "@la-base-de-sky/catalog-core";
import { describe, expect, it } from "vitest";

import { createModProjectFs } from "../src/project-fs.js";
import { createFakeFs } from "./fake-fs.js";

const encoder = new TextEncoder();

function bytes(value: string): Uint8Array {
  return encoder.encode(value);
}

describe("fake FsCtx", () => {
  it("refuses to write a file when its parent folder does not exist", async () => {
    const fs = createFakeFs({ "Game.ini": "[Game]\n" });
    await expect(
      fs.writeProjectFileBytes("Graphics/Pictures/a.png", new Uint8Array([1])),
    ).rejects.toThrow();
  });

  it("refuses to remove the root and the first-level folders", async () => {
    const fs = createFakeFs({ "Plugins/LBDS/meta.txt": "Name = LBDS\n" });
    await expect(fs.removeProjectDir("")).rejects.toThrow();
    await expect(fs.removeProjectDir("Plugins")).rejects.toThrow();
  });

  it("refuses to remove a non-empty folder without recursive", async () => {
    const fs = createFakeFs({ "Plugins/Empty/keep.txt": "x" });
    await expect(fs.removeProjectDir("Plugins/Empty")).rejects.toThrow();
    await expect(
      fs.removeProjectDir("Plugins/Empty", { recursive: true }),
    ).resolves.toBeUndefined();
    expect(fs.hasDir("Plugins/Empty")).toBe(false);
  });
});

describe("createModProjectFs", () => {
  it("returns null for a missing file and for a directory", async () => {
    const fs = createFakeFs({ "Plugins/LBDS/meta.txt": "Name = LBDS\n" });
    const adapter = createModProjectFs(fs);

    expect(await adapter.readFile("missing.txt")).toBeNull();
    expect(await adapter.readFile("Plugins")).toBeNull();
    expect(await adapter.readFile("Plugins/LBDS/meta.txt")).not.toBeNull();
  });

  it("creates missing parent folders before writing", async () => {
    const fs = createFakeFs({ "Game.ini": "[Game]\n" });
    const adapter = createModProjectFs(fs);

    await adapter.writeFile("Plugins/Foo/Graphics/a.txt", bytes("hola"));

    expect(fs.hasDir("Plugins/Foo/Graphics")).toBe(true);
    expect(fs.text("Plugins/Foo/Graphics/a.txt")).toBe("hola");
    expect(await adapter.readFile("Plugins/Foo/Graphics/a.txt")).toEqual(
      bytes("hola"),
    );
  });

  it("writes a file at the project root without creating folders", async () => {
    const fs = createFakeFs({ "Game.ini": "[Game]\n" });
    const adapter = createModProjectFs(fs);

    await adapter.writeFile("Readme.txt", bytes("hola"));

    expect(fs.text("Readme.txt")).toBe("hola");
  });

  it("removes files that exist and ignores missing ones", async () => {
    const fs = createFakeFs({ "Plugins/a.txt": "x" });
    const adapter = createModProjectFs(fs);

    await adapter.removeFile("Plugins/missing.txt");
    await adapter.removeFile("Plugins/a.txt");

    expect(fs.hasFile("Plugins/a.txt")).toBe(false);
  });

  it("lists the root and existing folders, and returns null otherwise", async () => {
    const fs = createFakeFs({
      "Game.ini": "x",
      "Plugins/LBDS/meta.txt": "x",
      "Data/Scripts.rxdata": "x",
    });
    const adapter = createModProjectFs(fs);

    expect(await adapter.listDir("")).toEqual([
      "Data",
      "Game.ini",
      "Plugins",
    ]);
    expect(await adapter.listDir("Plugins")).toEqual(["LBDS"]);
    expect(await adapter.listDir("missing")).toBeNull();
    expect(await adapter.listDir("Game.ini")).toBeNull();
  });

  it("removes empty folders and ignores missing ones", async () => {
    const fs = createFakeFs({ "Plugins/Empty/x.txt": "x" });
    const adapter = createModProjectFs(fs);

    await adapter.removeDir("Plugins/Missing");
    await fs.removeProjectFile("Plugins/Empty/x.txt");
    await adapter.removeDir("Plugins/Empty");

    expect(fs.hasDir("Plugins/Empty")).toBe(false);
  });
});

function createLbdsProject() {
  const hash = "a".repeat(64);
  return createFakeFs({
    "Game.ini": "[Game]\nTitle=Prueba\n",
    "Data/Scripts.rxdata": new Uint8Array([0]),
    "Data/Scripts/999_Main/999_Main.rb":
      'module LBDSKY\n  VERSION = "21.1"\nend\n',
    "Plugins/LBDS/meta.txt": "Name = LBDS\nVersion = 21.1\nLBDS = 21.1\n",
    "Plugins/Test Plugin/meta.txt": "Name = Test Plugin\nVersion = 1.0.0\n",
    "Plugins/.instalados/test-plugin.json": JSON.stringify({
      format: 1,
      id: "test-plugin",
      tag: "1.0.0",
      sha256: hash,
      installed_at: "2026-01-01T00:00:00Z",
      complete: true,
      plugins: [
        {
          name: "Test Plugin",
          version: "1.0.0",
          dir: "Plugins/Test Plugin",
        },
      ],
      files: [{ path: "Plugins/Test Plugin/meta.txt", sha256: hash }],
    }),
  });
}

describe("detectProject and readProjectState over the adapter", () => {
  it("detects an LBDS project and reads its state", async () => {
    const fs = createLbdsProject();
    const adapter = createModProjectFs(fs);

    expect(await detectProject(adapter)).toEqual({ ok: true });

    const state = await readProjectState(adapter);
    expect(state.lbdsVersion).toBe("21.1");
    expect(state.plugins.map((plugin) => plugin.name)).toEqual([
      "LBDS",
      "Test Plugin",
    ]);
    expect(state.records.map((record) => record.id)).toEqual(["test-plugin"]);
    expect(state.warnings).toEqual([]);
  });

  it("rejects a folder that is not an RPG Maker XP project", async () => {
    const adapter = createModProjectFs(createFakeFs({ "readme.txt": "x" }));

    const check = await detectProject(adapter);
    expect(check.ok).toBe(false);
  });

  it("rejects an RPG Maker XP project without a Plugins folder", async () => {
    const adapter = createModProjectFs(
      createFakeFs({
        "Game.ini": "x",
        "Data/Scripts.rxdata": "x",
      }),
    );

    const check = await detectProject(adapter);
    expect(check.ok).toBe(false);
  });
});
