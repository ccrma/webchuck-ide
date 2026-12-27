# WebChucK IDE Architecture

This document captures the spirit, high-level structure, and non-obvious invariants of WebChucK IDE helpful for future students and contributors. For setup, commands, and releases, see [`DEVELOPER_GUIDE.md`](./DEVELOPER_GUIDE.md).

## 1. Spirit & Philosophy

WebChucK IDE ([https://chuck.stanford.edu/ide/](https://chuck.stanford.edu/ide/)) brings **ChucK** and **MiniAudicle**'s live-coding workflow to the browser—an immediate, approachable, integrated audiovisual programming environment for real-time sound synthesis ([WebChucK](https://github.com/ccrma/webchuck)), graphics ([WebChuGL](https://github.com/Oran2009/webchugl)), and programming education.

- **Immediate feedback:** Open a link, press play, and make sound or visuals right away on any browser no installation required. Live-coding workflows, quick shareable code snippets, interactive programming (HID, Gyro, Keyboard, auto-generated GUI) are first-class priorities.
- **Zero UI framework:** WebChucK IDE is statically built from the ground up to be as lightweight as possible. The decision to be framework (e.g. React) agnostic, keeps the entire bundle as lightweight as possible, while maximizing direct access to Web Audio and WebGPU performance. With minimal external dependencies unless necessary, we eliminate framework and dependency churn. Basic knowledge of ChucK, TypeScript, and modern web APIs should prepare any contributor to navigate through the codebase.
- **Quiet, powerful UI:** The IDE interface should be beginner friendly, a programming sandbox providing a gentle introduction to audio programming as well as providing complex tools for advanced users. It should flexible as a workstation, but also lightweight and accessible to run on the go, even on touch devices.
- **Graceful degradation:** Network fetches, remote chugins, WebGPU, and browser-specific APIs enhance IDE capabilities but are treated as fallible. When an optional capability or external resource is unavailable, the IDE falls back cleanly or prints actionable guidance in the Console, making it a flexible web-based programming environment.

## 2. High-Level Structure

`index.html` declares the complete static DOM shell (plus any pre-paint `<head>` scripts). `src/main.ts` wires UI component modules in dependency order, loads startup files, and defers WASM engine initialization until `window "load"` so initial paint is never blocked.

```text
index.html (static DOM shell)
  ▼
src/main.ts (constructs UI singletons, loads startup files)
  ▼ window "load"
src/host.ts (loads WebChucK or WebChuGL behind ChucKAdapter → syncs VFS)
  ▼ user gesture
Active VM (resumes AudioContext, connects Console, Visualizer, Recorder, I/O)
```

### Codebase Patterns

Match the existing pattern that fits your module:

1. **Static-class DOM singletons** _(IDE-wide panels/controllers, e.g., `Main`, `ChuckBar`, `Editor`, `ProjectSystem`, `Console`)_: DOM refs and state live on `static` fields; `constructor()` binds DOM nodes and listeners once at boot. Instantiation order in `Main` matters when singletons depend on each other's state.
2. **Multi-instance components** _(reusable widgets/models, e.g., `Dropdown`, `ButtonToggle`, `Resizer`, `ProjectFile`)_: Standard instance classes accepting target DOM nodes via constructor.
3. **Functional service & utility modules** _(e.g., `host.ts`, `startup.ts`, `theme.ts`, `webChugins.ts`, exporters)_: Named exported functions with minimal module state.

Keep dependencies minimal (TypeScript, Vite, Tailwind, Monaco, xterm, and focused utilities). User-facing feedback belongs in `Console.print(...)`; developer diagnostics use `console.warn` / `console.error`.

## 3. Non-Obvious Invariants

These are constraints that aren't obvious from reading a single file—breaking them causes subtle regressions:

- **Two-phase autoplay-safe audio:** `AudioContext` must stay suspended until a user gesture; WASM loads in the background after paint, then starts on user action. This follows Web Audio accessibility best practices.
- **VFS sync on VM ready:** Startup files load into `ProjectSystem` _before_ WASM finishes initializing, so `onChuckReady()` must replay them into the Emscripten VFS. This minimizes initial load time.
- **Dual-engine contract (`ChucKAdapter`):** UI code talks to `ChucKAdapter`, not engine internals. WebChucK is multi-shred live coding; **WebChuGL is single-scene** (for now) (one active shred at a time, resetting GPU state when cleared to prevent stale render passes).
- **Incompatible chugin ABIs & fallbacks:** WebChucK requires single-threaded (non-shared-memory) `.chug.wasm` chugins; WebChuGL requires pthread (shared-memory) chugins. Never mix them, and preserve chugin-less fallback for both engines when offline or when remote fetches fail.
- **Monaco explicit layout & dual shortcuts:** Monaco runs with `automaticLayout: false`—explicitly resize the editor (and affected panels) on any layout, splitter, or fullscreen change. Because Monaco intercepts keydowns while focused, register IDE shortcuts in **both** `Main` and `Editor`.
- **DOM reparenting for live contexts:** Fullscreen and mobile overlays reparent live canvas/panel DOM nodes rather than recreating them so active WebGPU and audio analyser contexts aren't torn down.
- **Relative paths only:** Production builds deploy under a subpath (`base: "./"`, e.g., `/ide/`). All runtime `fetch()`, asset, and `Worker` URLs must be relative—never root-absolute (`/...`).
- **COOP/COEP & Safari:** Both Vite and Apache send `COOP: same-origin` and `COEP: credentialless` for `SharedArrayBuffer` (WebChuGL). Safari lacks `credentialless`, so WebChuGL detects `!window.crossOriginIsolated` and directs users to WebChucK rather than switching to `require-corp` (which would break cross-origin fetches like chugins and `?url=` files).
- **Formatting & safety:** Do not run Prettier on `index.html`, HTML templates, or JSON (`.prettierignore` excludes them). Never inject untrusted user strings (filenames, code, titles, URL params) into `innerHTML` or unescaped `<script>` templates—use `textContent` and explicit escaping.
- **Theming & accessibility:** Support light/dark modes via `--ide-*` tokens and Tailwind `dark:` variants, mobile widths (`<= 640px`), and WCAG 2 AA. Check accessibility using `npm run a11y`.
