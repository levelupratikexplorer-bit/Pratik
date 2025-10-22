// Main application entry point for Secure Smart Notebook

class SecureSmartNotebook {
    constructor() {
        this.initialized = false;
        this.modules = {
            auth: window.auth,
            ui: window.ui,
            notes: window.notes,
            editor: window.editor,
            api: window.api
        };
        
        // Application state
        this.state = {
            isOnline: navigator.onLine,
            lastSyncTime: null,
            unsavedChanges: false
        };
        
        // Bind methods
        this.init = this.init.bind(this);
        this.handleOnlineStatus = this.handleOnlineStatus.bind(this);
        this.handleBeforeUnload = this.handleBeforeUnload.bind(this);
        this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
    }

    /**
     * Initialize the application
     */
    async init() {
        if (this.initialized) return;

        try {
            console.log('🚀 Initializing Secure Smart Notebook...');
            
            // Show loading screen
            this.showLoadingScreen();
            
            // Initialize modules in order
            await this.initializeModules();
            
            // Setup global event listeners
            this.setupGlobalEventListeners();
            
            // Setup application-level features
            this.setupApplicationFeatures();
            
            // Check authentication and load initial data
            await this.startApplication();
            
            this.initialized = true;
            console.log('✅ Secure Smart Notebook initialized successfully');
            
        } catch (error) {
            console.error('❌ Failed to initialize application:', error);
            this.handleInitializationError(error);
        }
    }

    /**
     * Initialize all modules
     */
    async initializeModules() {
        const initOrder = ['ui', 'auth', 'editor', 'notes'];
        
        for (const moduleName of initOrder) {
            const module = this.modules[moduleName];
            if (module && typeof module.init === 'function') {
                console.log(`Initializing ${moduleName} module...`);
                await module.init();
            }
        }
    }

    /**
     * Setup global event listeners
     */
    setupGlobalEventListeners() {
        // Online/offline status
        window.addEventListener('online', this.handleOnlineStatus);
        window.addEventListener('offline', this.handleOnlineStatus);
        
        // Before unload (warn about unsaved changes)
        window.addEventListener('beforeunload', this.handleBeforeUnload);
        
        // Visibility change (auto-save when tab becomes hidden)
        document.addEventListener('visibilitychange', this.handleVisibilityChange);
        
        // Global error handling
        window.addEventListener('error', this.handleGlobalError.bind(this));
        window.addEventListener('unhandledrejection', this.handleUnhandledRejection.bind(this));
        
        // Application events
        window.eventBus.on('auth:status-changed', this.handleAuthStatusChange.bind(this));
        window.eventBus.on('note:updated', this.handleNoteUpdated.bind(this));
        window.eventBus.on('api:server-error', this.handleServerError.bind(this));
    }

    /**
     * Setup application-level features
     */
    setupApplicationFeatures() {
        // Auto-save interval
        this.setupAutoSave();
        
        // Keyboard shortcuts
        this.setupGlobalKeyboardShortcuts();
        
        // Context menus
        this.setupContextMenus();
        
        // Drag and drop
        this.setupDragAndDrop();
        
        // Service worker (for future offline support)
        this.setupServiceWorker();
    }

    /**
     * Start the main application
     */
    async startApplication() {
        // Check authentication status
        await this.modules.auth.checkAuthStatus();
        
        // Initialize UI based on auth state
        this.modules.auth.updateUI();
        
        // If authenticated, load notes
        const authState = this.modules.auth.getAuthState();
        if (authState.isAuthenticated) {
            await this.modules.notes.init();
        }
    }

    /**
     * Setup auto-save functionality
     */
    setupAutoSave() {
        // Auto-save every 30 seconds if there are unsaved changes
        setInterval(() => {
            if (this.state.unsavedChanges && this.modules.notes.currentNote) {
                this.modules.notes.saveCurrentNote(true);
            }
        }, 30000);
    }

