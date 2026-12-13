//--------------------------------------------------------
// title: Host (Web Audio)
// desc:  Audio Host for WebChucK IDE, managing everything
//        related to Web Audio API
//
//        Creates the AudioContext and WebChucK Web Audio
//        Node instance (Chuck) — or initializes WebChuGL
//        when in ChuGL engine mode.
//
// author: terry feng
// date:   August 2023
//--------------------------------------------------------

import { Chuck, HID, Gyro, Accel } from "webchuck";
import { calculateDisplayDigits } from "@utils/time";
import VmMonitor, { ChuckNow } from "@/components/vmMonitor";
import { loadWebChugins } from "@/utils/webChugins";
import Console from "@/components/outputPanel/console";
import Visualizer from "@/components/outputPanel/visualizer";
import HidPanel from "@/components/inputPanel/hidPanel";
import SensorPanel from "@/components/inputPanel/sensorPanel";
import ChuckBar from "@/components/chuckBar/chuckBar";
import ProjectSystem from "@/components/fileExplorer/projectSystem";
import Recorder from "@/components/chuckBar/recorder";
import NavBar from "./components/navbar/navbar";
import { getEngineMode, type EngineMode } from "@/components/settings";
import { type ChucKAdapter, WebChucKAdapter, WebChuGLAdapter } from "@/adapter";

// WebChucK source
const DEV_CHUCK_SRC = "https://chuck.stanford.edu/webchuck/dev/"; // dev webchuck src
const PROD_CHUCK_SRC = "https://chuck.stanford.edu/webchuck/src/"; // prod webchuck src
const BACKUP_CHUCK_SRC = "./wc/"; // backup webchuck src
let whereIsChuck: string =
    localStorage.getItem("chuckVersion") === "dev"
        ? DEV_CHUCK_SRC
        : PROD_CHUCK_SRC;

// Engine mode
export const engineMode: EngineMode = getEngineMode();

// The unified ChucK adapter (set during init)
let theChuck: ChucKAdapter;
let chuckVersion: string = "1.5.X.X";
let audioContext: AudioContext;
let sampleRate: number = 0;

// Audio Visualizer
let analyser: AnalyserNode;
let visual: Visualizer;

// Recorder
let recordGain: GainNode;

// Microphone
let micSource: MediaStreamAudioSourceNode | null = null;

export { theChuck, chuckVersion, audioContext, sampleRate, visual };

// Chuck Time
let chuckNowCached: number = 0;

export async function selectChuckSrc(production: boolean) {
    // TODO: this doesn't really do much now
    whereIsChuck = production ? PROD_CHUCK_SRC : DEV_CHUCK_SRC;
}

/**
 * Initialize theChuck — dispatches to WebChucK or WebChuGL
 * based on the engine mode setting.
 */
export async function initChuck() {
    if (engineMode === "webchugl") {
        Console.print("[WebChuGL IDE console]");
        await initWebChuGL();
    } else {
        Console.print("[WebChucK IDE console]");
        await initWebChucK();
    }
}

/**
 * Initialize WebChucK (audio-only mode)
 * Audio Context will be suspended until the user presses "Start WebChucK"
 */
async function initWebChucK() {
    audioContext = new AudioContext();
    audioContext.suspend();
    sampleRate = audioContext.sampleRate;
    calculateDisplayDigits(sampleRate);

    // TODO: Hack for WebChugins 7/16/2024
    const chugins: string[] = loadWebChugins("webchuck");
    chugins.forEach((chuginPath) => Chuck.loadChugin(chuginPath));

    // Create theChuck
    let targetSrc = whereIsChuck;

    // 1. Skip if explicitly offline
    if (!navigator.onLine) {
        targetSrc = BACKUP_CHUCK_SRC;
    } else {
        // 2. Quick pre-flight check to see if Stanford is up
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3000); // 3 second ping timeout

        try {
            // Check headers of an essential file to test uptime
            await fetch(whereIsChuck + "webchuck.js", {
                method: "HEAD",
                signal: controller.signal
            });
            clearTimeout(timeoutId);
        } catch (e) {
            console.warn(
                "Stanford CCRMA server unreachable or slow, using backup src."
            );
            targetSrc = BACKUP_CHUCK_SRC;
        }
    }

    let rawChuck: Chuck;
    try {
        if (targetSrc === BACKUP_CHUCK_SRC) {
            Chuck.chuginsToLoad = [];
        }
        rawChuck = await Chuck.init(
            [],
            audioContext,
            audioContext.destination.maxChannelCount,
            targetSrc
        );
    } catch (error) {
        console.error("Failed to initialize WebChucK", error);
        // Additional backup
        if (targetSrc !== BACKUP_CHUCK_SRC) {
            console.error("Falling to backup WebChucK WASM + JS");
            Chuck.chuginsToLoad = [];
            rawChuck = await Chuck.init(
                [],
                audioContext,
                audioContext.destination.maxChannelCount,
                BACKUP_CHUCK_SRC
            );
        } else {
            throw error;
        }
    }

    theChuck = new WebChucKAdapter(rawChuck);
    theChuck.connect(audioContext.destination);
    Console.print("WebChucK is ready!");

    onChuckReady();
}

