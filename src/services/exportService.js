const fs = require('fs').promises;
const path = require('path');
const archiver = require('archiver');
const crypto = require('crypto');
const { getAllNotes } = require('./noteService');
const { writeFileSafe, readFileSafe } = require('../utils/fileSystem');

/**
 * Export all notes as JSON
 */
async function exportNotesAsJson() {
    try {
        const notes = await getAllNotes();
        
        const exportData = {
            exportInfo: {
                timestamp: new Date().toISOString(),
                version: '1.0',
                format: 'secure-smart-notebook-json',
                totalNotes: notes.length
            },
            notes: notes.map(note => ({
                id: note.id,
                title: note.Title,
                content: note.content,
                tags: note.Tags || [],
                created: note.Created,
                updated: note.Updated,
                version: note.Version || 1,
                metadata: {
                    pinned: note.Pinned || false,
                    archived: note.Archived || false,
                    lastOpened: note.LastOpened
                }
            }))
        };
        
        return JSON.stringify(exportData, null, 2);
        
    } catch (error) {
        throw new Error(`Failed to export notes as JSON: ${error.message}`);
    }
}

/**
 * Export notes as individual markdown files in a ZIP
 */
async function exportNotesAsMarkdownZip() {
    try {
        const notes = await getAllNotes();
        const tempDir = path.join(process.cwd(), 'temp', 'export');
        
        // Ensure temp directory exists
        await fs.mkdir(tempDir, { recursive: true });
        
        // Create markdown files
        const filePaths = [];
        
        for (const note of notes) {
            const fileName = sanitizeFileName(note.Title || 'Untitled') + '.md';
            const filePath = path.join(tempDir, fileName);
            
            const markdownContent = createMarkdownContent(note);
            await writeFileSafe(filePath, markdownContent);
            
            filePaths.push(filePath);
        }
        
        // Create ZIP archive
        const zipPath = path.join(tempDir, `notes-export-${Date.now()}.zip`);
        await createZipArchive(filePaths, zipPath);
        
        // Clean up individual files
        for (const filePath of filePaths) {
            await fs.unlink(filePath);
        }
        
        return zipPath;
        
    } catch (error) {
        throw new Error(`Failed to export notes as markdown ZIP: ${error.message}`);
    }
}

/**
 * Export notes as plain text files in a ZIP
 */
async function exportNotesAsTextZip() {
    try {
        const notes = await getAllNotes();
        const tempDir = path.join(process.cwd(), 'temp', 'export');
        
        await fs.mkdir(tempDir, { recursive: true });
        
        const filePaths = [];
        
        for (const note of notes) {
            const fileName = sanitizeFileName(note.Title || 'Untitled') + '.txt';
            const filePath = path.join(tempDir, fileName);
            
            const textContent = createTextContent(note);
            await writeFileSafe(filePath, textContent);
            
            filePaths.push(filePath);
        }
        
        const zipPath = path.join(tempDir, `notes-text-export-${Date.now()}.zip`);
        await createZipArchive(filePaths, zipPath);
        
        // Clean up individual files
        for (const filePath of filePaths) {
            await fs.unlink(filePath);
        }
        
        return zipPath;
        
    } catch (error) {
        throw new Error(`Failed to export notes as text ZIP: ${error.message}`);
    }
}

/**
 * Create encrypted backup
 */
async function createEncryptedBackup(password) {
    try {
        const notes = await getAllNotes();
        
        const backupData = {
            timestamp: new Date().toISOString(),
            version: '1.0',
            notes: notes
        };
        
        const jsonData = JSON.stringify(backupData);
        const encryptedData = encryptData(jsonData, password);
        
        const backupDir = path.join(process.cwd(), 'backups');
        await fs.mkdir(backupDir, { recursive: true });
        
        const backupFileName = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.enc`;
        const backupPath = path.join(backupDir, backupFileName);
        
        await writeFileSafe(backupPath, encryptedData);
        
        return {
            path: backupPath,
            filename: backupFileName,
            size: encryptedData.length,
            notesCount: notes.length
        };
        
    } catch (error) {
        throw new Error(`Failed to create encrypted backup: ${error.message}`);
    }
}

/**
 * Restore from encrypted backup
 */
async function restoreFromEncryptedBackup(backupPath, password) {
    try {
        const encryptedData = await readFileSafe(backupPath);
        if (!encryptedData) {
            throw new Error('Backup file not found or empty');
        }
        
        const decryptedData = decryptData(encryptedData, password);
        const backupData = JSON.parse(decryptedData);
        
        if (!backupData.notes || !Array.isArray(backupData.notes)) {
            throw new Error('Invalid backup format');
        }
        
        return {
            timestamp: backupData.timestamp,
            version: backupData.version,
            notes: backupData.notes,
            notesCount: backupData.notes.length
        };
        
    } catch (error) {
        if (error.message.includes('bad decrypt')) {
            throw new Error('Invalid password or corrupted backup file');
        }
        throw new Error(`Failed to restore backup: ${error.message}`);
    }
}

/**
 * Create automatic scheduled backup
 */
async function createScheduledBackup() {
    try {
        const backupDir = path.join(process.cwd(), 'backups', 'auto');
        await fs.mkdir(backupDir, { recursive: true });
        
        const notes = await getAllNotes();
        
        const backupData = {
            timestamp: new Date().toISOString(),
            version: '1.0',
            type: 'auto',
            notes: notes
        };
        
        const jsonData = JSON.stringify(backupData, null, 2);
        const backupFileName = `auto-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
        const backupPath = path.join(backupDir, backupFileName);
        
        await writeFileSafe(backupPath, jsonData);
        
        // Clean up old auto backups (keep only last 10)
        await cleanupOldBackups(backupDir, 10);
        
        return {
            path: backupPath,
            filename: backupFileName,
            size: jsonData.length,
            notesCount: notes.length
        };
        
    } catch (error) {
        console.error('Auto backup failed:', error);
        throw error;
    }
}

