
// ==========================================
// ПРОДУКТОВЫЙ БЕСПРЕДЕЛ
// ==========================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// ==========================================
// DOM
// ==========================================

const $ = id => document.getElementById(id);

const ui = {
    score: $('score'),
    level: $('level'),
    lives: $('lives'),
    startBest: $('startBestScore'),
    finalScore: $('finalScore'),
    recordMessage: $('recordMessage'),
    rewardName: $('rewardName'),
    rewardDescription: $('rewardDescription'),
    promoCode: $('promoCode'),
    promoContainer: $('promoContainer'),
    activeBonuses: $('activeBonuses'),
    gameHint: $('gameHint'),

    startScreen: $('startScreen'),
    pauseScreen: $('pauseScreen'),
    gameOverScreen: $('gameOverScreen'),

    startButton: $('startButton'),
    pauseButton: $('pauseButton'),
    resumeButton: $('resumeButton'),
    restartButton: $('restartButton'),
    restartPauseButton: $('restartPauseButton'),
    menuButton: $('menuButton'),
    soundButton: $('soundButton'),
    copyButton: $('copyButton')
};

// ==========================================
// CANVAS
// ==========================================

let W = 390;
let H = 700;
let dpr = 1;

function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();

    W = rect.width;
    H = rect.height;

    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// ==========================================
// SETTINGS
// ==========================================

const SETTINGS = {
    maxLives: 5,
    initialLives: 3,

    playerSpeed: 480,
    bulletSpeed: 680,

    initialSpawnInterval: 1050,
    minSpawnInterval: 270,

    maxObjects: 35,

    initialFallSpeed: 105,
    speedIncrease: 0.055,

    shootInterval: 230,

    playerY: 0.88
};

// ==========================================
// GAME STATE
// ==========================================

let gameState = 'menu';

let score = 0;
let lives = SETTINGS.initialLives;
let level = 1;

let bestScore = Number(
    localStorage.getItem('productBestScore') || 0
);

let lastScore = 0;
let isNewRecord = false;

let elapsed = 0;
let lastTime = 0;
let spawnTimer = 0;
let shootTimer = 0;

let player = {
    x: W / 2,
    targetX: W / 2,
    y: H * SETTINGS.playerY,
    radius: 25,
    invincible: 0,
    hitFlash: 0
};

let bullets = [];
let products = [];
let bonuses = [];
let particles = [];
let floatingTexts = [];
let backgroundClouds = [];

let isShooting = false;
let activePointer = null;

let shake = 0;
let soundEnabled = true;

// ==========================================
// PRODUCT TYPES
// ==========================================

const PRODUCT_TYPES = [
    {
        name: 'Помидор',
        emoji: '🍅',
        hp: 1,
        points: 10,
        radius: 21,
        weight: 35,
        color: '#ff6262',
        speed: 1
    },
    {
        name: 'Морковь',
        emoji: '🥕',
        hp: 1,
        points: 15,
        radius: 20,
        weight: 20,
        color: '#ff9e43',
        speed: 1.15
    },
    {
        name: 'Брокколи',
        emoji: '🥦',
        hp: 2,
        points: 25,
        radius: 25,
        weight: 20,
        color: '#66b96b',
        speed: 0.9
    },
    {
        name: 'Банан',
        emoji: '🍌',
        hp: 2,
        points: 30,
        radius: 22,
        weight: 12,
        color: '#f4cf4d',
        speed: 1.25
    },
    {
        name: 'Арбуз',
        emoji: '🍉',
        hp: 4,
        points: 60,
        radius: 30,
        weight: 8,
        color: '#e95c67',
        speed: 0.7
    },
    {
        name: 'Перец',
        emoji: '🌶️',
        hp: 1,
        points: 20,
        radius: 19,
        weight: 5,
        color: '#ef5454',
        speed: 1.6
    }
];

// ==========================================
// BONUS TYPES
// ==========================================

const BONUS_TYPES = [
    {
        type: 'life',
        emoji: '❤️',
        name: 'Дополнительная жизнь',
        duration: 0,
        weight: 20
    },
    {
        type: 'double',
        emoji: '🔱',
        name: 'Двойной выстрел',
        duration: 12000,
        weight: 35
    },
    {
        type: 'rapid',
        emoji: '⚡',
        name: 'Скорострельность',
        duration: 10000,
        weight: 30
    },
    {
        type: 'shield',
        emoji: '🛡️',
        name: 'Защитный щит',
        duration: 10000,
        weight: 15
    }
];

