//------------------------------------------------------------------------------
// title: Output Panel Header
// desc:  Tab header and panel switching for the Output Panel (VM, Canvas, Visualizer)
//
// author: terry feng
// date:   September 2023
//------------------------------------------------------------------------------

import Console from "@/components/outputPanel/console";
import OutputHeaderToggle from "@components/toggle/outputHeaderToggle";
import FullscreenOverlay from "@/components/outputPanel/fullscreenOverlay";
import { engineMode, visual } from "@/host";

export default class OutputPanelHeader {
    public static consoleContainer: HTMLDivElement;
    public static vmMonitorContainer: HTMLDivElement;
    public static visualizerContainer: HTMLDivElement;
    public static canvasContainer: HTMLDivElement;

    constructor() {
        const isChuGL = engineMode === "webchugl";

        // Setup Output Panel Header Tabs
        // Console
        const consoleButton =
            document.querySelector<HTMLButtonElement>("#consoleTab")!;
        OutputPanelHeader.consoleContainer =
            document.querySelector<HTMLDivElement>("#consoleContainer")!;
        // VM Monitor
        const vmMonitorButton =
            document.querySelector<HTMLButtonElement>("#vmMonitorTab")!;
        OutputPanelHeader.vmMonitorContainer =
            document.querySelector<HTMLDivElement>("#vmMonitorContainer")!;
        // Visualizer
        const visualizerButton =
            document.querySelector<HTMLButtonElement>("#visualizerTab")!;
        OutputPanelHeader.visualizerContainer =
            document.querySelector<HTMLDivElement>("#visualizerContainer")!;
        // Canvas (WebChuGL)
        const canvasButton =
            document.querySelector<HTMLButtonElement>("#canvasTab")!;
        OutputPanelHeader.canvasContainer =
            document.querySelector<HTMLDivElement>("#canvasContainer")!;

        // Per-panel expand buttons (bottom-right corner of visualizer and canvas)
        const visualizerFullscreenButton =
            document.querySelector<HTMLButtonElement>(
                "#visualizerFullscreenBtn"
            )!;
        visualizerFullscreenButton.addEventListener("click", () => {
            FullscreenOverlay.open("visualizer");
        });

        const canvasFullscreenButton =
            document.querySelector<HTMLButtonElement>("#canvasFullscreenBtn")!;
        canvasFullscreenButton.addEventListener("click", () => {
            FullscreenOverlay.open("canvas");
        });

        // Build toggles
        new OutputHeaderToggle(
            consoleButton,
            OutputPanelHeader.consoleContainer,
            true
        );
        // for now, VM Monitor is hidden in WebChuGL mode
        new OutputHeaderToggle(
            vmMonitorButton,
            OutputPanelHeader.vmMonitorContainer,
            true,
            isChuGL
        );
        new OutputHeaderToggle(
            visualizerButton,
            OutputPanelHeader.visualizerContainer
        );

        // Canvas: only in WebChuGL mode
        new OutputHeaderToggle(
            canvasButton,
            OutputPanelHeader.canvasContainer,
            true,
            !isChuGL
        );

        // Recalculate split heights on window resize
        window.addEventListener("resize", () => {
            OutputPanelHeader.updateOutputPanel(OutputHeaderToggle.numActive);
        });
    }

    /**
     * Update the Output Panel after a tab toggle or resize.
     * Content uses absolute-inset-0 containment so CSS flex: 1 1 0%
     * handles equal sizing; we only need to re-fit xterm and the visualizer.
     * @param tabsActive number of tabs active
     */
    static updateOutputPanel(tabsActive: number) {
        if (tabsActive === 0) {
            return;
        }

        requestAnimationFrame(() => {
            Console.resizeConsole();
            visual?.resize();
        });
    }
}
