// Editor module for Secure Smart Notebook

class EditorManager {
    constructor() {
        this.isPreviewMode = false;
        this.editorElement = null;
        this.previewElement = null;
        this.toolbarActions = new Map();
        
        // Editor settings
        this.settings = {
            autoPreview: false,
            wordWrap: true,
            fontSize: 14,
            fontFamily: 'Inter',
            tabSize: 2,
            showLineNumbers: false
        };
        
        // Load settings from localStorage
        this.loadSettings();
        
        // Bind methods
        this.togglePreview = this.togglePreview.bind(this);
        this.insertText = this.insertText.bind(this);
        this.formatSelection = this.formatSelection.bind(this);
        this.handleToolbarAction = this.handleToolbarAction.bind(this);
    }

    /**
     * Initialize editor
     */
    init() {
        this.setupElements();
        this.setupToolbar();
        this.setupEventListeners();
        this.applySettings();
    }

    /**
     * Setup editor elements
     */
    setupElements() {
        this.editorElement = document.getElementById('note-content');
        this.previewElement = document.getElementById('note-preview');
        
        if (!this.editorElement || !this.previewElement) {
            console.error('Editor elements not found');
            return;
        }
    }

    /**
     * Setup toolbar actions
     */
    setupToolbar() {
        // Define toolbar actions
        this.toolbarActions.set('bold', {
            icon: 'fas fa-bold',
            title: 'Bold',
            shortcut: 'Ctrl+B',
            action: () => this.formatSelection('**', '**', 'bold text')
        });

        this.toolbarActions.set('italic', {
            icon: 'fas fa-italic',
            title: 'Italic',
            shortcut: 'Ctrl+I',
            action: () => this.formatSelection('*', '*', 'italic text')
        });

        this.toolbarActions.set('heading', {
            icon: 'fas fa-heading',
            title: 'Heading',
            shortcut: 'Ctrl+H',
            action: () => this.insertHeading()
        });

        this.toolbarActions.set('list', {
            icon: 'fas fa-list-ul',
            title: 'Bullet List',
            shortcut: 'Ctrl+L',
            action: () => this.insertList()
        });

        this.toolbarActions.set('link', {
            icon: 'fas fa-link',
            title: 'Link',
            shortcut: 'Ctrl+K',
            action: () => this.insertLink()
        });

        // Attach event listeners to toolbar buttons
        const toolbarButtons = document.querySelectorAll('.editor-toolbar button[data-action]');
        toolbarButtons.forEach(button => {
            const action = button.dataset.action;
            if (this.toolbarActions.has(action)) {
                button.addEventListener('click', () => this.handleToolbarAction(action));
                button.title = this.toolbarActions.get(action).title;
            }
        });

        // Preview toggle
        const previewToggle = document.getElementById('preview-toggle');
        if (previewToggle) {
            previewToggle.addEventListener('click', this.togglePreview);
        }
    }

    /**
     * Setup event listeners
     */
    setupEventListeners() {
        if (!this.editorElement) return;

        // Auto-update preview
        this.editorElement.addEventListener('input', window.utils.debounce(() => {
            this.updatePreview();
            this.updateWordCount();
        }, 300));

        // Keyboard shortcuts
        this.editorElement.addEventListener('keydown', (e) => {
            this.handleKeyboardShortcuts(e);
        });

        // Tab handling
        this.editorElement.addEventListener('keydown', (e) => {
            if (e.key === 'Tab') {
                e.preventDefault();
                this.insertTab();
            }
        });

        // Auto-save on editor events
        window.eventBus.on('shortcut:save', () => {
            if (window.notes && window.notes.currentNote) {
                window.notes.saveCurrentNote();
            }
        });

        // Update preview when note is selected
        window.eventBus.on('note:selected', () => {
            setTimeout(() => {
                this.updatePreview();
                this.updateWordCount();
            }, 100);
        });
    }

    /**
     * Handle keyboard shortcuts
     */
    handleKeyboardShortcuts(event) {
        if (event.ctrlKey || event.metaKey) {
            switch (event.key) {
                case 'b':
                    event.preventDefault();
                    this.handleToolbarAction('bold');
                    break;
                case 'i':
                    event.preventDefault();
                    this.handleToolbarAction('italic');
                    break;
                case 'h':
                    event.preventDefault();
                    this.handleToolbarAction('heading');
                    break;
                case 'l':
                    event.preventDefault();
                    this.handleToolbarAction('list');
                    break;
                case 'k':
                    event.preventDefault();
                    this.handleToolbarAction('link');
                    break;
            }
        }
    }