let activePowerups = {
    double: 0,
    rapid: 0,
    shield: 0
};

// ==========================================
// HELPERS
// ==========================================

function random(min, max) {
    return Math.random() * (max - min) + min;
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

function weightedRandom(items) {
    const total = items.reduce((sum, item) => {
        return sum + item.weight;
    }, 0);

    let value = Math.random() * total;

    for (const item of items) {
        value -= item.weight;

        if (value <= 0) return item;
    }

    return items[items.length - 1];
}

function randomProduct() {
    const available = PRODUCT_TYPES.map(p => ({
        ...p,
        weight: p.weight
    }));

    // Постепенно увеличиваем вероятность крепких продуктов.
    if (level >= 3) {
        available.find(p => p.name === 'Арбуз').weight += 5;
        available.find(p => p.name === 'Брокколи').weight += 5;
    }

    return weightedRandom(available);
}

// ==========================================
// AUDIO
// ==========================================

let audioContext = null;

function playSound(frequency, duration = 0.08, type = 'sine', volume = 0.04) {
    if (!soundEnabled) return;

    try {
        if (!audioContext) {
            audioContext = new (
                window.AudioContext ||
                window.webkitAudioContext
            )();
        }

        if (audioContext.state === 'suspended') {
            audioContext.resume();
        }

        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.type = type;
        oscillator.frequency.setValueAtTime(
            frequency,
            audioContext.currentTime
        );

        gain.gain.setValueAtTime(
            volume,
            audioContext.currentTime
        );

        gain.gain.exponentialRampToValueAtTime(
            0.001,
            audioContext.currentTime + duration
        );

        oscillator.connect(gain);
        gain.connect(audioContext.destination);

        oscillator.start();
        oscillator.stop(audioContext.currentTime + duration);

    } catch (error) {
        console.warn('Audio unavailable:', error);
    }
}

function soundShoot() {
    playSound(650, 0.045, 'square', 0.018);
}

function soundHit() {
    playSound(250, 0.07, 'triangle', 0.045);
}

function soundDestroy() {
    playSound(440, 0.08, 'sine', 0.04);
    setTimeout(() => playSound(660, 0.09, 'sine', 0.035), 40);
}

function soundBonus() {
    playSound(550, 0.1, 'sine', 0.05);
    setTimeout(() => playSound(750, 0.1, 'sine', 0.05), 80);
    setTimeout(() => playSound(950, 0.15, 'sine', 0.05), 160);
}

function soundDamage() {
    playSound(150, 0.25, 'sawtooth', 0.05);
}

// ==========================================
// SCREENS
// ==========================================

function hideAllScreens() {
    ui.startScreen.classList.remove('active');
    ui.pauseScreen.classList.remove('active');
    ui.gameOverScreen.classList.remove('active');
}

function showScreen(screen) {
    hideAllScreens();
    screen.classList.add('active');
}

// ==========================================
// START / RESET
// ==========================================

function resetGame() {
    score = 0;
    lives = SETTINGS.initialLives;
    level = 1;

    elapsed = 0;
    spawnTimer = 0;
    shootTimer = 0;

    bullets = [];
    products = [];
    bonuses = [];
    particles = [];
    floatingTexts = [];

    activePowerups = {
        double: 0,
        rapid: 0,
        shield: 0
    };

    player.x = W / 2;
    player.targetX = W / 2;
    player.y = H * SETTINGS.playerY;
    player.invincible = 0;
    player.hitFlash = 0;

    shake = 0;
    isShooting = false;

    updateHUD();
    updateBonusHUD();
}

function startGame() {
    resetGame();

    gameState = 'playing';
    hideAllScreens();

    ui.gameHint.style.opacity = '1';

    setTimeout(() => {
        if (gameState === 'playing') {
            ui.gameHint.style.opacity = '0';
        }
    }, 3500);

    lastTime = performance.now();

    if (audioContext && audioContext.state === 'suspended') {
        audioContext.resume();
    }
}

function pauseGame() {
    if (gameState !== 'playing') return;

    gameState = 'paused';
    isShooting = false;

    showScreen(ui.pauseScreen);
}

function resumeGame() {
    if (gameState !== 'paused') return;

    gameState = 'playing';
    hideAllScreens();

    lastTime = performance.now();
}

function backToMenu() {
    gameState = 'menu';
    isShooting = false;

    ui.startBest.textContent = bestScore;

    showScreen(ui.startScreen);
}

// ==========================================
// HUD
// ==========================================

function updateHUD() {
    ui.score.textContent = score;
    ui.level.textContent = level;

    ui.lives.textContent =
        '❤️'.repeat(lives) +
        '🖤'.repeat(SETTINGS.maxLives - lives);
}

function updateBonusHUD() {
    ui.activeBonuses.innerHTML = '';

    const names = {
        double: '🔱 Двойной выстрел',
        rapid: '⚡ Скорострельность',
        shield: '🛡️ Щит'
    };

    for (const type in activePowerups) {
        if (activePowerups[type] > 0) {
            const indicator = document.createElement('div');

            indicator.className = 'bonus-indicator';
            indicator.dataset.type = type;
            indicator.textContent = names[type];

            ui.activeBonuses.appendChild(indicator);
        }
    }
}

// ==========================================
// DIFFICULTY
// ==========================================

function getDifficulty() {
    const progress = Math.floor(elapsed / 15);

    level = Math.min(10, 1 + progress);

    const speedMultiplier = 1 + elapsed * SETTINGS.speedIncrease;

    const spawnInterval = Math.max(
        SETTINGS.minSpawnInterval,
        SETTINGS.initialSpawnInterval - elapsed * 8
    );

    return {
        speedMultiplier,
        spawnInterval
    };
}

// ==========================================
// SPAWNING PRODUCTS
// ==========================================

function spawnProduct() {
    if (products.length >= SETTINGS.maxObjects) return;

    const type = randomProduct();

    const radius = type.radius;

    const x = random(radius + 8, W - radius - 8);

    const difficulty = getDifficulty();

    products.push({
        ...type,

        x,
        y: -radius - 10,

        baseY: -radius,

        hp: type.hp,

        speed:
            SETTINGS.initialFallSpeed *
            type.speed *
            difficulty.speedMultiplier *
            random(0.85, 1.15),

        rotation: random(-0.2, 0.2),
        rotationSpeed: random(-1.5, 1.5),

        wobble: random(0, Math.PI * 2),
        wobbleSpeed: random(1, 3),

        hitFlash: 0
    });
}

// ==========================================
// SPAWNING BONUSES
// ==========================================

function spawnBonus(x, y) {
    // Бонусы выпадают не из каждого уничтоженного продукта.
    if (Math.random() > 0.17) return;

    const type = weightedRandom(BONUS_TYPES);

    bonuses.push({
        ...type,
        x,
        y,
        radius: 17,
        speed: 100,
        rotation: 0,
        pulse: random(0, Math.PI * 2)
    });
}

// ==========================================
// SHOOTING
// ==========================================

function shoot() {
    const bulletSpeed = SETTINGS.bulletSpeed;

    if (activePowerups.double > 0) {
        bullets.push({
            x: player.x - 10,
            y: player.y - 20,
            vx: -110,
            vy: -bulletSpeed,
            radius: 5
        });

        bullets.push({
            x: player.x + 10,
            y: player.y - 20,
            vx: 110,
            vy: -bulletSpeed,
            radius: 5
        });

    } else {
        bullets.push({
            x: player.x,
            y: player.y - 22,
            vx: 0,
            vy: -bulletSpeed,
            radius: 5
        });
    }

    soundShoot();
}

// ==========================================
// PARTICLES
// ==========================================

function createParticles(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
        const angle = random(0, Math.PI * 2);
        const speed = random(40, 190);

        particles.push({
            x,
            y,

            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,

            radius: random(2, 6),
            color,

            life: random(0.3, 0.7),
            maxLife: 0.7,

            gravity: 200
        });
    }
}

