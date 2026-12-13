//-----------------------------------------------------------
// title: FullscreenOverlay
// desc:  Fullscreen overlay for expanding visualizer or ChuGL
//        canvas to fill the viewport, with floating toolbar
//        for close and fullscreen controls.
//
// author: ben hoang
// date:   February 2026
//-----------------------------------------------------------

import { visual } from "@/host";
import Console from "@/components/outputPanel/console";

export default class FullscreenOverlay {
    // DOM references
    private static overlay: HTMLDivElement;
    private static contentMount: HTMLDivElement;
    private static toolbar: HTMLDivElement;
    private static fullscreenButton: HTMLButtonElement;
    private static expandIcon: SVGElement;
    private static shrinkIcon: SVGElement;

    // State
    private static isOpen: boolean = false;
    private static activeSource: "visualizer" | "canvas" | null = null;
    private static originalParent: HTMLElement | null = null;
    private static originalNextSibling: Node | null = null;
    private static reparentedElement: HTMLElement | null = null;
    private static previousFocus: HTMLElement | null = null;

    // Mouse idle timer for auto-hiding toolbar
    private static idleTimer: ReturnType<typeof setTimeout> | null = null;
    private static readonly IDLE_TIMEOUT = 3000;

    // Bound event handlers (for clean removal)
    private static boundOnKeyDown: (e: KeyboardEvent) => void;
    private static boundOnMouseMove: (e: MouseEvent) => void;
    private static boundOnPointerDown: () => void;
    private static boundOnResize: () => void;
    private static boundOnFullscreenChange: () => void;

    constructor() {
        // Query DOM elements
        FullscreenOverlay.overlay =
            document.querySelector<HTMLDivElement>("#fullscreenOverlay")!;
        FullscreenOverlay.contentMount =
            document.querySelector<HTMLDivElement>("#fullscreenContent")!;
        FullscreenOverlay.toolbar =
            document.querySelector<HTMLDivElement>("#fullscreenToolbar")!;
        FullscreenOverlay.expandIcon = document.querySelector<SVGElement>(
            "#fullscreenExpandIcon"
        )!;
        FullscreenOverlay.shrinkIcon = document.querySelector<SVGElement>(
            "#fullscreenShrinkIcon"
        )!;

        const closeButton =
            document.querySelector<HTMLButtonElement>("#fullscreenClose")!;
        FullscreenOverlay.fullscreenButton =
            document.querySelector<HTMLButtonElement>("#fullscreenToggleBtn")!;

        // Hide browser fullscreen toggle when unsupported (e.g. iOS Safari)
        if (!FullscreenOverlay.supportsFullscreen()) {
            FullscreenOverlay.fullscreenButton.classList.add("hidden");
            FullscreenOverlay.toolbar
                .querySelector<HTMLElement>(".fullscreen-divider")
                ?.classList.add("hidden");
        }

        // Bind event handlers
        FullscreenOverlay.boundOnKeyDown =
            FullscreenOverlay.onKeyDown.bind(FullscreenOverlay);
        FullscreenOverlay.boundOnMouseMove =
            FullscreenOverlay.onMouseMove.bind(FullscreenOverlay);
        FullscreenOverlay.boundOnPointerDown =
            FullscreenOverlay.onPointerDown.bind(FullscreenOverlay);
        FullscreenOverlay.boundOnResize =
            FullscreenOverlay.onResize.bind(FullscreenOverlay);
        FullscreenOverlay.boundOnFullscreenChange =
            FullscreenOverlay.onFullscreenChange.bind(FullscreenOverlay);

        // Wire up toolbar buttons
        closeButton.addEventListener("click", () => FullscreenOverlay.close());
        FullscreenOverlay.fullscreenButton.addEventListener("click", () =>
            FullscreenOverlay.toggleFullscreen()
        );
    }

