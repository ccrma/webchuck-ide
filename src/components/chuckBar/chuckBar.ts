//------------------------------------------------------------------------------
// title: ChuckBar
// desc:  Button interface for communicating with ChucK VM.
//
//        Left:
//        Start VM, Compile and Play, Replace Shred,
//        Remove Shred, Record
//
//        Right (connect group):
//        Connect Mic, Connect Webcam, Connect MIDI
//
// author: terry feng
// date:   August 2023
//------------------------------------------------------------------------------

import {
    theChuck,
    startChuck,
    connectMic,
    requestWebcam,
    connectMidi,
    engineMode,
    runJsCode
} from "@/host";
import Editor from "@/components/editor/monaco/editor";
import ProjectSystem from "@/components/fileExplorer/projectSystem";
import VmMonitor from "@/components/vmMonitor";
import Recorder, { RecordState } from "./recorder";
import Console from "@/components/outputPanel/console";
import Dropdown from "@/components/navbar/dropdown";
import { applyEngineMode, type EngineMode } from "@/components/settings";

// detect operating system
const isWindows = navigator.userAgent.includes("Windows");
const metaKey = isWindows ? "Ctrl" : "⌘";
function getEngineLabel(): string {
    return engineMode === "webchugl" ? "WebChuGL" : "WebChucK";
}

export default class ChuckBar {
    public static webchuckButton: HTMLButtonElement;
    public static micButton: HTMLButtonElement;
    public static webcamButton: HTMLButtonElement;
    public static midiButton: HTMLButtonElement;
    public static playButton: HTMLButtonElement;
    public static replaceButton: HTMLButtonElement;
    public static removeButton: HTMLButtonElement;
    public static recordButton: HTMLButtonElement;

    public static running: boolean = false;
    private static runInFlight: boolean = false;

    static isRunInFlight(): boolean {
        return ChuckBar.runInFlight;
    }

    constructor() {
        // Connect all buttons
        ChuckBar.webchuckButton =
            document.querySelector<HTMLButtonElement>("#webchuckButton")!;
        ChuckBar.micButton =
            document.querySelector<HTMLButtonElement>("#micButton")!;
        ChuckBar.webcamButton =
            document.querySelector<HTMLButtonElement>("#webcamButton")!;
        ChuckBar.midiButton =
            document.querySelector<HTMLButtonElement>("#midiButton")!;
        ChuckBar.playButton =
            document.querySelector<HTMLButtonElement>("#playButton")!;
        ChuckBar.replaceButton =
            document.querySelector<HTMLButtonElement>("#replaceButton")!;
        ChuckBar.removeButton =
            document.querySelector<HTMLButtonElement>("#removeButton")!;
        ChuckBar.recordButton =
            document.querySelector<HTMLButtonElement>("#recordButton")!;

        // Engine selector (split button next to Start)
        const engineContainer = document.querySelector<HTMLDivElement>(
            "#engineSelectContainer"
        )!;
        // WebChuGL gets its own Start/caret button color (see index.css)
        engineContainer.classList.toggle("chugl", engineMode === "webchugl");
        const engineDropdown = document.querySelector<HTMLDivElement>(
            "#engineSelectDropdown"
        )!;
        new Dropdown(
            engineContainer,
            document.querySelector<HTMLButtonElement>("#engineSelectButton")!,
            engineDropdown
        );
        engineDropdown
            .querySelectorAll<HTMLButtonElement>("[data-engine]")
            .forEach((item) => {
                const engine = item.dataset.engine as EngineMode;
                if (engine === engineMode) {
                    item.setAttribute("aria-current", "true");
                    item.classList.add("font-bold");
                }
                item.addEventListener("click", () => {
                    if (engine !== engineMode) applyEngineMode(engine);
                });
            });

        ChuckBar.micButton.disabled = true;
        ChuckBar.playButton.disabled = true;
        ChuckBar.replaceButton.disabled = true;
        ChuckBar.removeButton.disabled = true;
        ChuckBar.recordButton.disabled = true;

        // Add tooltips
        ChuckBar.webchuckButton.title = `Start ${getEngineLabel()} [${metaKey} + .]`;
        ChuckBar.micButton.title = `Connect Microphone`;
        ChuckBar.webcamButton.title = `Connect Webcam`;
        ChuckBar.midiButton.title = `Connect MIDI`;
        ChuckBar.playButton.title = `Run [${metaKey} + Enter]`;
        ChuckBar.replaceButton.title = `Replace [${metaKey} + \\]`;
        ChuckBar.removeButton.title = `Remove [${metaKey} + ⌫]`;
        ChuckBar.recordButton.title = `Record`;

        // Add button event listeners
        ChuckBar.webchuckButton.addEventListener("click", async () => {
            await ChuckBar.startWebchuck();
        });
        ChuckBar.micButton.addEventListener("click", () => connectMic());
        ChuckBar.webcamButton.addEventListener("click", () => requestWebcam());
        ChuckBar.midiButton.addEventListener("click", () => connectMidi());
        // Webcam and MIDI are WebChuGL-only.
        if (engineMode === "webchugl") {
            ChuckBar.webcamButton.style.display = "";
            ChuckBar.midiButton.style.display = "";
        }
        ChuckBar.playButton.addEventListener("click", async () => {
            ChuckBar.runEditorCode();
        });
        ChuckBar.replaceButton.addEventListener("click", async () => {
            ChuckBar.replaceCode();
        });
        ChuckBar.removeButton.addEventListener("click", async () => {
            ChuckBar.removeCode();
        });

        // Configure the recorder button
        new Recorder(ChuckBar.recordButton);
    }

