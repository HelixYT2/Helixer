// State
let currentState = {
    last_click: 0,
    inventory: [],
    high_score: 0,
    chat_history: [],
    session_max_level: 0
};

// DOM Elements
const timerDisplay = document.getElementById('timer-display');
const scoreValue = document.getElementById('score-value');
const statusValue = document.getElementById('status-value');
const btnManualClick = document.getElementById('btn-manual-click');
const inventoryList = document.getElementById('inventory-list');
const notificationContainer = document.getElementById('notification-container');
const btnOpenGame = document.getElementById('btn-open-game');
const btnOpenAi = document.getElementById('btn-open-ai');

// Initialization
function init() {
    updateState();
    setInterval(updateState, 1000); // Sync with backend every second
    setInterval(updateTimer, 100);  // Smooth timer UI

    btnManualClick.addEventListener('click', handleManualClick);
    btnOpenGame.addEventListener('click', () => { document.getElementById('overlay-game').classList.remove('hidden'); });
    btnOpenAi.addEventListener('click', () => { document.getElementById('overlay-ai').classList.remove('hidden'); renderChatHistory(); });

    document.querySelectorAll('.close-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.target.closest('.overlay').classList.add('hidden');
        });
    });

    // Chat Listeners
    document.getElementById('btn-send-chat').addEventListener('click', sendChat);
    document.getElementById('chat-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });
    document.getElementById('btn-init-exam').addEventListener('click', initiateExam);
}

async function updateState() {
    try {
        const response = await fetch('/api/state');
        const state = await response.json();

        // Check if inventory changed to render (simple length check or deep compare)
        if (state.inventory.length !== currentState.inventory.length) {
            renderInventory(state.inventory);
        }

        // Check if high score changed
        if (state.high_score !== currentState.high_score) {
            scoreValue.innerText = state.high_score;
        }

        // Update Chat History if opened (simple check)
        if (state.chat_history.length !== currentState.chat_history.length) {
            currentState.chat_history = state.chat_history;
            if (!document.getElementById('overlay-ai').classList.contains('hidden')) {
                renderChatHistory();
            }
        }

        currentState = state;
        updateTimer(); // Also update timer immediately on state fetch

    } catch (error) {
        console.error("Failed to fetch state", error);
    }
}

function updateTimer() {
    const now = Date.now() / 1000;
    const cooldownEnd = currentState.last_click + (30 * 60);
    const diff = cooldownEnd - now;

    if (diff <= 0) {
        timerDisplay.innerText = "30:00";
        timerDisplay.classList.remove('timer-active');
        timerDisplay.classList.add('timer-ready');
        statusValue.innerText = "READY";
        statusValue.style.color = "var(--neon-tech)";
        btnManualClick.disabled = false;
        btnManualClick.innerText = "MANUAL CLICK";
    } else {
        const m = Math.floor(diff / 60);
        const s = Math.floor(diff % 60);
        timerDisplay.innerText = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        timerDisplay.classList.add('timer-active');
        timerDisplay.classList.remove('timer-ready');
        statusValue.innerText = "COOLDOWN";
        statusValue.style.color = "#ff3333";
        btnManualClick.disabled = true;
        btnManualClick.innerText = "LOCKED";
    }
}

async function handleManualClick() {
    try {
        const response = await fetch('/api/click', { method: 'POST' });
        const result = await response.json();

        if (result.status === 'success') {
            showNotification(result.message);
            updateState();
        } else {
            showNotification(result.message); // Should not happen if UI is locked correctly
        }
    } catch (error) {
        console.error("Click failed", error);
    }
}

function renderInventory(inventory) {
    inventoryList.innerHTML = '';
    // Reverse to show newest first
    [...inventory].reverse().forEach(item => {
        const div = document.createElement('div');
        div.className = `item-card rarity-${item.rarity}`;
        div.innerHTML = `
            <div>
                <div style="font-weight:bold; font-size:1.1rem">${item.name}</div>
                <div style="font-size:0.8rem; color:#888">${item.rarity.toUpperCase()}</div>
            </div>
            <div style="font-size:1.5rem; color:var(--text-main)">+${item.cals}</div>
        `;
        inventoryList.appendChild(div);
    });
}

function showNotification(text) {
    const notif = document.createElement('div');
    notif.className = 'notification';
    notif.innerText = text;
    notificationContainer.appendChild(notif);

    // Remove after animation (1.5s)
    setTimeout(() => {
        notif.remove();
    }, 1500);
}

// Chat Functions
async function sendChat() {
    const input = document.getElementById('chat-input');
    const message = input.value.trim();
    if (!message) return;

    appendChatMessage('user', message);
    input.value = '';

    try {
        const response = await fetch('/api/ai/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: message })
        });
        const result = await response.json();
        appendChatMessage('ai', result.response);
        if (result.reward) {
            showNotification("CORRECT! -5 MIN COOLDOWN");
            updateState();
        }
    } catch (error) {
        appendChatMessage('ai', "Connection Error.");
    }
}

async function initiateExam() {
    appendChatMessage('ai', "Initiating Examination Protocol...");
    try {
        // Trigger a specific exam prompt logic on backend if needed,
        // or just use a generic trigger message.
        // The requirements say "forces the AI to generate one difficult question".
        // We'll reuse the chat endpoint but with a flag.

        const response = await fetch('/api/ai/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: "Generate an exam question.", is_exam: true })
        });
        const result = await response.json();
        appendChatMessage('ai', result.response);
    } catch (error) {
         appendChatMessage('ai', "Exam Protocol Failed.");
    }
}

function appendChatMessage(role, text) {
    const output = document.getElementById('chat-output');
    const div = document.createElement('div');
    div.className = `msg ${role}`;
    div.innerText = text;
    output.appendChild(div);
    output.scrollTop = output.scrollHeight;
}

function renderChatHistory() {
    const container = document.getElementById('chat-history-list');
    container.innerHTML = '';
    // Show last 10 interactions summary
    currentState.chat_history.slice(-10).reverse().forEach(entry => {
        const div = document.createElement('div');
        div.style.padding = "0.5rem";
        div.style.borderBottom = "1px solid #333";
        div.style.fontSize = "0.8rem";
        div.style.color = "#888";
        div.innerText = entry.user.substring(0, 30) + "...";
        container.appendChild(div);
    });
}

init();
