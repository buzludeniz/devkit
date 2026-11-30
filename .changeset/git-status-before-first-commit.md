---
"@buzludeniz/devkit-cli": patch
---

`devkit git status` and `devkit git branches` now work in a repository with no commits yet (for example right after `git init` and `devkit init`). Both used to exit 1 with `fatal: ambiguous argument 'HEAD'`. A detached HEAD is still reported as `HEAD`.