/**
 * Create markdown content for a note
 */
function createMarkdownContent(note) {
    let content = '';
    
    // Title
    content += `# ${note.Title || 'Untitled'}\n\n`;
    
    // Metadata
    content += `---\n`;
    content += `Created: ${note.Created}\n`;
    content += `Updated: ${note.Updated}\n`;
    content += `Version: ${note.Version || 1}\n`;
    if (note.Tags && note.Tags.length > 0) {
        content += `Tags: ${note.Tags.join(', ')}\n`;
    }
    content += `---\n\n`;
    
    // Content
    content += note.content || '';
    
    return content;
}

/**
 * Create plain text content for a note
 */
function createTextContent(note) {
    let content = '';
    
    // Title
    content += `${note.Title || 'Untitled'}\n`;
    content += '='.repeat((note.Title || 'Untitled').length) + '\n\n';
    
    // Metadata
    content += `Created: ${note.Created}\n`;
    content += `Updated: ${note.Updated}\n`;
    content += `Version: ${note.Version || 1}\n`;
    if (note.Tags && note.Tags.length > 0) {
        content += `Tags: ${note.Tags.join(', ')}\n`;
    }
    content += '\n';
    
    // Content
    content += note.content || '';
    
    return content;
}

/**
 * Sanitize filename for safe file system usage
 */
function sanitizeFileName(fileName) {
    return fileName
        .replace(/[^a-zA-Z0-9\s\-_]/g, '') // Remove special characters
        .replace(/\s+/g, '_') // Replace spaces with underscores
        .substring(0, 50) // Limit length
        .toLowerCase();
}

/**
 * Create ZIP archive from file paths
 */
function createZipArchive(filePaths, outputPath) {
    return new Promise((resolve, reject) => {
        const output = require('fs').createWriteStream(outputPath);
        const archive = archiver('zip', { zlib: { level: 9 } });
        
        output.on('close', () => {
            resolve(outputPath);
        });
        
        archive.on('error', (err) => {
            reject(err);
        });
        
        archive.pipe(output);
        
        filePaths.forEach(filePath => {
            const fileName = path.basename(filePath);
            archive.file(filePath, { name: fileName });
        });
        
        archive.finalize();
    });
}

/**
 * Encrypt data using AES-256-CBC
 */
function encryptData(data, password) {
    const algorithm = 'aes-256-cbc';
    const salt = crypto.randomBytes(16);
    const key = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');
    const iv = crypto.randomBytes(16);
    
    const cipher = crypto.createCipher(algorithm, key);
    
    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    // Combine salt, iv, and encrypted data
    const result = salt.toString('hex') + ':' + iv.toString('hex') + ':' + encrypted;
    
    return result;
}

/**
 * Decrypt data using AES-256-CBC
 */
function decryptData(encryptedData, password) {
    const algorithm = 'aes-256-cbc';
    const parts = encryptedData.split(':');
    
    if (parts.length !== 3) {
        throw new Error('Invalid encrypted data format');
    }
    
    const salt = Buffer.from(parts[0], 'hex');
    const iv = Buffer.from(parts[1], 'hex');
    const encrypted = parts[2];
    
    const key = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');
    
    const decipher = crypto.createDecipher(algorithm, key);
    
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
}

/**
 * Clean up old backup files
 */
async function cleanupOldBackups(backupDir, keepCount = 10) {
    try {
        const files = await fs.readdir(backupDir);
        const backupFiles = files
            .filter(file => file.endsWith('.json') || file.endsWith('.enc'))
            .map(file => ({
                name: file,
                path: path.join(backupDir, file)
            }));
        
        // Get file stats and sort by creation time
        const filesWithStats = await Promise.all(
            backupFiles.map(async file => {
                const stats = await fs.stat(file.path);
                return {
                    ...file,
                    mtime: stats.mtime
                };
            })
        );
        
        filesWithStats.sort((a, b) => b.mtime - a.mtime);
        
        // Delete files beyond keepCount
        const filesToDelete = filesWithStats.slice(keepCount);
        
        for (const file of filesToDelete) {
            await fs.unlink(file.path);
        }
        
        return filesToDelete.length;
        
    } catch (error) {
        console.error('Error cleaning up old backups:', error);
        return 0;
    }
}

module.exports = {
    exportNotesAsJson,
    exportNotesAsMarkdownZip,
    exportNotesAsTextZip,
    createEncryptedBackup,
    restoreFromEncryptedBackup,
    createScheduledBackup,
    cleanupOldBackups
};