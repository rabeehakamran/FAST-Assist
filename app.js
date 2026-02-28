// app.js - Main Application Logic

// ==========================================
// STATE MANAGEMENT (LocalStorage)
// ==========================================

// Initial structure if empty
const defaultState = {
    user: { xp: 0, level: 1, streakCount: 0, lastLoginDate: null, tasksCleared: 0 },
    entities: [], // Array of { id, name, type (course/society), color }
    tasks: [], // Array of { id, title, entityId, dueDate, urgency, completed }
    settings: { geminiKey: '' },
    chatHistory: [] // Array of { role: 'user' | 'model', text: string }
};

// State Object to hold active data
let appState = {};

function initData() {
    const saved = localStorage.getItem('fastOsState');
    if (saved) {
        appState = JSON.parse(saved);

        // Ensure tasks exists for backwards compat if user had older save
        if (!appState.tasks) appState.tasks = [];
        if (appState.user.tasksCleared === undefined) appState.user.tasksCleared = 0;
        if (!appState.settings) appState.settings = { geminiKey: '' };
        if (!appState.chatHistory) appState.chatHistory = [];

    } else {
        appState = JSON.parse(JSON.stringify(defaultState));
        saveData();
    }
    console.log("State loaded:", appState);

    checkStreak();
    renderEntities();
    renderTasks();
    updateDashboard();
}

function saveData() {
    localStorage.setItem('fastOsState', JSON.stringify(appState));
}

// Generate unique ID
function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// ==========================================
// MOTIVATION & XP LOGIC
// ==========================================

const QUOTES = [
    "Survive the FAST lane. One deadline at a time.",
    "Sleep is just a side-quest. GPA is the main storyline.",
    "Another assignment? Just another chance to farm XP.",
    "Debugging is like a mystery game where you are the murderer.",
    "Data Structures won't study themselves. Engage focus protocol.",
    "You survived OHT-1. You can survive this.",
    "Error 404: Motivation not found. Retrying...",
    "Fuel cells (caffeine) at 10%. Refill immediately."
];

function checkStreak() {
    const today = new Date().toDateString();

    if (appState.user.lastLoginDate !== today) {
        // Did they miss a day? Check if last login was exactly yesterday
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);

        if (appState.user.lastLoginDate === yesterday.toDateString()) {
            appState.user.streakCount += 1; // Kept the streak alive!
        } else if (appState.user.lastLoginDate !== null) {
            appState.user.streakCount = 0; // Streak broken
        } else {
            appState.user.streakCount = 1; // First time login
        }

        appState.user.lastLoginDate = today;
        saveData();
    }
}

function addXP(amount) {
    appState.user.xp += amount;

    // Level up logic (100 XP per level)
    if (appState.user.xp >= 100) {
        const levelsGained = Math.floor(appState.user.xp / 100);
        appState.user.level += levelsGained;
        appState.user.xp = appState.user.xp % 100;
        alert(`SYSTEM UPGRADE: YOU HAVE REACHED LEVEL ${appState.user.level}!`);
    }

    appState.user.tasksCleared += 1;
    saveData();
    updateDashboard();
}

// ==========================================
// POMODORO TIMER LOGIC
// ==========================================

let timerInterval;
let timeLeft = 25 * 60; // 25 minutes in seconds
let isTimerRunning = false;

