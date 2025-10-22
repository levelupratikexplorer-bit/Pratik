// Notes management module for Secure Smart Notebook

class NotesManager {
    constructor() {
        this.notes = [];
        this.currentNote = null;
        this.filteredNotes = [];
        this.searchQuery = '';
        this.activeFilters = {
            tags: [],
            type: 'all',
            dateFrom: null,
            dateTo: null
        };
        this.allTags = [];
        this.stats = {};
        
        // Auto-save settings
        this.autoSaveEnabled = true;
        this.autoSaveDelay = 2000; // 2 seconds
        this.autoSaveTimeout = null;
        
        // Bind methods
        this.loadNotes = this.loadNotes.bind(this);
        this.createNote = this.createNote.bind(this);
        this.updateNote = this.updateNote.bind(this);
        this.deleteNote = this.deleteNote.bind(this);
        this.selectNote = this.selectNote.bind(this);
        this.searchNotes = this.searchNotes.bind(this);
        this.filterNotes = this.filterNotes.bind(this);
    }

    /**
     * Initialize notes manager
     */
    async init() {
        this.setupEventListeners();
        await this.loadInitialData();
        this.renderUI();
    }

    /**
     * Setup event listeners
     */
    setupEventListeners() {
        // Note creation
        const newNoteBtn = document.getElementById('new-note-btn');
        const createFirstNoteBtn = document.getElementById('create-first-note');
        
        if (newNoteBtn) {
            newNoteBtn.addEventListener('click', () => this.createNote());
        }
        
        if (createFirstNoteBtn) {
            createFirstNoteBtn.addEventListener('click', () => this.createNote());
        }

        // Search
        const searchInput = document.getElementById('search-input');
        const searchBtn = document.getElementById('search-btn');
        
        if (searchInput) {
            searchInput.addEventListener('input', window.utils.debounce((e) => {
                this.searchNotes(e.target.value);
            }, 300));
            
            searchInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.searchNotes(e.target.value);
                }
            });
        }
        
        if (searchBtn) {
            searchBtn.addEventListener('click', () => {
                const query = searchInput ? searchInput.value : '';
                this.searchNotes(query);
            });
        }

        // Filters
        const filterSelect = document.getElementById('filter-select');
        if (filterSelect) {
            filterSelect.addEventListener('change', (e) => {
                this.setFilter('type', e.target.value);
            });
        }

        // Keyboard shortcuts
        window.eventBus.on('shortcut:new-note', () => this.createNote());
        window.eventBus.on('shortcut:save', () => this.saveCurrentNote());
        window.eventBus.on('shortcut:search', () => this.focusSearch());
        
        // Auth events
        window.eventBus.on('auth:login-success', () => this.loadInitialData());
        window.eventBus.on('auth:logout', () => this.clearData());
    }

    /**
     * Load initial data
     */
    async loadInitialData() {
        try {
            await Promise.all([
                this.loadNotes(),
                this.loadTags(),
                this.loadStats()
            ]);
        } catch (error) {
            console.error('Failed to load initial data:', error);
            window.ui.showToast('Failed to load notes', 'error');
        }
    }

    /**
     * Load all notes
     */
    async loadNotes(params = {}) {
        try {
            const response = await window.api.getNotes(params);
            this.notes = response.notes || [];
            this.applyFilters();
            this.renderNotesList();
            this.updateStats();
            
            window.eventBus.emit('notes:loaded', this.notes);
            
        } catch (error) {
            console.error('Failed to load notes:', error);
            throw error;
        }
    }

    /**
     * Load all tags
     */
    async loadTags() {
        try {
            const response = await window.api.getTags();
            this.allTags = response.tags || [];
            this.renderTagsFilter();
            
        } catch (error) {
            console.error('Failed to load tags:', error);
        }
    }

    /**
     * Load statistics
     */
    async loadStats() {
        try {
            this.stats = await window.api.getStats();
            this.renderStats();
            
        } catch (error) {
            console.error('Failed to load stats:', error);
        }
    }

    /**
     * Create a new note
     */
    async createNote(title = '', content = '', tags = []) {
        try {
            // If no title provided, prompt user
            if (!title) {
                title = prompt('Enter note title:');
                if (!title) return;
            }

            window.ui.showProgress(20);
            
            const note = await window.api.createNote(title, content, tags);
            
            window.ui.showProgress(80);
            
            // Add to local notes array
            this.notes.unshift(note);
            this.applyFilters();
            this.renderNotesList();
            
            // Select the new note
            this.selectNote(note.id);
            
            window.ui.showProgress(100);
            window.ui.showToast('Note created successfully', 'success');
            
            window.eventBus.emit('note:created', note);
            
            return note;
            
        } catch (error) {
            console.error('Failed to create note:', error);
            window.ui.showToast(error.message || 'Failed to create note', 'error');
            window.ui.hideProgress();
        }
    }

    /**
     * Update a note
     */
    async updateNote(noteId, updates, silent = false) {
        try {
            const updatedNote = await window.api.updateNote(noteId, updates);
            
            // Update local notes array
            const index = this.notes.findIndex(note => note.id === noteId);
            if (index !== -1) {
                this.notes[index] = updatedNote;
                this.applyFilters();
                this.renderNotesList();
            }
            
            // Update current note if it's the one being updated
            if (this.currentNote && this.currentNote.id === noteId) {
                this.currentNote = updatedNote;
            }
            
            if (!silent) {
                window.ui.showToast('Note updated', 'success', 2000);
            }
            
            window.eventBus.emit('note:updated', updatedNote);
            
            return updatedNote;
            
        } catch (error) {
            console.error('Failed to update note:', error);
            if (!silent) {
                window.ui.showToast(error.message || 'Failed to update note', 'error');
            }
            throw error;
        }
    }

    /**
     * Delete a note
     */
    async deleteNote(noteId) {
        try {
            const note = this.notes.find(n => n.id === noteId);
            if (!note) return;

            const confirmed = await window.ui.showConfirm(
                `Are you sure you want to delete "${note.Title}"?`,
                'Delete Note',
                { type: 'danger', confirmText: 'Delete' }
            );

            if (!confirmed) return;

            window.ui.showProgress(30);
            
            await window.api.deleteNote(noteId);
            
            window.ui.showProgress(80);
            
            // Remove from local notes array
            this.notes = this.notes.filter(n => n.id !== noteId);
            this.applyFilters();
            this.renderNotesList();
            
            // Clear current note if it was deleted
            if (this.currentNote && this.currentNote.id === noteId) {
                this.currentNote = null;
                this.showWelcomeScreen();
            }
            
            window.ui.showProgress(100);
            window.ui.showToast('Note deleted', 'success');
            
            window.eventBus.emit('note:deleted', noteId);
            
        } catch (error) {
            console.error('Failed to delete note:', error);
            window.ui.showToast(error.message || 'Failed to delete note', 'error');
            window.ui.hideProgress();
        }
    }

    /**
     * Select and load a note
     */
    async selectNote(noteId) {
        try {
            if (this.currentNote && this.currentNote.id === noteId) {
                return; // Already selected
            }

            // Save current note if there are unsaved changes
            if (this.currentNote && this.hasUnsavedChanges()) {
                await this.saveCurrentNote(true); // silent save
            }

            window.ui.showProgress(20);
            
            const note = await window.api.getNote(noteId);
            
            window.ui.showProgress(80);
            
            this.currentNote = note;
            this.renderNoteEditor();
            this.updateActiveNoteInList(noteId);
            
            window.ui.showProgress(100);
            
            window.eventBus.emit('note:selected', note);
            
        } catch (error) {
            console.error('Failed to load note:', error);
            window.ui.showToast(error.message || 'Failed to load note', 'error');
            window.ui.hideProgress();
        }
    }

    /**
     * Search notes
     */
    async searchNotes(query) {
        this.searchQuery = query.trim();
        
        if (this.searchQuery) {
            try {
                const response = await window.api.searchNotes(this.searchQuery, this.activeFilters);
                this.filteredNotes = response.notes || [];
            } catch (error) {
                console.error('Search failed:', error);
                window.ui.showToast('Search failed', 'error');
                this.filteredNotes = [];
            }
        } else {
            this.applyFilters();
        }
        
        this.renderNotesList();
        window.eventBus.emit('notes:searched', { query: this.searchQuery, results: this.filteredNotes });
    }

    /**
     * Set filter
     */
    setFilter(type, value) {
        this.activeFilters[type] = value;
        this.applyFilters();
        this.renderNotesList();
        
        window.eventBus.emit('notes:filtered', this.activeFilters);
    }

    /**
     * Apply current filters
     */
    applyFilters() {
        if (this.searchQuery) {
            return; // Search results take precedence
        }

        let filtered = [...this.notes];

        // Filter by type
        switch (this.activeFilters.type) {
            case 'recent':
                filtered = filtered.slice(0, 10);
                break;
            case 'pinned':
                filtered = filtered.filter(note => note.Pinned);
                break;
            case 'archived':
                filtered = filtered.filter(note => note.Archived);
                break;
            default:
                // Show all non-archived notes by default
                filtered = filtered.filter(note => !note.Archived);
        }

        // Filter by tags
        if (this.activeFilters.tags.length > 0) {
            filtered = filtered.filter(note => 
                note.Tags && note.Tags.some(tag => 
                    this.activeFilters.tags.includes(tag)
                )
            );
        }

        // Filter by date range
        if (this.activeFilters.dateFrom) {
            const fromDate = new Date(this.activeFilters.dateFrom);
            filtered = filtered.filter(note => 
                new Date(note.Created) >= fromDate
            );
        }

        if (this.activeFilters.dateTo) {
            const toDate = new Date(this.activeFilters.dateTo);
            filtered = filtered.filter(note => 
                new Date(note.Created) <= toDate
            );
        }

        this.filteredNotes = filtered;
    }

    /**
     * Save current note
     */
    async saveCurrentNote(silent = false) {
        if (!this.currentNote) return;

        try {
            const titleInput = document.getElementById('note-title');
            const contentTextarea = document.getElementById('note-content');
            const tagsInput = document.getElementById('tags-input');

            if (!titleInput || !contentTextarea) return;

            const updates = {
                Title: titleInput.value.trim(),
                content: contentTextarea.value,
                Tags: window.utils.parseHashtags(tagsInput ? tagsInput.value : '')
            };

            // Only update if there are actual changes
            if (this.hasChanges(updates)) {
                await this.updateNote(this.currentNote.id, updates, silent);
                
                // Clear auto-save timeout
                if (this.autoSaveTimeout) {
                    clearTimeout(this.autoSaveTimeout);
                    this.autoSaveTimeout = null;
                }
            }

        } catch (error) {
            console.error('Failed to save note:', error);
            if (!silent) {
                window.ui.showToast('Failed to save note', 'error');
            }
        }
    }

    /**
     * Check if current note has unsaved changes
     */
    hasUnsavedChanges() {
        if (!this.currentNote) return false;

        const titleInput = document.getElementById('note-title');
        const contentTextarea = document.getElementById('note-content');
        const tagsInput = document.getElementById('tags-input');

        if (!titleInput || !contentTextarea) return false;

        const currentTitle = titleInput.value.trim();
        const currentContent = contentTextarea.value;
        const currentTags = window.utils.parseHashtags(tagsInput ? tagsInput.value : '');

        return (
            currentTitle !== this.currentNote.Title ||
            currentContent !== this.currentNote.content ||
            JSON.stringify(currentTags.sort()) !== JSON.stringify((this.currentNote.Tags || []).sort())
        );
    }

    /**
     * Check if there are changes compared to current note
     */
    hasChanges(updates) {
        if (!this.currentNote) return true;

        return (
            updates.Title !== this.currentNote.Title ||
            updates.content !== this.currentNote.content ||
            JSON.stringify(updates.Tags.sort()) !== JSON.stringify((this.currentNote.Tags || []).sort())
        );
    }

    /**
     * Setup auto-save
     */
    setupAutoSave() {
        const contentTextarea = document.getElementById('note-content');
        const titleInput = document.getElementById('note-title');
        const tagsInput = document.getElementById('tags-input');

        const scheduleAutoSave = () => {
            if (this.autoSaveTimeout) {
                clearTimeout(this.autoSaveTimeout);
            }

            this.autoSaveTimeout = setTimeout(() => {
                if (this.autoSaveEnabled && this.hasUnsavedChanges()) {
                    this.saveCurrentNote(true);
                }
            }, this.autoSaveDelay);
        };

        [contentTextarea, titleInput, tagsInput].forEach(element => {
            if (element) {
                element.addEventListener('input', scheduleAutoSave);
            }
        });
    }

    /**
     * Duplicate note
     */
    async duplicateNote(noteId) {
        try {
            const duplicatedNote = await window.api.duplicateNote(noteId);
            
            // Add to local notes array
            this.notes.unshift(duplicatedNote);
            this.applyFilters();
            this.renderNotesList();
            
            window.ui.showToast('Note duplicated', 'success');
            window.eventBus.emit('note:duplicated', duplicatedNote);
            
            return duplicatedNote;
            
        } catch (error) {
            console.error('Failed to duplicate note:', error);
            window.ui.showToast(error.message || 'Failed to duplicate note', 'error');
        }
    }

    /**
     * Pin/unpin note
     */
    async togglePinNote(noteId) {
        try {
            const note = this.notes.find(n => n.id === noteId);
            if (!note) return;

            const pinned = !note.Pinned;
            await this.updateNote(noteId, { Pinned: pinned }, true);
            
            window.ui.showToast(pinned ? 'Note pinned' : 'Note unpinned', 'success', 2000);
            
        } catch (error) {
            console.error('Failed to toggle pin:', error);
            window.ui.showToast('Failed to update note', 'error');
        }
    }

    /**
     * Archive/unarchive note
     */
    async toggleArchiveNote(noteId) {
        try {
            const note = this.notes.find(n => n.id === noteId);
            if (!note) return;

            const archived = !note.Archived;
            await this.updateNote(noteId, { Archived: archived }, true);
            
            window.ui.showToast(archived ? 'Note archived' : 'Note unarchived', 'success', 2000);
            
        } catch (error) {
            console.error('Failed to toggle archive:', error);
            window.ui.showToast('Failed to update note', 'error');
        }
    }

    /**
     * Focus search input
     */
    focusSearch() {
        const searchInput = document.getElementById('search-input');
        if (searchInput) {
            searchInput.focus();
            searchInput.select();
        }
    }

    /**
     * Clear all data
     */
    clearData() {
        this.notes = [];
        this.currentNote = null;
        this.filteredNotes = [];
        this.searchQuery = '';
        this.allTags = [];
        this.stats = {};
        
        this.renderNotesList();
        this.showWelcomeScreen();
    }

    /**
     * Render UI components
     */
    renderUI() {
        this.renderNotesList();
        this.renderTagsFilter();
        this.renderStats();
        
        if (this.currentNote) {
            this.renderNoteEditor();
        } else {
            this.showWelcomeScreen();
        }
    }

    /**
     * Render notes list
     */
    renderNotesList() {
        const notesList = document.getElementById('notes-list');
        const notesCount = document.getElementById('notes-count');
        
        if (!notesList) return;

        // Update count
        if (notesCount) {
            const count = this.filteredNotes.length;
            notesCount.textContent = `${count} note${count !== 1 ? 's' : ''}`;
        }

        // Show skeleton while loading
        if (this.filteredNotes.length === 0 && this.notes.length === 0) {
            window.ui.createSkeletonLoader(notesList, 'notes');
            return;
        }

        // Clear skeleton
        window.ui.removeSkeletonLoader(notesList);

        if (this.filteredNotes.length === 0) {
            notesList.innerHTML = `
                <div class="empty-state text-center" style="padding: 2rem;">
                    <i class="fas fa-search" style="font-size: 2rem; color: var(--text-muted); margin-bottom: 1rem;"></i>
                    <p style="color: var(--text-muted);">
                        ${this.searchQuery ? 'No notes found matching your search.' : 'No notes to display.'}
                    </p>
                </div>
            `;
            return;
        }

        notesList.innerHTML = this.filteredNotes.map(note => this.createNoteItemHTML(note)).join('');
        
        // Add event listeners to note items
        this.attachNoteItemListeners();
    }

    /**
     * Create HTML for a note item
     */
    createNoteItemHTML(note) {
        const isActive = this.currentNote && this.currentNote.id === note.id;
        const preview = note.preview || window.utils.truncateText(note.content || '', 100);
        const tags = (note.Tags || []).slice(0, 3); // Show max 3 tags
        const isPinned = note.Pinned;
        const isArchived = note.Archived;

        return `
            <div class="note-item ${isActive ? 'active' : ''} ${isPinned ? 'pinned' : ''} ${isArchived ? 'archived' : ''}" 
                 data-note-id="${note.id}">
                <div class="note-item-header">
                    <h4 class="note-item-title">${window.utils.escapeHtml(note.Title || 'Untitled')}</h4>
                    <div class="note-item-actions">
                        ${isPinned ? '<i class="fas fa-thumbtack" title="Pinned"></i>' : ''}
                        <button class="note-item-action" data-action="pin" title="${isPinned ? 'Unpin' : 'Pin'} note">
                            <i class="fas fa-thumbtack"></i>
                        </button>
                        <button class="note-item-action" data-action="duplicate" title="Duplicate note">
                            <i class="fas fa-copy"></i>
                        </button>
                        <button class="note-item-action" data-action="delete" title="Delete note">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
                
                ${preview ? `<div class="note-item-preview">${window.utils.escapeHtml(preview)}</div>` : ''}
                
                <div class="note-item-meta">
                    <div class="note-item-date">${window.utils.formatRelativeTime(note.Updated || note.Created)}</div>
                    <div class="note-item-tags">
                        ${tags.map(tag => `<span class="note-item-tag">${window.utils.escapeHtml(tag)}</span>`).join('')}
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Attach event listeners to note items
     */
    attachNoteItemListeners() {
        const noteItems = document.querySelectorAll('.note-item');
        
        noteItems.forEach(item => {
            const noteId = item.dataset.noteId;
            
            // Click to select note
            item.addEventListener('click', (e) => {
                if (!e.target.closest('.note-item-action')) {
                    this.selectNote(noteId);
                }
            });
            
            // Action buttons
            const actions = item.querySelectorAll('.note-item-action');
            actions.forEach(action => {
                action.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const actionType = action.dataset.action;
                    
                    switch (actionType) {
                        case 'pin':
                            this.togglePinNote(noteId);
                            break;
                        case 'duplicate':
                            this.duplicateNote(noteId);
                            break;
                        case 'delete':
                            this.deleteNote(noteId);
                            break;
                    }
                });
            });
        });
    }

    /**
     * Update active note in list
     */
    updateActiveNoteInList(noteId) {
        const noteItems = document.querySelectorAll('.note-item');
        noteItems.forEach(item => {
            if (item.dataset.noteId === noteId) {
                item.classList.add('active');
            } else {
                item.classList.remove('active');
            }
        });
    }

    /**
     * Render tags filter
     */
    renderTagsFilter() {
        const tagsFilter = document.getElementById('tags-filter');
        if (!tagsFilter) return;

        if (this.allTags.length === 0) {
            tagsFilter.innerHTML = '<p class="text-muted" style="font-size: 0.75rem;">No tags yet</p>';
            return;
        }

        tagsFilter.innerHTML = this.allTags.slice(0, 10).map(tag => `
            <button class="tag ${this.activeFilters.tags.includes(tag) ? 'active' : ''}" 
                    data-tag="${tag}" onclick="window.notes.toggleTagFilter('${tag}')">
                ${window.utils.escapeHtml(tag)}
            </button>
        `).join('');
    }

    /**
     * Toggle tag filter
     */
    toggleTagFilter(tag) {
        const index = this.activeFilters.tags.indexOf(tag);
        if (index > -1) {
            this.activeFilters.tags.splice(index, 1);
        } else {
            this.activeFilters.tags.push(tag);
        }
        
        this.applyFilters();
        this.renderNotesList();
        this.renderTagsFilter();
    }

    /**
     * Render statistics
     */
    renderStats() {
        const totalNotes = document.getElementById('total-notes');
        const totalTags = document.getElementById('total-tags');
        const totalWords = document.getElementById('total-words');

        if (totalNotes) totalNotes.textContent = this.stats.totalNotes || 0;
        if (totalTags) totalTags.textContent = this.stats.totalTags || 0;
        if (totalWords) totalWords.textContent = window.utils.formatNumber(this.stats.totalWords || 0);
    }

    /**
     * Update stats
     */
    updateStats() {
        this.stats.totalNotes = this.notes.length;
        this.stats.totalWords = this.notes.reduce((sum, note) => {
            return sum + window.utils.countWords(note.content || '');
        }, 0);
        this.renderStats();
    }

    /**
     * Render note editor
     */
    renderNoteEditor() {
        if (!this.currentNote) return;

        const welcomeScreen = document.getElementById('welcome-screen');
        const noteEditor = document.getElementById('note-editor');
        
        if (welcomeScreen) welcomeScreen.classList.add('hidden');
        if (noteEditor) noteEditor.classList.remove('hidden');

        // Populate editor fields
        const titleInput = document.getElementById('note-title');
        const contentTextarea = document.getElementById('note-content');
        const tagsInput = document.getElementById('tags-input');
        const noteCreated = document.getElementById('note-created');
        const noteUpdated = document.getElementById('note-updated');
        const noteWords = document.getElementById('note-words');

        if (titleInput) titleInput.value = this.currentNote.Title || '';
        if (contentTextarea) contentTextarea.value = this.currentNote.content || '';
        if (tagsInput) tagsInput.value = (this.currentNote.Tags || []).join(' ');
        
        if (noteCreated) noteCreated.textContent = `Created: ${window.utils.formatDate(this.currentNote.Created)}`;
        if (noteUpdated) noteUpdated.textContent = `Updated: ${window.utils.formatDate(this.currentNote.Updated)}`;
        if (noteWords) {
            const wordCount = window.utils.countWords(this.currentNote.content || '');
            noteWords.textContent = `${wordCount} word${wordCount !== 1 ? 's' : ''}`;
        }

        // Setup auto-save
        this.setupAutoSave();
        
        // Focus title if empty, otherwise focus content
        setTimeout(() => {
            if (!this.currentNote.Title) {
                titleInput?.focus();
            } else {
                contentTextarea?.focus();
            }
        }, 100);
    }

    /**
     * Show welcome screen
     */
    showWelcomeScreen() {
        const welcomeScreen = document.getElementById('welcome-screen');
        const noteEditor = document.getElementById('note-editor');
        
        if (welcomeScreen) welcomeScreen.classList.remove('hidden');
        if (noteEditor) noteEditor.classList.add('hidden');
    }

    /**
     * Get current state
     */
    getState() {
        return {
            notesCount: this.notes.length,
            currentNoteId: this.currentNote?.id || null,
            searchQuery: this.searchQuery,
            activeFilters: { ...this.activeFilters },
            stats: { ...this.stats }
        };
    }
}

// Create global notes manager instance
window.notes = new NotesManager();

// Export for use in other modules
window.NotesManager = NotesManager;