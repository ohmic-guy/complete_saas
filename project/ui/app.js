// VisualAuth SaaS - Client Application
const API_BASE = 'http://10.180.252.13:3000';  // <-- CHANGE TO YOUR SaaS PC IP (no trailing space!)

(function() {
    'use strict';

    // State
    let selectedPattern = [];
    let sessionData = null;
    let countdownInterval = null;
    let emojis = [];

    // DOM Elements (same as before)
    const screens = {
        loading: document.getElementById('loading-screen'),
        error: document.getElementById('error-screen'),
        auth: document.getElementById('auth-screen'),
        result: document.getElementById('result-screen')
    };

    const elements = {
        countdown: document.getElementById('countdown'),
        emojiGrid: document.getElementById('emoji-grid'),
        slots: document.querySelectorAll('.slot'),
        verifyBtn: document.getElementById('verify-btn'),
        clearBtn: document.getElementById('clear-pattern'),
        cancelBtn: document.getElementById('cancel-btn'),
        closeBtn: document.getElementById('close-btn'),
        errorMessage: document.getElementById('error-message'),
        fingerprintBtn: document.getElementById('fingerprint-btn'),
        faceBtn: document.getElementById('face-btn'),
        resultIcon: document.getElementById('result-icon'),
        resultTitle: document.getElementById('result-title'),
        resultMessage: document.getElementById('result-message'),
        resultActions: document.getElementById('result-actions')
    };

    // Initialize
    function init() {
        const params = new URLSearchParams(window.location.search);
        const userId = params.get('userId');
        const redirectUrl = params.get('redirectUrl');

        if (!userId || !redirectUrl) {
            showError('Missing authentication parameters');
            return;
        }

        initializeSession(userId, redirectUrl);
        bindEvents();
    }

    function bindEvents() {
        elements.clearBtn.addEventListener('click', clearPattern);
        elements.verifyBtn.addEventListener('click', verifyPattern);
        elements.cancelBtn.addEventListener('click', cancelAuth);
        elements.closeBtn.addEventListener('click', () => window.close());
        elements.fingerprintBtn.addEventListener('click', stubBiometric);
        elements.faceBtn.addEventListener('click', stubBiometric);
    }

    // API Calls - ONLY THESE FUNCTIONS CHANGED
    async function initializeSession(userId, redirectUrl) {
        try {
            const response = await fetch(`${API_BASE}/api/auth/init`, {  // <-- CHANGED: added ${API_BASE}
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId, redirectUrl }),
                credentials: 'include'  // <-- ADDED
            });

            const data = await response.json();

            if (data.success) {
                sessionData = { userId, redirectUrl };
                await loadEmojis();
                showScreen('auth');
                startCountdown();
            } else {
                showError(data.error || 'Failed to initialize session');
            }
        } catch (err) {
            showError('Network error. Please try again.');
        }
    }

    async function loadEmojis() {
        try {
            const response = await fetch(`${API_BASE}/api/auth/emojis`);  // <-- CHANGED: added ${API_BASE}
            const data = await response.json();
            emojis = data.emojis;
            renderEmojiGrid();
        } catch (err) {
            showError('Failed to load authentication grid');
        }
    }

    async function verifyPattern() {
        if (selectedPattern.length !== 3) return;

        elements.verifyBtn.disabled = true;
        elements.verifyBtn.textContent = 'Verifying...';

        try {
            const response = await fetch(`${API_BASE}/api/auth/verify`, {  // <-- CHANGED: added ${API_BASE}
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pattern: selectedPattern }),
                credentials: 'include'  // <-- ADDED
            });

            const data = await response.json();

            if (data.status === 'PASS') {
                showResult('success', data.redirectUrl);
            } else {
                showResult('fail', null, data.remainingAttempts);
            }
        } catch (err) {
            showError('Verification failed. Please try again.');
        }
    }

    async function cancelAuth() {
        try {
            await fetch(`${API_BASE}/api/auth/cancel`, {  // <-- CHANGED: added ${API_BASE}
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include'  // <-- ADDED
            });
        } catch (err) {
            // Ignore errors on cancel
        }

        const params = new URLSearchParams(window.location.search);
        const redirectUrl = params.get('redirectUrl');
        window.location.href = `${redirectUrl}?status=FAIL&reason=cancelled`;
    }

    // UI Functions (UNCHANGED)
    function renderEmojiGrid() {
        elements.emojiGrid.innerHTML = '';
        
        emojis.forEach((emoji, index) => {
            const btn = document.createElement('button');
            btn.className = 'emoji-btn';
            btn.textContent = emoji;
            btn.dataset.emoji = emoji;
            btn.addEventListener('click', () => selectEmoji(emoji, btn));
            elements.emojiGrid.appendChild(btn);
        });
    }

    function selectEmoji(emoji, btnElement) {
        if (selectedPattern.length >= 3) return;
        if (selectedPattern.includes(emoji)) return;

        selectedPattern.push(emoji);
        btnElement.classList.add('selected');
        btnElement.disabled = true;

        updateSlots();
        updateVerifyButton();
    }

    function updateSlots() {
        elements.slots.forEach((slot, index) => {
            if (selectedPattern[index]) {
                slot.textContent = selectedPattern[index];
                slot.classList.add('filled');
            } else {
                slot.textContent = '';
                slot.classList.remove('filled');
            }
        });
    }

    function clearPattern() {
        selectedPattern = [];
        
        document.querySelectorAll('.emoji-btn').forEach(btn => {
            btn.classList.remove('selected');
            btn.disabled = false;
        });

        updateSlots();
        updateVerifyButton();
    }

    function updateVerifyButton() {
        elements.verifyBtn.disabled = selectedPattern.length !== 3;
    }

    function startCountdown() {
        let seconds = 60;
        
        countdownInterval = setInterval(() => {
            seconds--;
            elements.countdown.textContent = seconds;

            if (seconds <= 10) {
                elements.countdown.parentElement.classList.add('warning');
            }

            if (seconds <= 0) {
                clearInterval(countdownInterval);
                showResult('timeout');
            }
        }, 1000);
    }

    function showScreen(screenName) {
        Object.values(screens).forEach(screen => screen.classList.add('hidden'));
        screens[screenName].classList.remove('hidden');
    }

    function showError(message) {
        elements.errorMessage.textContent = message;
        showScreen('error');
    }

    function showResult(type, redirectUrl = null, remainingAttempts = 0) {
        clearInterval(countdownInterval);
        showScreen('result');

        const screen = screens.result;
        screen.className = 'screen';

        switch (type) {
            case 'success':
                screen.classList.add('result-success');
                elements.resultIcon.textContent = '✅';
                elements.resultTitle.textContent = 'Authentication Successful';
                elements.resultMessage.textContent = 'Redirecting you back securely...';
                elements.resultActions.innerHTML = '';
                
                setTimeout(() => {
                    window.location.href = redirectUrl;
                }, 1500);
                break;

            case 'fail':
                screen.classList.add('result-fail');
                elements.resultIcon.textContent = '❌';
                elements.resultTitle.textContent = 'Authentication Failed';
                elements.resultMessage.textContent = 
                    remainingAttempts > 0 
                        ? `Incorrect pattern. ${remainingAttempts} attempts remaining.`
                        : 'Maximum attempts exceeded.';
                
                elements.resultActions.innerHTML = `
                    <button class="btn btn-primary" onclick="location.reload()">Try Again</button>
                    <button class="btn btn-secondary" onclick="window.close()">Close</button>
                `;
                break;

            case 'timeout':
                screen.classList.add('result-fail');
                elements.resultIcon.textContent = '⏰';
                elements.resultTitle.textContent = 'Session Expired';
                elements.resultMessage.textContent = 'Your authentication session has timed out.';
                elements.resultActions.innerHTML = `
                    <button class="btn btn-primary" onclick="location.reload()">Start Over</button>
                `;
                break;
        }
    }

    function stubBiometric() {
        alert('Biometric authentication is not available in demo mode.\nPlease use the visual pattern.');
    }

    // Start
    document.addEventListener('DOMContentLoaded', init);
})();