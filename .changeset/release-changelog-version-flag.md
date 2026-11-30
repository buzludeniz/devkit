---
"@buzludeniz/devkit-cli": patch
---

Fix `devkit release:changelog --version <label>`. The root `-v, --version` flag swallowed it, so the command printed the devkit version (`0.1.0`) and exited instead of writing a changelog under the requested heading. Root options are now only read before the subcommand name; `devkit --version` and `devkit -v` are unchanged.
