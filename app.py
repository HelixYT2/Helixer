import json
import time
import random
import os
import requests
from flask import Flask, jsonify, request, send_from_directory

app = Flask(__name__, static_folder='static')
DATA_FILE = 'dopamine_data.json'

class StateController:
    def __init__(self):
        self.load_state()

    def load_state(self):
        if os.path.exists(DATA_FILE):
            with open(DATA_FILE, 'r') as f:
                self.state = json.load(f)
        else:
            self.state = {
                "last_click": 0,
                "inventory": [],
                "high_score": 0,
                "chat_history": [],
                "session_max_level": 0 # Resets when cooldown finishes
            }
            self.save_state()

    def save_state(self):
        with open(DATA_FILE, 'w') as f:
            json.dump(self.state, f, indent=4)

    def get_state(self):
        # Check if cooldown has finished, if so, reset session_max_level
        time_diff = time.time() - self.state['last_click']
        cooldown_duration = 30 * 60

        # We don't automatically reset session_max_level here on GET,
        # but we should logic-check it when actions happen.
        # Actually, the requirement says "resets only when the 30-minute timer completely finishes".
        # So if we are currently NOT in cooldown (time_diff > cooldown), we can ensure it is 0.
        if time_diff >= cooldown_duration and self.state['session_max_level'] > 0:
            self.state['session_max_level'] = 0
            self.save_state()

        return self.state

    def manual_click(self):
        current_time = time.time()
        cooldown_duration = 30 * 60

        # Verify cooldown
        if current_time - self.state['last_click'] < cooldown_duration:
             return {"status": "error", "message": "Cooldown active"}

        # Reset session max level for the new session
        self.state['session_max_level'] = 0

        # Roll RNG
        roll = random.random()
        success = roll > 0.60 # 60% fail rate -> 40% success

        loot = None
        message = "Click Failed. Cooldown Initiated."

        if success:
            loot_roll = random.random()
            if loot_roll < 0.70:
                loot = {"name": "Milk Chocolate", "rarity": "common", "cals": 50}
            elif loot_roll < 0.95:
                loot = {"name": "Dark 85%", "rarity": "rare", "cals": 45}
            else:
                loot = {"name": "Golden Ticket", "rarity": "legendary", "cals": 1000}

            self.state['inventory'].append(loot)
            self.state['high_score'] += loot['cals']
            message = f"Success! Obtained {loot['name']}"

        # Start Cooldown
        self.state['last_click'] = current_time
        self.save_state()

        return {
            "status": "success",
            "message": message,
            "loot": loot,
            "state": self.state
        }

    def game_complete(self, level_cleared):
        # Anti-farm check
        # "Users only earn rewards if they clear a level higher than the maximum level reached during the current cooldown session."

        # Validate input
        level_cleared = int(level_cleared)

        if level_cleared > self.state['session_max_level']:
            # Reward: -1 minute per level cleared
            # Is it per NEW level cleared? Or total levels cleared this run?
            # "Game Reward: -1 minute per level cleared (subject to anti-farm rules)"
            # Usually means if I clear Level 1, I get 1 min.
            # If I play again and clear Level 1, I get nothing.
            # If I play again and clear Level 2, I get reward for Level 2? Or Levels 1+2?
            # Implication "higher than max level reached".
            # If max was 1. Now I clear 2.
            # I should probably reward the difference? Or just the new levels?
            # Let's assume standard incremental reward.
            # Reward = (New Max Level - Old Max Level) * 1 minute.

            reward_levels = level_cleared - self.state['session_max_level']
            time_reduction = reward_levels * 60 # seconds

            # Apply reduction (by moving last_click back in time)
            self.state['last_click'] -= time_reduction
            self.state['session_max_level'] = level_cleared
            self.save_state()

            return {
                "status": "success",
                "message": f"Cooldown reduced by {reward_levels} minutes.",
                "reward_minutes": reward_levels
            }

        return {"status": "success", "message": "No new reward. Anti-farm active.", "reward_minutes": 0}

    def ai_chat(self, user_message, is_exam=False):
        # Mock AI or LM Studio
        # For this environment, we will implement a robust Mock,
        # but keep the structure to call LM Studio if available.

        ai_response = ""

        # Attempt to connect to LM Studio
        lm_studio_url = "http://localhost:1234/v1/chat/completions"
        try:
            # Short timeout to detect if server is up
            payload = {
                "messages": [
                    {"role": "system", "content": "You are a strict tutor. If the user answers correctly in exam mode, output [WIN]."},
                    {"role": "user", "content": user_message}
                ],
                "temperature": 0.7,
                "max_tokens": 150
            }
            resp = requests.post(lm_studio_url, json=payload, timeout=0.5) # Very short timeout for checking
            if resp.status_code == 200:
                ai_response = resp.json()['choices'][0]['message']['content']
        except:
            # Fallback to Mock
            if is_exam:
                # Simple mock exam logic
                if "answer" in user_message.lower() or "correct" in user_message.lower() or "42" in user_message:
                    ai_response = "That is correct. [WIN] Well done."
                else:
                    ai_response = "Here is your exam question: What is the speed of gravity in our simulation? (Hint: 0.08)"
                    # Check for previous context if needed, but for mock, simple is better.
                    if "0.08" in user_message:
                         ai_response = "Correct. [WIN]"
            else:
                ai_response = f"I am Cortex. You said: {user_message}. I am ready to tutor you."

        # Check for [WIN]
        reward = False
        if "[WIN]" in ai_response:
            self.state['last_click'] -= 5 * 60 # 5 minutes
            self.save_state()
            reward = True

        # Update History
        chat_entry = {"user": user_message, "ai": ai_response, "timestamp": time.time()}
        self.state['chat_history'].append(chat_entry)
        self.save_state()

        return {
            "response": ai_response,
            "reward": reward
        }

controller = StateController()

@app.route('/')
def index():
    return send_from_directory('static', 'index.html')

@app.route('/<path:path>')
def serve_static(path):
    return send_from_directory('static', path)

@app.route('/api/state', methods=['GET'])
def get_state():
    return jsonify(controller.get_state())

@app.route('/api/click', methods=['POST'])
def click():
    return jsonify(controller.manual_click())

@app.route('/api/game/complete', methods=['POST'])
def game_complete():
    data = request.json
    return jsonify(controller.game_complete(data.get('level', 0)))

@app.route('/api/ai/chat', methods=['POST'])
def ai_chat():
    data = request.json
    return jsonify(controller.ai_chat(data.get('message'), data.get('is_exam', False)))

if __name__ == '__main__':
    app.run(port=5000, debug=True)
