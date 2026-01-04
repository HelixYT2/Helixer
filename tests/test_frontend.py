import time
from playwright.sync_api import sync_playwright
import threading
import os
import signal
import sys

# We need to run the Flask app in a separate thread/process for the test
# But inside the sandbox, we can just assume it's running if we start it,
# or we can mock it.
# However, usually we can run the app in background.
# Since I can't easily manage background processes across tool calls in a guaranteed way
# without `run_in_bash_session`, I will assume I need to start it here or use `run_in_bash_session` to start it.
# Actually, I will write this test to be run manually after I start the server.

def run_tests():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page()

        # 1. Load Page
        print("Loading page...")
        page.goto("http://localhost:5000")
        page.wait_for_selector("#timer-display")
        print("Page loaded.")

        # 2. Check initial state
        timer_text = page.inner_text("#timer-display")
        print(f"Timer: {timer_text}")

        # 3. Click Manual Button
        print("Clicking Manual Button...")
        page.click("#btn-manual-click")
        # Wait for notification
        page.wait_for_selector(".notification")
        print("Notification appeared.")

        # 4. Check Cooldown
        time.sleep(1)
        timer_text = page.inner_text("#timer-display")
        status_text = page.inner_text("#status-value")
        print(f"Timer: {timer_text}, Status: {status_text}")
        if "READY" in status_text:
             print("FAILURE: Status should be COOLDOWN")
        else:
             print("SUCCESS: Status is COOLDOWN")

        # 5. Open Game Overlay
        print("Opening Game...")
        page.click("#btn-open-game")
        if "hidden" not in page.eval_on_selector("#overlay-game", "el => el.className"):
            print("SUCCESS: Game Overlay Opened")
        else:
            print("FAILURE: Game Overlay did not open")

        # Close Game
        page.click("#overlay-game .close-btn")
        time.sleep(0.5)

        # 6. Open AI Overlay
        print("Opening AI...")
        page.click("#btn-open-ai")
        if "hidden" not in page.eval_on_selector("#overlay-ai", "el => el.className"):
            print("SUCCESS: AI Overlay Opened")
        else:
            print("FAILURE: AI Overlay did not open")

        # 7. Test Chat
        page.fill("#chat-input", "Hello Cortex")
        page.click("#btn-send-chat")
        page.wait_for_selector(".msg.ai")
        ai_text = page.inner_text(".msg.ai:last-child")
        print(f"AI Responded: {ai_text}")

        browser.close()

if __name__ == "__main__":
    run_tests()