    static runEditorCode() {
        const activeFile = ProjectSystem.activeFile;
        const filename = activeFile?.getFilename() ?? "";

        if (filename.endsWith(".js")) {
            Console.print(`[js] running ${filename}...`);
            runJsCode(Editor.getEditorCode(), filename);
            return;
        }

        if (!theChuck) {
            return;
        }

        if (
            engineMode === "webchugl" &&
            (ChuckBar.runInFlight ||
                VmMonitor.isResetting() ||
                VmMonitor.getNumShreds() > 0)
        ) {
            return;
        }

        if (engineMode === "webchugl") {
            ChuckBar.runInFlight = true;
            ChuckBar.playButton.disabled = true;
        }

        theChuck.runCode(Editor.getEditorCode()).then(
            // Success
            (shredID: number) => {
                ChuckBar.runInFlight = false;
                VmMonitor.addShredRow(shredID);
                Console.print(
                    "[chuck]: \x1b[32m" +
                        `(VM) sporking incoming shred: ${shredID} (compiled.code)...\x1b[0m`
                );
            },
            // Failure (ChucK prints diagnostics to Console)
            () => {
                ChuckBar.runInFlight = false;
                if (
                    engineMode === "webchugl" &&
                    VmMonitor.getNumShreds() === 0 &&
                    !VmMonitor.isResetting() &&
                    ChuckBar.running
                ) {
                    ChuckBar.playButton.disabled = false;
                }
            }
        );
    }

    static async replaceCode() {
        const activeFile = ProjectSystem.activeFile;
        const filename = activeFile?.getFilename() ?? "";

        if (filename.endsWith(".js")) {
            Console.print(`[js] running ${filename}...`);
            runJsCode(Editor.getEditorCode(), filename);
            return;
        }

        if (engineMode === "webchugl") {
            if (ChuckBar.runInFlight || VmMonitor.isResetting()) {
                return;
            }
            await ChuckBar.removeCode(false);
            ChuckBar.runEditorCode();
            return;
        }

        theChuck?.replaceCode(Editor.getEditorCode()).then(
            // Success
            (shreds: { oldShred: number; newShred: number }) => {
                VmMonitor.removeShredRow(shreds.oldShred);
                VmMonitor.addShredRow(shreds.newShred);
            },
            () => {} // Failure, do nothing
        );
    }

    static removeCode(stopRecorder: boolean = true) {
        // Dropping the shred row resets the ChuGL VM, which is what stops the
        // scene's parent shred and everything it sporked
        if (engineMode === "webchugl") {
            return VmMonitor.clearAllShredRows().then(() => {
                if (stopRecorder && Recorder.state === RecordState.recording) {
                    Recorder.stopRecording();
                }
            });
        }

        return theChuck?.removeLastCode().then(
            // Success
            (shredID: number) => {
                VmMonitor.removeShredRow(shredID);
                // Also stop recording if no shreds
                if (
                    stopRecorder &&
                    Recorder.state === RecordState.recording &&
                    VmMonitor.getNumShreds() === 0
                ) {
                    Recorder.stopRecording();
                }
            },
            () => {} // Failure, do nothing
        );
    }

    static async startWebchuck() {
        if (ChuckBar.running) {
            return;
        }

        ChuckBar.webchuckButton.disabled = true;

        // Start WebChuck Host
        await startChuck();
        ChuckBar.webchuckButton.innerText = `${getEngineLabel()} running...`;
        ChuckBar.running = true;

        // Enable the ChuckBar buttons
        ChuckBar.micButton.disabled = false;
        ChuckBar.webcamButton.disabled = false;
        ChuckBar.midiButton.disabled = false;
        ChuckBar.playButton.disabled = false;
        ChuckBar.replaceButton.disabled = false;
        ChuckBar.removeButton.disabled = false;
        ChuckBar.recordButton.disabled = false;
    }
}
