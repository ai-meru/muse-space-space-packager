# Muse Space Packager

Package an existing Muse space into a distribution ZIP, install a space from a distribution ZIP without regenerating its source, and validate the result.

Status: prototype, verified on 2026-12-09 in one Muse environment with a minimal fullstack counter app. Cross-environment use is untested.

## Package format

- Keep one folder per package with `manifest.json`, `INSTALL.md`, `SHA256SUMS.txt`, and the space source under `app/`.
- Do not include shell scripts in the package. Method A never executes them, and a bundled script can trigger the recipient side's security confirmation for code execution. (Evidence, 2026-12-09: a script-free package installed in a non-vanilla recipient environment without the confirmation prompt; not definitive because the environment was not vanilla, but script-free is the default policy.)

- Write `manifest.json` in the format of section 5.1 of the space authoring specification (スペース作成仕様書): `package_format`, `package_name`, `package_version`, `created`, `space.name` / `space.slug` / `space.description` / `space.kind` / `space.runtime` / `space.platformVersion`, `environment.packageManager` / `environment.dependencies_file` / `environment.lock_file` / `environment.notes`, `install.method` (`builder-import (Method A)`) / `install.instructions` / `install.parameters` / `install.notes` / `install.scripts_included`, `excluded_from_package` (an array of `{path, reason}` objects), and `hashes`. Whether user data is included is expressed by the presence of `app/app.db` in the package, not by a dedicated key. Capabilities are written in `INSTALL.md`, never in `manifest.json`.

- Include the source files that define the space, such as `client/src`, `server/src`, `drizzle`, `space.json`, `package.json`, the lock file, tsconfig files, `bunfig.toml`, and the icon.

- Exclude user data and secrets from every package, including `app.db` with its `-shm` and `-wal` files, credentials, personal configuration, and builder internal state such as `.harness` and `audits`.

- Exclude platform-generated files, which the destination environment regenerates: `AGENTS.md` and `drizzle/meta/_journal.json`. Also exclude `server/.generated`, `.tsbuildinfo` files, `.bun-cache`, and `.xmds-icon`.

- Exclude `node_modules` and build outputs, and let the lock file reproduce dependencies at install time.

## Export a space into a ZIP

- Read the target space folder under `~/workspace/ts-spaces/<slug>` and copy only the includable source files listed in the package format section.

- Grep the copied source for personal data, credentials, and environment-specific values, and remove or report anything that must not be distributed.

- Record the SHA-256 of every file under `app/` in `SHA256SUMS.txt`, one line per file as `<sha256><two spaces><path>`, where the path is relative to `app/` and starts with `./` (specification section 5.2). Verification runs inside `app/` with `sha256sum -c ../SHA256SUMS.txt`. `manifest.json`, `INSTALL.md`, and `SHA256SUMS.txt` itself are not listed.

- Write `INSTALL.md` so the install procedure works from that document alone, including the exact builder instruction for the import step.

- Zip the package folder and record the ZIP file name, size, and SHA-256 for the report.

## Install a space from a ZIP

- Extract the ZIP into a fresh working directory and work only from that extraction, never from the original development folder.

- Read `manifest.json` first and check the runtime, platformVersion, and dependency assumptions against the current environment, and report any mismatch before creating anything.

- Verify the extracted files against `SHA256SUMS.txt` before installing, by running `sha256sum -c ../SHA256SUMS.txt` from inside the extracted `app/` folder.

- Create the space with `artifact.create_web_fullstack` for a fullstack package or `artifact.create_web_static` for a static package, and put the import instruction in the creation request.

- Pass every required argument of the creation tool, or the creation cannot start: `name` (the new space's name), `icon_subject` (a short factual description of the source space), `verbatim_request` (the full import instruction), and `capabilities` (`public_web_read` and `connectors`; an empty connector list is fine when the source needs no external connectors). Never call the tool with arguments missing. (Lesson, 2026-12-14: the Space Packager space's install task omitted these from its instructions and its installs failed to start twice.)

- Write the import instruction to tell the builder to use the extracted source as-is, to change only the new space name, slug, registration data, and settings the environment requires, and to report a constraint instead of reimplementing when it cannot read or may not copy the source. Include the absolute path of the extracted `app/` folder, and, when the package carries no data, say to initialize with an empty database.

- Never place source files into `~/workspace/ts-spaces` by hand to register a space, because file placement alone does not register a space.

- Use `artifact.edit` with the same import instruction only when replacing the implementation of a space that is already registered, and expect the migration file layout to differ because applied migrations cannot be rewritten.

## Installs started from the Space Packager space

- The Space Packager space's background task cannot create the space: the creation tool needs the calling agent to belong to a conversation, and a task spawned from a space action has none, so the call is rejected before the build starts (confirmed in a real run on 2027-01-01). The task therefore does everything up to creation — fetch or clone, extraction, the suspicious-source scan, the pre-import hash verification, and the managed cron job declaration check — and records a "ready" run with the extracted `app/` folder's absolute path, the decided name and slug, the kind, whether data is included, and the cron job declarations.
- When the user pastes the space's creation request into a chat, complete the installation from that record: create the space from the recorded extracted folder exactly as in the install procedure above, then run the validation below, and report the cron job declarations instead of re-registering them.

## Validate an installation

- Compare the installed space against the package with SHA-256 for every file listed in `SHA256SUMS.txt`, and treat any difference outside the allowed set as a failed import.

- Allow differences only in the space name, slug, and description, the `package.json` name, the page title in `client/index.html`, and an automatic `platformVersion` update by the platform. `drizzle/meta/_journal.json` is not part of the package and is not a comparison target. `icon.webp` is regenerated by the platform when the space is registered, so exclude it from the comparison as well.

- List the installed space with `artifact.list` and confirm it appears under the new slug.

- Run the space actions with `artifact.invoke_action` and confirm the action names, arguments, return shape, and persistence match the package.

- Change the value in the new space and confirm the source space value does not move, so the databases are independent.

- Present the result with a deep link to the new space in the form hatch://s/<slug>.

## Available connectors

- None. This skill uses the artifact tools and local file tools only.
