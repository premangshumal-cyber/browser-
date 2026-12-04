# Rill

Rill is a desktop browser for Windows x64. It embeds Chromium through Electron and implements its own tab strip, address bar, profile database and privacy controls. The Windows installer and its checksum are available on the [releases page](https://github.com/premangshumal-cyber/browser-/releases).

![Rill new-tab page with the sunset landscape, search box and site shortcuts](docs/new-tab.webp)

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
| npm test              | Runs unit tests and Playwright Electron desktop scenarios. Run npm run compile first.                                  |
| npm run smoke         | Opens real windows, loads and removes a fixture extension and checks permission storage.                               |
| npm run build         | Produces the Windows x64 NSIS installer, block map and latest.yml under release/. Windows is the reference build host. |
| npm run package:linux | Builds an AppImage on Linux.                                                                                           |
| npm run package:mac   | Builds a DMG and update ZIP on macOS.                                                                                  |

The production packages contain SQLite's platform-specific native module. Release jobs use its prebuilt Node-API bindings. Development and test profiles use separate directories. Headless Linux tests preserve the Chromium sandbox.

## Using Rill

- **Home and new tabs.** The sunset page works offline. Use the large search field for an address or a search with your selected provider. Choose **Add shortcut** to save a website and use the pencil on a saved tile to edit or remove it. Regular windows share saved shortcuts. Each private window keeps its own temporary list.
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

### Compare, save and revisit pages

- **Tab search and workspaces.** Press Ctrl+Shift+A to find a tab by title, address, group or container. Select **Compare** beside another web tab for a two-pane view. Click a pane to direct the toolbar there. Tab search offers three split widths and can save the whole window. The Workspaces manager can open a saved window or exchange a plain JSON file with another installation.
- **Reading.** Select an optional passage on a web page, then press Ctrl+Alt+R. Reading keeps the article text offline and lets you annotate, search, enlarge, mark as read and export it. The browser menu also offers PDF and PNG exports of the original page.
- **Accounts and privacy.** Choose a container in tab search to open a new isolated sign-in. The browser menu can reopen the current site in another container. The diamond beside the address bar shows the page’s blocked-request count and allows a site-specific override. Reload to apply the new rule to the whole page. Copy clean link removes common campaign identifiers from a copy of the address.
- **Layout and performance.** Enable vertical tabs in Settings for windows at least 900 pixels wide. Open Performance from the browser menu to inspect renderer working sets and sleep eligible background tabs. Selecting a sleeping tab loads its address again.
- **Media and search.** Use the Video menu for picture-in-picture and playback speed on eligible main-frame videos. Prefix a query with !d, !g, !b or !br to use DuckDuckGo, Search (G), Bing or Brave for one search.

See [desktop feature coverage and compatibility](FEATURES.md) for a worked comparison-and-notes example and the remaining product gaps.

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
| Ctrl+Shift+A                         | Tab search, groups, split view and named workspaces   |
| Ctrl+Alt+R / Ctrl+Alt+P              | Save article offline / toggle picture-in-picture      |
| F11 / F12 or Ctrl+Shift+I            | Fullscreen / developer tools                          |

The primary modifier on macOS is Command.

### Internal pages

Enter rill://newtab, rill://reading, rill://workspaces, rill://performance, rill://history, rill://bookmarks, rill://downloads, rill://settings, rill://extensions or rill://about. About shows the actual runtime versions and provides a manual update check.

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

The Windows job runs on pushes and pull requests. It installs dependencies, checks types and formatting, runs the tests, builds the NSIS installer, installs it into a fresh directory and exercises the resulting executable. A version release also installs the first Windows version into an upgrade test directory, creates profile data and checks it after the new installer runs. A Linux job packages and launches the AppImage. The release publishes the binaries, updater metadata and SHA-256 checksums.

After updating the package version and changelog, push the matching version tag. For example, the first release uses v0.1.0. Maintainers can also push an exact release commit subject consisting of “release: v” followed by the package version on main. That route creates the matching tag after Windows verification succeeds. Both routes run the release job with narrowly scoped write permissions.

Installed Windows builds check GitHub Releases automatically. An available update downloads in the background and can install on exit or on a user-approved restart. Local development builds skip update checks.

## Release checklist and limits

- [x] Regular and private windows, tab operations, omnibox, local browsing data, settings and management pages implemented.
- [x] Test coverage for URL parsing, database operations, bookmark HTML, tab order, lazy restoration, privacy decisions and a real browse–bookmark–close–restore workflow.
- [x] Windows packaging and an automated fresh-install launch check. The Linux packaging target also produced an AppImage in local verification.
- [x] MIT licence, release workflow, update metadata and hardening review included.

The Windows installer is unsigned. macOS packaging is configured and awaits a native build, signing and notarisation before distribution. The release upgrade check exercises an installer-to-installer upgrade with an existing profile. Automatic downloading and restarting on an end-user computer is a separate path. Restore preserves tab addresses, order, selection, pins and mute state. Per-page JavaScript state and back stacks are scoped to the current process.

A full Chromium fork would be a separate native-browser project. Start with a reproducible upstream Windows build using depot_tools, GN and Ninja. Port the browser UI and profile behaviours incrementally, keep these black-box tests, and establish a regular upstream security merge and signed release process. See the [Chromium Windows build guide](https://chromium.googlesource.com/chromium/src/+/main/docs/windows_build_instructions.md).