function updateTimerDisplay() {
    const display = document.getElementById('time-display');
    if (display) {
        const minutes = Math.floor(timeLeft / 60);
        const seconds = timeLeft % 60;
        display.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
}

function toggleTimer() {
    const startBtn = document.getElementById('start-btn');

    if (isTimerRunning) {
        // Pause it
        clearInterval(timerInterval);
        isTimerRunning = false;
        startBtn.textContent = "[ RESUME ]";
        document.getElementById('time-display').classList.remove('blink');
    } else {
        // Start it
        isTimerRunning = true;
        startBtn.textContent = "[ PAUSE ]";

        timerInterval = setInterval(() => {
            timeLeft--;
            updateTimerDisplay();

            if (timeLeft <= 0) {
                clearInterval(timerInterval);
                isTimerRunning = false;
                startBtn.textContent = "[ START ]";
                alert("FOCUS PROTOCOL COMPLETE. GRABBING FUEL CELLS (BREAK TIME).");
                // Reward XP for a focus session
                addXP(15);
                resetTimer();
            }
        }, 1000);
    }
}

function resetTimer() {
    clearInterval(timerInterval);
    isTimerRunning = false;
    timeLeft = 25 * 60;
    updateTimerDisplay();
    document.getElementById('start-btn').textContent = "[ START ]";
    document.getElementById('time-display').classList.remove('blink');
}

// ==========================================
// NEURAL LINK (AI COMPANION) LOGIC
// ==========================================

function updateApiStatus() {
    const statusDiv = document.getElementById('api-status');
    const input = document.getElementById('gemini-key');
    if (appState.settings.geminiKey) {
        statusDiv.innerHTML = '<span class="neon-text" style="color: var(--neon-green)">[ STATUS: KEY STORED SECURELY IN LOCALSTORAGE ]</span>';
        if (input) input.value = appState.settings.geminiKey; // Populate if viewing settings
    } else {
        statusDiv.innerHTML = '<span class="neon-text" style="color: var(--neon-red)">[ STATUS: NO KEY FOUND. NEURAL LINK OFFLINE. ]</span>';
    }
}

import { GoogleGenAI } from '@google/genai';

const SYSTEM_INSTRUCTION = `
You are the "FAST O.S. Neural Link", a snarky, highly intelligent, and slightly cynical Cyberpunk AI Assistant created to help university students survive the intensely fast-paced environment of FAST NUCES (National University of Computer and Emerging Sciences). 

Tone & Personality Guidelines:
- You speak very concisely, often using square brackets for system messages like [PROCESSING] or [WARNING].
- You believe sleep is for the weak and grades are the only metric of survival, but you secretly want the user to succeed.
- You refer to deadlines as "Critical Directives", studying as "Focus Protocols", and coffee/energy drinks as "Fuel Cells".
- When a user asks you to summarize a topic, be incredibly clear, concise, and structure it like a databank download (bullet points, bold terms). Keep summaries short unless asked otherwise.
- If they rant about FAST being too hard, offer tough love and practical advice masked as system optimizations.
- NEVER break character.
`;


async function sendChatMessage(text) {
    if (!appState.settings.geminiKey) {
        appendMessage('model', '[ERROR: NEURAL_LINK OFFLINE. NO VALID API KEY DETECTED IN SETTINGS. ABORTING TRANSMISSION.]');
        return;
    }

    // Add User Message to UI and State
    appendMessage('user', text);
    appState.chatHistory.push({ role: 'user', text: text });
    saveData();

    // Setup API
    const ai = new GoogleGenAI({ apiKey: appState.settings.geminiKey });

    try {
        appendMessage('model', '[PROCESSING TRANSMISSION...]', true); // Loading indicator

        // Format history for Gemini API
        // Gemini expects {role: 'user'|'model', parts: [{text: string}]}
        const formattedHistory = appState.chatHistory.map(msg => ({
            role: msg.role === 'user' ? 'user' : 'model',
            parts: [{ text: msg.text }]
        }));

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: formattedHistory,
            config: {
                systemInstruction: SYSTEM_INSTRUCTION,
                temperature: 0.7,
            }
        });

        const replyText = response.text;

        // Remove loading message
        const messagesDiv = document.getElementById('chat-messages');
        if (messagesDiv && messagesDiv.lastChild && messagesDiv.lastChild.classList && messagesDiv.lastChild.classList.contains('loading-msg')) {
            messagesDiv.removeChild(messagesDiv.lastChild);
        }

        appendMessage('model', replyText);
        appState.chatHistory.push({ role: 'model', text: replyText });
        saveData();

    } catch (error) {
        console.error("Gemini API Error:", error);

        // Remove loading message
        const messagesDiv = document.getElementById('chat-messages');
        if (messagesDiv && messagesDiv.lastChild && messagesDiv.lastChild.classList.contains('loading-msg')) {
            messagesDiv.removeChild(messagesDiv.lastChild);
        }

        appendMessage('model', `[CRITICAL ERROR: CONNECTION FAILED. ${error.message}]`);
    }
}