    /**
     * Open the overlay with the given source
     */
    static open(source: "visualizer" | "canvas") {
        if (FullscreenOverlay.isOpen) return;

        FullscreenOverlay.activeSource = source;
        FullscreenOverlay.isOpen = true;
        FullscreenOverlay.previousFocus =
            document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;

        // Determine the element to reparent
        const element =
            source === "visualizer"
                ? document.querySelector<HTMLDivElement>(
                      "#visualizerContainer"
                  )!
                : document.querySelector<HTMLDivElement>("#canvasContainer")!;

        // Save original parent for restoration
        FullscreenOverlay.originalParent = element.parentElement;
        FullscreenOverlay.originalNextSibling = element.nextSibling;
        FullscreenOverlay.reparentedElement = element;

        // Reparent into the overlay content area
        FullscreenOverlay.contentMount.appendChild(element);
        element.classList.remove("hidden");

        // Show the overlay
        FullscreenOverlay.overlay.dataset.source = source;
        FullscreenOverlay.overlay.classList.remove("hidden");

        FullscreenOverlay.toolbar.classList.remove("toolbar-hidden");
        FullscreenOverlay.resetIdleTimer();

        // Add global event listeners
        document.addEventListener("keydown", FullscreenOverlay.boundOnKeyDown);
        FullscreenOverlay.overlay.addEventListener(
            "mousemove",
            FullscreenOverlay.boundOnMouseMove
        );
        FullscreenOverlay.overlay.addEventListener(
            "pointerdown",
            FullscreenOverlay.boundOnPointerDown
        );
        window.addEventListener("resize", FullscreenOverlay.boundOnResize);
        document.addEventListener(
            "fullscreenchange",
            FullscreenOverlay.boundOnFullscreenChange
        );

        // Trigger resize after reparent (next frame for layout reflow)
        requestAnimationFrame(() => {
            FullscreenOverlay.onResize();
            // Focus the close button for keyboard accessibility
            document
                .querySelector<HTMLButtonElement>("#fullscreenClose")
                ?.focus();
        });
    }

    /**
     * Close the overlay, restoring the canvas to its original parent
     */
    static close() {
        if (!FullscreenOverlay.isOpen) return;

        // Exit browser fullscreen if active
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
        }

        // Reparent element back to its original location
        if (
            FullscreenOverlay.originalParent &&
            FullscreenOverlay.reparentedElement
        ) {
            FullscreenOverlay.originalParent.insertBefore(
                FullscreenOverlay.reparentedElement,
                FullscreenOverlay.originalNextSibling
            );
        }

        // Hide overlay
        FullscreenOverlay.overlay.classList.add("hidden");
        delete FullscreenOverlay.overlay.dataset.source;

        // Remove global event listeners
        document.removeEventListener(
            "keydown",
            FullscreenOverlay.boundOnKeyDown
        );
        FullscreenOverlay.overlay.removeEventListener(
            "mousemove",
            FullscreenOverlay.boundOnMouseMove
        );
        FullscreenOverlay.overlay.removeEventListener(
            "pointerdown",
            FullscreenOverlay.boundOnPointerDown
        );
        window.removeEventListener("resize", FullscreenOverlay.boundOnResize);
        document.removeEventListener(
            "fullscreenchange",
            FullscreenOverlay.boundOnFullscreenChange
        );

        // Clear idle timer
        if (FullscreenOverlay.idleTimer) {
            clearTimeout(FullscreenOverlay.idleTimer);
            FullscreenOverlay.idleTimer = null;
        }

        // Reset fullscreen button state
        FullscreenOverlay.syncFullscreenButton(false);

        // Reset toolbar to hidden (default state)
        FullscreenOverlay.toolbar.classList.add("toolbar-hidden");

        // Reset state
        const focusTarget = FullscreenOverlay.previousFocus;
        FullscreenOverlay.isOpen = false;
        FullscreenOverlay.activeSource = null;
        FullscreenOverlay.originalParent = null;
        FullscreenOverlay.originalNextSibling = null;
        FullscreenOverlay.reparentedElement = null;
        FullscreenOverlay.previousFocus = null;

