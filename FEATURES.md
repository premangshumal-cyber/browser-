# Desktop feature coverage

## A worked example

Open two papers on different websites. Press Ctrl+Shift+A, give the first tab a group name, and switch to the second tab. In tab search, find the first paper and choose **Compare**. Click either pane to direct the address bar and navigation there. Name the window and choose **Save workspace** in tab search. Reopen it from **Workspaces** to recover both pages, their container assignments and the split proportions.

Select a passage on either page and press Ctrl+Alt+R. **Reading** opens a local text copy with the passage, source URL and capture time. Add a note, then export the article and note together as Markdown. Reopening the saved article needs no connection to its publisher. A restored live workspace still needs a connection to load its web pages.

## Coverage in 0.2.0

| Area                    | Available in Rill                                                                                                                                                                                           | Remaining work                                                                                                                            |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Tab organisation        | Search titles, URLs, groups and containers. Named tab groups, vertical tabs, two live panes, adjustable widths, saved workspaces, import and export.                                                        | Cross-device service, tab-group collaboration and arbitrary tiled layouts.                                                                |
| Reading and research    | Offline text snapshots with one selected passage per article, notes, read status, text sizes, local full-text search and Markdown export. Native PDF and visible-area PNG export.                           | Full-page visual archives, multiple anchored highlights, reflow of embedded PDFs and on-device translation.                               |
| Multiple accounts       | Default, Personal, Work and Study partitions isolate cookies and site storage. Links can open inside a chosen container. Private windows use separate memory-only partitions.                               | Custom container names, site-to-container routing, and fully independent browser profiles with separate libraries.                        |
| Privacy                 | Origin-specific ad/tracker settings, blocked-request counts, opt-out signal via the Sec-GPC header, known tracking parameter removal on copy, site permissions, HTTPS upgrades and a private browsing mode. | Fingerprinting defences, encrypted DNS controls, anonymising routing, VPN service and independent security assessment.                    |
| Media and page actions  | Picture-in-picture and six playback speeds for eligible main-frame videos. Native link, image, selection, editing and spelling menus.                                                                       | DRM licensing, casting integration, embedded-player support and full media-device compatibility testing.                                  |
| Memory                  | Lazy restoration, automatic idle discard and a window-local performance page with renderer process IDs, working sets and manual sleep controls.                                                             | Comparative CPU, battery and memory benchmarks on representative hardware.                                                                |
| Browser data            | History, bookmark folders, HTML bookmark interchange, downloads, JSON workspace interchange, article export and selectable clearing.                                                                        | Encrypted multi-device sync, device recovery and system-backed password/passkey management.                                               |
| Extensions and platform | Electron-supported unpacked extensions in the default regular partition. Windows x64 installer, GitHub Releases updates and Linux x64 AppImage target.                                                      | Full extension-store compatibility, signed Windows publishing, native macOS release validation, mobile clients and enterprise management. |

Workspace exports are plain JSON and can contain sensitive tab URLs. Container tabs in a regular window share bookmarks, history, downloads, Reading and permission decisions. A private window's article library expires when it closes. Files explicitly exported to disk keep their chosen destination. Reading captures up to 240,000 characters of visible main-document text and an optional 8,000-character selection. Re-saving the same URL replaces its text and preserves existing notes. A new non-empty selection replaces the previous excerpt.

## Comparison references

The reference products change independently of Rill. These links describe the features used to select and test the desktop workflows above.

- Tab organisation and split view. [Desktop tab help](https://support.google.com/chrome/answer/2391819?co=GENIE.Platform%3DDesktop)
- Reader presentation and account isolation. [Reader View](https://support.mozilla.org/en-US/kb/firefox-reader-view-clutter-free-web-pages) · [Multi-Account Containers](https://support.mozilla.org/en-US/kb/containers)
- Site-level privacy controls. [Brave Shields](https://brave.com/shields/)
- Header semantics. [Global Privacy Control request header](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Sec-GPC)
