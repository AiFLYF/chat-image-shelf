#!/usr/bin/env python3
"""Validate the extension and build a dependency-free browser install ZIP."""
import json
import shutil
import subprocess
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
EXTENSION = ROOT / "extension"


def build():
    manifest = json.loads((EXTENSION / "manifest.json").read_text(encoding="utf-8"))
    if manifest["manifest_version"] != 3:
        raise ValueError("Expected a Manifest V3 extension")
    required = {
        "manifest.json",
        "panel.css",
        "gallery.js",
        "i18n.js",
        "_locales/zh_CN/messages.json",
        "_locales/en/messages.json",
        "format.js",
        "database.js",
        "downloads.js",
        "zip.js",
        "zip-worker.js",
        "bridge.js",
        "page-task.js",
        "chatgpt.js",
        "gemini.js",
        "panel.js",
        manifest["background"]["service_worker"],
        manifest["side_panel"]["default_path"],
        *manifest["icons"].values(),
        *manifest["action"]["default_icon"].values(),
    }
    for name in required:
        if not (EXTENSION / name).is_file():
            raise FileNotFoundError(f"Missing extension asset: {name}")

    node = shutil.which("node")
    if not node:
        raise RuntimeError("Node.js is needed to validate the extension scripts")
    for script in sorted(EXTENSION.rglob("*.js")):
        subprocess.run([node, "--check", str(script)], check=True)

    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    package = dist / f"chat-image-shelf-v{manifest['version']}.zip"
    staging = package.with_suffix(".tmp")
    try:
        with ZipFile(staging, "w", ZIP_DEFLATED) as output:
            for path in sorted(EXTENSION.rglob("*")):
                if path.is_file() and not any(part.startswith(".") for part in path.relative_to(EXTENSION).parts):
                    output.write(path, path.relative_to(EXTENSION))
        with ZipFile(staging) as output:
            if output.testzip() is not None or not required <= set(output.namelist()):
                raise RuntimeError("Package integrity check failed")
        staging.replace(package)
    finally:
        staging.unlink(missing_ok=True)
    print(package)


if __name__ == "__main__":
    build()
