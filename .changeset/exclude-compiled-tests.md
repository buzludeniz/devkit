---
"@buzludeniz/devkit-cli": patch
"@buzludeniz/devkit-core": patch
---

Stop publishing the compiled test files. They made up about half of each package (57 of 121 files in the CLI, 9 of 23 in core) and import `vitest`, which is not a dependency.