        // Trigger resize on the restored elements and return focus to trigger
        requestAnimationFrame(() => {
            visual?.resize();
            Console.resizeConsole();
            if (focusTarget && focusTarget.isConnected) {
                focusTarget.focus();
            }
        });
    }

    /**
     * Toggle browser fullscreen on the overlay element
     */
    static toggleFullscreen() {
        if (!FullscreenOverlay.supportsFullscreen()) return;
        if (!document.fullscreenElement) {
            FullscreenOverlay.overlay.requestFullscreen().catch((err) => {
                console.warn("Fullscreen request failed:", err);
            });
        } else {
            document.exitFullscreen().catch(() => {});
        }
    }

    /**
     * Feature-detect Fullscreen API support (missing on iOS Safari)
     */
    private static supportsFullscreen(): boolean {
        return (
            typeof FullscreenOverlay.overlay.requestFullscreen === "function" &&
            document.fullscreenEnabled !== false
        );
    }

    /**
     * Whether the primary input is a coarse pointer (touchscreen)
     */
    private static isCoarsePointer(): boolean {
        return window.matchMedia?.("(pointer: coarse)").matches ?? false;
    }

    /**
     * Handle keyboard shortcuts
     */
    private static onKeyDown(e: KeyboardEvent) {
        if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => {});
            } else {
                FullscreenOverlay.close();
            }
        }
        // Focus trap: keep Tab within the overlay
        if (e.key === "Tab") {
            const focusable = Array.from(
                FullscreenOverlay.overlay.querySelectorAll<HTMLElement>(
                    'button:not([disabled]):not(.panel-fullscreen-btn), [tabindex]:not([tabindex="-1"])'
                )
            ).filter((el) => el.offsetParent !== null);
            if (focusable.length === 0) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            const active = document.activeElement as HTMLElement | null;
            if (!active || !focusable.includes(active)) {
                e.preventDefault();
                (e.shiftKey ? last : first).focus();
            } else if (e.shiftKey && active === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && active === last) {
                e.preventDefault();
                first.focus();
            }
        }
    }

    /**
     * Handle mouse movement — show toolbar near bottom edge
     */
    private static onMouseMove(e: MouseEvent) {
        const threshold = 80; // px from bottom
        const nearBottom = e.clientY >= window.innerHeight - threshold;

        if (nearBottom) {
            FullscreenOverlay.toolbar.classList.remove("toolbar-hidden");
            FullscreenOverlay.resetIdleTimer();
        }
    }

    /**
     * Reveal toolbar on tap/click so touch and hybrid users can always exit
     */
    private static onPointerDown() {
        FullscreenOverlay.toolbar.classList.remove("toolbar-hidden");
        FullscreenOverlay.resetIdleTimer();
    }

    /**
     * Reset the idle timer for toolbar auto-hide
     */
    private static resetIdleTimer() {
        if (FullscreenOverlay.idleTimer) {
            clearTimeout(FullscreenOverlay.idleTimer);
            FullscreenOverlay.idleTimer = null;
        }
        // Keep toolbar visible on touch / coarse-pointer devices
        if (FullscreenOverlay.isCoarsePointer()) return;
        FullscreenOverlay.idleTimer = setTimeout(() => {
            FullscreenOverlay.toolbar.classList.add("toolbar-hidden");
        }, FullscreenOverlay.IDLE_TIMEOUT);
    }

    /**
     * Handle viewport/container resize
     */
    private static onResize() {
        if (!FullscreenOverlay.isOpen) return;
        if (FullscreenOverlay.activeSource === "visualizer") {
            visual?.resize();
        }
    }

    /**
     * Sync fullscreen toggle button icon, tooltip, and pressed state
     */
    private static syncFullscreenButton(isFullscreen: boolean) {
        FullscreenOverlay.expandIcon.classList.toggle("hidden", isFullscreen);
        FullscreenOverlay.shrinkIcon.classList.toggle("hidden", !isFullscreen);
        FullscreenOverlay.fullscreenButton.title = isFullscreen
            ? "Exit fullscreen (Esc)"
            : "Enter fullscreen";
        FullscreenOverlay.fullscreenButton.setAttribute(
            "aria-label",
            isFullscreen ? "Exit fullscreen" : "Enter fullscreen"
        );
        FullscreenOverlay.fullscreenButton.setAttribute(
            "aria-pressed",
            String(isFullscreen)
        );
    }

    /**
     * Handle fullscreenchange events to sync icon and label state
     */
    private static onFullscreenChange() {
        FullscreenOverlay.syncFullscreenButton(
            Boolean(document.fullscreenElement)
        );
        requestAnimationFrame(() => {
            FullscreenOverlay.onResize();
        });
    }

    /**
     * Whether the overlay is currently open
     */
    static get opened(): boolean {
        return FullscreenOverlay.isOpen;
    }
}