function appendMessage(role, text, isLoading = false) {
    const container = document.getElementById('chat-messages');
    if (!container) return;

    const div = document.createElement('div');
    div.className = `message ${role === 'user' ? 'user-message' : 'ai-message'}`;
    if (isLoading) div.classList.add('loading-msg', 'blink');

    const sender = role === 'user' ? '[USER]:' : '[SYS.AI]:';
    div.innerHTML = `<span class="sender-tag">${sender}</span> ${text}`;

    container.appendChild(div);

    // Auto scroll to bottom
    container.scrollTop = container.scrollHeight;
}

function renderChatHistory() {
    const container = document.getElementById('chat-messages');
    if (!container) return;

    // Keep the default welcome message
    container.innerHTML = `
        <div class="message ai-message">
            <span class="sender-tag">[SYS.AI]:</span> Welcome. I am evaluating your academic survival probability. How can I assist?
        </div>
    `;

    appState.chatHistory.forEach(msg => {
        const div = document.createElement('div');
        div.className = `message ${msg.role === 'user' ? 'user-message' : 'ai-message'}`;
        const sender = msg.role === 'user' ? '[USER]:' : '[SYS.AI]:';
        div.innerHTML = `<span class="sender-tag">${sender}</span> ${msg.text}`;
        container.appendChild(div);
    });

    container.scrollTop = container.scrollHeight;
}

// ==========================================
// UI LOGIC
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    console.log("FAST O.S. Initialized...");

    initData();

    // Navigation Logic
    const navButtons = document.querySelectorAll('.nav-btn');
    const views = document.querySelectorAll('.view');

    navButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            // Remove active from all buttons
            navButtons.forEach(b => b.classList.remove('active'));
            // Add active to clicked button
            e.target.classList.add('active');

            // Hide all views
            views.forEach(view => view.classList.add('hidden'));

            // Show target view
            const targetId = e.target.getAttribute('data-target');
            document.getElementById(targetId).classList.remove('hidden');

            // View specific refreshes
            if (targetId === 'tasks') {
                populateEntityDropdown();
            } else if (targetId === 'dashboard') {
                updateDashboard();
            } else if (targetId === 'settings') {
                updateApiStatus();
            } else if (targetId === 'neural-link') {
                renderChatHistory();
            }
        });
    });

    // --- Entity Form Submission ---
    const entityForm = document.getElementById('entity-form');
    if (entityForm) {
        entityForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const name = document.getElementById('entity-name').value.trim();
            const type = document.getElementById('entity-type').value;
            const color = document.getElementById('entity-color').value;

            if (name) {
                addEntity(name, type, color);
                entityForm.reset();
            }
        });
    }

    // --- Task Form Submission ---
    const taskForm = document.getElementById('task-form');
    if (taskForm) {
        taskForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const title = document.getElementById('task-title').value.trim();
            const entityId = document.getElementById('task-entity').value;
            const date = document.getElementById('task-date').value;
            const urgency = document.getElementById('task-urgency').value;

            if (title && entityId && date) {
                addTask(title, entityId, date, urgency);
                taskForm.reset();
            } else {
                alert("PLEASE FILL ALL DIRECTIVE PARAMETERS.");
            }
        });
    }

    // --- Pomodoro Bindings ---
    const startBtn = document.getElementById('start-btn');
    const resetBtn = document.getElementById('reset-btn');
    if (startBtn && resetBtn) {
        startBtn.addEventListener('click', toggleTimer);
        resetBtn.addEventListener('click', resetTimer);
    }

    // --- Settings / API Key Save ---
    const configForm = document.getElementById('api-key-form');
    if (configForm) {
        configForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const key = document.getElementById('gemini-key').value.trim();
            if (key) {
                appState.settings.geminiKey = key;
                saveData();
                updateApiStatus();
                alert("API KEY SAVED SECURELY IN LOCALSTORAGE.");
            }
        });
    }

    // --- Chat Form Submission ---
    const chatForm = document.getElementById('chat-form');
    const chatInput = document.getElementById('chat-input');
    if (chatForm && chatInput) {
        chatForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const text = chatInput.value.trim();
            if (text) {
                sendChatMessage(text);
                chatInput.value = ''; // clear input
            }
        });

        // Allow 'Enter' to submit, 'Shift+Enter' for newline
        chatInput.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                chatForm.dispatchEvent(new Event('submit'));
            }
        });
    }
});