function createFloatingText(x, y, text, color = '#ffffff') {
    floatingTexts.push({
        x,
        y,
        text,
        color,
        life: 0.9
    });
}

// ==========================================
// SCORE
// ==========================================

function addScore(points, x, y) {
    score += points;

    const newLevel = Math.min(
        10,
        1 + Math.floor(elapsed / 15)
    );

    if (newLevel > level) {
        level = newLevel;

        createFloatingText(
            W / 2,
            H * 0.25,
            'УРОВЕНЬ ' + level + '!',
            '#ffbd45'
        );

        playSound(800, 0.2, 'sine', 0.06);
    }

    createFloatingText(x, y, '+' + points, '#ffffff');

    updateHUD();
}

// ==========================================
// DESTROY PRODUCT
// ==========================================

function destroyProduct(index) {
    const product = products[index];

    if (!product) return;

    addScore(product.points, product.x, product.y);

    createParticles(
        product.x,
        product.y,
        product.color,
        15
    );

    spawnBonus(product.x, product.y);

    soundDestroy();

    products.splice(index, 1);
}

// ==========================================
// BONUS COLLECTION
// ==========================================

function collectBonus(index) {
    const bonus = bonuses[index];

    if (!bonus) return;

    if (bonus.type === 'life') {
        if (lives < SETTINGS.maxLives) {
            lives++;
            createFloatingText(
                bonus.x,
                bonus.y,
                '+1 ЖИЗНЬ',
                '#ff6868'
            );
        } else {
            addScore(50, bonus.x, bonus.y);
            createFloatingText(
                bonus.x,
                bonus.y - 20,
                '+50 БОНУС',
                '#ffbd45'
            );
        }

    } else {
        activePowerups[bonus.type] = Math.max(
            activePowerups[bonus.type],
            bonus.duration
        );

        createFloatingText(
            bonus.x,
            bonus.y,
            bonus.emoji + ' АКТИВИРОВАНО!',
            '#fff1a0'
        );
    }

    createParticles(bonus.x, bonus.y, '#ffe66b', 15);

    bonuses.splice(index, 1);

    soundBonus();
    updateHUD();
    updateBonusHUD();
}

