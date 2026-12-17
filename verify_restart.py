"""Run a real API process twice without touching the development database."""

import os
import socket
import subprocess
import sys
import time
from pathlib import Path
from tempfile import TemporaryDirectory

import httpx

root = Path(__file__).resolve().parent
with TemporaryDirectory() as folder:
    env = {
        **os.environ,
        "DEMO": "1",
        "SECURE": "0",
        "DATABASE_URL": "sqlite:///" + folder + "/test.db",
    }
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    credentials = {"email": " restart@GMAIL.COM ", "password": "  TestCase098 "}
    with httpx.Client(base_url=f"http://127.0.0.1:{port}") as c:
        for attempt in range(2):
            subprocess.run(
                [sys.executable, str(root / "api.py")], env=env, cwd=folder, check=True
            )
            p = subprocess.Popen(
                [
                    sys.executable,
                    "-c",
                    f"import api,uvicorn;uvicorn.run(api.app,host='127.0.0.1',port={port})",
                ],
                cwd=root,
                env=env,
            )
            try:
                for _ in range(100):
                    try:
                        c.get("/docs").raise_for_status()
                        break
                    except httpx.ConnectError:
                        time.sleep(0.1)
                if attempt == 0:
                    data = {
                        **credentials,
                        "name": "Restart student",
                        "id": 1,
                        "confirm": credentials["password"],
                    }
                    assert c.post(
                        "/auth/register", json=data
                    ).raise_for_status().json() == {"role": "student"}
                assert c.get("/state").json()["me"]["email"] == "restart@gmail.com"
                c.post("/auth/logout", json={}).raise_for_status()
                assert c.get("/state").json()["me"] is None
                c.post(
                    "/auth/login", json={**credentials, "remember": True}
                ).raise_for_status()
                assert c.get("/state").json()["me"]["name"] == "Restart student"
            finally:
                p.terminate()
                p.wait(timeout=10)
print("PASS registration, logout, remembered session and login across backend restart")
