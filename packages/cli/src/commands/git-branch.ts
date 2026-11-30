import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface BranchInfo {
  current: string;
  all: string[];
}

/**
 * Returns the checked-out branch name, or `HEAD` when the checkout is detached.
 *
 * `git rev-parse --abbrev-ref HEAD` fails in a repository with no commits yet,
 * so the symbolic ref is read first: it names the branch before the first
 * commit. A detached HEAD has no symbolic ref and falls back to `rev-parse`.
 */
export async function getCurrentBranch(cwd: string = process.cwd()): Promise<string> {
  try {
    const { stdout } = await execFileAsync("git", ["symbolic-ref", "--quiet", "--short", "HEAD"], {
      cwd,
    });
    return stdout.trim();
  } catch {
    const { stdout } = await execFileAsync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd });
    return stdout.trim();
  }
}

export async function getBranches(cwd: string = process.cwd()): Promise<BranchInfo> {
  const [current, { stdout: allOut }] = await Promise.all([
    getCurrentBranch(cwd),
    execFileAsync("git", ["branch", "--format=%(refname:short)"], { cwd }),
  ]);

  return {
    current,
    all: allOut
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
  };
}