// ==========================================
// PLAYER DAMAGE
// ==========================================

function damagePlayer() {
    if (player.invincible > 0) return;

    if (activePowerups.shield > 0) {
        activePowerups.shield = 0;

        player.invincible = 1.2;

        createParticles(
            player.x,
            player.y,
            '#8eeaff',
            20
        );

        createFloatingText(
            player.x,
            player.y - 40,
            'ЩИТ СПАС!',
            '#ffffff'
        );

        updateBonusHUD();
        playSound(900, 0.2, 'sine');

        return;
    }

    lives--;

    player.invincible = 1.6;
    player.hitFlash = 0.3;

    shake = 12;

    createParticles(
        player.x,
        player.y,
        '#ff6464',
        18
    );

    soundDamage();

    updateHUD();

    if (lives <= 0) {
        endGame();
    }
}

// ==========================================
// END GAME / REWARDS
// ==========================================

function getReward(points) {
    if (points >= 2500) {
        return {
            name: '🏆 СУПЕР-ПОКУПАТЕЛЬ!',
            description: 'Ты настоящий мастер продуктовой битвы!',
            promo: 'SUPER2500',
            discount: 'Специальный промокод'
        };
    }

    if (points >= 1500) {
        return {
            name: '🔥 СКИДКА 15%',
            description: 'Отличный результат! Забирай награду!',
            promo: 'FRUIT15',
            discount: 'Промокод на 15%'
        };
    }

    if (points >= 800) {
        return {
            name: '⭐ СКИДКА 10%',
            description: 'Неплохо! Ты заслужил награду.',
            promo: 'FOOD10',
            discount: 'Промокод на 10%'
        };
    }

    if (points >= 300) {
        return {
            name: '🍊 СКИДКА 5%',
            description: 'Хорошая попытка! Вот небольшой подарок.',
            promo: 'HELLO5',
            discount: 'Промокод на 5%'
        };
    }

    return {
        name: '🥕 БОНУСНЫЙ СТИКЕР',
        description: 'Попробуй еще раз и получи больше!',
        promo: null,
        discount: 'Ты можешь набрать больше очков!'
    };
}

function endGame() {
    gameState = 'gameover';
    isShooting = false;

    lastScore = score;

    isNewRecord = score > bestScore;

    if (isNewRecord) {
        bestScore = score;

        localStorage.setItem(
            'productBestScore',
            bestScore
        );
    }

    const reward = getReward(score);

    ui.finalScore.textContent = score;

    ui.recordMessage.textContent = isNewRecord
        ? '🏆 НОВЫЙ РЕКОРД!'
        : 'ТВОЙ РЕКОРД: ' + bestScore;

    ui.rewardName.textContent = reward.name;
    ui.rewardDescription.textContent = reward.description;

    if (reward.promo) {
        ui.promoContainer.style.display = 'block';
        ui.promoCode.textContent = reward.promo;
    } else {
        ui.promoContainer.style.display = 'none';
    }

    $('gameOverMascot').textContent =
        score >= 1500 ? '🥳' :
            score >= 300 ? '😎' : '🥴';

    ui.startBest.textContent = bestScore;

    showScreen(ui.gameOverScreen);

    playSound(350, 0.35, 'triangle', 0.06);
}

