# muse-space-space-packager

[Japanese](README.ja.md) | **English**

Distribution repository for the Muse space "Space Packager".

## Summary

Space Packager turns a Muse space into a redistributable ZIP package, and installs
spaces back from such packages. On the space's screen the user picks a target space
from a list; a chat-side agent then does the packaging or installation in the
background — verifying hashes, scanning the source for personal data or credentials
beforehand, and stopping with a report when something needs a human decision.
Install sources are an uploaded ZIP file or a GitHub repository URL.

The UI is bilingual (Japanese / English, switchable on screen).

## What's inside

| Path | Contents |
| --- | --- |
| `app/` | The space's source (client / server / drizzle), including `space.json`, `package.json` and the lockfile |
| `manifest.json` | Package metadata (package_format 1, version 0.1.0) |
| `INSTALL.md` | Installation procedure (in Japanese) |
| `SHA256SUMS.txt` | SHA-256 of every file under `app/` |
| `skill/SKILL.md` | The canonical procedure file the space's background tasks read; place it under `~/workspace/custom-skills/muse_space_packager/` when installing |

## Install

Hand this repository's URL to Muse and ask it to install the space.
The procedure of record is [INSTALL.md](INSTALL.md); machine-readable details are
in [manifest.json](manifest.json).

- No shell scripts are included (installation is a source import by the Muse builder)
- No user data is included (run history and settings start empty)
- The space declares no scheduled jobs, so there is nothing to hand over after install

## What is NOT in this repository

Only the space's source is distributed. The personal data that sits alongside a
space in a real Muse environment — run history, settings, produced ZIP packages,
credentials — is deliberately not included and will not be added.

## Status and known limitations

- Built for platformVersion 33. A different platform version in the destination
  environment needs re-verification first.
- The space does not work standalone: packaging and installation are executed by
  a chat-side agent in the background, at the user's request on screen.
- `app/package.json` references the space SDK by a platform-local file path
  (`file:/opt/hatch/skills/spaces/ts-runtime/dist/space-sdk.tgz`). The path is
  provided by the Muse platform and is expected to resolve at the destination.
- `app/DATA-PLAN.md` is a design document; its historical records still contain
  absolute paths from the author's environment, builder session IDs, working
  file names, and the names of other spaces. Documentation only; none of it
  affects the running space.
- The packager excludes itself from its own packaging target list, by design.
- Display times follow the timezone Muse holds for the user, recorded by the
  tasks; until one is recorded, the device timezone is used.

## Requirements

- A Muse environment (see the platformVersion note above)
- bun 1.3.10
- The bundled skill file placed at
  `~/workspace/custom-skills/muse_space_packager/SKILL.md` (source:
  `skill/SKILL.md` in this repository). The space's background tasks read it
  as their canonical procedure; see INSTALL.md.

## License

MIT License — see [LICENSE](LICENSE). Copyright (c) 2026 Meru.
