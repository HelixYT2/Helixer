const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

// Game Constants (Physics)
const GRAVITY = 0.08;
const JUMP_STRENGTH = -2.5;
const BASE_SPEED = 1.3;
const SPEED_INC = 0.3;

// Assets (Base64 SVGs)
// Simple geometric bird (yellow circle with eye and wing)
const birdSvg = `data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMCAzMCI+CiAgPGNpcmNsZSBjeD0iMTUiIGN5PSIxNSIgcj0iMTQiIGZpbGw9IiNGREQ3MDAiIHN0cm9rZT0iIzAwMCIgc3Ryb2tlLXdpZHRoPSIyIi8+CiAgPGNpcmNsZSBjeD0iMjIiIGN5PSIxMCIgcj0iMyIgZmlsbD0iI2ZmZiIvPgogIDxjaXJjbGUgY3g9IjIyIiBjeT0iMTAiIHI9IjEiIGZpbGw9IiMwMDAiLz4KICA8cGF0aCBkPSJNIDUgMTUgQSAxMCAxMCAwIDAgMCAxNSAyNSIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMDAwIiBzdHJva2Utd2lkdGg9IjIiLz4KPC9zdmc+`;

// Pipe Gradient Pattern (Created procedurally in code)

// Game State
let gameRunning = false;
let frames = 0;
let score = 0; // Pipes cleared in current level
let level = 1;
let currentSpeed = BASE_SPEED;
let pipes = [];

// Bird Object
const bird = {
    x: 50,
    y: 150,
    w: 30,
    h: 30,
    velocity: 0,
    rotation: 0,
    img: new Image()
};
bird.img.src = birdSvg;

// Levels Config
const levels = {
    1: { target: 10 },
    2: { target: 15 },
    3: { target: 25 }
};

// Controls
document.addEventListener('keydown', (e) => {
    if ((e.code === 'Space' || e.code === 'ArrowUp') && !document.getElementById('overlay-game').classList.contains('hidden')) {
        if (!gameRunning) {
            resetGame();
            gameRunning = true;
            loop();
            document.getElementById('game-start-msg').style.display = 'none';
        }
        bird.velocity = JUMP_STRENGTH;
    }
});

function resetGame() {
    bird.y = 150;
    bird.velocity = 0;
    bird.rotation = 0;
    pipes = [];
    score = 0;
    frames = 0;
    // Keep level if we are progressing, but if we died, do we reset level?
    // "Users only earn rewards if they clear a level higher than the maximum level reached..."
    // Usually implies a roguelike run. Let's reset to Level 1 on death for "Neural Bypass" typically.
    // Requirement doesn't specify check-pointing. Standard Flappy Bird is 1 life.
    // We will reset level to 1 on death.
    level = 1;
    currentSpeed = BASE_SPEED;
    updateUI();
}

function updateUI() {
    document.getElementById('game-level').innerText = level;
    const target = levels[level] ? levels[level].target : 'MAX';
    document.getElementById('game-pipes').innerText = `${score}/${target}`;
}

function loop() {
    if (!gameRunning) return;

    update();
    draw();
    frames++;
    requestAnimationFrame(loop);
}

function update() {
    // Bird Physics
    bird.velocity += GRAVITY;
    bird.y += bird.velocity;

    // Rotation
    if (bird.velocity < 0) {
        bird.rotation = -25 * (Math.PI / 180);
    } else {
        bird.rotation += 2 * (Math.PI / 180);
        if (bird.rotation > 90 * (Math.PI / 180)) bird.rotation = 90 * (Math.PI / 180);
    }

    // Floor/Ceiling Collision
    if (bird.y + bird.h >= canvas.height || bird.y < 0) {
        gameOver();
    }

    // Pipes Generation
    // Spawn rate depends on speed somewhat, but usually fixed distance.
    // Distance = Speed * Frames. We want pipes every ~200px.
    // 200 / 1.3 = ~150 frames.
    const spawnRate = Math.floor(200 / currentSpeed);

    if (frames % spawnRate === 0) {
        // Gap position
        const gapHeight = 120; // manageable gap
        const minPipe = 50;
        const maxPos = canvas.height - minPipe - gapHeight;
        const gapY = Math.floor(Math.random() * (maxPos - minPipe + 1)) + minPipe;

        pipes.push({
            x: canvas.width,
            y: gapY,
            w: 50,
            h: gapHeight,
            passed: false
        });
    }

    // Pipes Logic
    for (let i = 0; i < pipes.length; i++) {
        let p = pipes[i];
        p.x -= currentSpeed;

        // Collision
        // Top pipe
        if (
            bird.x < p.x + p.w &&
            bird.x + bird.w > p.x &&
            bird.y < p.y
        ) {
            gameOver();
        }
        // Bottom pipe
        if (
            bird.x < p.x + p.w &&
            bird.x + bird.w > p.x &&
            bird.y + bird.h > p.y + p.h
        ) {
            gameOver();
        }

        // Score & Leveling
        if (p.x + p.w < bird.x && !p.passed) {
            score++;
            p.passed = true;
            updateUI();
            checkLevelProgress();
        }

        // Remove off-screen
        if (p.x + p.w < 0) {
            pipes.shift();
            i--;
        }
    }
}

