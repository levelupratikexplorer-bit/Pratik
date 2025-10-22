// UI management module for Secure Smart Notebook

class UIManager {
    constructor() {
        this.activeToasts = new Set();
        this.activeModal = null;
        this.sidebarOpen = true;
        
        // Theme management
        this.currentTheme = window.utils.getThemePreference();
        this.applyTheme(this.currentTheme);
        
        // Bind methods
        this.showToast = this.showToast.bind(this);
        this.hideToast = this.hideToast.bind(this);
        this.showModal = this.showModal.bind(this);
        this.hideModal = this.hideModal.bind(this);
        this.toggleSidebar = this.toggleSidebar.bind(this);
        this.toggleTheme = this.toggleTheme.bind(this);
    }

    /**
     * Initialize UI manager
     */
    init() {
        this.setupEventListeners();
        this.setupKeyboardShortcuts();
        this.updateThemeToggle();
    }

    /**
     * Setup global event listeners
     */
    setupEventListeners() {
        // Sidebar toggle
        const sidebarToggle = document.getElementById('sidebar-toggle');
        if (sidebarToggle) {
            sidebarToggle.addEventListener('click', this.toggleSidebar);
        }

        // Theme toggle
        const themeToggle = document.getElementById('theme-toggle');
        if (themeToggle) {
            themeToggle.addEventListener('click', this.toggleTheme);
        }

        // Modal overlay click to close
        const modalOverlay = document.getElementById('modal-overlay');
        if (modalOverlay) {
            modalOverlay.addEventListener('click', (event) => {
                if (event.target === modalOverlay) {
                    this.hideModal();
                }
            });
        }

        // Escape key to close modal
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && this.activeModal) {
                this.hideModal();
            }
        });

        // Dropdown menus
        this.setupDropdowns();

        // Responsive sidebar
        this.setupResponsiveSidebar();
    }

    /**
     * Setup keyboard shortcuts
     */
    setupKeyboardShortcuts() {
        document.addEventListener('keydown', (event) => {
            // Check if user is typing in an input field
            const activeElement = document.activeElement;
            const isInputField = activeElement && (
                activeElement.tagName === 'INPUT' ||
                activeElement.tagName === 'TEXTAREA' ||
                activeElement.contentEditable === 'true'
            );

            // Global shortcuts (work even in input fields)
            if (event.ctrlKey || event.metaKey) {
                switch (event.key) {
                    case 's':
                        event.preventDefault();
                        window.eventBus.emit('shortcut:save');
                        break;
                    case 'n':
                        event.preventDefault();
                        window.eventBus.emit('shortcut:new-note');
                        break;
                    case 'f':
                        if (!isInputField) {
                            event.preventDefault();
                            window.eventBus.emit('shortcut:search');
                        }
                        break;
                    case 'p':
                        event.preventDefault();
                        window.eventBus.emit('shortcut:export');
                        break;
                }
            }

            // Non-input shortcuts
            if (!isInputField) {
                switch (event.key) {
                    case '/':
                        event.preventDefault();
                        window.eventBus.emit('shortcut:search');
                        break;
                    case 'Escape':
                        window.eventBus.emit('shortcut:escape');
                        break;
                }
            }
        });
    }

    /**
     * Setup dropdown menus
     */
    setupDropdowns() {
        const dropdowns = document.querySelectorAll('.dropdown');
        
        dropdowns.forEach(dropdown => {
            const trigger = dropdown.querySelector('button');
            const menu = dropdown.querySelector('.dropdown-menu');
            
            if (trigger && menu) {
                trigger.addEventListener('click', (event) => {
                    event.stopPropagation();
                    
                    // Close other dropdowns
                    dropdowns.forEach(other => {
                        if (other !== dropdown) {
                            other.classList.remove('active');
                        }
                    });
                    
                    dropdown.classList.toggle('active');
                });
            }
        });

        // Close dropdowns when clicking outside
        document.addEventListener('click', () => {
            dropdowns.forEach(dropdown => {
                dropdown.classList.remove('active');
            });
        });
    }

    /**
     * Setup responsive sidebar behavior
     */
    setupResponsiveSidebar() {
        const mediaQuery = window.matchMedia('(max-width: 768px)');
        
        const handleMediaChange = (e) => {
            const sidebar = document.getElementById('sidebar');
            if (e.matches) {
                // Mobile: sidebar should be closed by default
                sidebar.classList.remove('open');
                this.sidebarOpen = false;
            } else {
                // Desktop: sidebar should be open by default
                sidebar.classList.add('open');
                this.sidebarOpen = true;
            }
        };

        mediaQuery.addListener(handleMediaChange);
        handleMediaChange(mediaQuery);
    }

    /**
     * Show toast notification
     */
    showToast(message, type = 'info', duration = 5000) {
        const toastContainer = document.getElementById('toast-container');
        if (!toastContainer) return;

        const toastId = window.utils.generateId();
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.setAttribute('data-toast-id', toastId);

        const icon = this.getToastIcon(type);
        
        toast.innerHTML = `
            <i class="${icon}"></i>
            <div class="toast-content">
                <div class="toast-message">${window.utils.escapeHtml(message)}</div>
            </div>
            <button class="toast-close" onclick="window.ui.hideToast('${toastId}')">
                <i class="fas fa-times"></i>
            </button>
        `;

        toastContainer.appendChild(toast);
        this.activeToasts.add(toastId);

        // Animate in
        window.utils.animateIn(toast, 'slideInRight');

        // Auto-hide after duration
        if (duration > 0) {
            setTimeout(() => {
                this.hideToast(toastId);
            }, duration);
        }

        return toastId;
    }

    /**
     * Hide toast notification
     */
    hideToast(toastId) {
        const toast = document.querySelector(`[data-toast-id="${toastId}"]`);
        if (!toast) return;

        toast.style.animation = 'slideOutRight 0.3s ease-out';
        
        toast.addEventListener('animationend', () => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
            this.activeToasts.delete(toastId);
        }, { once: true });
    }

    /**
     * Get icon for toast type
     */
    getToastIcon(type) {
        const icons = {
            info: 'fas fa-info-circle',
            success: 'fas fa-check-circle',
            warning: 'fas fa-exclamation-triangle',
            error: 'fas fa-exclamation-circle'
        };
        return icons[type] || icons.info;
    }

    /**
     * Show modal dialog
     */
    showModal(id, options = {}) {
        const modalOverlay = document.getElementById('modal-overlay');
        if (!modalOverlay) return;

        const {
            title = 'Modal',
            content = '',
            actions = [],
            size = 'medium',
            closable = true
        } = options;

        const modal = document.createElement('div');
        modal.className = `modal modal-${size}`;
        modal.setAttribute('data-modal-id', id);

        const actionsHtml = actions.map(action => `
            <button class="btn ${action.class || 'btn-secondary'}" 
                    onclick="${action.action ? `(${action.action.toString()})()` : 'window.ui.hideModal()'}">
                ${action.text}
            </button>
        `).join('');

        modal.innerHTML = `
            <div class="modal-header">
                <h3 class="modal-title">${window.utils.escapeHtml(title)}</h3>
                ${closable ? `
                    <button class="modal-close" onclick="window.ui.hideModal()">
                        <i class="fas fa-times"></i>
                    </button>
                ` : ''}
            </div>
            <div class="modal-body">
                ${content}
            </div>
            ${actions.length > 0 ? `
                <div class="modal-footer">
                    ${actionsHtml}
                </div>
            ` : ''}
        `;

        // Clear existing modal
        modalOverlay.innerHTML = '';
        modalOverlay.appendChild(modal);
        modalOverlay.classList.add('active');

        this.activeModal = id;

        // Focus first input if exists
        setTimeout(() => {
            const firstInput = modal.querySelector('input, textarea, select');
            if (firstInput) {
                firstInput.focus();
            }
        }, 100);

        return modal;
    }

    /**
     * Hide modal dialog
     */
    hideModal() {
        const modalOverlay = document.getElementById('modal-overlay');
        if (!modalOverlay) return;

        modalOverlay.classList.remove('active');
        
        setTimeout(() => {
            modalOverlay.innerHTML = '';
            this.activeModal = null;
        }, 300);
    }

    /**
     * Show confirmation dialog
     */
    showConfirm(message, title = 'Confirm', options = {}) {
        return new Promise((resolve) => {
            const {
                confirmText = 'Confirm',
                cancelText = 'Cancel',
                type = 'warning'
            } = options;

            this.showModal('confirm', {
                title,
                content: `
                    <div class="alert alert-${type}">
                        <i class="${this.getToastIcon(type)}"></i>
                        ${window.utils.escapeHtml(message)}
                    </div>
                `,
                actions: [
                    {
                        text: cancelText,
                        class: 'btn-secondary',
                        action: () => {
                            this.hideModal();
                            resolve(false);
                        }
                    },
                    {
                        text: confirmText,
                        class: type === 'danger' ? 'btn-danger' : 'btn-primary',
                        action: () => {
                            this.hideModal();
                            resolve(true);
                        }
                    }
                ]
            });
        });
    }

    /**
     * Show loading overlay
     */
    showLoading(message = 'Loading...') {
        const loadingId = 'loading-overlay';
        
        this.showModal(loadingId, {
            title: '',
            content: `
                <div class="text-center">
                    <div class="loading-spinner" style="font-size: 2rem; margin-bottom: 1rem;">
                        <i class="fas fa-spinner fa-spin"></i>
                    </div>
                    <p>${window.utils.escapeHtml(message)}</p>
                </div>
            `,
            closable: false
        });

        return loadingId;
    }

    /**
     * Hide loading overlay
     */
    hideLoading() {
        this.hideModal();
    }

    /**
     * Toggle sidebar
     */
    toggleSidebar() {
        const sidebar = document.getElementById('sidebar');
        if (!sidebar) return;

        this.sidebarOpen = !this.sidebarOpen;
        
        if (this.sidebarOpen) {
            sidebar.classList.add('open');
        } else {
            sidebar.classList.remove('open');
        }

        // Save preference
        window.utils.storage.set('sidebarOpen', this.sidebarOpen);
        
        window.eventBus.emit('sidebar:toggled', this.sidebarOpen);
    }

    /**
     * Toggle theme
     */
    toggleTheme() {
        this.currentTheme = window.utils.toggleTheme();
        this.updateThemeToggle();
        window.eventBus.emit('theme:changed', this.currentTheme);
    }

    /**
     * Apply theme
     */
    applyTheme(theme) {
        document.body.className = `theme-${theme}`;
        this.currentTheme = theme;
    }

    /**
     * Update theme toggle button
     */
    updateThemeToggle() {
        const themeToggle = document.getElementById('theme-toggle');
        if (!themeToggle) return;

        const icon = themeToggle.querySelector('i');
        if (icon) {
            if (this.currentTheme === 'dark') {
                icon.className = 'fas fa-sun';
                themeToggle.title = 'Switch to light theme';
            } else {
                icon.className = 'fas fa-moon';
                themeToggle.title = 'Switch to dark theme';
            }
        }
    }

    /**
     * Show progress bar
     */
    showProgress(progress = 0) {
        let progressBar = document.getElementById('global-progress');
        
        if (!progressBar) {
            progressBar = document.createElement('div');
            progressBar.id = 'global-progress';
            progressBar.className = 'progress';
            progressBar.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 3px;
                z-index: 10001;
                background-color: var(--bg-tertiary);
            `;
            
            const bar = document.createElement('div');
            bar.className = 'progress-bar';
            bar.style.cssText = `
                height: 100%;
                background-color: var(--primary-color);
                transition: width 0.3s ease;
                width: 0%;
            `;
            
            progressBar.appendChild(bar);
            document.body.appendChild(progressBar);
        }

        const bar = progressBar.querySelector('.progress-bar');
        if (bar) {
            bar.style.width = `${Math.max(0, Math.min(100, progress))}%`;
        }

        if (progress >= 100) {
            setTimeout(() => {
                this.hideProgress();
            }, 500);
        }
    }

    /**
     * Hide progress bar
     */
    hideProgress() {
        const progressBar = document.getElementById('global-progress');
        if (progressBar) {
            progressBar.style.opacity = '0';
            setTimeout(() => {
                if (progressBar.parentNode) {
                    progressBar.parentNode.removeChild(progressBar);
                }
            }, 300);
        }
    }

    /**
     * Create skeleton loading elements
     */
    createSkeletonLoader(container, type = 'notes') {
        if (!container) return;

        const skeletonHtml = {
            notes: `
                <div class="skeleton-loader">
                    ${Array(5).fill().map(() => `
                        <div class="note-item">
                            <div class="skeleton skeleton-text" style="width: 80%; margin-bottom: 0.5rem;"></div>
                            <div class="skeleton skeleton-text skeleton-text-sm" style="width: 100%; margin-bottom: 0.5rem;"></div>
                            <div class="skeleton skeleton-text skeleton-text-sm" style="width: 60%;"></div>
                        </div>
                    `).join('')}
                </div>
            `,
            stats: `
                <div class="skeleton-loader">
                    <div class="skeleton skeleton-text" style="width: 100px; height: 2rem; margin-bottom: 0.5rem;"></div>
                    <div class="skeleton skeleton-text skeleton-text-sm" style="width: 150px;"></div>
                </div>
            `
        };

        container.innerHTML = skeletonHtml[type] || skeletonHtml.notes;
    }

    /**
     * Remove skeleton loader
     */
    removeSkeletonLoader(container) {
        if (!container) return;
        
        const skeleton = container.querySelector('.skeleton-loader');
        if (skeleton) {
            skeleton.remove();
        }
    }

    /**
     * Animate element
     */
    animate(element, animation, duration = 300) {
        if (!element) return Promise.resolve();

        return new Promise((resolve) => {
            element.style.animation = `${animation} ${duration}ms ease-out`;
            
            const handleAnimationEnd = () => {
                element.style.animation = '';
                element.removeEventListener('animationend', handleAnimationEnd);
                resolve();
            };
            
            element.addEventListener('animationend', handleAnimationEnd);
        });
    }

    /**
     * Scroll to top smoothly
     */
    scrollToTop(container = window) {
        if (container === window) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            container.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }

    /**
     * Get current UI state
     */
    getState() {
        return {
            theme: this.currentTheme,
            sidebarOpen: this.sidebarOpen,
            activeModal: this.activeModal,
            activeToasts: Array.from(this.activeToasts)
        };
    }
}

// Create global UI manager instance
window.ui = new UIManager();

// Export for use in other modules
window.UIManager = UIManager;