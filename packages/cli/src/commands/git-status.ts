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
    // -z keeps paths verbatim: without it git wraps paths containing spaces or
    // special characters in quotes, and those quotes ended up in the output.
    execFileAsync("git", ["status", "--porcelain", "-z"], { cwd }),
  ]);

  const staged: string[] = [];
  const modified: string[] = [];
  const untracked: string[] = [];
  const records = porcelainOut.split("\0");

  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    if (record.length < 4) continue;
    const indexStatus = record[0];
    const workTreeStatus = record[1];
    const file = record.slice(3);

    if (indexStatus === "?") {
      untracked.push(file);
      continue;
    }

    // A rename or copy is followed by a second record holding the original path.
    if (indexStatus === "R" || indexStatus === "C") index += 1;

    if (
      indexStatus === "A" ||
      indexStatus === "M" ||
      indexStatus === "D" ||
      indexStatus === "R" ||
      indexStatus === "C"
    ) {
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
