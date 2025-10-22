// API client for Secure Smart Notebook

class ApiClient {
    constructor() {
        this.baseUrl = '';
        this.defaultHeaders = {
            'Content-Type': 'application/json'
        };
    }

    /**
     * Make HTTP request
     */
    async request(endpoint, options = {}) {
        const url = `${this.baseUrl}/api${endpoint}`;
        
        const config = {
            method: 'GET',
            headers: { ...this.defaultHeaders },
            credentials: 'same-origin',
            ...options
        };

        // Add body for POST/PUT requests
        if (config.body && typeof config.body === 'object') {
            config.body = JSON.stringify(config.body);
        }

        try {
            const response = await fetch(url, config);
            
            // Handle different response types
            const contentType = response.headers.get('content-type');
            let data;
            
            if (contentType && contentType.includes('application/json')) {
                data = await response.json();
            } else {
                data = await response.text();
            }

            if (!response.ok) {
                const error = new Error(data.error || `HTTP ${response.status}: ${response.statusText}`);
                error.status = response.status;
                error.data = data;
                throw error;
            }

            return data;
        } catch (error) {
            if (error.name === 'TypeError' && error.message.includes('fetch')) {
                throw new Error('Network error. Please check your connection.');
            }
            throw error;
        }
    }

    // Authentication endpoints
    async checkAuth() {
        return this.request('/auth/check');
    }

    async setupAuth(password, confirmPassword) {
        return this.request('/auth/setup', {
            method: 'POST',
            body: { password, confirmPassword }
        });
    }

    async login(password) {
        return this.request('/auth/login', {
            method: 'POST',
            body: { password }
        });
    }

    async logout() {
        return this.request('/auth/logout', {
            method: 'POST'
        });
    }

    async resetPassword(recoveryKey, newPassword, confirmPassword) {
        return this.request('/auth/reset', {
            method: 'POST',
            body: { recoveryKey, newPassword, confirmPassword }
        });
    }

    async changePassword(currentPassword, newPassword, confirmPassword) {
        return this.request('/auth/change-password', {
            method: 'POST',
            body: { currentPassword, newPassword, confirmPassword }
        });
    }

    // Notes endpoints
    async getNotes(params = {}) {
        const queryString = new URLSearchParams(params).toString();
        const endpoint = `/notes${queryString ? '?' + queryString : ''}`;
        return this.request(endpoint);
    }

    async getNote(id) {
        return this.request(`/notes/${id}`);
    }

    async createNote(title, content = '', tags = []) {
        return this.request('/notes', {
            method: 'POST',
            body: { title, content, tags }
        });
    }

    async updateNote(id, updates) {
        return this.request(`/notes/${id}`, {
            method: 'PUT',
            body: updates
        });
    }

    async deleteNote(id) {
        return this.request(`/notes/${id}`, {
            method: 'DELETE'
        });
    }

    async duplicateNote(id) {
        return this.request(`/notes/${id}/duplicate`, {
            method: 'POST'
        });
    }

    async archiveNote(id, archived = true) {
        return this.request(`/notes/${id}/archive`, {
            method: 'POST',
            body: { archived }
        });
    }

    async pinNote(id, pinned = true) {
        return this.request(`/notes/${id}/pin`, {
            method: 'POST',
            body: { pinned }
        });
    }

    async getNoteHistory(id) {
        return this.request(`/notes/${id}/history`);
    }

    async getTags() {
        return this.request('/notes/meta/tags');
    }

    async getStats() {
        return this.request('/notes/meta/stats');
    }

    // Search notes
    async searchNotes(query, filters = {}) {
        const params = { search: query, ...filters };
        return this.getNotes(params);
    }

    // Health check
    async healthCheck() {
        return this.request('/health');
    }
}

// Request interceptor for handling common errors
class ApiError extends Error {
    constructor(message, status, data) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.data = data;
    }
}

// Enhanced API client with error handling and caching
class EnhancedApiClient extends ApiClient {
    constructor() {
        super();
        this.cache = new Map();
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes
        this.requestQueue = new Map();
    }

    /**
     * Enhanced request with caching and deduplication
     */
    async request(endpoint, options = {}) {
        const cacheKey = `${options.method || 'GET'}:${endpoint}:${JSON.stringify(options.body || {})}`;
        
        // Check cache for GET requests
        if ((!options.method || options.method === 'GET') && this.cache.has(cacheKey)) {
            const cached = this.cache.get(cacheKey);
            if (Date.now() - cached.timestamp < this.cacheTimeout) {
                return cached.data;
            }
            this.cache.delete(cacheKey);
        }

        // Deduplicate identical requests
        if (this.requestQueue.has(cacheKey)) {
            return this.requestQueue.get(cacheKey);
        }

        const requestPromise = super.request(endpoint, options)
            .then(data => {
                // Cache GET requests
                if (!options.method || options.method === 'GET') {
                    this.cache.set(cacheKey, {
                        data,
                        timestamp: Date.now()
                    });
                }
                
                this.requestQueue.delete(cacheKey);
                return data;
            })
            .catch(error => {
                this.requestQueue.delete(cacheKey);
                
                // Handle specific error cases
                if (error.status === 401) {
                    window.eventBus.emit('auth:required');
                } else if (error.status === 403) {
                    window.eventBus.emit('auth:forbidden');
                } else if (error.status >= 500) {
                    window.eventBus.emit('api:server-error', error);
                }
                
                throw new ApiError(error.message, error.status, error.data);
            });

        this.requestQueue.set(cacheKey, requestPromise);
        return requestPromise;
    }

    /**
     * Clear cache
     */
    clearCache(pattern = null) {
        if (pattern) {
            for (const key of this.cache.keys()) {
                if (key.includes(pattern)) {
                    this.cache.delete(key);
                }
            }
        } else {
            this.cache.clear();
        }
    }

    /**
     * Invalidate cache for specific endpoints
     */
    invalidateCache(endpoints) {
        if (typeof endpoints === 'string') {
            endpoints = [endpoints];
        }
        
        endpoints.forEach(endpoint => {
            this.clearCache(endpoint);
        });
    }

    /**
     * Batch requests
     */
    async batch(requests) {
        const promises = requests.map(({ endpoint, options }) => 
            this.request(endpoint, options).catch(error => ({ error }))
        );
        
        return Promise.all(promises);
    }

    /**
     * Upload file (for future use)
     */
    async uploadFile(file, endpoint = '/upload') {
        const formData = new FormData();
        formData.append('file', file);

        return this.request(endpoint, {
            method: 'POST',
            headers: {}, // Let browser set Content-Type for FormData
            body: formData
        });
    }

    /**
     * Download file
     */
    async downloadFile(endpoint, filename = null) {
        const response = await fetch(`${this.baseUrl}/api${endpoint}`, {
            credentials: 'same-origin'
        });

        if (!response.ok) {
            throw new Error(`Download failed: ${response.statusText}`);
        }

        const blob = await response.blob();
        
        if (filename) {
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        }
        
        return blob;
    }
}

// Create global API client instance
window.api = new EnhancedApiClient();

// Export for use in other modules
window.ApiClient = ApiClient;
window.EnhancedApiClient = EnhancedApiClient;
window.ApiError = ApiError;