/**
 * Initialize WebChuGL (audio + graphics mode)
 * Loaded dynamically from the jsDelivr CDN.
 */
async function initWebChuGL() {
    // WebChuGL requires SharedArrayBuffer (COOP/COEP headers) and WebGPU
    if (!window.crossOriginIsolated) {
        const msg =
            "Cross-origin isolation (SharedArrayBuffer) is required for WebChuGL. Ensure the server sends COOP/COEP headers, or switch to WebChucK in Settings.";
        Console.print(`\x1b[31m[WebChuGL] ${msg}\x1b[0m`);
        console.error("[WebChuGL]", msg);
        throw new Error(msg);
    }

    if (!("gpu" in navigator) || !(navigator as any).gpu) {
        const msg =
            "WebGPU is not supported in this browser. Try Chrome 113+ or Edge 113+, or switch to WebChucK in Settings.";
        Console.print(`\x1b[31m[WebChuGL] ${msg}\x1b[0m`);
        console.error("[WebChuGL]", msg);
        throw new Error(msg);
    }

    // TS can't resolve an https:// URL import, but Vite and the browser
    // handle it natively (see /* @vite-ignore */ below).
    let ChuGL: any;
    try {
        const mod = await import(
            // @ts-expect-error — URL module import is runtime-resolved
            /* @vite-ignore */ "https://cdn.jsdelivr.net/npm/webchugl/+esm"
        );
        ChuGL = mod.default;
    } catch (error) {
        Console.print(
            "\x1b[31m[WebChuGL] CDN unreachable (https://cdn.jsdelivr.net/npm/webchugl/+esm). Check your network, or switch to WebChucK in Settings.\x1b[0m"
        );
        console.error("[WebChuGL] Failed to load from CDN", error);
        throw error;
    }

    const canvas = document.querySelector<HTMLCanvasElement>("#chuglCanvas")!;

    // Collect chugin URLs for ChuGL config
    const chugins: string[] = loadWebChugins("webchugl");

    let initError: string | null = null;
    const onError = (msg: string) => {
        initError = msg;
        console.error("[WebChuGL]", msg);
    };

    let ck: any = null;
    try {
        ck = await ChuGL.init({
            canvas,
            chugins,
            serviceWorker: false, // COOP/COEP headers provided by server
            onError
        });
    } catch (error) {
        initError = (error as Error).message || String(error);
        console.error("[WebChuGL] Init threw", error);
    }

    // webchugl@0.3.1 resolves with audioContext === null when pre-init fails
    // (e.g. a remote chugin fails to fetch in Promise.all). Mirror
    // initWebChucK()'s resilience by retrying without chugins before failing.
    if ((!ck || !ck.audioContext) && chugins.length > 0) {
        Console.print(
            "\x1b[33m[WebChuGL] Failed to initialize with chugins; retrying without chugins...\x1b[0m"
        );
        console.warn(
            "[WebChuGL] Init failed with chugins, retrying without chugins:",
            initError
        );
        // Only destroy if callMain() completed (isReady === true); on pre-init
        // failures, callMain() never ran so there is no render loop or canvas
        // wrapper to tear down and calling destroy() would hit uninitialized WASM.
        if (ck?.isReady) {
            try {
                ck.destroy?.();
            } catch {
                // Ignore cleanup errors on partially initialized instance
            }
        }
        initError = null;
        try {
            ck = await ChuGL.init({
                canvas,
                chugins: [],
                serviceWorker: false,
                onError
            });
        } catch (error) {
            ck = null;
            initError = (error as Error).message || String(error);
            console.error("[WebChuGL] Retry without chugins threw", error);
        }
    }

    if (!ck || !ck.audioContext) {
        if (ck?.isReady) {
            try {
                ck.destroy?.();
            } catch {
                // Ignore cleanup errors on partially initialized instance
            }
        }
        const msg = initError
            ? `${initError}. Switch to WebChucK in Settings if the problem persists.`
            : "WebGPU is not supported in this browser. Try Chrome 113+ or Edge 113+, or switch to WebChucK in Settings.";
        Console.print(`\x1b[31m[WebChuGL] ${msg}\x1b[0m`);
        console.error("[WebChuGL] Init failed:", msg);
        throw new Error(msg);
    }

    theChuck = new WebChuGLAdapter(ck);
    audioContext = theChuck.audioContext;
    sampleRate = audioContext.sampleRate;
    calculateDisplayDigits(sampleRate);

    Console.print("WebChuGL is ready!");

    onChuckReady();
}

