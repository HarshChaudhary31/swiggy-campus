"""Ephemeral API for Playwright. Never reset the developer's database."""

import os
from tempfile import TemporaryDirectory

import uvicorn

if __name__ == "__main__":
    with TemporaryDirectory() as folder:
        os.environ.update(
            DATABASE_URL="sqlite:///" + folder + "/demo.db",
            DEMO="1",
            SECURE="0",
            OPENAI_API_KEY="",
        )
        import api
        import qa_support

        api.migrate()
        qa_support.configure()
        uvicorn.run(api.app, host="127.0.0.1", port=8012)