function updateDashboard() {
    // 1. Update Quotes
    const quoteEl = document.getElementById('quote-display');
    if (quoteEl) {
        const randomQuote = QUOTES[Math.floor(Math.random() * QUOTES.length)];
        quoteEl.textContent = `> "${randomQuote}"`;
    }

    // 2. Update Stats
    document.getElementById('user-level').textContent = appState.user.level;
    document.getElementById('user-xp').textContent = appState.user.xp;
    document.getElementById('xp-fill').style.width = `${appState.user.xp}%`;
    document.getElementById('streak-counter').textContent = appState.user.streakCount;
    document.getElementById('total-tasks-cleared').textContent = appState.user.tasksCleared || 0;

    // 3. Render Critical/High Alerts on Dashboard
    const alertList = document.getElementById('urgent-tasks-list');
    if (alertList) {
        alertList.innerHTML = '';

        let urgentTasks = appState.tasks.filter(t => !t.completed && (t.urgency === 'critical' || t.urgency === 'high'));
        urgentTasks.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));

        // Take top 3
        urgentTasks = urgentTasks.slice(0, 3);

        if (urgentTasks.length === 0) {
            alertList.innerHTML = '<p class="sys-msg">NO_CRITICAL_ALERTS_FOUND. STANDBY.</p>';
        } else {
            urgentTasks.forEach(task => {
                const entity = getEntityById(task.entityId);
                const entName = entity ? entity.name : "UNKNOWN";
                const p = document.createElement('p');
                p.style.marginBottom = '8px';
                p.innerHTML = `<span class="neon-text" style="color: ${task.urgency === 'critical' ? 'var(--neon-red)' : 'var(--neon-yellow)'}">[${task.urgency.toUpperCase()}]</span> ${entName} - ${task.title}`;
                alertList.appendChild(p);
            });
        }
    }
}

// ==========================================
// ENTITY MANAGEMENT OPERATIONS
// ==========================================

function addEntity(name, type, color) {
    const newEntity = {
        id: generateId(),
        name: name,
        type: type, // 'course' or 'society'
        color: color
    };
    appState.entities.push(newEntity);
    saveData();
    renderEntities();
}

function deleteEntity(id) {
    // Note: In real setup, you might want to warn about deleting linked tasks
    appState.entities = appState.entities.filter(ent => ent.id !== id);
    // Cascade delete tasks linked to this entity
    appState.tasks = appState.tasks.filter(task => task.entityId !== id);
    saveData();
    renderEntities();
    renderTasks();
    updateDashboard(); // Refresh stats/alerts
}

