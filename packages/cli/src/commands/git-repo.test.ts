import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getBranches, getCurrentBranch } from "./git-branch.js";
import { getGitStatus } from "./git-status.js";

// Runs the git helpers against real temporary repositories; the sibling
// git-status and git-branch tests cover parsing with a mocked git.
describe("git helpers in a real repository", () => {
  let repo: string;

  function git(...args: string[]): void {
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.com",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd: repo, stdio: "ignore" },
    );
  }

  beforeEach(async () => {
    repo = await mkdtemp(join(tmpdir(), "devkit-git-"));
    git("init", "-q", "--initial-branch=main");
  });

  afterEach(async () => {
    await rm(repo, { recursive: true, force: true });
  });

  it("reads status in a repository with no commits yet", async () => {
    await writeFile(join(repo, "package.json"), "{}\n", "utf8");

    const status = await getGitStatus(repo);

    expect(status).toEqual({
      clean: false,
      branch: "main",
      staged: [],
      modified: [],
      untracked: ["package.json"],
    });
  });

  it("lists branches in a repository with no commits yet", async () => {
    await expect(getBranches(repo)).resolves.toEqual({ current: "main", all: [] });
  });

  it("reports HEAD when the checkout is detached", async () => {
    git("commit", "-q", "--allow-empty", "-m", "feat: first");
    git("checkout", "-q", "--detach");

    await expect(getCurrentBranch(repo)).resolves.toBe("HEAD");
  });
});
