// Authentication module for Secure Smart Notebook

class AuthManager {
    constructor() {
        this.isAuthenticated = false;
        this.setupComplete = false;
        this.checkingAuth = false;
        
        // Bind methods
        this.checkAuthStatus = this.checkAuthStatus.bind(this);
        this.handleSetup = this.handleSetup.bind(this);
        this.handleLogin = this.handleLogin.bind(this);
        this.handleLogout = this.handleLogout.bind(this);
        
        // Listen for auth events
        window.eventBus.on('auth:required', this.handleAuthRequired.bind(this));
        window.eventBus.on('auth:forbidden', this.handleAuthForbidden.bind(this));
    }

    /**
     * Initialize authentication
     */
    async init() {
        await this.checkAuthStatus();
        this.setupEventListeners();
        this.updateUI();
    }

    /**
     * Check current authentication status
     */
    async checkAuthStatus() {
        if (this.checkingAuth) return;
        
        this.checkingAuth = true;
        
        try {
            const response = await window.api.checkAuth();
            
            this.isAuthenticated = response.authenticated;
            this.setupComplete = response.setupComplete;
            
            window.eventBus.emit('auth:status-changed', {
                isAuthenticated: this.isAuthenticated,
                setupComplete: this.setupComplete
            });
            
        } catch (error) {
            console.error('Auth check failed:', error);
            this.isAuthenticated = false;
            this.setupComplete = false;
        } finally {
            this.checkingAuth = false;
        }
    }

    /**
     * Setup event listeners for auth forms
     */
    setupEventListeners() {
        // Setup form
        const setupForm = document.getElementById('setup-form');
        if (setupForm) {
            setupForm.addEventListener('submit', this.handleSetup);
        }

        // Login form
        const loginForm = document.getElementById('login-form');
        if (loginForm) {
            loginForm.addEventListener('submit', this.handleLogin);
        }

        // Logout button
        const logoutLink = document.getElementById('logout-link');
        if (logoutLink) {
            logoutLink.addEventListener('click', this.handleLogout);
        }

        // Recovery key actions
        const copyRecoveryBtn = document.getElementById('copy-recovery-key');
        if (copyRecoveryBtn) {
            copyRecoveryBtn.addEventListener('click', this.handleCopyRecoveryKey);
        }

        const continueBtn = document.getElementById('continue-to-app');
        if (continueBtn) {
            continueBtn.addEventListener('click', () => {
                this.hideAuthScreens();
                this.showMainApp();
            });
        }

        // Forgot password link
        const forgotPasswordLink = document.getElementById('forgot-password-link');
        if (forgotPasswordLink) {
            forgotPasswordLink.addEventListener('click', this.handleForgotPassword);
        }
    }

    /**
     * Handle authentication setup
     */
    async handleSetup(event) {
        event.preventDefault();
        
        const form = event.target;
        const formData = new FormData(form);
        const password = formData.get('password') || document.getElementById('setup-password').value;
        const confirmPassword = formData.get('confirmPassword') || document.getElementById('setup-confirm').value;
        
        // Validate passwords
        if (password !== confirmPassword) {
            window.ui.showToast('Passwords do not match', 'error');
            return;
        }
        
        if (password.length < 8) {
            window.ui.showToast('Password must be at least 8 characters long', 'error');
            return;
        }

        const submitBtn = form.querySelector('button[type="submit"]');
        const originalContent = submitBtn.innerHTML;
        
        try {
            window.utils.showLoading(submitBtn, 'Setting up...');
            
            const response = await window.api.setupAuth(password, confirmPassword);
            
            if (response.success) {
                // Show recovery key
                this.showRecoveryKey(response.recoveryKey);
                this.setupComplete = true;
                this.isAuthenticated = true;
                
                window.ui.showToast('Authentication setup successful!', 'success');
                window.eventBus.emit('auth:setup-complete');
            }
            
        } catch (error) {
            console.error('Setup error:', error);
            window.ui.showToast(error.message || 'Setup failed', 'error');
        } finally {
            window.utils.hideLoading(submitBtn, originalContent);
        }
    }

