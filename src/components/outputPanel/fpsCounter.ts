//------------------------------------------------------------------------------
// title: FpsCounter
// desc:  FPS overlay for ChuGL canvas.
//
// author: ben hoang
// date:   February 2026
//------------------------------------------------------------------------------

import { engineMode, theChuck } from "@/host";
import ChuckBar from "@/components/chuckBar/chuckBar";

export default class FpsCounter {
    private static display: HTMLDivElement;
    private static isEnabled: boolean = false;
    private static intervalId: ReturnType<typeof setInterval> | null = null;

    constructor() {
        if (engineMode !== "webchugl") return;

        FpsCounter.display =
            document.querySelector<HTMLDivElement>("#fpsCounter")!;
        FpsCounter.display.textContent = "";
        FpsCounter.display.style.display = "none";

        // Show toggle in View menu
        const toggleItem =
            document.querySelector<HTMLLIElement>("#fpsToggleItem")!;
        toggleItem.classList.remove("hidden");

        // Load state from localStorage
        FpsCounter.isEnabled = localStorage.getItem("fpsCounter") === "true";
        const fpsToggle =
            document.querySelector<HTMLButtonElement>("#fpsToggle")!;
        fpsToggle.textContent = FpsCounter.isEnabled ? "FPS: On" : "FPS: Off";
        fpsToggle.setAttribute("aria-checked", String(FpsCounter.isEnabled));
        FpsCounter.setDisplay(FpsCounter.isEnabled);

        fpsToggle.addEventListener("click", () => {
            FpsCounter.isEnabled = !FpsCounter.isEnabled;
            fpsToggle.textContent = FpsCounter.isEnabled
                ? "FPS: On"
                : "FPS: Off";
            localStorage.setItem("fpsCounter", String(FpsCounter.isEnabled));
            fpsToggle.setAttribute(
                "aria-checked",
                String(FpsCounter.isEnabled)
            );
            FpsCounter.setDisplay(FpsCounter.isEnabled);
        });
    }

    private static updateFps(): void {
        const fps = theChuck?.rawRuntime?.fps?.();
        if (ChuckBar.running && typeof fps === "number") {
            FpsCounter.display.textContent = `${Math.round(fps)} FPS`;
            FpsCounter.display.style.display = "";
        } else {
            FpsCounter.display.textContent = "";
            FpsCounter.display.style.display = "none";
        }
    }

    private static setDisplay(visible: boolean): void {
        if (visible) {
            FpsCounter.updateFps();
            if (!FpsCounter.intervalId) {
                // ChuGL updates fps() once per second, so match that rate
                FpsCounter.intervalId = setInterval(FpsCounter.updateFps, 1000);
            }
        } else {
            FpsCounter.display.style.display = "none";
            if (FpsCounter.intervalId) {
                clearInterval(FpsCounter.intervalId);
                FpsCounter.intervalId = null;
            }
            // Clear so a stale value isn't shown when re-enabled
            FpsCounter.display.textContent = "";
        }
    }
}