    /**
     * Handle toolbar action
     */
    handleToolbarAction(actionName) {
        const action = this.toolbarActions.get(actionName);
        if (action && action.action) {
            action.action();
        }
    }

    /**
     * Toggle preview mode
     */
    togglePreview() {
        if (!this.editorElement || !this.previewElement) return;

        this.isPreviewMode = !this.isPreviewMode;
        const container = this.editorElement.parentElement;
        const previewToggle = document.getElementById('preview-toggle');

        if (this.isPreviewMode) {
            container.classList.add('split-view');
            this.previewElement.classList.remove('hidden');
            if (previewToggle) {
                previewToggle.innerHTML = '<i class="fas fa-eye-slash"></i> Hide Preview';
            }
        } else {
            container.classList.remove('split-view');
            this.previewElement.classList.add('hidden');
            if (previewToggle) {
                previewToggle.innerHTML = '<i class="fas fa-eye"></i> Preview';
            }
        }

        this.updatePreview();
        window.eventBus.emit('editor:preview-toggled', this.isPreviewMode);
    }

    /**
     * Update preview content
     */
    updatePreview() {
        if (!this.previewElement || !this.editorElement) return;

        const content = this.editorElement.value;
        const html = this.markdownToHtml(content);
        this.previewElement.innerHTML = html;
    }

    /**
     * Convert markdown to HTML (basic implementation)
     */
    markdownToHtml(markdown) {
        if (!markdown) return '<p class="text-muted">Start writing to see preview...</p>';

        let html = markdown;

        // Headers
        html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
        html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
        html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

        // Bold
        html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

        // Italic
        html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');

        // Links
        html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>');

        // Note links [[Note Title]]
        html = html.replace(/\[\[([^\]]+)\]\]/g, '<a href="#" class="note-link" data-note-title="$1">$1</a>');

        // Code blocks
        html = html.replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>');

        // Inline code
        html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

        // Lists
        html = html.replace(/^\* (.+)$/gm, '<li>$1</li>');
        html = html.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');

        html = html.replace(/^\d+\. (.+)$/gm, '<li>$1</li>');
        html = html.replace(/(<li>.*<\/li>)/s, '<ol>$1</ol>');

        // Blockquotes
        html = html.replace(/^> (.+)$/gm, '<blockquote>$1</blockquote>');

        // Paragraphs
        html = html.replace(/\n\n/g, '</p><p>');
        html = '<p>' + html + '</p>';

        // Clean up empty paragraphs
        html = html.replace(/<p><\/p>/g, '');
        html = html.replace(/<p>(<h[1-6]>)/g, '$1');
        html = html.replace(/(<\/h[1-6]>)<\/p>/g, '$1');
        html = html.replace(/<p>(<ul>|<ol>|<blockquote>)/g, '$1');
        html = html.replace(/(<\/ul>|<\/ol>|<\/blockquote>)<\/p>/g, '$1');