    /**
     * Handle user login
     */
    async handleLogin(event) {
        event.preventDefault();
        
        const form = event.target;
        const formData = new FormData(form);
        const password = formData.get('password') || document.getElementById('login-password').value;
        
        if (!password) {
            window.ui.showToast('Please enter your password', 'error');
            return;
        }

        const submitBtn = form.querySelector('button[type="submit"]');
        const originalContent = submitBtn.innerHTML;
        
        try {
            window.utils.showLoading(submitBtn, 'Signing in...');
            
            const response = await window.api.login(password);
            
            if (response.success) {
                this.isAuthenticated = true;
                this.hideAuthScreens();
                this.showMainApp();
                
                window.ui.showToast('Login successful!', 'success');
                window.eventBus.emit('auth:login-success');
                
                // Clear the form
                form.reset();
            }
            
        } catch (error) {
            console.error('Login error:', error);
            
            let errorMessage = error.message || 'Login failed';
            
            // Show specific error messages
            if (error.data && error.data.attemptsRemaining !== undefined) {
                errorMessage += `. ${error.data.attemptsRemaining} attempts remaining.`;
            }
            
            window.ui.showToast(errorMessage, 'error');
            
            // Clear password field on error
            document.getElementById('login-password').value = '';
            document.getElementById('login-password').focus();
        } finally {
            window.utils.hideLoading(submitBtn, originalContent);
        }
    }

    /**
     * Handle user logout
     */
    async handleLogout(event) {
        event.preventDefault();
        
        try {
            await window.api.logout();
            
            this.isAuthenticated = false;
            this.showLoginScreen();
            this.hideMainApp();
            
            window.ui.showToast('Logged out successfully', 'info');
            window.eventBus.emit('auth:logout');
            
            // Clear any cached data
            window.api.clearCache();
            
        } catch (error) {
            console.error('Logout error:', error);
            window.ui.showToast('Logout failed', 'error');
        }
    }

    /**
     * Show recovery key to user
     */
    showRecoveryKey(recoveryKey) {
        const recoveryKeySection = document.getElementById('recovery-key');
        const recoveryKeyText = document.getElementById('recovery-key-text');
        const setupForm = document.getElementById('setup-form');
        
        if (recoveryKeySection && recoveryKeyText) {
            recoveryKeyText.textContent = recoveryKey;
            setupForm.style.display = 'none';
            recoveryKeySection.classList.remove('hidden');
        }
    }

    /**
     * Handle copy recovery key
     */
    async handleCopyRecoveryKey(event) {
        const recoveryKeyText = document.getElementById('recovery-key-text');
        
        if (recoveryKeyText) {
            const success = await window.utils.copyToClipboard(recoveryKeyText.textContent);
            
            if (success) {
                window.ui.showToast('Recovery key copied to clipboard', 'success');
                
                // Update button text temporarily
                const btn = event.target;
                const originalText = btn.innerHTML;
                btn.innerHTML = '<i class="fas fa-check"></i> Copied!';
                
                setTimeout(() => {
                    btn.innerHTML = originalText;
                }, 2000);
            } else {
                window.ui.showToast('Failed to copy recovery key', 'error');
            }
        }
    }

    /**
     * Handle forgot password
     */
    handleForgotPassword(event) {
        event.preventDefault();
        
        // Show password reset modal
        window.ui.showModal('password-reset', {
            title: 'Reset Password',
            content: this.createPasswordResetForm(),
            actions: [
                {
                    text: 'Cancel',
                    class: 'btn-secondary',
                    action: () => window.ui.hideModal()
                },
                {
                    text: 'Reset Password',
                    class: 'btn-primary',
                    action: () => this.handlePasswordReset()
                }
            ]
        });
    }

    /**
     * Create password reset form
     */
    createPasswordResetForm() {
        return `
            <form id="password-reset-form">
                <div class="form-group">
                    <label for="recovery-key-input">Recovery Key</label>
                    <input type="text" id="recovery-key-input" required 
                           placeholder="Enter your recovery key">
                </div>
                
                <div class="form-group">
                    <label for="new-password-input">New Password</label>
                    <input type="password" id="new-password-input" required minlength="8"
                           placeholder="Enter new password (min 8 characters)">
                </div>
                
                <div class="form-group">
                    <label for="confirm-new-password-input">Confirm New Password</label>
                    <input type="password" id="confirm-new-password-input" required minlength="8"
                           placeholder="Confirm new password">
                </div>
            </form>
        `;
    }