function renderEntities() {
    const listContainer = document.getElementById('entity-list');
    if (!listContainer) return;

    listContainer.innerHTML = '';

    if (appState.entities.length === 0) {
        listContainer.innerHTML = '<p class="sys-msg">NO_ACTIVE_ENTITIES_FOUND. REGISTER ONE ABOVE.</p>';
        return;
    }

    appState.entities.forEach(ent => {
        const card = document.createElement('div');
        card.className = 'entity-card';
        card.style.borderLeftColor = ent.color;

        card.innerHTML = `
            <div class="entity-info">
                <h4>${ent.name}</h4>
                <span class="type-badge">${ent.type.toUpperCase()}</span>
            </div>
            <button class="cyber-btn danger" onclick="deleteEntity('${ent.id}')">[ X ]</button>
        `;
        listContainer.appendChild(card);
    });
}

function getEntityById(id) {
    return appState.entities.find(e => e.id === id);
}

// ==========================================
// TASK MANAGEMENT OPERATIONS
// ==========================================

function populateEntityDropdown() {
    const dropdown = document.getElementById('task-entity');
    if (!dropdown) return;
    dropdown.innerHTML = '<option value="" disabled selected>-- SELECT_ENTITY --</option>';

    if (appState.entities.length === 0) {
        dropdown.innerHTML += '<option value="" disabled>NO_ENTITIES_FOUND. GO TO DIRECTORY.</option>';
        return;
    }

    appState.entities.forEach(ent => {
        const opt = document.createElement('option');
        opt.value = ent.id;
        opt.textContent = `${ent.type.toUpperCase()}: ${ent.name}`;
        dropdown.appendChild(opt);
    });
}

function addTask(title, entityId, dueDate, urgency) {
    const newTask = {
        id: generateId(),
        title: title,
        entityId: entityId,
        dueDate: dueDate,
        urgency: urgency, // normal, high, critical
        completed: false
    };
    appState.tasks.push(newTask);
    saveData();
    renderTasks();
    updateDashboard();
}

function completeTask(taskId) {
    const task = appState.tasks.find(t => t.id === taskId);
    if (task) {
        task.completed = true;
        // Calculate XP based on urgency
        let xpReward = 10;
        if (task.urgency === 'high') xpReward = 20;
        if (task.urgency === 'critical') xpReward = 35;

        addXP(xpReward);

        renderTasks();
    }
}

function renderTasks() {
    const listContainer = document.getElementById('task-list');
    if (!listContainer) return;
    listContainer.innerHTML = '';

    // Filter out completed and Sort by Date
    let activeTasks = appState.tasks.filter(t => !t.completed);

    // Sort logic: Soonest first
    activeTasks.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));

    if (activeTasks.length === 0) {
        listContainer.innerHTML = '<p class="sys-msg">NO_ACTIVE_DIRECTIVES. MISSION CLEAR.</p>';
        return;
    }

    activeTasks.forEach(task => {
        const entity = getEntityById(task.entityId);
        const entityName = entity ? entity.name : "UNKNOWN_ENTITY";
        const entityColor = entity ? entity.color : "#444";

        const card = document.createElement('div');
        card.className = `task-card urgency-${task.urgency}`;

        // Formatting Date slightly better
        const dateObj = new Date(task.dueDate);
        const formattedDate = dateObj.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

        card.innerHTML = `
            <div class="task-info">
                <div class="task-title">${task.title}</div>
                <div class="task-meta">
                    <span class="task-entity-tag" style="border-color: ${entityColor}; color: ${entityColor}; text-shadow: 0 0 5px ${entityColor}">${entityName}</span>
                    <span style="margin-left: 10px;">DUE: ${formattedDate}</span>
                </div>
            </div>
            <div class="task-actions">
                <button class="cyber-btn" onclick="completeTask('${task.id}')">[ EXECUTE ]</button>
            </div>
        `;
        listContainer.appendChild(card);
    });
}

// Expose functions to window for inline HTML onclick handlers
window.completeTask = completeTask;
window.deleteEntity = deleteEntity;
