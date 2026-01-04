import pytest
import json
import os
import time
from app import app, controller, DATA_FILE

@pytest.fixture
def client():
    app.config['TESTING'] = True
    with app.test_client() as client:
        yield client

@pytest.fixture(autouse=True)
def clean_data():
    # Setup
    if os.path.exists(DATA_FILE):
        os.remove(DATA_FILE)
    controller.load_state() # Reset controller state
    yield
    # Teardown
    if os.path.exists(DATA_FILE):
        os.remove(DATA_FILE)

def test_initial_state(client):
    rv = client.get('/api/state')
    data = rv.get_json()
    assert data['last_click'] == 0
    assert data['inventory'] == []

def test_manual_click(client):
    # First click
    rv = client.post('/api/click')
    data = rv.get_json()
    assert data['status'] in ['success', 'error']
    if data['status'] == 'success':
        # Check cooldown started
        state = client.get('/api/state').get_json()
        assert state['last_click'] > 0

        # Second click should fail due to cooldown
        rv2 = client.post('/api/click')
        data2 = rv2.get_json()
        assert data2['status'] == 'error'
        assert "Cooldown" in data2['message']

def test_anti_farm_logic(client):
    # Set a fake session max level and ACTIVE COOLDOWN
    controller.state['last_click'] = time.time() # Just clicked
    controller.state['session_max_level'] = 1
    controller.save_state()

    # Try to claim reward for level 1 (should fail)
    rv = client.post('/api/game/complete', json={'level': 1})
    data = rv.get_json()
    assert data['reward_minutes'] == 0

    # Try to claim reward for level 2 (should succeed)
    rv = client.post('/api/game/complete', json={'level': 2})
    data = rv.get_json()
    assert data['reward_minutes'] == 1 # 2 - 1 = 1 minute

    # Verify state updated
    state = client.get('/api/state').get_json()
    assert state['session_max_level'] == 2

def test_ai_reward(client):
    # Set cooldown active
    controller.state['last_click'] = time.time()
    controller.save_state()
    initial_click = controller.state['last_click']

    # Send winning message
    rv = client.post('/api/ai/chat', json={'message': 'That is correct. [WIN]'})
    data = rv.get_json()
    assert data['reward'] == True

    # Check time reduction
    # We need to reload state from controller or file
    controller.load_state()
    new_click = controller.state['last_click']
    # Should be reduced by 300 seconds (last_click moved back in time)
    # So new_click < initial_click
    assert new_click < initial_click
    assert abs((initial_click - new_click) - 300) < 5 # Allow small variance
