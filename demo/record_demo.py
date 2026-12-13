"""
Automated End-to-End Demo Video Recorder
Starts FastAPI backend and built React frontend, drives a live Microsoft Edge session
demonstrating BOTH successful and failed conversation handling, and saves the recorded
video to demo/AI_WhatsApp_Automation_Demo.webm.
"""

import shutil
import subprocess
import sys
import time
from pathlib import Path
import httpx
from playwright.sync_api import sync_playwright

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
FRONTEND_DIR = ROOT_DIR / "frontend"
DEMO_DIR = ROOT_DIR / "demo"
RAW_VIDEO_DIR = DEMO_DIR / "_raw_video"
FINAL_VIDEO_PATH = DEMO_DIR / "AI_WhatsApp_Automation_Demo.webm"


def wait_for_http(url: str, timeout: float = 30.0) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            r = httpx.get(url, timeout=2.0)
            if r.status_code < 500:
                return
        except Exception:
            pass
        time.sleep(0.5)
    raise RuntimeError(f"Timed out waiting for {url}")


def main() -> None:
    RAW_VIDEO_DIR.mkdir(parents=True, exist_ok=True)
    for f in RAW_VIDEO_DIR.glob("*"):
        f.unlink(missing_ok=True)

    backend_proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"],
        cwd=str(BACKEND_DIR),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    frontend_proc = subprocess.Popen(
        ["npm.cmd", "run", "preview", "--", "--host", "127.0.0.1", "--port", "5173"],
        cwd=str(FRONTEND_DIR),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    try:
        wait_for_http("http://127.0.0.1:8000/api/health", timeout=30)
        wait_for_http("http://127.0.0.1:5173", timeout=30)

        with sync_playwright() as p:
            browser = p.chromium.launch(channel="msedge", headless=True)
            context = browser.new_context(
                viewport={"width": 1440, "height": 900},
                record_video_dir=str(RAW_VIDEO_DIR),
                record_video_size={"width": 1440, "height": 900},
            )
            page = context.new_page()

            # 1. Dashboard
            page.goto("http://127.0.0.1:5173", wait_until="networkidle")
            page.wait_for_timeout(2200)

            # 2. AI Voice Agent — Successful Conversation (Requirement Change + Language Switch + Qualification)
            page.get_by_role("button", name="AI Voice Agent").click()
            page.wait_for_timeout(1000)
            page.get_by_placeholder("e.g. Aarav Mehta").fill("Anjali Rao")
            page.get_by_placeholder("+91 98...").fill("+91 98765 11223")
            page.get_by_role("button", name="Start Voice Call").click()
            page.wait_for_timeout(1400)

            input_box = page.get_by_placeholder("Speak via microphone or type customer utterance here...")
            for utterance in [
                "Hi, I am Anjali Rao. We need WhatsApp CRM automation for our dental clinic.",
                "Actually forget the dental clinic, we need ecommerce order alerts instead.",
                "Kya aap Hindi mein baat kar sakte hain? Budget 75000 rupaye hai aur kal subah 11 baje call karein.",
            ]:
                input_box.fill(utterance)
                page.get_by_role("button", name="Send", exact=True).click()
                page.wait_for_timeout(1600)

            page.locator("button:has-text('End Call')").click()
            page.wait_for_timeout(1500)

            # 3. AI Voice Agent — Failed Conversation Handling (Speech Recognition Failure)
            page.get_by_placeholder("e.g. Aarav Mehta").fill("Suresh Kumar")
            page.get_by_placeholder("+91 98...").fill("+91 98111 99887")
            page.get_by_role("button", name="Start Voice Call").click()
            page.wait_for_timeout(1200)
            page.get_by_role("button", name="Trigger Speech Recognition Failure").click()
            page.wait_for_timeout(1200)
            page.get_by_role("button", name="Trigger Speech Recognition Failure").click()
            page.wait_for_timeout(1800)

            # 4. WhatsApp Automation Workflow
            page.get_by_role("button", name="WhatsApp Automation").click()
            page.wait_for_timeout(1800)

            # 5. Call History (shows both successful and failed calls)
            page.get_by_role("button", name="Call History").click()
            page.wait_for_timeout(2000)

            # 6. Test Scenarios (execute all 16 live)
            page.get_by_role("button", name="Test Scenarios").click()
            page.wait_for_timeout(1000)
            page.get_by_role("button", name="Run All Scenarios Live").click()
            page.wait_for_timeout(3500)

            # 7. Analytics Dashboard
            page.get_by_role("button", name="Analytics").click()
            page.wait_for_timeout(2200)

            video_obj = page.video
            context.close()
            browser.close()

            if video_obj:
                recorded_path = Path(video_obj.path())
                if recorded_path.exists():
                    shutil.copy2(recorded_path, FINAL_VIDEO_PATH)
                    print(f"Saved demo video to: {FINAL_VIDEO_PATH} ({FINAL_VIDEO_PATH.stat().st_size} bytes)")
    finally:
        backend_proc.terminate()
        frontend_proc.terminate()
        backend_proc.wait(timeout=5)
        frontend_proc.wait(timeout=5)
        shutil.rmtree(RAW_VIDEO_DIR, ignore_errors=True)


if __name__ == "__main__":
    main()
