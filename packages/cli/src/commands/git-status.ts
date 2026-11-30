import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getCurrentBranch } from "./git-branch.js";

const execFileAsync = promisify(execFile);

export interface GitStatus {
  clean: boolean;
  branch: string;
  staged: string[];
  modified: string[];
  untracked: string[];
}

export async function getGitStatus(cwd: string = process.cwd()): Promise<GitStatus> {
  const [branch, { stdout: porcelainOut }] = await Promise.all([
    getCurrentBranch(cwd),
    execFileAsync("git", ["status", "--porcelain"], { cwd }),
  ]);

  const staged: string[] = [];
  const modified: string[] = [];
  const untracked: string[] = [];

  for (const line of porcelainOut.split("\n")) {
    if (!line.trim()) continue;
    const indexStatus = line[0];
    const workTreeStatus = line[1];
    let file = line.slice(3);

    if (indexStatus === "?") {
      untracked.push(file);
      continue;
    }

    if (indexStatus === "R") {
      const renameArrow = file.indexOf(" -> ");
      if (renameArrow !== -1) file = file.slice(renameArrow + 4);
    }

    if (indexStatus === "A" || indexStatus === "M" || indexStatus === "D" || indexStatus === "R") {
      staged.push(file);
    }
    if (workTreeStatus === "M" || workTreeStatus === "D") {
      modified.push(file);
    }
  }

  return {
    clean: staged.length === 0 && modified.length === 0 && untracked.length === 0,
    branch,
    staged,
    modified,
    untracked,
  };
}