// ==========================================
// PLAYER MOVEMENT
// ==========================================

function updatePlayer(dt) {
    const diff = player.targetX - player.x;

    const maxMove = SETTINGS.playerSpeed * dt;

    player.x += clamp(diff, -maxMove, maxMove);

    player.x = clamp(
        player.x,
        player.radius + 5,
        W - player.radius - 5
    );

    player.y = H * SETTINGS.playerY;

    if (player.invincible > 0) {
        player.invincible -= dt;
    }

    if (player.hitFlash > 0) {
        player.hitFlash -= dt;
    }
}

// ==========================================
// UPDATE BULLETS
// ==========================================

function updateBullets(dt) {
    for (let i = bullets.length - 1; i >= 0; i--) {
        const bullet = bullets[i];

        bullet.x += bullet.vx * dt;
        bullet.y += bullet.vy * dt;

        if (
            bullet.y < -20 ||
            bullet.x < -20 ||
            bullet.x > W + 20
        ) {
            bullets.splice(i, 1);
        }
    }
}

// ==========================================
// UPDATE PRODUCTS
// ==========================================

function updateProducts(dt) {
    for (let i = products.length - 1; i >= 0; i--) {
        const product = products[i];

        product.y += product.speed * dt;

        product.wobble += product.wobbleSpeed * dt;

        product.x += Math.sin(product.wobble) * 18 * dt;

        product.rotation += product.rotationSpeed * dt;

        if (product.hitFlash > 0) {
            product.hitFlash -= dt;
        }

        // Продукт достиг нижней границы.
        if (product.y > H + product.radius) {
            products.splice(i, 1);
            damagePlayer();
            continue;
        }

        // Столкновение с игроком.
        if (
            player.invincible <= 0 &&
            distance(product, player) <
            product.radius + player.radius * 0.75
        ) {
            products.splice(i, 1);
            damagePlayer();
            continue;
        }

        // Столкновение с пулями.
        for (let j = bullets.length - 1; j >= 0; j--) {
            const bullet = bullets[j];

            if (
                distance(product, bullet) <
                product.radius + bullet.radius
            ) {
                bullets.splice(j, 1);

                product.hp--;
                product.hitFlash = 0.12;

                soundHit();

                createParticles(
                    bullet.x,
                    bullet.y,
                    '#fff4a8',
                    5
                );

                if (product.hp <= 0) {
                    destroyProduct(i);
                }

                break;
            }
        }
    }
}

// ==========================================
// UPDATE BONUSES
// ==========================================

function updateBonuses(dt) {
    for (let i = bonuses.length - 1; i >= 0; i--) {
        const bonus = bonuses[i];

        bonus.y += bonus.speed * dt;
        bonus.pulse += dt * 5;
        bonus.rotation += dt;

        if (bonus.y > H + 30) {
            bonuses.splice(i, 1);
            continue;
        }

        if (
            distance(bonus, player) <
            bonus.radius + player.radius
        ) {
            collectBonus(i);
        }
    }
}

// ==========================================
// UPDATE POWERUPS
// ==========================================

function updatePowerups(dt) {
    for (const type in activePowerups) {
        if (activePowerups[type] > 0) {
            activePowerups[type] = Math.max(
                0,
                activePowerups[type] - dt * 1000
            );
        }
    }

    updateBonusHUD();
}

// ==========================================
// UPDATE PARTICLES
// ==========================================

function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];

        p.x += p.vx * dt;
        p.y += p.vy * dt;

        p.vy += p.gravity * dt;

        p.life -= dt;

        if (p.life <= 0) {
            particles.splice(i, 1);
        }
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
        const text = floatingTexts[i];

        text.y -= 35 * dt;
        text.life -= dt;

        if (text.life <= 0) {
            floatingTexts.splice(i, 1);
        }
    }
}

// ==========================================
// BACKGROUND
// ==========================================

function createBackground() {
    backgroundClouds = [];

    for (let i = 0; i < 9; i++) {
        backgroundClouds.push({
            x: random(0, W),
            y: random(50, H * 0.75),
            size: random(15, 32),
            speed: random(5, 15)
        });
    }
}

function updateBackground(dt) {
    for (const cloud of backgroundClouds) {
        cloud.y += cloud.speed * dt;

        if (cloud.y > H + 40) {
            cloud.y = -40;
            cloud.x = random(0, W);
        }
    }
}

