# Security review

The main process owns windows, storage and native dialogs. Remote pages have no preload. A separate in-memory session serves the browser controls and internal pages.

| Electron checklist items                 | Implementation                                                                                                                                                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Transport                             | HTTPS-only defaults on. The request handler upgrades HTTP and blocks insecure sockets. Certificate failures have no override.                                                                                       |
| 2–4. Node, isolation and sandbox         | Node integration is disabled, context isolation is enabled and the application enables sandboxing before readiness.                                                                                                 |
| 5. Permissions                           | Both permission handlers validate the requesting top-level origin. Camera and microphone grants are independent. Unknown requests are denied.                                                                       |
| 6–8. Web security, CSP and mixed content | Browser views use Chromium web security and mixed-content enforcement. The bundled UI restricts scripts and styles to its origin and disables remote connections, frames and form posts.                            |
| 9–10. Experimental and Blink features    | The application uses stable defaults and supplies no additional Blink feature switches.                                                                                                                             |
| 11–12. Webview pop-ups and attachment    | The webview tag is disabled. Attachment events are rejected. Tabs use native content views.                                                                                                                         |
| 13–14. Navigation and new windows        | The shell stays on its packaged origin. Guest navigation accepts HTTP(S). Eligible pop-ups open as managed tabs. Internal protocol handlers serve an explicit asset allowlist.                                      |
| 15. External shell                       | The download manager reveals recorded paths by ID. No general external URL opener is exposed.                                                                                                                       |
| 16. Runtime updates                      | Electron and direct dependencies are version-pinned. Test runtime upgrades in a clean profile and rebuild installers.                                                                                               |
| 17. IPC identity                         | Commands require the registered top frame and exact trusted document URL. Management pages have individual action allowlists. Inputs are checked and SQL parameters are bound.                                      |
| 18. Local files                          | Application pages use a custom protocol.                                                                                                                                                                            |
| 19. Fuses                                | The packaging configuration uses build/fuses.cjs. Production disables run-as-Node, Node options, inspector arguments and extra file privileges. It requires the ASAR bundle and enables supported integrity checks. |
| 20. Renderer APIs                        | The context bridge exposes application commands and data-only subscriptions. It strips event objects before invoking renderer callbacks.                                                                            |

The user selects unpacked extensions in a native directory picker. Their scripts can access websites covered by their manifest. They receive no access to the UI session or private windows. Downloaded files explicitly saved to disk survive private-window closure.

Review reference: [Electron security checklist](https://www.electronjs.org/docs/latest/tutorial/security).

## Desktop feature boundaries

- Split panes each retain their original session and content view. Privileged commands from internal pages require the active, registered top frame. Incoming website content has no application bridge.
- Container names are selected from a fixed list. Extension loads occur only in the default regular session. Clearing site data covers every container, including partitions first accessed during a later run.
- Reading stores plain text. The isolated capture and export paths check that the same tab, URL and frame remain active. Database writes use bound parameters. Explicit clipboard and file actions originate in the trusted UI.
- Workspace imports use a native file picker, a size bound, a versioned format and validated tab URLs. An import creates a saved record. The user explicitly opens it before the browser loads any websites.
- Blocking overrides apply to one HTTP(S) origin. Request counts are held in memory and reset on top-level navigation. The GPC option sets the HTTP request header. Site support determines its effect.