    /**
     * Setup global keyboard shortcuts
     */
    setupGlobalKeyboardShortcuts() {
        document.addEventListener('keydown', (event) => {
            // Only handle shortcuts when not in input fields
            const activeElement = document.activeElement;
            const isInputField = activeElement && (
                activeElement.tagName === 'INPUT' ||
                activeElement.tagName === 'TEXTAREA' ||
                activeElement.contentEditable === 'true'
            );

            if (event.ctrlKey || event.metaKey) {
                switch (event.key) {
                    case ',':
                        if (!isInputField) {
                            event.preventDefault();
                            this.showSettings();
                        }
                        break;
                    case '/':
                        if (!isInputField) {
                            event.preventDefault();
                            this.showHelp();
                        }
                        break;
                }
            }
            
            // Escape key actions
            if (event.key === 'Escape') {
                if (this.modules.ui.activeModal) {
                    this.modules.ui.hideModal();
                } else if (window.innerWidth <= 768) {
                    // Close sidebar on mobile
                    const sidebar = document.getElementById('sidebar');
                    if (sidebar && sidebar.classList.contains('open')) {
                        this.modules.ui.toggleSidebar();
                    }
                }
            }
        });
    }

    /**
     * Setup context menus
     */
    setupContextMenus() {
        // Disable right-click context menu on note items for custom actions
        document.addEventListener('contextmenu', (event) => {
            const noteItem = event.target.closest('.note-item');
            if (noteItem) {
                event.preventDefault();
                this.showNoteContextMenu(event, noteItem.dataset.noteId);
            }
        });
    }