/**
 * Reset WebChuGL graphics state.
 * Called when all shreds are removed so stale GPU state (e.g. bloom)
 * doesn't leak into the next program.
 */
export async function resetChuGL(): Promise<void> {
    if (engineMode !== "webchugl" || !theChuck) return;

    await theChuck.rawRuntime.reset();
}

/**
 * Called when theChuck is ready
 */
export async function onChuckReady() {
    ChuckBar.webchuckButton.disabled = false;
    ChuckBar.webchuckButton.innerText =
        engineMode === "webchugl" ? "Start WebChuGL" : "Start WebChucK";
    ProjectSystem.uploadFilesButton.disabled = false;
    ProjectSystem.uploadFilesIcon.disabled = false;
    ProjectSystem.initDragUpload();
    ProjectSystem.syncFilesToChuck();
    theChuck.getParamString("VERSION").then((value: string) => {
        chuckVersion = value;
    });
    NavBar.aboutButton.disabled = false;
}

/**
 * Start theChuck (when user presses "Start WebChucK")
 * Audio context will resume
 * Build theChuck connections for VM time, HID, and visualizer
 */
export async function startChuck() {
    audioContext.resume();

    // Hook up theChuck to the console
    theChuck.chuckPrint = Console.print;
    theChuck.setParamInt("TTY_COLOR", 1);
    theChuck.setParamInt("TTY_WIDTH_HINT", Console.getWidth());
    Console.print("starting virtual machine...");

    // Print audio info
    theChuck.getParamInt("SAMPLE_RATE").then((value: number) => {
        Console.print("sample rate: " + value);
    });
    theChuck.getParamString("VERSION").then((value: string) => {
        chuckVersion = value;
        Console.print("chuck version: " + value);
    });
    const numChannels =
        engineMode === "webchugl"
            ? (theChuck.inputNode?.channelCount ?? 2)
            : audioContext.destination.maxChannelCount;
    Console.print("number of channels: " + numChannels);

    setInterval(updateChuckNow, 50);

    // Start audio visualizer
    startVisualizer();

    // Configure Recorder
    recordGain = audioContext.createGain();
    recordGain.gain.value = 0.98; // Prevents weird clipping artifacts
    theChuck.connect(recordGain);
    Recorder.configureRecorder(audioContext, recordGain);

    // HID/Sensors — only for WebChucK mode (WebChuGL has built-in support)
    if (engineMode === "webchuck") {
        new HidPanel(await HID.init(theChuck.rawRuntime));
        new SensorPanel(
            await Gyro.init(theChuck.rawRuntime, false),
            await Accel.init(theChuck.rawRuntime, false)
        );
    }

    // TODO: for debugging, make theChuck global
    (window as any).theChuck = theChuck;
}

/**
 * Get the current time from theChuck
 * Cache the value to TS
 */
function updateChuckNow() {
    theChuck.now().then((samples: number) => {
        chuckNowCached = samples;
        // Update time in visualizer
        ChuckNow.updateChuckNow(samples);
    });
}

/**
 * Return the current saved time in samples
 */
export function getChuckNow(): number {
    return chuckNowCached;
}

/**
 * Request webcam access for WebChuGL. Delegates to the raw ChuGL
 * runtime's requestWebcam(), which prompts the browser permission
 * dialog and wires the stream into ChuGL's internal webcam device.
 * No-op in WebChucK mode.
 */
export async function requestWebcam() {
    if (engineMode !== "webchugl") return;
    try {
        await theChuck.rawRuntime.requestWebcam();
        ChuckBar.webcamButton.disabled = true;
        Console.print("Webcam connected");
    } catch (err) {
        Console.print(`\x1b[31mwebcam: ${(err as Error).message}\x1b[0m`);
    }
}

/**
 * Request MIDI access for WebChuGL. Delegates to the raw ChuGL
 * runtime's requestMidi(), which prompts browser Web MIDI permission
 * and initializes ChucK MIDI I/O.
 * No-op in WebChucK mode.
 */
export async function connectMidi() {
    if (engineMode !== "webchugl") return;
    try {
        await theChuck.rawRuntime.requestMidi();
        ChuckBar.midiButton.disabled = true;
        Console.print("MIDI connected");
    } catch (err) {
        Console.print(`\x1b[31mMIDI: ${(err as Error).message}\x1b[0m`);
    }
}

