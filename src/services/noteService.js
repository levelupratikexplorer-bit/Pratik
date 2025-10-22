const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { 
  readFileSafe, 
  writeFileSafe, 
  deleteFileSafe, 
  listFiles, 
  getFileStats,
  createBackup 
} = require('../utils/fileSystem');

const NOTES_DIR = path.join(process.cwd(), 'notes');
const HISTORY_DIR = path.join(process.cwd(), 'notes', 'history');

/**
 * Parse note metadata from file content
 */
function parseNoteMetadata(content) {
  const lines = content.split('\n');
  const metadata = {};
  let contentStartIndex = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    if (line === '') {
      contentStartIndex = i + 1;
      break;
    }
    
    const colonIndex = line.indexOf(':');
    if (colonIndex > 0) {
      const key = line.substring(0, colonIndex).trim();
      const value = line.substring(colonIndex + 1).trim();
      
      // Parse special fields
      if (['Created', 'Updated', 'LastOpened'].includes(key)) {
        metadata[key] = value;
      } else if (key === 'Version') {
        metadata[key] = parseInt(value) || 1;
      } else if (key === 'Tags') {
        metadata[key] = value.split(/\s+/).filter(tag => tag.startsWith('#'));
      } else if (key === 'ID') {
        metadata[key] = value;
      } else {
        metadata[key] = value;
      }
    } else {
      contentStartIndex = i;
      break;
    }
  }

  const noteContent = lines.slice(contentStartIndex).join('\n').trim();
  
  return {
    metadata,
    content: noteContent
  };
}

/**
 * Format note with metadata headers
 */
function formatNoteWithMetadata(metadata, content) {
  const lines = [];
  
  // Required metadata fields
  if (metadata.Title) lines.push(`Title: ${metadata.Title}`);
  if (metadata.Created) lines.push(`Created: ${metadata.Created}`);
  if (metadata.Updated) lines.push(`Updated: ${metadata.Updated}`);
  if (metadata.LastOpened) lines.push(`LastOpened: ${metadata.LastOpened}`);
  if (metadata.Version) lines.push(`Version: ${metadata.Version}`);
  if (metadata.Tags && metadata.Tags.length > 0) {
    lines.push(`Tags: ${metadata.Tags.join(' ')}`);
  }
  if (metadata.ID) lines.push(`ID: ${metadata.ID}`);
  
  // Additional metadata fields
  Object.keys(metadata).forEach(key => {
    if (!['Title', 'Created', 'Updated', 'LastOpened', 'Version', 'Tags', 'ID'].includes(key)) {
      lines.push(`${key}: ${metadata[key]}`);
    }
  });
  
  lines.push(''); // Empty line before content
  lines.push(content);
  
  return lines.join('\n');
}

/**
 * Generate unique note ID
 */
function generateNoteId() {
  return Date.now().toString() + '_' + crypto.randomBytes(4).toString('hex');
}

/**
 * Get safe filename from title
 */
function getSafeFileName(title) {
  return title
    .replace(/[^a-zA-Z0-9\s\-_]/g, '') // Remove special characters
    .replace(/\s+/g, '_') // Replace spaces with underscores
    .substring(0, 50) // Limit length
    .toLowerCase();
}

/**
 * Create a new note
 */
async function createNote(title, content = '', tags = []) {
  try {
    const now = new Date().toISOString();
    const noteId = generateNoteId();
    const safeTitle = getSafeFileName(title);
    const fileName = `${safeTitle}_${noteId}.txt`;
    const filePath = path.join(NOTES_DIR, fileName);

    const metadata = {
      Title: title,
      Created: now,
      Updated: now,
      LastOpened: now,
      Version: 1,
      Tags: tags.filter(tag => tag.startsWith('#')),
      ID: noteId
    };

    const formattedContent = formatNoteWithMetadata(metadata, content);
    await writeFileSafe(filePath, formattedContent);

    return {
      id: noteId,
      fileName,
      ...metadata,
      content,
      filePath
    };
  } catch (error) {
    throw new Error(`Failed to create note: ${error.message}`);
  }
}

/**
 * Get all notes with metadata
 */
async function getAllNotes() {
  try {
    const files = await listFiles(NOTES_DIR, (file) => file.endsWith('.txt') || file.endsWith('.md'));
    const notes = [];

    for (const file of files) {
      try {
        const filePath = path.join(NOTES_DIR, file);
        const content = await readFileSafe(filePath);
        
        if (content) {
          const parsed = parseNoteMetadata(content);
          const stats = await getFileStats(filePath);
          
          notes.push({
            id: parsed.metadata.ID || file,
            fileName: file,
            ...parsed.metadata,
            content: parsed.content,
            fileSize: stats ? stats.size : 0,
            filePath
          });
        }
      } catch (error) {
        console.error(`Error reading note ${file}:`, error);
      }
    }

    // Sort by last updated (newest first)
    notes.sort((a, b) => new Date(b.Updated || b.Created) - new Date(a.Updated || a.Created));

    return notes;
  } catch (error) {
    throw new Error(`Failed to get notes: ${error.message}`);
  }
}

/**
 * Get a specific note by ID
 */
async function getNoteById(noteId) {
  try {
    const notes = await getAllNotes();
    const note = notes.find(n => n.id === noteId);
    
    if (!note) {
      return null;
    }

    // Update last opened timestamp
    const now = new Date().toISOString();
    note.LastOpened = now;
    
    const updatedContent = formatNoteWithMetadata(note, note.content);
    await writeFileSafe(note.filePath, updatedContent);

    return note;
  } catch (error) {
    throw new Error(`Failed to get note: ${error.message}`);
  }
}