    /**
     * Handle password reset
     */
    async handlePasswordReset() {
        const recoveryKey = document.getElementById('recovery-key-input').value;
        const newPassword = document.getElementById('new-password-input').value;
        const confirmPassword = document.getElementById('confirm-new-password-input').value;
        
        if (!recoveryKey || !newPassword || !confirmPassword) {
            window.ui.showToast('Please fill in all fields', 'error');
            return;
        }
        
        if (newPassword !== confirmPassword) {
            window.ui.showToast('Passwords do not match', 'error');
            return;
        }
        
        if (newPassword.length < 8) {
            window.ui.showToast('Password must be at least 8 characters long', 'error');
            return;
        }
        
        try {
            const response = await window.api.resetPassword(recoveryKey, newPassword, confirmPassword);
            
            if (response.success) {
                window.ui.hideModal();
                window.ui.showToast('Password reset successful!', 'success');
                
                // Show new recovery key
                window.ui.showModal('new-recovery-key', {
                    title: 'New Recovery Key',
                    content: `
                        <div class="alert alert-warning">
                            <i class="fas fa-key"></i>
                            <strong>Important:</strong> Save this new recovery key in a safe place.
                        </div>
                        <div class="recovery-key-display">
                            <code>${response.newRecoveryKey}</code>
                            <button type="button" class="btn btn-secondary" onclick="window.utils.copyToClipboard('${response.newRecoveryKey}')">
                                <i class="fas fa-copy"></i>
                                Copy
                            </button>
                        </div>
                    `,
                    actions: [
                        {
                            text: 'I have saved the key',
                            class: 'btn-primary',
                            action: () => {
                                window.ui.hideModal();
                                this.showLoginScreen();
                            }
                        }
                    ]
                });
                
                // Force logout
                this.isAuthenticated = false;
            }
            
        } catch (error) {
            console.error('Password reset error:', error);
            window.ui.showToast(error.message || 'Password reset failed', 'error');
        }
    }

    /**
     * Handle authentication required event
     */
    handleAuthRequired() {
        this.isAuthenticated = false;
        this.showLoginScreen();
        this.hideMainApp();
        window.ui.showToast('Please log in to continue', 'warning');
    }

    /**
     * Handle forbidden access event
     */
    handleAuthForbidden() {
        window.ui.showToast('Access denied', 'error');
    }

    /**
     * Update UI based on authentication state
     */
    updateUI() {
        if (!this.setupComplete) {
            this.showSetupScreen();
        } else if (!this.isAuthenticated) {
            this.showLoginScreen();
        } else {
            this.showMainApp();
        }
        
        this.hideLoadingScreen();
    }

    /**
     * Show/hide different screens
     */
    showLoadingScreen() {
        document.getElementById('loading-screen').classList.remove('hidden');
    }

    hideLoadingScreen() {
        document.getElementById('loading-screen').classList.add('hidden');
    }

    showSetupScreen() {
        this.hideAllScreens();
        document.getElementById('auth-setup').classList.remove('hidden');
    }

    showLoginScreen() {
        this.hideAllScreens();
        document.getElementById('auth-login').classList.remove('hidden');
    }

    showMainApp() {
        this.hideAllScreens();
        document.getElementById('main-app').classList.remove('hidden');
    }

    hideMainApp() {
        document.getElementById('main-app').classList.add('hidden');
    }

    hideAuthScreens() {
        document.getElementById('auth-setup').classList.add('hidden');
        document.getElementById('auth-login').classList.add('hidden');
    }

    hideAllScreens() {
        document.getElementById('loading-screen').classList.add('hidden');
        document.getElementById('auth-setup').classList.add('hidden');
        document.getElementById('auth-login').classList.add('hidden');
        document.getElementById('main-app').classList.add('hidden');
    }

    /**
     * Get current authentication state
     */
    getAuthState() {
        return {
            isAuthenticated: this.isAuthenticated,
            setupComplete: this.setupComplete
        };
    }
}

// Create global auth manager instance
window.auth = new AuthManager();

// Export for use in other modules
window.AuthManager = AuthManager;