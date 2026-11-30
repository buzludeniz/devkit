---
"@buzludeniz/devkit-cli": patch
---

`devkit git status` no longer wraps file names that contain spaces or special characters in literal quotes (`"my notes.md"` is now `my notes.md`, in both the text and `--json` output). Copied files are now listed as staged.
