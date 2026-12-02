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