        return html;
    }

    /**
     * Format selected text
     */
    formatSelection(prefix, suffix, placeholder = '') {
        if (!this.editorElement) return;

        const start = this.editorElement.selectionStart;
        const end = this.editorElement.selectionEnd;
        const selectedText = this.editorElement.value.substring(start, end);
        const text = selectedText || placeholder;
        
        const formattedText = prefix + text + suffix;
        
        this.insertTextAtCursor(formattedText);
        
        // Select the inserted text (excluding formatting)
        if (!selectedText && placeholder) {
            this.editorElement.setSelectionRange(
                start + prefix.length,
                start + prefix.length + placeholder.length
            );
        }
    }

    /**
     * Insert heading
     */
    insertHeading() {
        const level = prompt('Heading level (1-6):', '2');
        if (!level || isNaN(level) || level < 1 || level > 6) return;
        
        const prefix = '#'.repeat(parseInt(level)) + ' ';
        this.insertAtLineStart(prefix, 'Heading text');
    }

    /**
     * Insert list
     */
    insertList() {
        const listType = confirm('Bullet list? (Cancel for numbered list)');
        const prefix = listType ? '* ' : '1. ';
        this.insertAtLineStart(prefix, 'List item');
    }

    /**
     * Insert link
     */
    insertLink() {
        const url = prompt('Enter URL:');
        if (!url) return;
        
        const text = prompt('Enter link text:', url);
        const linkText = `[${text || url}](${url})`;
        
        this.insertTextAtCursor(linkText);
    }

    /**
     * Insert text at cursor position
     */
    insertTextAtCursor(text) {
        if (!this.editorElement) return;

        const start = this.editorElement.selectionStart;
        const end = this.editorElement.selectionEnd;
        const value = this.editorElement.value;
        
        this.editorElement.value = value.substring(0, start) + text + value.substring(end);
        this.editorElement.setSelectionRange(start + text.length, start + text.length);
        this.editorElement.focus();
        
        // Trigger input event for auto-save and preview
        this.editorElement.dispatchEvent(new Event('input'));
    }

    /**
     * Insert text at the start of current line
     */
    insertAtLineStart(prefix, placeholder = '') {
        if (!this.editorElement) return;

        const start = this.editorElement.selectionStart;
        const value = this.editorElement.value;
        
        // Find start of current line
        let lineStart = value.lastIndexOf('\n', start - 1) + 1;
        
        // Check if line already has the prefix
        const lineEnd = value.indexOf('\n', start);
        const currentLine = value.substring(lineStart, lineEnd === -1 ? value.length : lineEnd);
        
        if (currentLine.startsWith(prefix.trim())) {
            // Remove prefix
            this.editorElement.value = value.substring(0, lineStart) + 
                currentLine.substring(prefix.length) + 
                value.substring(lineEnd === -1 ? value.length : lineEnd);
            this.editorElement.setSelectionRange(start - prefix.length, start - prefix.length);
        } else {
            // Add prefix
            const insertText = prefix + (currentLine.trim() === '' ? placeholder : '');
            this.editorElement.value = value.substring(0, lineStart) + 
                insertText + 
                value.substring(lineStart);
            
            const newPosition = lineStart + prefix.length + (placeholder ? placeholder.length : 0);
            this.editorElement.setSelectionRange(newPosition, newPosition);
            
            // Select placeholder if added
            if (placeholder && currentLine.trim() === '') {
                this.editorElement.setSelectionRange(
                    lineStart + prefix.length,
                    lineStart + prefix.length + placeholder.length
                );
            }
        }
        
        this.editorElement.focus();
        this.editorElement.dispatchEvent(new Event('input'));
    }

    /**
     * Insert tab character
     */
    insertTab() {
        const tabChar = ' '.repeat(this.settings.tabSize);
        this.insertTextAtCursor(tabChar);
    }

    /**
     * Update word count
     */
    updateWordCount() {
        if (!this.editorElement) return;

        const content = this.editorElement.value;
        const wordCount = window.utils.countWords(content);
        
        const noteWords = document.getElementById('note-words');
        if (noteWords) {
            noteWords.textContent = `${wordCount} word${wordCount !== 1 ? 's' : ''}`;
        }
    }

    /**
     * Load settings from localStorage
     */
    loadSettings() {
        const saved = window.utils.storage.get('editorSettings');
        if (saved) {
            this.settings = { ...this.settings, ...saved };
        }
    }

    /**
     * Save settings to localStorage
     */
    saveSettings() {
        window.utils.storage.set('editorSettings', this.settings);
    }

    /**
     * Apply settings to editor
     */
    applySettings() {
        if (!this.editorElement) return;

        this.editorElement.style.fontSize = `${this.settings.fontSize}px`;
        this.editorElement.style.fontFamily = this.settings.fontFamily;
        
        if (this.settings.wordWrap) {
            this.editorElement.style.whiteSpace = 'pre-wrap';
        } else {
            this.editorElement.style.whiteSpace = 'pre';
        }
    }

    /**
     * Update setting
     */
    updateSetting(key, value) {
        this.settings[key] = value;
        this.applySettings();
        this.saveSettings();
        
        window.eventBus.emit('editor:setting-changed', { key, value });
    }

    /**
     * Get editor content
     */
    getContent() {
        return this.editorElement ? this.editorElement.value : '';
    }

    /**
     * Set editor content
     */
    setContent(content) {
        if (this.editorElement) {
            this.editorElement.value = content || '';
            this.updatePreview();
            this.updateWordCount();
        }
    }

    /**
     * Focus editor
     */
    focus() {
        if (this.editorElement) {
            this.editorElement.focus();
        }
    }

    /**
     * Get cursor position
     */
    getCursorPosition() {
        if (!this.editorElement) return 0;
        return this.editorElement.selectionStart;
    }

    /**
     * Set cursor position
     */
    setCursorPosition(position) {
        if (this.editorElement) {
            this.editorElement.setSelectionRange(position, position);
        }
    }

    /**
     * Get selected text
     */
    getSelectedText() {
        if (!this.editorElement) return '';
        
        const start = this.editorElement.selectionStart;
        const end = this.editorElement.selectionEnd;
        return this.editorElement.value.substring(start, end);
    }

    /**
     * Get current settings
     */
    getSettings() {
        return { ...this.settings };
    }
}

// Create global editor manager instance
window.editor = new EditorManager();

// Export for use in other modules
window.EditorManager = EditorManager;