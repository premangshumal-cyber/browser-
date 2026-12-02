# Engineering decisions

- Rill is the working brand. The central configuration is `src/shared/brand.json`.
- The remote repository contained an initial README commit. Its history is preserved.
- Target Electron 45.6.0, the stable patch verified on 2 December 2026 (India), with the supported Node 24 LTS toolchain.
- Development loads a Vite production bundle from disk. Local and packaged UI therefore use the same Content Security Policy and need no development HTTP server.
