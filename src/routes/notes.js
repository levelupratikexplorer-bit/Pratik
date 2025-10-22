const express = require('express');
const {
  createNote,
  getAllNotes,
  getNoteById,
  updateNote,
  deleteNote,
  searchNotes,
  getNoteHistory,
  getAllTags,
  getNotesStats
} = require('../services/noteService');

const {
  generateTextDiff,
  generateDiffHtml,
  generateSideBySideDiffHtml,
  generateDiffStats,
  compareNoteMetadata
} = require('../services/diffService');

const {
  exportNotesAsJson,
  exportNotesAsMarkdownZip,
  exportNotesAsTextZip,
  createEncryptedBackup
} = require('../services/exportService');

const {
  generateSummary,
  suggestTags,
  generateQuizQuestions,
  analyzeWritingPatterns,
  generateChatResponse
} = require('../services/aiService');

const router = express.Router();

/**
 * Get all tags
 * GET /api/notes/meta/tags
 */
router.get('/meta/tags', async (req, res) => {
  try {
    const tags = await getAllTags();
    res.json({ tags });

  } catch (error) {
    console.error('Get tags error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Get notes statistics
 * GET /api/notes/meta/stats
 */
router.get('/meta/stats', async (req, res) => {
  try {
    const stats = await getNotesStats();
    res.json(stats);

  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Get all notes or search notes
 * GET /api/notes?search=query&tags=tag1,tag2&dateFrom=date&dateTo=date
 */
router.get('/', async (req, res) => {
  try {
    const { search, tags, dateFrom, dateTo, limit, offset } = req.query;

    let notes;

    if (search || tags || dateFrom || dateTo) {
      // Search with filters
      const filters = {};
      
      if (tags) {
        filters.tags = tags.split(',').map(tag => tag.trim()).filter(tag => tag);
      }
      
      if (dateFrom) filters.dateFrom = dateFrom;
      if (dateTo) filters.dateTo = dateTo;

      notes = await searchNotes(search || '', filters);
    } else {
      // Get all notes
      notes = await getAllNotes();
    }

    // Apply pagination if requested
    const startIndex = parseInt(offset) || 0;
    const limitNum = parseInt(limit) || notes.length;
    const paginatedNotes = notes.slice(startIndex, startIndex + limitNum);

    // Remove content from list view for performance
    const notesWithoutContent = paginatedNotes.map(note => {
      const { content, ...noteWithoutContent } = note;
      return {
        ...noteWithoutContent,
        preview: content ? content.substring(0, 200) + (content.length > 200 ? '...' : '') : ''
      };
    });

    res.json({
      notes: notesWithoutContent,
      total: notes.length,
      offset: startIndex,
      limit: limitNum
    });

  } catch (error) {
    console.error('Get notes error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Get a specific note by ID
 * GET /api/notes/:id
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const note = await getNoteById(id);

    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    res.json(note);

  } catch (error) {
    console.error('Get note error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Create a new note
 * POST /api/notes
 */
router.post('/', async (req, res) => {
  try {
    const { title, content = '', tags = [] } = req.body;

    if (!title || title.trim() === '') {
      return res.status(400).json({ error: 'Note title is required' });
    }

    // Validate and clean tags
    const cleanTags = tags
      .map(tag => tag.trim())
      .filter(tag => tag)
      .map(tag => tag.startsWith('#') ? tag : `#${tag}`);

    const note = await createNote(title.trim(), content, cleanTags);

    res.status(201).json(note);

  } catch (error) {
    console.error('Create note error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Update a note
 * PUT /api/notes/:id
 */
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    // Validate title if provided
    if (updates.Title !== undefined && (!updates.Title || updates.Title.trim() === '')) {
      return res.status(400).json({ error: 'Note title cannot be empty' });
    }

    // Clean title
    if (updates.Title) {
      updates.Title = updates.Title.trim();
    }

    // Validate and clean tags if provided
    if (updates.Tags) {
      updates.Tags = updates.Tags
        .map(tag => tag.trim())
        .filter(tag => tag)
        .map(tag => tag.startsWith('#') ? tag : `#${tag}`);
    }

    const updatedNote = await updateNote(id, updates);

    res.json(updatedNote);

  } catch (error) {
    console.error('Update note error:', error);
    if (error.message === 'Note not found') {
      res.status(404).json({ error: error.message });
    } else {
      res.status(500).json({ error: error.message });
    }
  }
});

/**
 * Delete a note
 * DELETE /api/notes/:id
 */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    await deleteNote(id);

    res.json({ success: true, message: 'Note deleted successfully' });

  } catch (error) {
    console.error('Delete note error:', error);
    if (error.message === 'Note not found') {
      res.status(404).json({ error: error.message });
    } else {
      res.status(500).json({ error: error.message });
    }
  }
});

/**
 * Get note history/versions
 * GET /api/notes/:id/history
 */
router.get('/:id/history', async (req, res) => {
  try {
    const { id } = req.params;
    const history = await getNoteHistory(id);

    res.json({ history });

  } catch (error) {
    console.error('Get note history error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Compare two versions of a note
 * GET /api/notes/:id/compare?from=version1&to=version2
 */
router.get('/:id/compare', async (req, res) => {
  try {
    const { id } = req.params;
    const { from, to, format = 'json' } = req.query;

    if (!from || !to) {
      return res.status(400).json({ error: 'Both from and to version parameters are required' });
    }

    const history = await getNoteHistory(id);
    
    const fromVersion = history.find(h => h.Version == from);
    const toVersion = history.find(h => h.Version == to);

    if (!fromVersion || !toVersion) {
      return res.status(404).json({ error: 'One or both versions not found' });
    }

    // Generate diff
    const textDiff = generateTextDiff(fromVersion.content, toVersion.content);
    const stats = generateDiffStats(fromVersion.content, toVersion.content);
    const metadataChanges = compareNoteMetadata(fromVersion, toVersion);

    const result = {
      from: {
        version: fromVersion.Version,
        timestamp: fromVersion.timestamp,
        title: fromVersion.Title
      },
      to: {
        version: toVersion.Version,
        timestamp: toVersion.timestamp,
        title: toVersion.Title
      },
      diff: textDiff,
      stats,
      metadataChanges
    };

    // Generate HTML if requested
    if (format === 'html') {
      result.html = generateDiffHtml(textDiff);
    } else if (format === 'side-by-side') {
      result.html = generateSideBySideDiffHtml(fromVersion.content, toVersion.content);
    }

    res.json(result);

  } catch (error) {
    console.error('Compare versions error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Duplicate a note
 * POST /api/notes/:id/duplicate
 */
router.post('/:id/duplicate', async (req, res) => {
  try {
    const { id } = req.params;
    const originalNote = await getNoteById(id);

    if (!originalNote) {
      return res.status(404).json({ error: 'Note not found' });
    }

    const duplicatedNote = await createNote(
      `${originalNote.Title} (Copy)`,
      originalNote.content,
      originalNote.Tags || []
    );

    res.status(201).json(duplicatedNote);

  } catch (error) {
    console.error('Duplicate note error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Archive/unarchive a note
 * POST /api/notes/:id/archive
 */
router.post('/:id/archive', async (req, res) => {
  try {
    const { id } = req.params;
    const { archived = true } = req.body;

    const updatedNote = await updateNote(id, { Archived: archived });

    res.json(updatedNote);

  } catch (error) {
    console.error('Archive note error:', error);
    if (error.message === 'Note not found') {
      res.status(404).json({ error: error.message });
    } else {
      res.status(500).json({ error: error.message });
    }
  }
});

/**
 * Pin/unpin a note
 * POST /api/notes/:id/pin
 */
router.post('/:id/pin', async (req, res) => {
  try {
    const { id } = req.params;
    const { pinned = true } = req.body;

    const updatedNote = await updateNote(id, { Pinned: pinned });

    res.json(updatedNote);

  } catch (error) {
    console.error('Pin note error:', error);
    if (error.message === 'Note not found') {
      res.status(404).json({ error: error.message });
    } else {
      res.status(500).json({ error: error.message });
    }
  }
});

/**
 * Export notes in various formats
 * GET /api/notes/export?format=json|markdown|text&encrypted=true
 */
router.get('/export', async (req, res) => {
  try {
    const { format = 'json', encrypted = 'false', password } = req.query;
    
    if (encrypted === 'true') {
      if (!password) {
        return res.status(400).json({ error: 'Password required for encrypted export' });
      }
      
      const backup = await createEncryptedBackup(password);
      
      res.setHeader('Content-Disposition', `attachment; filename="${backup.filename}"`);
      res.setHeader('Content-Type', 'application/octet-stream');
      
      const fileStream = require('fs').createReadStream(backup.path);
      fileStream.pipe(res);
      
      return;
    }
    
    switch (format) {
      case 'json':
        const jsonData = await exportNotesAsJson();
        res.setHeader('Content-Disposition', `attachment; filename="notes-export-${Date.now()}.json"`);
        res.setHeader('Content-Type', 'application/json');
        res.send(jsonData);
        break;
        
      case 'markdown':
        const markdownZipPath = await exportNotesAsMarkdownZip();
        res.setHeader('Content-Disposition', `attachment; filename="notes-markdown-${Date.now()}.zip"`);
        res.setHeader('Content-Type', 'application/zip');
        
        const markdownStream = require('fs').createReadStream(markdownZipPath);
        markdownStream.pipe(res);
        
        // Clean up temp file after sending
        markdownStream.on('end', () => {
          require('fs').unlink(markdownZipPath, () => {});
        });
        break;
        
      case 'text':
        const textZipPath = await exportNotesAsTextZip();
        res.setHeader('Content-Disposition', `attachment; filename="notes-text-${Date.now()}.zip"`);
        res.setHeader('Content-Type', 'application/zip');
        
        const textStream = require('fs').createReadStream(textZipPath);
        textStream.pipe(res);
        
        // Clean up temp file after sending
        textStream.on('end', () => {
          require('fs').unlink(textZipPath, () => {});
        });
        break;
        
      default:
        return res.status(400).json({ error: 'Invalid export format. Use json, markdown, or text.' });
    }
    
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * AI-powered note analysis and suggestions
 * POST /api/notes/ai/analyze
 */
router.post('/ai/analyze', async (req, res) => {
  try {
    const { action, content, noteId } = req.body;
    
    if (!action) {
      return res.status(400).json({ error: 'Action parameter is required' });
    }
    
    switch (action) {
      case 'summarize':
        if (!content) {
          return res.status(400).json({ error: 'Content is required for summarization' });
        }
        const summary = generateSummary(content);
        res.json({ summary });
        break;
        
      case 'suggest-tags':
        if (!content) {
          return res.status(400).json({ error: 'Content is required for tag suggestions' });
        }
        const tags = suggestTags(content);
        res.json({ tags });
        break;
        
      case 'generate-quiz':
        if (!content) {
          return res.status(400).json({ error: 'Content is required for quiz generation' });
        }
        const questions = generateQuizQuestions(content);
        res.json({ questions });
        break;
        
      case 'analyze-patterns':
        const notes = await getAllNotes();
        const patterns = analyzeWritingPatterns(notes);
        res.json({ patterns });
        break;
        
      default:
        return res.status(400).json({ error: 'Invalid action. Use: summarize, suggest-tags, generate-quiz, or analyze-patterns' });
    }
    
  } catch (error) {
    console.error('AI analysis error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * AI chat assistant
 * POST /api/notes/ai/chat
 */
router.post('/ai/chat', async (req, res) => {
  try {
    const { question } = req.body;
    
    if (!question) {
      return res.status(400).json({ error: 'Question is required' });
    }
    
    const notes = await getAllNotes();
    const response = generateChatResponse(question, notes);
    
    res.json({ 
      question,
      response,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('AI chat error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;