    /**
     * Setup drag and drop
     */
    setupDragAndDrop() {
        // Prevent default drag behaviors
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            document.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
            });
        });

        // Handle file drops (for future file attachment support)
        document.addEventListener('drop', (event) => {
            const files = Array.from(event.dataTransfer.files);
            if (files.length > 0) {
                this.handleFilesDrop(files);
            }
        });
    }

    /**
     * Setup service worker for offline support
     */
    setupServiceWorker() {
        if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
            navigator.serviceWorker.register('/sw.js')
                .then(registration => {
                    console.log('Service Worker registered:', registration);
                })
                .catch(error => {
                    console.log('Service Worker registration failed:', error);
                });
        }
    }

    /**
     * Handle online/offline status changes
     */
    handleOnlineStatus() {
        this.state.isOnline = navigator.onLine;
        
        if (this.state.isOnline) {
            this.modules.ui.showToast('Back online', 'success', 3000);
            // Sync any pending changes
            this.syncPendingChanges();
        } else {
            this.modules.ui.showToast('You are offline', 'warning', 5000);
        }
        
        window.eventBus.emit('app:online-status-changed', this.state.isOnline);
    }

    /**
     * Handle before unload event
     */
    handleBeforeUnload(event) {
        if (this.state.unsavedChanges) {
            event.preventDefault();
            event.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
            return event.returnValue;
        }
    }

    /**
     * Handle visibility change
     */
    handleVisibilityChange() {
        if (document.hidden) {
            // Tab is hidden, auto-save current note
            if (this.modules.notes.currentNote && this.state.unsavedChanges) {
                this.modules.notes.saveCurrentNote(true);
            }
        } else {
            // Tab is visible, check for updates
            this.checkForUpdates();
        }
    }

    /**
     * Handle global errors
     */
    handleGlobalError(event) {
        console.error('Global error:', event.error);
        this.modules.ui.showToast('An unexpected error occurred', 'error');
    }

    /**
     * Handle unhandled promise rejections
     */
    handleUnhandledRejection(event) {
        console.error('Unhandled promise rejection:', event.reason);
        this.modules.ui.showToast('An error occurred while processing your request', 'error');
    }

    /**
     * Handle authentication status changes
     */
    handleAuthStatusChange(authState) {
        if (authState.isAuthenticated) {
            // User logged in, initialize notes
            this.modules.notes.init();
        } else {
            // User logged out, clear data
            this.modules.notes.clearData();
            this.state.unsavedChanges = false;
        }
    }

    /**
     * Handle note updates
     */
    handleNoteUpdated(note) {
        this.state.unsavedChanges = false;
        this.state.lastSyncTime = new Date();
    }

    /**
     * Handle server errors
     */
    handleServerError(error) {
        console.error('Server error:', error);
        this.modules.ui.showToast('Server error. Please try again later.', 'error');
    }

    /**
     * Handle initialization errors
     */
    handleInitializationError(error) {
        document.body.innerHTML = `
            <div style="display: flex; align-items: center; justify-content: center; height: 100vh; flex-direction: column; font-family: Inter, sans-serif;">
                <div style="text-align: center; max-width: 500px; padding: 2rem;">
                    <i class="fas fa-exclamation-triangle" style="font-size: 3rem; color: #ef4444; margin-bottom: 1rem;"></i>
                    <h1 style="color: #1e293b; margin-bottom: 1rem;">Failed to Load</h1>
                    <p style="color: #64748b; margin-bottom: 2rem;">
                        Sorry, we couldn't load the Secure Smart Notebook. Please refresh the page and try again.
                    </p>
                    <button onclick="window.location.reload()" style="
                        background: #3b82f6; 
                        color: white; 
                        border: none; 
                        padding: 0.75rem 1.5rem; 
                        border-radius: 0.5rem; 
                        cursor: pointer;
                        font-size: 0.875rem;
                    ">
                        Refresh Page
                    </button>
                </div>
            </div>
        `;
    }

    /**
     * Show loading screen
     */
    showLoadingScreen() {
        const loadingScreen = document.getElementById('loading-screen');
        if (loadingScreen) {
            loadingScreen.classList.remove('hidden');
        }
    }

    /**
     * Show settings modal
     */
    showSettings() {
        this.modules.ui.showModal('settings', {
            title: 'Settings',
            content: this.createSettingsContent(),
            size: 'large'
        });
    }

    /**
     * Create settings content
     */
    createSettingsContent() {
        const editorSettings = this.modules.editor.getSettings();
        const uiState = this.modules.ui.getState();
        
        return `
            <div class="settings-content">
                <div class="settings-section">
                    <h4>Appearance</h4>
                    <div class="form-group">
                        <label>Theme</label>
                        <select id="theme-setting">
                            <option value="light" ${uiState.theme === 'light' ? 'selected' : ''}>Light</option>
                            <option value="dark" ${uiState.theme === 'dark' ? 'selected' : ''}>Dark</option>
                        </select>
                    </div>
                </div>
                
                <div class="settings-section">
                    <h4>Editor</h4>
                    <div class="form-group">
                        <label>Font Size</label>
                        <select id="font-size-setting">
                            <option value="12" ${editorSettings.fontSize === 12 ? 'selected' : ''}>12px</option>
                            <option value="14" ${editorSettings.fontSize === 14 ? 'selected' : ''}>14px</option>
                            <option value="16" ${editorSettings.fontSize === 16 ? 'selected' : ''}>16px</option>
                            <option value="18" ${editorSettings.fontSize === 18 ? 'selected' : ''}>18px</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Font Family</label>
                        <select id="font-family-setting">
                            <option value="Inter" ${editorSettings.fontFamily === 'Inter' ? 'selected' : ''}>Inter</option>
                            <option value="Georgia" ${editorSettings.fontFamily === 'Georgia' ? 'selected' : ''}>Georgia</option>
                            <option value="JetBrains Mono" ${editorSettings.fontFamily === 'JetBrains Mono' ? 'selected' : ''}>JetBrains Mono</option>
                        </select>
                    </div>
                </div>
                
                <div class="settings-section">
                    <h4>Data</h4>
                    <div class="form-group">
                        <button type="button" class="btn btn-secondary" onclick="window.app.exportAllNotes()">
                            <i class="fas fa-download"></i>
                            Export All Notes
                        </button>
                    </div>
                    <div class="form-group">
                        <button type="button" class="btn btn-secondary" onclick="window.app.showChangePassword()">
                            <i class="fas fa-key"></i>
                            Change Password
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Show help modal
     */
    showHelp() {
        this.modules.ui.showModal('help', {
            title: 'Help & Shortcuts',
            content: this.createHelpContent(),
            size: 'large'
        });
    }

    /**
     * Create help content
     */
    createHelpContent() {
        return `
            <div class="help-content">
                <div class="help-section">
                    <h4>Keyboard Shortcuts</h4>
                    <div class="shortcuts-list">
                        <div class="shortcut-item">
                            <kbd>Ctrl + N</kbd>
                            <span>Create new note</span>
                        </div>
                        <div class="shortcut-item">
                            <kbd>Ctrl + S</kbd>
                            <span>Save current note</span>
                        </div>
                        <div class="shortcut-item">
                            <kbd>Ctrl + F</kbd>
                            <span>Search notes</span>
                        </div>
                        <div class="shortcut-item">
                            <kbd>Ctrl + B</kbd>
                            <span>Bold text</span>
                        </div>
                        <div class="shortcut-item">
                            <kbd>Ctrl + I</kbd>
                            <span>Italic text</span>
                        </div>
                        <div class="shortcut-item">
                            <kbd>Esc</kbd>
                            <span>Close modal or sidebar</span>
                        </div>
                    </div>
                </div>
                
                <div class="help-section">
                    <h4>Markdown Syntax</h4>
                    <div class="markdown-help">
                        <p><code># Heading 1</code></p>
                        <p><code>## Heading 2</code></p>
                        <p><code>**bold text**</code></p>
                        <p><code>*italic text*</code></p>
                        <p><code>[link text](url)</code></p>
                        <p><code>[[Note Title]]</code> - Link to another note</p>
                        <p><code>* List item</code></p>
                        <p><code>1. Numbered list</code></p>
                        <p><code>\`inline code\`</code></p>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Show note context menu
     */
    showNoteContextMenu(event, noteId) {
        // Implementation for custom context menu
        console.log('Context menu for note:', noteId);
    }

    /**
     * Handle files drop
     */
    handleFilesDrop(files) {
        console.log('Files dropped:', files);
        this.modules.ui.showToast('File attachments not yet supported', 'info');
    }

    /**
     * Sync pending changes
     */
    async syncPendingChanges() {
        // Implementation for syncing offline changes
        console.log('Syncing pending changes...');
    }

    /**
     * Check for updates
     */
    async checkForUpdates() {
        // Implementation for checking server updates
        console.log('Checking for updates...');
    }

    /**
     * Export all notes
     */
    async exportAllNotes() {
        try {
            this.modules.ui.showLoading('Preparing export...');
            
            const notes = this.modules.notes.notes;
            const exportData = {
                exportDate: new Date().toISOString(),
                notesCount: notes.length,
                notes: notes
            };
            
            const jsonData = JSON.stringify(exportData, null, 2);
            const filename = `secure-notebook-export-${new Date().toISOString().split('T')[0]}.json`;
            
            window.utils.downloadAsFile(jsonData, filename, 'application/json');
            
            this.modules.ui.hideLoading();
            this.modules.ui.showToast('Notes exported successfully', 'success');
            
        } catch (error) {
            console.error('Export failed:', error);
            this.modules.ui.hideLoading();
            this.modules.ui.showToast('Export failed', 'error');
        }
    }

    /**
     * Show change password modal
     */
    showChangePassword() {
        this.modules.ui.showModal('change-password', {
            title: 'Change Password',
            content: `
                <form id="change-password-form">
                    <div class="form-group">
                        <label for="current-password">Current Password</label>
                        <input type="password" id="current-password" required>
                    </div>
                    <div class="form-group">
                        <label for="new-password">New Password</label>
                        <input type="password" id="new-password" required minlength="8">
                    </div>
                    <div class="form-group">
                        <label for="confirm-new-password">Confirm New Password</label>
                        <input type="password" id="confirm-new-password" required minlength="8">
                    </div>
                </form>
            `,
            actions: [
                {
                    text: 'Cancel',
                    class: 'btn-secondary',
                    action: () => this.modules.ui.hideModal()
                },
                {
                    text: 'Change Password',
                    class: 'btn-primary',
                    action: () => this.handleChangePassword()
                }
            ]
        });
    }

    /**
     * Handle password change
     */
    async handleChangePassword() {
        const currentPassword = document.getElementById('current-password').value;
        const newPassword = document.getElementById('new-password').value;
        const confirmPassword = document.getElementById('confirm-new-password').value;

        if (!currentPassword || !newPassword || !confirmPassword) {
            this.modules.ui.showToast('Please fill in all fields', 'error');
            return;
        }

        if (newPassword !== confirmPassword) {
            this.modules.ui.showToast('New passwords do not match', 'error');
            return;
        }

        if (newPassword.length < 8) {
            this.modules.ui.showToast('New password must be at least 8 characters', 'error');
            return;
        }

        try {
            await this.modules.api.changePassword(currentPassword, newPassword, confirmPassword);
            this.modules.ui.hideModal();
            this.modules.ui.showToast('Password changed successfully', 'success');
        } catch (error) {
            console.error('Password change failed:', error);
            this.modules.ui.showToast(error.message || 'Password change failed', 'error');
        }
    }

    /**
     * Get application state
     */
    getState() {
        return {
            ...this.state,
            initialized: this.initialized,
            modules: Object.keys(this.modules).reduce((acc, key) => {
                const module = this.modules[key];
                acc[key] = module.getState ? module.getState() : 'no-state';
                return acc;
            }, {})
        };
    }
}

// Initialize application when DOM is loaded
document.addEventListener('DOMContentLoaded', async () => {
    // Create global app instance
    window.app = new SecureSmartNotebook();
    
    // Initialize the application
    await window.app.init();
});

// Export for use in other modules
window.SecureSmartNotebook = SecureSmartNotebook;