async function checkLevelProgress() {
    if (!levels[level]) return; // Max level

    if (score >= levels[level].target) {
        // Level Cleared!
        gameRunning = false; // Pause momentarily? Or seamless?
        // Requirement: "Speed increases by +0.3 per level cleared."
        // And "Game Reward: -1 minute per level cleared"

        // Notify backend
        await submitLevelCompletion(level);

        // Level Up
        level++;
        currentSpeed += SPEED_INC;
        score = 0;
        pipes = []; // Clear pipes for a breather? Or keep them?
        // Standard flappy bird just keeps going. But we need to distinguish levels.
        // Let's clear pipes to give a visual "Level Up" break.

        // Visual flair
        showNotification(`LEVEL ${level-1} CLEARED! SPEED UP!`);

        // Brief pause then resume
        setTimeout(() => {
            gameRunning = true;
            loop();
        }, 1000);

        updateUI();
    }
}

async function submitLevelCompletion(lvl) {
    try {
        const response = await fetch('/api/game/complete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ level: lvl })
        });
        const result = await response.json();
        if (result.reward_minutes > 0) {
            showNotification(`REWARD: -${result.reward_minutes} MIN COOLDOWN`);
        } else {
             // Anti-farm message or just silent
             console.log(result.message);
        }
    } catch (e) {
        console.error(e);
    }
}

function gameOver() {
    gameRunning = false;
    document.getElementById('game-start-msg').innerText = "GAME OVER - PRESS SPACE";
    document.getElementById('game-start-msg').style.display = 'block';
    // Maybe show a red flash
}

function draw() {
    // Clear
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Background (Starfield - simulated)
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw Stars
    ctx.fillStyle = '#FFF';
    for(let i=0; i<50; i++) {
        // Simple random stars that move slower than foreground
        const x = (Math.random() * canvas.width + frames * 0.5) % canvas.width;
        const y = (Math.random() * canvas.height);
        ctx.fillRect(canvas.width - x, y, 1, 1);
    }

    // Draw Pipes
    // 3D-gradient green pipes with distinct "caps"
    // We can use createLinearGradient
    const grad = ctx.createLinearGradient(0, 0, 50, 0); // vertical gradient relative to pipe width? No, horizontal across the pipe
    // But pipes move. So we create gradient based on pipe x? No, standard 3D look is distinct bands.
    // Let's make a generic gradient we can fill rects with.

    pipes.forEach(p => {
        // Top Pipe (0 to p.y)
        drawPipe(p.x, 0, p.w, p.y, true);

        // Bottom Pipe (p.y + p.h to canvas.height)
        drawPipe(p.x, p.y + p.h, p.w, canvas.height - (p.y + p.h), false);
    });

    // Draw Bird
    ctx.save();
    ctx.translate(bird.x + bird.w/2, bird.y + bird.h/2);
    ctx.rotate(bird.rotation);
    ctx.drawImage(bird.img, -bird.w/2, -bird.h/2, bird.w, bird.h);
    ctx.restore();
}

function drawPipe(x, y, w, h, isTop) {
    // Gradient
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#004d00');
    grad.addColorStop(0.2, '#00cc00');
    grad.addColorStop(0.5, '#00ff00');
    grad.addColorStop(0.8, '#00cc00');
    grad.addColorStop(1, '#004d00');

    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    // Cap
    const capH = 20;
    ctx.fillStyle = grad; // Same gradient
    if (isTop) {
        ctx.fillRect(x - 2, y + h - capH, w + 4, capH);
        ctx.strokeStyle = '#003300';
        ctx.strokeRect(x - 2, y + h - capH, w + 4, capH);
    } else {
        ctx.fillRect(x - 2, y, w + 4, capH);
        ctx.strokeStyle = '#003300';
        ctx.strokeRect(x - 2, y, w + 4, capH);
    }

    // Border
    ctx.strokeStyle = '#003300';
    ctx.strokeRect(x, y, w, h);
}

// Init Canvas Size
function resizeCanvas() {
    const container = document.querySelector('.game-container');
    if (container) {
        canvas.width = container.clientWidth;
        canvas.height = container.clientHeight;
    }
}

// Initial Resize
resizeCanvas();
window.addEventListener('resize', resizeCanvas);
// Also resize when overlay opens as it might be 0x0 initially
const obs = new MutationObserver((mutations) => {
   mutations.forEach((m) => {
       if (m.target.id === 'overlay-game' && !m.target.classList.contains('hidden')) {
           resizeCanvas();
           // Reset game state UI
           document.getElementById('game-start-msg').style.display = 'block';
           document.getElementById('game-start-msg').innerText = "PRESS SPACE TO JUMP";
           gameRunning = false;
           updateUI();
       }
   });
});
obs.observe(document.getElementById('overlay-game'), { attributes: true, attributeFilter: ['class'] });
