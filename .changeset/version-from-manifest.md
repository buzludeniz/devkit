---
"@buzludeniz/devkit-cli": patch
"@buzludeniz/devkit-core": patch
---

`devkit version` and the `version` export of `@buzludeniz/devkit-core` now report the installed package's real version. Both were hard-coded to `0.1.0` and would have stayed there after every release.
