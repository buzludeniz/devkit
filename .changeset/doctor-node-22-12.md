---
"@buzludeniz/devkit-cli": patch
---

`devkit doctor` now checks for Node.js 22.12.0 or newer, the version the CLI requires since the commander 15 upgrade. It used to pass on Node 20 and 22.0–22.11, where the CLI cannot run.