/**
 * Connect microphone input to theChuck.
 * Same path for WebChucK and WebChuGL: request a raw mic stream (no browser
 * echo cancellation / AGC / noise suppression) and feed it into the
 * engine's input node so `adc` reads it.
 */
export async function connectMic() {
    if (micSource) return;
    const input = theChuck?.inputNode;
    if (!input) {
        Console.print(`\x1b[31mmicrophone: audio engine not ready\x1b[0m`);
        return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
        Console.print(
            `\x1b[31mmicrophone: getUserMedia not supported in this browser\x1b[0m`
        );
        return;
    }

    ChuckBar.micButton.disabled = true;
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: false,
            audio: {
                echoCancellation: false,
                autoGainControl: false,
                noiseSuppression: false
            }
        });
        micSource = audioContext.createMediaStreamSource(stream);
        micSource.connect(input);
        Console.print("Microphone connected");
    } catch (err) {
        ChuckBar.micButton.disabled = false;
        Console.print(`\x1b[31mmicrophone: ${(err as Error).message}\x1b[0m`);
    }
}

/**
 * Start the audio visualizer for time/frequency domain
 */
function startVisualizer() {
    const cnv: HTMLCanvasElement = document.getElementById(
        "visualizer"
    )! as HTMLCanvasElement;

    analyser = audioContext.createAnalyser();
    // instantiate visualizer
    visual = new Visualizer(cnv, analyser);
    // connect chuck output to analyser
    theChuck.connect(analyser);
    // start visualizer
    visual.drawVisualization_();
    visual.start();
}

/**
 * Execute user-written JavaScript with the raw ChucK runtime injected.
 * Uses AsyncFunction to support top-level await.
 * @param code JavaScript source code
 * @param filename filename for error reporting
 */
export async function runJsCode(code: string, filename: string = "<js>") {
    const AsyncFn = Object.getPrototypeOf(async function () {}).constructor;

    const jsConsole = {
        log: (...args: any[]) => Console.print(`[js] ${args.join(" ")}`),
        warn: (...args: any[]) =>
            Console.print(`\x1b[33m[js] ${args.join(" ")}\x1b[0m`),
        error: (...args: any[]) =>
            Console.print(`\x1b[31m[js] ${args.join(" ")}\x1b[0m`)
    };

    // Wrap raw runtime so shred operations update VmMonitor
    const raw = theChuck.rawRuntime;
    const ck = new Proxy(raw, {
        get(target: any, prop: string) {
            if (prop === "runCode") {
                return async (code: string) => {
                    const result = await target.runCode(code);
                    const id: number =
                        typeof result === "object" ? result.shredId : result;
                    if (id > 0) {
                        VmMonitor.addShredRow(id);
                    }
                    return id;
                };
            }
            if (prop === "runFile") {
                return async (path: string) => {
                    const result = await target.runFile(path);
                    const id: number =
                        typeof result === "object" ? result.shredId : result;
                    if (id > 0) {
                        VmMonitor.addShredRow(id);
                    }
                    return id;
                };
            }
            if (prop === "replaceCode") {
                return async (code: string) => {
                    if (engineMode === "webchugl") {
                        const oldShred = VmMonitor.getLastShred();
                        await VmMonitor.clearAllShredRows();
                        const result = await target.runCode(code);
                        const newShred: number =
                            typeof result === "object"
                                ? result.shredId
                                : result;
                        if (!newShred || newShred <= 0) {
                            throw new Error(
                                (result as any)?.error ||
                                    "Failed to compile code"
                            );
                        }
                        VmMonitor.addShredRow(newShred);
                        return { oldShred, newShred };
                    }
                    const result = await target.replaceCode(code);
                    await VmMonitor.removeShredRow(result.oldShred);
                    VmMonitor.addShredRow(result.newShred);
                    return result;
                };
            }
            if (prop === "removeLastCode") {
                return async () => {
                    const id: number = await target.removeLastCode();
                    await VmMonitor.removeShredRow(id);
                    return id;
                };
            }
            if (prop === "removeShred") {
                return async (id: number) => {
                    const result: number = await target.removeShred(id);
                    await VmMonitor.removeShredRow(result);
                    return result;
                };
            }
            const val = target[prop];
            return typeof val === "function" ? val.bind(target) : val;
        }
    });

    try {
        const fn = new AsyncFn("ck", "audioContext", "console", code);
        await fn(ck, audioContext, jsConsole);
    } catch (err: any) {
        Console.print(
            `\x1b[31m[js] Error in ${filename}: ${err.message}\x1b[0m`
        );
    }
}
