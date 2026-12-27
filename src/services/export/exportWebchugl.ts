//------------------------------------------------------------------------------
// title: Export WebChuGL
// desc:  Export project files to a standalone WebChuGL web app (.zip)
//
// author: terry feng
// date:   November 2026
//------------------------------------------------------------------------------

import ProjectSystem from "@/components/fileExplorer/projectSystem";
import Editor from "@/components/editor/monaco/editor";
import Console from "@/components/outputPanel/console";
import { engineMode } from "@/host";

function escapeHtml(str: string): string {
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// Escapes a string for safe interpolation inside a single-quoted JS string
// literal within an inline <script> tag (blocks quotes, newlines, and "</script>").
function escapeJsString(str: string): string {
    return str
        .replace(/\\/g, "\\\\")
        .replace(/'/g, "\\'")
        .replace(/</g, "\\u003c")
        .replace(/\n/g, "\\n")
        .replace(/\r/g, "\\r")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
}

async function fetchTemplateAsset(path: string): Promise<Response> {
    const res = await fetch(path);
    if (!res.ok) {
        throw new Error(
            `Failed to fetch ${path} (${res.status} ${res.statusText})`
        );
    }
    return res;
}

/**
 * Export Project Files to a WebChuGL Web App
 */
export function initExportWebChuGL() {
    const exportWebchuglButton =
        document.querySelector<HTMLButtonElement>("#exportWebchugl");
    if (!exportWebchuglButton) return;

    if (engineMode !== "webchugl") {
        exportWebchuglButton.parentElement?.classList.add("hidden");
        return;
    }

    const exportChuglCancel = document.querySelector<HTMLButtonElement>(
        "#export-chugl-cancel-btn"
    )!;
    const exportDialog = document.querySelector<HTMLDialogElement>(
        "#export-webchugl-modal"
    )!;
    const exportBtn =
        document.querySelector<HTMLButtonElement>("#export-chugl-btn")!;
    const exportChuglFileSelect = document.querySelector<HTMLSelectElement>(
        "#export-chugl-file-select"
    )!;
    const exportChuglTitle = document.querySelector<HTMLInputElement>(
        "#export-chugl-title"
    )!;

    exportWebchuglButton.addEventListener("click", () => {
        exportChuglTitle.value =
            sessionStorage.getItem("export-chugl-title") || "";

        // Populate main file select
        const allCkfiles = ProjectSystem.getProjectFiles().filter((file) =>
            file.isChuckFile()
        );
        exportChuglFileSelect.innerHTML = "";
        allCkfiles.forEach((file) => {
            const option = document.createElement("option");
            option.value = file.getFilename();
            option.textContent = file.getFilename();
            exportChuglFileSelect.appendChild(option);
        });
        exportChuglFileSelect.disabled = allCkfiles.length <= 1;
        exportBtn.disabled = allCkfiles.length === 0;
        const activeFile = ProjectSystem.activeFile;
        if (activeFile?.isChuckFile()) {
            exportChuglFileSelect.value = activeFile.getFilename();
        }

        exportDialog.showModal();
    });

    exportChuglCancel.addEventListener("click", () => {
        exportDialog.close();
    });
    exportDialog.addEventListener("mousedown", (e: MouseEvent) => {
        if (e.target === exportDialog) {
            exportDialog.close();
        }
    });

    exportBtn.addEventListener("click", async () => {
        const title = exportChuglTitle.value;
        const mainFile = exportChuglFileSelect.value;

        try {
            await exportWebchugl(title, mainFile);
            exportChuglTitle.value = "";
            sessionStorage.removeItem("export-chugl-title");
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            Console.print(
                `\x1b[31m[WebChuGL Export] Failed: ${message}\x1b[0m`
            );
        }
    });

    // Save title across dialog close
    exportDialog.addEventListener("close", () => {
        sessionStorage.setItem("export-chugl-title", exportChuglTitle.value);
    });
}

/**
 * Export project to a WebChuGL standalone web app zip
 * @param title project title
 * @param mainFile entry point .ck file
 */
async function exportWebchugl(title: string, mainFile: string) {
    ProjectSystem.activeFile?.setData(Editor.getEditorCode());

    // 1. Fetch the HTML template
    const templateText = await (
        await fetchTemplateAsset("templates/webchugl/shell.html")
    ).text();

    // 2. Apply template substitutions
    let html = templateText;
    html = html.replace("{{{ TITLE }}}", () => escapeHtml(title || "WebChuGL"));
    html = html.replace("{{{ MAIN_FILE }}}", () => escapeJsString(mainFile));

    // 3. Create bundle.zip from all project files
    const { default: JSZip } = await import("jszip");
    const bundleZip = new JSZip();
    const projectFiles = ProjectSystem.getProjectFiles();
    projectFiles.forEach((file) => {
        bundleZip.file(file.getFilename(), file.getData());
    });
    const bundleBlob = await bundleZip.generateAsync({ type: "blob" });

    // 4. Fetch static assets
    const [swText, logoLight, logoDark] = await Promise.all([
        fetchTemplateAsset("templates/webchugl/sw.js").then((r) => r.text()),
        fetchTemplateAsset(
            "templates/webchugl/assets/chugl_logo_light.png"
        ).then((r) => r.blob()),
        fetchTemplateAsset(
            "templates/webchugl/assets/chugl_logo_dark.png"
        ).then((r) => r.blob())
    ]);

    // 5. Package everything into the export zip
    const exportZip = new JSZip();
    exportZip.file("index.html", html);
    exportZip.file("bundle.zip", bundleBlob);
    exportZip.file("sw.js", swText);
    exportZip.file("assets/chugl_logo_light.png", logoLight);
    exportZip.file("assets/chugl_logo_dark.png", logoDark);

    const exportBlob = await exportZip.generateAsync({ type: "blob" });

    // 6. Trigger download
    const zipName = title
        ? `${title} Project.zip`
        : `${mainFile.split(".")[0]} Project.zip`;
    const url = URL.createObjectURL(exportBlob);
    const downloadLink = document.createElement("a");
    downloadLink.href = url;
    downloadLink.download = zipName;
    downloadLink.click();
    // Defer revocation so Safari/Firefox finish initiating the download
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
