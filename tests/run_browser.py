"""Start the real HTTP app on a temporary loopback port with disposable accounts."""

import os
import socket
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

import uvicorn


def run():
    with tempfile.TemporaryDirectory() as folder, socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        os.environ["DATABASE_URL"] = "sqlite:///" + folder + "/browser.sqlite"
        os.environ["VILKA_INBOX"] = str(Path(folder) / "inbox")
        preview = "--preview" in sys.argv
        script = "tests/preview.mjs" if preview else "tests/browser.mjs"
        if preview:
            os.environ["CODEX_PREVIEW_HOST"] = "fixture--3000--preview.chatgpt.site"
        else:
            os.environ.pop("CODEX_PREVIEW_HOST", None)
        os.environ["VILKA_TEST_PROFILE"] = str(Path(folder) / "browser")
        server = uvicorn.Server(
            uvicorn.Config("server.main:app", log_level="warning", access_log=False)
        )
        worker = threading.Thread(
            target=server.run, kwargs={"sockets": [sock]}, daemon=True
        )
        worker.start()
        try:
            for _ in range(150):
                if server.started:
                    break
                if not worker.is_alive():
                    raise RuntimeError("Test server stopped")
                time.sleep(0.1)
            else:
                raise TimeoutError("Test server did not start")
            subprocess.run(
                ["node", script],
                check=True,
                env={**os.environ, "VILKA_TEST_PORT": str(port)},
                timeout=150,
            )
        finally:
            server.should_exit = True
            worker.join(timeout=5)


if __name__ == "__main__":
    run()
