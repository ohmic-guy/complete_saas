// VisualAuth SaaS - Client Application
const API_BASE = 'http://localhost:3000';

(function() {
    'use strict';

    let selectedPattern = [];
    let sessionData = null;
    let countdownInterval = null;
    let emojis = [];
    let biometricStatus = { registered: false, methods: [] };

    const screens = {
        loading: document.getElementById('loading-screen'),
        error: document.getElementById('error-screen'),
        auth: document.getElementById('auth-screen'),
        result: document.getElementById('result-screen')
    };

    const elements = {
        countdown: document.getElementById('countdown'),
        emojiGrid: document.getElementById('emoji-grid'),
        slots: [document.getElementById('slot1'), document.getElementById('slot2'), document.getElementById('slot3')],
        verifyBtn: document.getElementById('verify-btn'),
        clearBtn: document.getElementById('clear-pattern'),
        cancelBtn: document.getElementById('cancel-btn'),
        errorMessage: document.getElementById('error-message'),
        fingerprintBtn: document.getElementById('fingerprint-btn'),
        faceBtn: document.getElementById('face-btn'),
        fpStatus: document.getElementById('fp-status'),
        faceStatus: document.getElementById('face-status'),
        bioHint: document.getElementById('bio-hint'),
        resultIcon: document.getElementById('result-icon'),
        resultTitle: document.getElementById('result-title'),
        resultMessage: document.getElementById('result-message'),
        resultActions: document.getElementById('result-actions')
    };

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
        elements.fingerprintBtn.addEventListener('click', () => handleBiometric('fingerprint'));
        elements.faceBtn.addEventListener('click', () => handleBiometric('face'));
    }

    async function initializeSession(userId, redirectUrl) {
        try {
            const response = await fetch(`${API_BASE}/api/auth/init`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId, redirectUrl }),
                credentials: 'include'
            });

            const data = await response.json();

            if (data.success) {
                sessionData = { userId, redirectUrl };
                document.getElementById('username').textContent = data.userId;
                await checkBiometricStatus();
                await loadEmojis();
                showScreen('auth');
                updateBiometricUI();
                startCountdown();
            } else {
                showError(data.error || 'Failed to initialize session');
            }
        } catch (err) {
            showError('Network error. Please try again.');
        }
    }

    async function checkBiometricStatus() {
        try {
            const response = await fetch(`${API_BASE}/api/auth/biometric/status`, {
                credentials: 'include'
            });
            biometricStatus = await response.json();
        } catch (err) {
            console.error('Failed to check biometric status:', err);
        }
    }

    function updateBiometricUI() {
        if (biometricStatus.registered) {
            elements.fpStatus.textContent = '✓';
            elements.faceStatus.textContent = '✓';
            elements.bioHint.textContent = 'Click to authenticate with biometrics';
        } else {
            elements.bioHint.textContent = 'First time? Click to register your biometric';
        }
    }

    async function handleBiometric(type) {
        try {
            elements.fingerprintBtn.disabled = true;
            elements.faceBtn.disabled = true;
            
            if (!biometricStatus.registered) {
                showMessage(`Registering ${type}...`, 'success');
                await registerBiometric(type);
            } else {
                showMessage(`Authenticating with ${type}...`, 'success');
                await authenticateBiometric(type);
            }
        } catch (err) {
            console.error('Biometric error:', err);
            showMessage(`Biometric ${type} failed: ${err.message}`, 'error');
        } finally {
            elements.fingerprintBtn.disabled = false;
            elements.faceBtn.disabled = false;
        }
    }

    async function registerBiometric(type) {
        // Step 1: Get registration options
        const optionsRes = await fetch(`${API_BASE}/api/auth/biometric/register-options`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include'
        });
        
        if (!optionsRes.ok) {
            const errorData = await optionsRes.json();
            throw new Error(errorData.error || 'Failed to get registration options');
        }
        
        const options = await optionsRes.json();
        
        // Step 2: Create dummy credential (simulate browser biometric)
        await simulateBiometricPrompt(`Register ${type}`);
        
        // Step 3: Verify registration
        const verifyRes = await fetch(`${API_BASE}/api/auth/biometric/register-verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                id: 'dummy-credential-id',
                rawId: 'dummy-raw-id',
                response: {
                    clientDataJSON: 'dummy-client-data',
                    attestationObject: 'dummy-attestation'
                },
                type: 'public-key'
            })
        });
        
        if (!verifyRes.ok) {
            const errorData = await verifyRes.json();
            throw new Error(errorData.error || 'Registration verification failed');
        }
        
        const verifyData = await verifyRes.json();
        
        if (verifyData.success) {
            biometricStatus.registered = true;
            updateBiometricUI();
            showMessage(`${type} registered successfully! You can now use it to login.`, 'success');
        } else {
            throw new Error(verifyData.error || 'Registration failed');
        }
    }

    async function authenticateBiometric(type) {
        // Step 1: Get authentication options
        const optionsRes = await fetch(`${API_BASE}/api/auth/biometric/auth-options`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include'
        });
        
        if (!optionsRes.ok) {
            const errorData = await optionsRes.json();
            throw new Error(errorData.error || 'Failed to get authentication options');
        }
        
        const options = await optionsRes.json();
        
        // Step 2: Simulate biometric prompt
        await simulateBiometricPrompt(`Authenticate with ${type}`);
        
        // Step 3: Verify authentication
        const verifyRes = await fetch(`${API_BASE}/api/auth/biometric/auth-verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                id: 'dummy-credential-id',
                rawId: 'dummy-raw-id',
                response: {
                    authenticatorData: 'dummy-auth-data',
                    clientDataJSON: 'dummy-client-data',
                    signature: 'dummy-signature',
                    userHandle: 'dummy-user-handle'
                },
                type: 'public-key'
            })
        });
        
        if (!verifyRes.ok) {
            const errorData = await verifyRes.json();
            throw new Error(errorData.error || 'Authentication verification failed');
        }
        
        const verifyData = await verifyRes.json();
        
        if (verifyData.status === 'PASS') {
            showResult('success', verifyData.redirectUrl);
        } else {
            showResult('fail', null, 0);
        }
    }

    function simulateBiometricPrompt(message) {
        return new Promise((resolve) => {
            // Create modal overlay
            const overlay = document.createElement('div');
            overlay.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0,0,0,0.8);
                display: flex;
                justify-content: center;
                align-items: center;
                z-index: 9999;
            `;
            
            const modal = document.createElement('div');
            modal.style.cssText = `
                background: white;
                padding: 40px;
                border-radius: 20px;
                text-align: center;
                max-width: 400px;
            `;
            
            modal.innerHTML = `
                <div style="font-size: 64px; margin-bottom: 20px;">🖐️</div>
                <h2 style="margin-bottom: 10px;">${message}</h2>
                <p style="color: #666; margin-bottom: 30px;">Touch the sensor or look at camera</p>
                <div style="width: 60px; height: 60px; border: 4px solid #e5e7eb; border-top-color: #3b82f6; border-radius: 50%; animation: spin 1s linear infinite; margin: 0 auto;"></div>
                <button id="cancel-bio" style="margin-top: 20px; padding: 10px 20px; background: #fee2e2; color: #dc2626; border: none; border-radius: 8px; cursor: pointer;">Cancel</button>
            `;
            
            overlay.appendChild(modal);
            document.body.appendChild(overlay);
            
            // Auto-resolve after 2 seconds (simulate success)
            const timeout = setTimeout(() => {
                document.body.removeChild(overlay);
                resolve();
            }, 2000);
            
            // Cancel button
            document.getElementById('cancel-bio').addEventListener('click', () => {
                clearTimeout(timeout);
                document.body.removeChild(overlay);
                throw new Error('Biometric authentication cancelled');
            });
        });
    }

    async function loadEmojis() {
        try {
            const response = await fetch(`${API_BASE}/api/auth/emojis`, {
                credentials: 'include'
            });
            const data = await response.json();
            emojis = data.emojis;
            renderEmojiGrid();
        } catch (err) {
            showError('Failed to load authentication grid');
        }
    }

    function renderEmojiGrid() {
        elements.emojiGrid.innerHTML = '';
        
        emojis.forEach((emoji) => {
            const btn = document.createElement('button');
            btn.className = 'emoji-btn';
            btn.textContent = emoji;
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

    async function verifyPattern() {
        if (selectedPattern.length !== 3) return;

        elements.verifyBtn.disabled = true;
        elements.verifyBtn.textContent = 'Verifying...';

        try {
            const response = await fetch(`${API_BASE}/api/auth/verify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pattern: selectedPattern }),
                credentials: 'include'
            });

            const data = await response.json();

            if (data.status === 'PASS') {
                showResult('success', data.redirectUrl);
            } else {
                showResult('fail', null, data.remainingAttempts);
                elements.verifyBtn.disabled = false;
                elements.verifyBtn.textContent = 'Verify Pattern';
            }
        } catch (err) {
            showError('Verification failed. Please try again.');
        }
    }

    async function cancelAuth() {
        try {
            await fetch(`${API_BASE}/api/auth/cancel`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include'
            });
        } catch (err) {}

        const params = new URLSearchParams(window.location.search);
        const redirectUrl = params.get('redirectUrl');
        window.location.href = `${redirectUrl}?status=FAIL&reason=cancelled`;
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

    function showMessage(text, type) {
        const msg = document.createElement('div');
        msg.className = 'temp-message';
        msg.textContent = text;
        msg.style.cssText = `
            position: fixed;
            top: 20px;
            left: 50%;
            transform: translateX(-50%);
            padding: 15px 30px;
            border-radius: 8px;
            color: white;
            font-weight: 600;
            z-index: 1000;
            background: ${type === 'success' ? '#10b981' : '#ef4444'};
            animation: slideDown 0.3s ease;
        `;
        document.body.appendChild(msg);
        setTimeout(() => msg.remove(), 3000);
    }

    function showResult(type, redirectUrl = null, remainingAttempts = 0) {
        clearInterval(countdownInterval);
        showScreen('result');

        switch (type) {
            case 'success':
                screens.result.className = 'screen result-success';
                elements.resultIcon.textContent = '✅';
                elements.resultTitle.textContent = 'Authentication Successful';
                elements.resultMessage.textContent = 'Redirecting you back securely...';
                elements.resultActions.innerHTML = '';
                
                setTimeout(() => {
                    window.location.href = redirectUrl;
                }, 1500);
                break;

            case 'fail':
                screens.result.className = 'screen result-fail';
                elements.resultIcon.textContent = '❌';
                elements.resultTitle.textContent = 'Authentication Failed';
                elements.resultMessage.textContent = remainingAttempts > 0 
                    ? `Incorrect pattern. ${remainingAttempts} attempts remaining.`
                    : 'Maximum attempts exceeded.';
                
                elements.resultActions.innerHTML = `
                    <button class="btn btn-primary" onclick="location.reload()">Try Again</button>
                    <button class="btn btn-secondary" onclick="window.close()">Close</button>
                `;
                break;

            case 'timeout':
                screens.result.className = 'screen result-fail';
                elements.resultIcon.textContent = '⏰';
                elements.resultTitle.textContent = 'Session Expired';
                elements.resultMessage.textContent = 'Your authentication session has timed out.';
                elements.resultActions.innerHTML = `
                    <button class="btn btn-primary" onclick="location.reload()">Start Over</button>
                `;
                break;
        }
    }

    document.addEventListener('DOMContentLoaded', init);
})();