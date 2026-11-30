---
"@buzludeniz/devkit-cli": patch
---

`devkit plugin:load <package>` now resolves the package from the current project first. Before, it only looked next to devkit's own install, so a plugin installed in the project was reported as `Cannot find package` whenever devkit was installed globally or run from a source checkout.
