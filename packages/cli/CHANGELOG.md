# @buzludeniz/devkit-cli

## 0.2.0

### Minor Changes

- [#19](https://github.com/buzludeniz/devkit/pull/19) [`cd21e0b`](https://github.com/buzludeniz/devkit/commit/cd21e0b8eb4761882f1763ab2e40645b126cde71) Thanks [@buzludeniz](https://github.com/buzludeniz)! - Upgrade `commander` from 12 to 15. Help output is unchanged, but two behaviours differ:
  
  - Passing more positional arguments than a command declares is now an error instead of being silently ignored. For example `devkit hello extra` now prints `error: too many arguments for 'hello'. Expected 0 arguments but got 1: extra.` and exits 1.
  - The CLI now requires Node.js 22.12 or newer (`engines.node` is `>=22.12.0`), because commander 15 is ESM-only and needs `require(esm)` support.

- [#22](https://github.com/buzludeniz/devkit/pull/22) [`9934877`](https://github.com/buzludeniz/devkit/commit/9934877cb2e42e0f1771fcbf0a95b8003ab1dba4) Thanks [@buzludeniz](https://github.com/buzludeniz)! - Add `--dry-run` to `devkit docs:generate` and `devkit release:changelog`. `docs:generate --dry-run` logs whether it would create or modify the output file (or that it is unchanged) without writing anything. `release:changelog --output <file> --dry-run` prints a line diff of the planned change and leaves the file untouched. Both exit 0.

- [#20](https://github.com/buzludeniz/devkit/pull/20) [`00c2e93`](https://github.com/buzludeniz/devkit/commit/00c2e937496dc6f48945d6007c484e21b42330eb) Thanks [@buzludeniz](https://github.com/buzludeniz)! - Add `--json` to `devkit git status` and `devkit analyze <file>`. `git status --json` prints the status object (`clean`, `branch`, `staged`, `modified`, `untracked`); `analyze --json` prints `{ file, score, lines, decisionPoints }`. Output without the flag and exit codes are unchanged.

- [#18](https://github.com/buzludeniz/devkit/pull/18) [`8c785eb`](https://github.com/buzludeniz/devkit/commit/8c785ebb2695c55712f0c3e08ff58858051e172d) Thanks [@buzludeniz](https://github.com/buzludeniz)! - Rename the packages from `@devkit/core` and `@devkit/cli` to `@buzludeniz/devkit-core` and `@buzludeniz/devkit-cli` (the `@devkit` npm scope belongs to an unrelated project). Both packages are now native ES modules with `types`/`import`/`default` export conditions, which fixes the built `devkit` binary crashing on start with `ERR_PACKAGE_PATH_NOT_EXPORTED`. Node.js 22 or newer is now required. The `devkit` binary name is unchanged.

- [#21](https://github.com/buzludeniz/devkit/pull/21) [`fccfc61`](https://github.com/buzludeniz/devkit/commit/fccfc61aaf24b74fef3c976e0685ba89441affa2) Thanks [@buzludeniz](https://github.com/buzludeniz)! - Add `devkit template list`, which prints each built-in template's name and description (`--json` prints `[{ name, description }]`). The `react-app` template now has a `description` ("A new React application"), so projects created from it get that field in their `package.json`.

### Patch Changes

- [#27](https://github.com/buzludeniz/devkit/pull/27) [`7eb0105`](https://github.com/buzludeniz/devkit/commit/7eb0105d9e3497ab3f1228e8d87398e50303e93a) Thanks [@buzludeniz](https://github.com/buzludeniz)! - `devkit doctor` now checks for Node.js 22.12.0 or newer, the version the CLI requires since the commander 15 upgrade. It used to pass on Node 20 and 22.0–22.11, where the CLI cannot run.

- [#27](https://github.com/buzludeniz/devkit/pull/27) [`7eb0105`](https://github.com/buzludeniz/devkit/commit/7eb0105d9e3497ab3f1228e8d87398e50303e93a) Thanks [@buzludeniz](https://github.com/buzludeniz)! - Stop publishing the compiled test files. They made up about half of each package (57 of 121 files in the CLI, 9 of 23 in core) and import `vitest`, which is not a dependency.

- [#27](https://github.com/buzludeniz/devkit/pull/27) [`7eb0105`](https://github.com/buzludeniz/devkit/commit/7eb0105d9e3497ab3f1228e8d87398e50303e93a) Thanks [@buzludeniz](https://github.com/buzludeniz)! - `devkit git status` and `devkit git branches` now work in a repository with no commits yet (for example right after `git init` and `devkit init`). Both used to exit 1 with `fatal: ambiguous argument 'HEAD'`. A detached HEAD is still reported as `HEAD`.

- [#27](https://github.com/buzludeniz/devkit/pull/27) [`7eb0105`](https://github.com/buzludeniz/devkit/commit/7eb0105d9e3497ab3f1228e8d87398e50303e93a) Thanks [@buzludeniz](https://github.com/buzludeniz)! - `devkit git status` no longer wraps file names that contain spaces or special characters in literal quotes (`"my notes.md"` is now `my notes.md`, in both the text and `--json` output). Copied files are now listed as staged.

- [#27](https://github.com/buzludeniz/devkit/pull/27) [`7eb0105`](https://github.com/buzludeniz/devkit/commit/7eb0105d9e3497ab3f1228e8d87398e50303e93a) Thanks [@buzludeniz](https://github.com/buzludeniz)! - `devkit plugin:load <package>` now resolves the package from the current project first. Before, it only looked next to devkit's own install, so a plugin installed in the project was reported as `Cannot find package` whenever devkit was installed globally or run from a source checkout.

- [#27](https://github.com/buzludeniz/devkit/pull/27) [`7eb0105`](https://github.com/buzludeniz/devkit/commit/7eb0105d9e3497ab3f1228e8d87398e50303e93a) Thanks [@buzludeniz](https://github.com/buzludeniz)! - Fix `devkit release:changelog --version <label>`. The root `-v, --version` flag swallowed it, so the command printed the devkit version (`0.1.0`) and exited instead of writing a changelog under the requested heading. Root options are now only read before the subcommand name; `devkit --version` and `devkit -v` are unchanged.

- [#29](https://github.com/buzludeniz/devkit/pull/29) [`e0d4fef`](https://github.com/buzludeniz/devkit/commit/e0d4fef256fdfcdc077cf8a94379a99cee008a93) Thanks [@buzludeniz](https://github.com/buzludeniz)! - `devkit version` and the `version` export of `@buzludeniz/devkit-core` now report the installed package's real version. Both were hard-coded to `0.1.0` and would have stayed there after every release.
- Updated dependencies [[`7eb0105`](https://github.com/buzludeniz/devkit/commit/7eb0105d9e3497ab3f1228e8d87398e50303e93a), [`8c785eb`](https://github.com/buzludeniz/devkit/commit/8c785ebb2695c55712f0c3e08ff58858051e172d), [`e0d4fef`](https://github.com/buzludeniz/devkit/commit/e0d4fef256fdfcdc077cf8a94379a99cee008a93)]:
  - @buzludeniz/devkit-core@0.2.0
