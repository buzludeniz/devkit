# @buzludeniz/devkit-core

## 0.2.0

### Minor Changes

- [#18](https://github.com/buzludeniz/devkit/pull/18) [`8c785eb`](https://github.com/buzludeniz/devkit/commit/8c785ebb2695c55712f0c3e08ff58858051e172d) Thanks [@buzludeniz](https://github.com/buzludeniz)! - Rename the packages from `@devkit/core` and `@devkit/cli` to `@buzludeniz/devkit-core` and `@buzludeniz/devkit-cli` (the `@devkit` npm scope belongs to an unrelated project). Both packages are now native ES modules with `types`/`import`/`default` export conditions, which fixes the built `devkit` binary crashing on start with `ERR_PACKAGE_PATH_NOT_EXPORTED`. Node.js 22 or newer is now required. The `devkit` binary name is unchanged.

### Patch Changes

- [#27](https://github.com/buzludeniz/devkit/pull/27) [`7eb0105`](https://github.com/buzludeniz/devkit/commit/7eb0105d9e3497ab3f1228e8d87398e50303e93a) Thanks [@buzludeniz](https://github.com/buzludeniz)! - Stop publishing the compiled test files. They made up about half of each package (57 of 121 files in the CLI, 9 of 23 in core) and import `vitest`, which is not a dependency.

- [#29](https://github.com/buzludeniz/devkit/pull/29) [`e0d4fef`](https://github.com/buzludeniz/devkit/commit/e0d4fef256fdfcdc077cf8a94379a99cee008a93) Thanks [@buzludeniz](https://github.com/buzludeniz)! - `devkit version` and the `version` export of `@buzludeniz/devkit-core` now report the installed package's real version. Both were hard-coded to `0.1.0` and would have stayed there after every release.