/**
 * Update a note
 */
async function updateNote(noteId, updates) {
  try {
    const note = await getNoteById(noteId);
    if (!note) {
      throw new Error('Note not found');
    }

    // Create backup before updating
    await createBackup(note.filePath, HISTORY_DIR);

    const now = new Date().toISOString();
    const currentVersion = note.Version || 1;

    // Update metadata
    const updatedMetadata = {
      ...note,
      ...updates,
      Updated: now,
      Version: currentVersion + 1,
      ID: noteId // Preserve original ID
    };

    // Handle title change (might need to rename file)
    let newFilePath = note.filePath;
    if (updates.Title && updates.Title !== note.Title) {
      const safeTitle = getSafeFileName(updates.Title);
      const newFileName = `${safeTitle}_${noteId}.txt`;
      newFilePath = path.join(NOTES_DIR, newFileName);
      
      // Rename file if title changed
      if (newFilePath !== note.filePath) {
        await fs.rename(note.filePath, newFilePath);
      }
    }

    const content = updates.content !== undefined ? updates.content : note.content;
    const formattedContent = formatNoteWithMetadata(updatedMetadata, content);
    
    await writeFileSafe(newFilePath, formattedContent);

    return {
      ...updatedMetadata,
      content,
      filePath: newFilePath
    };
  } catch (error) {
    throw new Error(`Failed to update note: ${error.message}`);
  }
}

/**
 * Delete a note
 */
async function deleteNote(noteId) {
  try {
    const note = await getNoteById(noteId);
    if (!note) {
      throw new Error('Note not found');
    }

    // Create backup before deleting
    await createBackup(note.filePath, HISTORY_DIR);

    // Delete the file
    await deleteFileSafe(note.filePath);

    return true;
  } catch (error) {
    throw new Error(`Failed to delete note: ${error.message}`);
  }
}

/**
 * Search notes by title, content, or tags
 */
async function searchNotes(query, filters = {}) {
  try {
    const allNotes = await getAllNotes();
    const searchTerm = query.toLowerCase();

    let filteredNotes = allNotes.filter(note => {
      // Text search
      const titleMatch = note.Title && note.Title.toLowerCase().includes(searchTerm);
      const contentMatch = note.content && note.content.toLowerCase().includes(searchTerm);
      const tagMatch = note.Tags && note.Tags.some(tag => 
        tag.toLowerCase().includes(searchTerm)
      );

      const textMatch = titleMatch || contentMatch || tagMatch;

      // Apply additional filters
      let passesFilters = true;

      if (filters.tags && filters.tags.length > 0) {
        passesFilters = passesFilters && filters.tags.some(filterTag =>
          note.Tags && note.Tags.includes(filterTag)
        );
      }

      if (filters.dateFrom) {
        const noteDate = new Date(note.Created);
        const filterDate = new Date(filters.dateFrom);
        passesFilters = passesFilters && noteDate >= filterDate;
      }

      if (filters.dateTo) {
        const noteDate = new Date(note.Created);
        const filterDate = new Date(filters.dateTo);
        passesFilters = passesFilters && noteDate <= filterDate;
      }

      return textMatch && passesFilters;
    });

    return filteredNotes;
  } catch (error) {
    throw new Error(`Failed to search notes: ${error.message}`);
  }
}

/**
 * Get note history/versions
 */
async function getNoteHistory(noteId) {
  try {
    const historyFiles = await listFiles(HISTORY_DIR);
    const noteHistoryFiles = historyFiles.filter(file => file.includes(noteId));

    const history = [];
    for (const file of noteHistoryFiles) {
      try {
        const filePath = path.join(HISTORY_DIR, file);
        const content = await readFileSafe(filePath);
        const stats = await getFileStats(filePath);
        
        if (content) {
          const parsed = parseNoteMetadata(content);
          history.push({
            fileName: file,
            timestamp: stats.mtime,
            ...parsed.metadata,
            content: parsed.content
          });
        }
      } catch (error) {
        console.error(`Error reading history file ${file}:`, error);
      }
    }

    // Sort by timestamp (newest first)
    history.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    return history;
  } catch (error) {
    throw new Error(`Failed to get note history: ${error.message}`);
  }
}

/**
 * Get all unique tags from all notes
 */
async function getAllTags() {
  try {
    const notes = await getAllNotes();
    const tagSet = new Set();

    notes.forEach(note => {
      if (note.Tags) {
        note.Tags.forEach(tag => tagSet.add(tag));
      }
    });

    return Array.from(tagSet).sort();
  } catch (error) {
    throw new Error(`Failed to get tags: ${error.message}`);
  }
}

/**
 * Get notes statistics
 */
async function getNotesStats() {
  try {
    const notes = await getAllNotes();
    const tags = await getAllTags();

    const stats = {
      totalNotes: notes.length,
      totalTags: tags.length,
      totalWords: notes.reduce((sum, note) => {
        return sum + (note.content ? note.content.split(/\s+/).length : 0);
      }, 0),
      recentNotes: notes.slice(0, 5),
      oldestNote: notes.length > 0 ? notes[notes.length - 1] : null,
      newestNote: notes.length > 0 ? notes[0] : null
    };

    return stats;
  } catch (error) {
    throw new Error(`Failed to get stats: ${error.message}`);
  }
}

module.exports = {
  createNote,
  getAllNotes,
  getNoteById,
  updateNote,
  deleteNote,
  searchNotes,
  getNoteHistory,
  getAllTags,
  getNotesStats,
  parseNoteMetadata,
  formatNoteWithMetadata
};