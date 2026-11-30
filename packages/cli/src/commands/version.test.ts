import { createRequire } from "node:module";
import { afterEach, describe, expect, it, vi } from "vitest";
import { versionCommand } from "./version.js";

const require = createRequire(import.meta.url);
const manifest = require("../../package.json") as { version: string };

describe("versionCommand", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exists and has name version", () => {
    const cmd = versionCommand();
    expect(cmd.name()).toBe("version");
  });

  it("has a description", () => {
    const cmd = versionCommand();
    expect(cmd.description()).toBe("Show the devkit version");
  });

  it("prints the version from the package manifest", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await versionCommand().parseAsync([], { from: "user" });
    expect(log).toHaveBeenCalledWith(`devkit version ${manifest.version}`);
  });
});
