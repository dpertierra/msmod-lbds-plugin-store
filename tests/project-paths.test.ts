import { describe, expect, it } from "vitest";

import { toProjectPath } from "../src/project-paths.js";

describe("toProjectPath", () => {
  it("returns the relative path for a file inside a Linux project", () => {
    expect(
      toProjectPath("/p/juego", "/p/juego/Plugins/Mi plugin/script.rb"),
    ).toBe("Plugins/Mi plugin/script.rb");
  });

  it("returns the relative path for the project root with a trailing slash", () => {
    expect(toProjectPath("/p/juego/", "/p/juego/Graphics/x.png")).toBe(
      "Graphics/x.png",
    );
  });

  it("returns null for the project root itself", () => {
    expect(toProjectPath("/p/juego", "/p/juego")).toBeNull();
    expect(toProjectPath("/p/juego/", "/p/juego/")).toBeNull();
  });

  it("returns null for paths outside the project", () => {
    expect(toProjectPath("/p/juego", "/p/otro/x.png")).toBeNull();
  });

  it("does not confuse a sibling folder with the same prefix", () => {
    expect(toProjectPath("/p/juego", "/p/juego2/x.png")).toBeNull();
  });

  it("normalises Windows separators and compares the drive letter without case", () => {
    expect(
      toProjectPath("C:\\Juego", "c:/juego/Plugins/Plugin/meta.txt"),
    ).toBe("Plugins/Plugin/meta.txt");
    expect(toProjectPath("C:\\Juego", "c:\\juego\\Audio\\tema.ogg")).toBe(
      "Audio/tema.ogg",
    );
  });

  it("keeps Windows path case after the project root", () => {
    expect(
      toProjectPath("C:\\Juego", "C:\\Juego\\Graphics\\Fondo.PNG"),
    ).toBe("Graphics/Fondo.PNG");
  });
});
