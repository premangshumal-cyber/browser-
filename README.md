# Rill

Rill is a desktop browser for Windows x64. It embeds Chromium through Electron and implements its own tab strip, address bar, profile database and privacy controls. The Windows installer and its checksum are available on the [releases page](https://github.com/premangshumal-cyber/browser-/releases).

## Run from source

Install Git and Node.js 24 LTS. The tested Node version is in .nvmrc. The first installation needs internet access for the dependencies and Electron runtime.

```sh
git clone https://github.com/premangshumal-cyber/browser-
cd browser-
npm install
npm run dev
```

The development command compiles the main process, preload and UI, then opens the browser. Restart it after editing source files. Use npm ci for a clean installation from the lockfile.

## Build and test

| Command               | Result                                                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| npm run compile       | Compiles TypeScript, bundles the UI with Vite and generates the app icon under out/.                                   |
| npm run lint          | Runs strict TypeScript checks and verifies formatting.                                                                 |
| npm run format        | Formats the project with Prettier.                                                                                     |
| npm test              | Runs unit tests and a Playwright Electron browsing scenario. Run npm run compile first.                                |
| npm run smoke         | Opens real windows, loads and removes a fixture extension and checks permission storage.                               |
| npm run build         | Produces the Windows x64 NSIS installer, block map and latest.yml under release/. Windows is the reference build host. |
| npm run package:linux | Builds an AppImage on Linux.                                                                                           |
| npm run package:mac   | Builds a DMG and update ZIP on macOS.                                                                                  |

The production packages contain SQLite's platform-specific native module. Release jobs use its prebuilt Node-API bindings. Development and test profiles use separate directories. Headless Linux tests preserve the Chromium sandbox.

## Using Rill

- **Tabs.** Use the plus button to open a tab. Right-click a tab to pin, mute, duplicate or close it. Drag within the pinned or unpinned group to reorder. Closing the final tab closes the window.
- **Search.** Type an address or search phrase. Suggestions come from local bookmarks and history. Settings offers DuckDuckGo, Bing, Brave and Search (G). The last option routes to google.com.
- **Bookmarks.** The star saves the current website. The Bookmarks page supports adding, editing, removing and searching links. Use a slash in a folder name to create a nested path. Import and export use the Netscape bookmark HTML format.
- **Downloads.** Choose the destination in the native save dialog. The Downloads page shows transfer progress, pause, resume, cancel and reveal-in-folder actions. Resuming from a byte offset depends on server support.
- **Appearance and startup.** Choose the system theme or a light or dark override. Startup can restore the previous regular windows, open the homepage or show a new tab. The homepage and download directory are configurable.
- **Private windows.** Open one from the menu or press Ctrl+Shift+N. Each has a separate in-memory browsing session and SQLite database. A file explicitly downloaded to disk remains there when the window closes.
- **Blocking and permissions.** HTTPS-only mode and bundled tracker rules default on. Settings → Update lists retrieves Ghostery's extended ad and tracking filters. Settings also lists camera, microphone, location and notification decisions by HTTPS origin.
- **Data removal.** The clear-data dialog applies the selected range to history and completed download records. It labels cookies, site storage, cached files and permission choices as all-time operations. Deleting a download record preserves the downloaded file.
- **Extensions.** Open Extensions → Load unpacked and select the folder containing manifest.json. Review the native confirmation before loading. Available extensions use the regular browsing session and reload by folder path at startup. Electron implements a subset of Chromium extension APIs.
- **Memory.** Restored background tabs allocate their content view when selected. Idle background tabs can be discarded after the configured interval. Set it to zero to disable discarding. Pinned, loading, recently typed-in, audible, captured and inspected pages are exempt, and discarding pauses during downloads. Reloading a discarded page restores its URL. Website memory and transient form state can be lost.

### Keyboard shortcuts

| Windows / Linux                      | Action                                                |
| ------------------------------------ | ----------------------------------------------------- |
| Ctrl+T / Ctrl+W / Ctrl+Shift+T       | New tab / close tab / reopen closed tab               |
| Ctrl+N / Ctrl+Shift+N                | Regular / private window                              |
| Ctrl+L / Ctrl+F                      | Address bar / find in page                            |
| Enter / Shift+Enter / Escape in Find | Next match / previous match / dismiss                 |
| Ctrl+Tab / Ctrl+Shift+Tab            | Next / previous tab                                   |
| Ctrl+PageDown / Ctrl+PageUp          | Next / previous tab                                   |
| Ctrl+1–8 / Ctrl+9                    | Select by position / select last tab                  |
| Alt+Left / Alt+Right / Alt+Home      | Back / forward / homepage                             |
| Ctrl+R or F5 / Ctrl+Shift+R          | Reload or stop a loading page / reload ignoring cache |
| Ctrl+D / Ctrl+Shift+B / Ctrl+Shift+O | Bookmark / toggle bookmark bar / bookmarks manager    |
| Ctrl+H / Ctrl+J                      | History / downloads                                   |
| Ctrl+Plus / Ctrl+Minus / Ctrl+0      | Zoom in / zoom out / reset                            |
| Ctrl+P / Ctrl+U                      | Print / view page source                              |
| F11 / F12 or Ctrl+Shift+I            | Fullscreen / developer tools                          |

The primary modifier on macOS is Command.

### Internal pages

Enter rill://newtab, rill://history, rill://bookmarks, rill://downloads, rill://settings, rill://extensions or rill://about. About shows the actual runtime versions and provides a manual update check.

## Project structure

| Location          | Responsibility                                                                                                              |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| src/main          | Native windows, tab lifecycle, session persistence, networking, permissions, storage, downloads, updates and IPC validation |
| src/preload       | Typed bridge for trusted application documents                                                                              |
| src/renderer      | Frameless title bar, omnibox, menus, find controls and internal page UI                                                     |
| src/shared        | Types, URL parsing, search engines, defaults and branding                                                                   |
| assets            | Reproducible icon source                                                                                                    |
| build             | Packaging configuration and production Electron fuses                                                                       |
| scripts           | Packaged-binary launch check                                                                                                |
| tests             | Unit tests, fixtures, Electron smoke and end-to-end tests                                                                   |
| .github/workflows | Windows build, clean installation, launch verification and release publishing                                               |

Change the name, internal URL scheme, application identifier, mark and accent colours in src/shared/brand.json. A scheme or application ID change can affect existing profiles and update continuity. See [engineering decisions](DECISIONS.md) and the [security review](SECURITY.md).

## Release procedure

The Windows job runs on pushes and pull requests. It installs dependencies, checks types and formatting, runs the tests, builds the NSIS installer, installs it into a fresh directory and exercises the resulting executable. A tagged build publishes the installer, block map, SHA-512 update manifest and SHA-256 checksum file to GitHub Releases.

After updating the package version and changelog, push the matching version tag. For example, the first release uses v0.1.0. Maintainers can also push an exact release commit subject consisting of “release: v” followed by the package version on main. That route creates the matching tag after Windows verification succeeds. Both routes run the release job with narrowly scoped write permissions.

Installed Windows builds check GitHub Releases automatically. An available update downloads in the background and can install on exit or on a user-approved restart. Local development builds skip update checks.

## Release checklist and limits

- [x] Regular and private windows, tab operations, omnibox, local browsing data, settings and management pages implemented.
- [x] Test coverage for URL parsing, database operations, bookmark HTML, tab order, lazy restoration, privacy decisions and a real browse–bookmark–close–restore workflow.
- [x] Windows packaging and an automated fresh-install launch check. The Linux packaging target also produced an AppImage in local verification.
- [x] MIT licence, release workflow, update metadata and hardening review included.

The first Windows release is unsigned. No signing identity was provided. macOS packaging is configured and awaits a native build, signing and notarisation before distribution. A live upgrade from an earlier public release requires a second release to exercise. Restore preserves tab addresses, order, selection, pins and mute state. Per-page JavaScript state and back stacks are scoped to the current process.

A full Chromium fork would be a separate native-browser project. Start with a reproducible upstream Windows build using depot_tools, GN and Ninja. Port the browser UI and profile behaviours incrementally, keep these black-box tests, and establish a regular upstream security merge and signed release process. See the [Chromium Windows build guide](https://chromium.googlesource.com/chromium/src/+/main/docs/windows_build_instructions.md).
