# Engineering decisions

- Rill is the working brand. The central configuration is `src/shared/brand.json`.
- The remote repository contained an initial README commit. Its history is preserved.
- Target Electron 45.6.0, the stable patch verified on 2 December 2026 (India), with the supported Node 24 LTS toolchain.
- Development loads a Vite production bundle from disk. Local and packaged UI therefore use the same Content Security Policy and need no development HTTP server.

- The central UI session serves the custom protocol. Websites run in a separate session with no application preload. Moving across that boundary replaces the tab's view while retaining its tab identity.
- Persistent history, bookmarks, download records, preferences and restart metadata live in SQLite. Private windows take a copy of the regular preferences and use independent memory-only databases and browsing partitions. Explicitly downloaded files retain their chosen filesystem destination.
- Network filtering and HTTPS upgrades share Electron's one request listener. The bundled rules work offline. Extended Ghostery lists are retrieved on explicit request and cached atomically. Filter retrieval is independent of visited URLs.
- Extension installation uses the supported session.extensions.loadExtension API. Rill records folder paths and reloads them on restart. In-memory sessions exclude extensions.
- The fourth search provider uses the label Search (G) so the browser's user-facing branding remains independent of the provider.
- Regular session restore saves each window's selected tab and logical tab metadata. It omits private activity and loads restored background content on demand. Edited, pinned, active-media and inspected tabs receive conservative discard treatment.
- Windows x64 is the release platform. The installer runs without a publisher signature in v0.1.0. The CI release token exists only in the release job. A matching release commit on main permits the verified job to create the tag and upload the assets in the same run.
- The installed application consumes GitHub Releases through electron-updater. macOS distribution needs signing and notarisation. A full upgrade round trip requires a later public release.
- The first packaged Windows verification ran on a GitHub-hosted Windows runner. A separate Linux cross-build used electron-builder's embedded NSIS uninstaller reader because the local host prevented Wine from opening its socket. Release binaries follow the native Windows workflow.
- The lockfile pins transitive build dependencies. Version-scoped overrides update the affected minimatch and tar versions while retaining older, API-incompatible minimatch branches where required.

## Version 0.2.0

- Updated to Electron 45.6.1 on 3 December. Install its runtime once before parallel unit tests so multiple Node processes cannot extract to the same directory on a fresh checkout.

- Prioritised open-tab organisation, account isolation, local research and per-site privacy. FEATURES.md records the implemented workflows, platform services still missing and comparison sources.
- Keep a split window's two native views alive. Keyboard and toolbar commands follow the focused pane. Sleeping tabs retain the navigation target. Profile data from 0.1.0 receives defaults for new fields and additive SQLite tables.
- Containers use fixed, validated partition identifiers. Regular containers share the local library and site permissions. Unpacked extensions stay in the default regular partition. Each private window has its own container pool and destroys its site data on close.
- Store offline text as data and render it with DOM text nodes. Execute a fixed extraction function in an isolated Chromium world. Keep site HTML, scripts, form controls and embedded frames out of the saved article. Explicit PDF and image export use the active native renderer and a user-selected path.
- Use a bounded, versioned JSON format for named workspaces. Import validates schemes, restores known container identifiers and opens pages only after the user opens the workspace. Local account cookies and SQLite records stay outside this format.
- Link cleaning operates on a clipboard copy and preserves the byte representation of retained query parameters. Recognised signature and token markers preserve the full original link. The network policy applies per-origin blocking independently of HTTPS upgrades.
- Run graphical end-to-end suites serially to avoid native focus competition on Windows. The release checks the public 0.1.0 installer's SHA-256 before exercising the profile migration.

## Version 0.2.1

- Recreated the supplied sunset homepage as responsive controls and locally bundled artwork. The page makes no third-party requests until the user navigates. The five named tiles identify their destination services.
- Store custom shortcuts in the current profile, separately from bookmarks. Each private window starts with the five default sites and discards its custom shortcuts on close.
- Match the supplied light appearance and darken the landscape for dark mode. Keep the custom homepage preference and existing startup selection. The round toolbar button opens the tab and container organiser.