function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, 0, H);

    gradient.addColorStop(0, '#9de0ef');
    gradient.addColorStop(0.7, '#d4f1dd');
    gradient.addColorStop(1, '#a8d88c');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    // Облака
    for (const cloud of backgroundClouds) {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';

        ctx.beginPath();

        ctx.arc(
            cloud.x,
            cloud.y,
            cloud.size,
            0,
            Math.PI * 2
        );

        ctx.arc(
            cloud.x + cloud.size,
            cloud.y + 5,
            cloud.size * 0.8,
            0,
            Math.PI * 2
        );

        ctx.arc(
            cloud.x - cloud.size,
            cloud.y + 6,
            cloud.size * 0.7,
            0,
            Math.PI * 2
        );

        ctx.fill();
    }

    // Декоративная трава внизу.
    ctx.fillStyle = '#9bd28b';
    ctx.fillRect(0, H - 12, W, 12);
}

// ==========================================
// DRAW PRODUCT
// ==========================================

function drawProduct(product) {
    ctx.save();

    ctx.translate(product.x, product.y);
    ctx.rotate(product.rotation);

    // Тень
    ctx.fillStyle = 'rgba(60,70,50,0.15)';
    ctx.beginPath();
    ctx.ellipse(
        3,
        product.radius * 0.8,
        product.radius * 0.8,
        5,
        0,
        0,
        Math.PI * 2
    );
    ctx.fill();

    // Основная форма
    ctx.fillStyle = product.color;

    ctx.beginPath();
    ctx.arc(
        0,
        0,
        product.radius,
        0,
        Math.PI * 2
    );
    ctx.fill();

    // Обводка
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.stroke();

    // Блик
    ctx.fillStyle = 'rgba(255,255,255,0.4)';

    ctx.beginPath();
    ctx.ellipse(
        -product.radius * 0.3,
        -product.radius * 0.35,
        product.radius * 0.23,
        product.radius * 0.12,
        -0.5,
        0,
        Math.PI * 2
    );
    ctx.fill();

    // Эмодзи
    ctx.font = `${product.radius * 1.45}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillText('' + product.emoji, 0, 1);

    // Индикатор прочности
    if (product.hp > 1) {
        ctx.font = 'bold 11px Arial';
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#7b5741';
        ctx.lineWidth = 2;

        ctx.strokeText(
            product.hp + ' HP',
            0,
            -product.radius - 9
        );

        ctx.fillText(
            product.hp + ' HP',
            0,
            -product.radius - 9
        );
    }

    // Эффект попадания
    if (product.hitFlash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${product.hitFlash * 6})`;

        ctx.beginPath();
        ctx.arc(0, 0, product.radius, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
}

// ==========================================
// DRAW BONUS
// ==========================================

function drawBonus(bonus) {
    ctx.save();

    ctx.translate(bonus.x, bonus.y);

    const scale = 1 + Math.sin(bonus.pulse) * 0.12;

    ctx.scale(scale, scale);

    // Светящийся круг
    ctx.shadowColor = '#ffe36b';
    ctx.shadowBlur = 15;

    ctx.fillStyle = '#fff5a8';

    ctx.beginPath();
    ctx.arc(0, 0, bonus.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;

    ctx.strokeStyle = '#ffbd48';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.font = '21px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillText(bonus.emoji, 0, 1);

    ctx.restore();
}

// ==========================================
// DRAW BULLETS
// ==========================================

function drawBullets() {
    for (const bullet of bullets) {
        ctx.save();

        ctx.shadowColor = '#ffcf51';
        ctx.shadowBlur = 12;

        ctx.fillStyle = '#fff6a3';

        ctx.beginPath();
        ctx.arc(
            bullet.x,
            bullet.y,
            bullet.radius,
            0,
            Math.PI * 2
        );

        ctx.fill();

        ctx.restore();
    }
}

// ==========================================
// DRAW PLAYER
// ==========================================

function drawPlayer() {
    if (
        player.invincible > 0 &&
        Math.floor(performance.now() / 100) % 2 === 0
    ) {
        return;
    }

    ctx.save();

    ctx.translate(player.x, player.y);

    // Щит
    if (activePowerups.shield > 0) {
        ctx.strokeStyle = 'rgba(77, 208, 255, 0.9)';
        ctx.lineWidth = 4;
        ctx.shadowColor = '#5de2ff';
        ctx.shadowBlur = 15;

        ctx.beginPath();
        ctx.arc(0, 0, 39, 0, Math.PI * 2);
        ctx.stroke();

        ctx.shadowBlur = 0;
    }

    // Тень
    ctx.fillStyle = 'rgba(60,70,50,0.2)';

    ctx.beginPath();
    ctx.ellipse(0, 29, 35, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ручка корзины
    ctx.strokeStyle = '#b36b32';
    ctx.lineWidth = 6;

    ctx.beginPath();
    ctx.arc(0, 2, 21, Math.PI, 0);
    ctx.stroke();

    // Пушка
    ctx.fillStyle = '#777c88';
    ctx.fillRect(-6, -31, 12, 27);

    ctx.fillStyle = '#a9b0ba';
    ctx.beginPath();
    ctx.arc(0, -31, 7, 0, Math.PI * 2);
    ctx.fill();

    // Корзина
    ctx.fillStyle = '#ffad47';

    ctx.beginPath();
    ctx.moveTo(-29, -9);
    ctx.lineTo(29, -9);
    ctx.lineTo(23, 24);
    ctx.quadraticCurveTo(0, 34, -23, 24);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#d77b32';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Полоски корзины
    ctx.strokeStyle = '#d77b32';
    ctx.lineWidth = 2;

    for (let x = -15; x <= 15; x += 10) {
        ctx.beginPath();
        ctx.moveTo(x, -6);
        ctx.lineTo(x * 0.75, 24);
        ctx.stroke();
    }

    // Глазки
    ctx.fillStyle = '#51372b';

    ctx.beginPath();
    ctx.arc(-9, 5, 3, 0, Math.PI * 2);
    ctx.arc(9, 5, 3, 0, Math.PI * 2);
    ctx.fill();

    // Улыбка
    ctx.strokeStyle = '#51372b';
    ctx.lineWidth = 2.5;

    ctx.beginPath();
    ctx.arc(0, 8, 8, 0.15, Math.PI - 0.15);
    ctx.stroke();

    // Щечки
    ctx.fillStyle = '#ff7777';

    ctx.beginPath();
    ctx.arc(-17, 12, 4, 0, Math.PI * 2);
    ctx.arc(17, 12, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

// ==========================================
// DRAW PARTICLES
// ==========================================

function drawParticles() {
    for (const p of particles) {
        ctx.globalAlpha = Math.max(
            0,
            p.life / p.maxLife
        );

        ctx.fillStyle = p.color;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.globalAlpha = 1;

    for (const text of floatingTexts) {
        ctx.globalAlpha = Math.min(1, text.life * 2);

        ctx.font = '900 17px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(80,60,40,0.7)';

        ctx.strokeText(text.text, text.x, text.y);

        ctx.fillStyle = text.color;
        ctx.fillText(text.text, text.x, text.y);
    }

    ctx.globalAlpha = 1;
}

// ==========================================
// DRAW ALL
// ==========================================

function render() {
    ctx.clearRect(0, 0, W, H);

    ctx.save();

    if (shake > 0) {
        ctx.translate(
            random(-shake, shake),
            random(-shake, shake)
        );
    }

    drawBackground();

    for (const product of products) {
        drawProduct(product);
    }

    for (const bonus of bonuses) {
        drawBonus(bonus);
    }

    drawBullets();
    drawPlayer();
    drawParticles();

    ctx.restore();
}

// ==========================================
// GAME LOOP
// ==========================================

function update(dt) {
    if (gameState !== 'playing') return;

    elapsed += dt;

    const difficulty = getDifficulty();

    updatePlayer(dt);
    updateBullets(dt);
    updateProducts(dt);
    updateBonuses(dt);
    updatePowerups(dt);
    updateParticles(dt);
    updateBackground(dt);

    // Стрельба
    if (isShooting) {
        shootTimer -= dt * 1000;

        const interval =
            activePowerups.rapid > 0
                ? SETTINGS.shootInterval * 0.45
                : SETTINGS.shootInterval;

        if (shootTimer <= 0) {
            shoot();

            shootTimer = interval;
        }
    }

    // Появление продуктов
    spawnTimer += dt * 1000;

    if (spawnTimer >= difficulty.spawnInterval) {
        spawnTimer = 0;

        spawnProduct();

        // Иногда появляется дополнительный объект.
        if (level >= 4 && Math.random() < 0.25) {
            spawnProduct();
        }
    }

    // Затухание тряски
    if (shake > 0) {
        shake = Math.max(0, shake - 35 * dt);
    }
}

function gameLoop(timestamp) {
    const dt = Math.min(
        (timestamp - lastTime) / 1000,
        0.04
    );

    lastTime = timestamp;

    if (gameState === 'playing') {
        update(dt);
    }

    render();

    requestAnimationFrame(gameLoop);
}

// ==========================================
// INPUT: POINTER / TOUCH
// ==========================================

function getPointerPosition(event) {
    const rect = canvas.getBoundingClientRect();

    return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top
    };
}

canvas.addEventListener('pointerdown', event => {
    if (gameState !== 'playing') return;

    event.preventDefault();

    try {
        canvas.setPointerCapture(event.pointerId);
    } catch (_) { }

    activePointer = event.pointerId;

    const pos = getPointerPosition(event);

    player.targetX = pos.x;

    isShooting = true;
    shootTimer = 0;
});

canvas.addEventListener('pointermove', event => {
    if (gameState !== 'playing') return;

    if (activePointer !== event.pointerId) return;

    const pos = getPointerPosition(event);

    player.targetX = pos.x;
});

function stopPointer(event) {
    if (
        activePointer !== null &&
        event.pointerId !== activePointer
    ) {
        return;
    }

    activePointer = null;
    isShooting = false;
}

canvas.addEventListener('pointerup', stopPointer);
canvas.addEventListener('pointercancel', stopPointer);
canvas.addEventListener('lostpointercapture', () => {
    activePointer = null;
    isShooting = false;
});

// ==========================================
// KEYBOARD
// ==========================================

const keys = {};

window.addEventListener('keydown', event => {
    keys[event.code] = true;

    if (event.code === 'Space') {
        isShooting = true;
        event.preventDefault();
    }

    if (event.code === 'Escape') {
        if (gameState === 'playing') pauseGame();
        else if (gameState === 'paused') resumeGame();
    }
});

window.addEventListener('keyup', event => {
    keys[event.code] = false;

    if (event.code === 'Space') {
        isShooting = false;
    }
});

function updateKeyboard() {
    if (gameState !== 'playing') return;

    if (keys.ArrowLeft || keys.KeyA) {
        player.targetX -= SETTINGS.playerSpeed / 30;
    }

    if (keys.ArrowRight || keys.KeyD) {
        player.targetX += SETTINGS.playerSpeed / 30;
    }
}

// Поддержка клавиатуры.
const originalUpdate = update;

update = function (dt) {
    if (gameState !== 'playing') return;

    updateKeyboard();
    originalUpdate(dt);
};

// ==========================================
// BUTTON EVENTS
// ==========================================

ui.startButton.addEventListener('click', startGame);
ui.restartButton.addEventListener('click', startGame);
ui.resumeButton.addEventListener('click', resumeGame);
ui.pauseButton.addEventListener('click', pauseGame);

ui.restartPauseButton.addEventListener('click', startGame);
ui.menuButton.addEventListener('click', backToMenu);

// ==========================================
// SOUND BUTTON
// ==========================================

ui.soundButton.addEventListener('click', () => {
    soundEnabled = !soundEnabled;

    ui.soundButton.textContent = soundEnabled
        ? '🔊'
        : '🔇';

    if (soundEnabled) {
        playSound(600, 0.1);
    }
});

// ==========================================
// COPY PROMO
// ==========================================

ui.copyButton.addEventListener('click', async () => {
    const code = ui.promoCode.textContent;

    try {
        await navigator.clipboard.writeText(code);

        ui.copyButton.textContent = '✓ СКОПИРОВАНО!';

    } catch (error) {
        // Резервный способ для некоторых браузеров.
        const input = document.createElement('textarea');

        input.value = code;
        input.style.position = 'fixed';
        input.style.opacity = '0';

        document.body.appendChild(input);

        input.select();

        try {
            document.execCommand('copy');
            ui.copyButton.textContent = '✓ СКОПИРОВАНО!';
        } catch (_) {
            ui.copyButton.textContent = 'НЕ УДАЛОСЬ';
        }

        input.remove();
    }

    setTimeout(() => {
        ui.copyButton.textContent = '📋 КОПИРОВАТЬ';
    }, 1800);
});

// ==========================================
// AUTO PAUSE WHEN TAB HIDDEN
// ==========================================

document.addEventListener('visibilitychange', () => {
    if (
        document.hidden &&
        gameState === 'playing'
    ) {
        pauseGame();
    }
});

// ==========================================
// INITIALIZATION
// ==========================================

function init() {
    ui.startBest.textContent = bestScore;

    createBackground();

    resizeCanvas();

    lastTime = performance.now();

    requestAnimationFrame(gameLoop);
}

init();
