const diff = require('diff');

/**
 * Generate diff between two text versions
 */
function generateTextDiff(oldText, newText) {
    const changes = diff.diffLines(oldText || '', newText || '');
    
    return changes.map((change, index) => ({
        id: index,
        type: change.added ? 'added' : change.removed ? 'removed' : 'unchanged',
        value: change.value,
        count: change.count || 0
    }));
}

/**
 * Generate word-level diff for smaller changes
 */
function generateWordDiff(oldText, newText) {
    const changes = diff.diffWords(oldText || '', newText || '');
    
    return changes.map((change, index) => ({
        id: index,
        type: change.added ? 'added' : change.removed ? 'removed' : 'unchanged',
        value: change.value,
        count: change.count || 0
    }));
}

/**
 * Generate character-level diff for very precise changes
 */
function generateCharDiff(oldText, newText) {
    const changes = diff.diffChars(oldText || '', newText || '');
    
    return changes.map((change, index) => ({
        id: index,
        type: change.added ? 'added' : change.removed ? 'removed' : 'unchanged',
        value: change.value,
        count: change.count || 0
    }));
}

/**
 * Generate HTML representation of diff
 */
function generateDiffHtml(diffResult, options = {}) {
    const { showLineNumbers = true, contextLines = 3 } = options;
    
    let html = '<div class="diff-container">';
    let lineNumber = 1;
    
    diffResult.forEach(change => {
        const lines = change.value.split('\n');
        
        lines.forEach((line, index) => {
            if (index === lines.length - 1 && line === '') return; // Skip empty last line
            
            const cssClass = change.type === 'added' ? 'diff-added' : 
                           change.type === 'removed' ? 'diff-removed' : 
                           'diff-unchanged';
            
            const prefix = change.type === 'added' ? '+' : 
                          change.type === 'removed' ? '-' : 
                          ' ';
            
            html += `<div class="diff-line ${cssClass}">`;
            
            if (showLineNumbers) {
                html += `<span class="diff-line-number">${lineNumber}</span>`;
            }
            
            html += `<span class="diff-prefix">${prefix}</span>`;
            html += `<span class="diff-content">${escapeHtml(line)}</span>`;
            html += '</div>';
            
            if (change.type !== 'removed') {
                lineNumber++;
            }
        });
    });
    
    html += '</div>';
    return html;
}

/**
 * Generate side-by-side diff HTML
 */
function generateSideBySideDiffHtml(oldText, newText) {
    const changes = diff.diffLines(oldText || '', newText || '');
    
    let oldHtml = '<div class="diff-side diff-old">';
    let newHtml = '<div class="diff-side diff-new">';
    
    let oldLineNumber = 1;
    let newLineNumber = 1;
    
    changes.forEach(change => {
        const lines = change.value.split('\n');
        
        lines.forEach((line, index) => {
            if (index === lines.length - 1 && line === '') return;
            
            if (change.removed) {
                oldHtml += `
                    <div class="diff-line diff-removed">
                        <span class="diff-line-number">${oldLineNumber}</span>
                        <span class="diff-content">${escapeHtml(line)}</span>
                    </div>
                `;
                oldLineNumber++;
            } else if (change.added) {
                newHtml += `
                    <div class="diff-line diff-added">
                        <span class="diff-line-number">${newLineNumber}</span>
                        <span class="diff-content">${escapeHtml(line)}</span>
                    </div>
                `;
                newLineNumber++;
            } else {
                // Unchanged line appears in both sides
                const unchangedLine = `
                    <div class="diff-line diff-unchanged">
                        <span class="diff-line-number">%d</span>
                        <span class="diff-content">${escapeHtml(line)}</span>
                    </div>
                `;
                
                oldHtml += unchangedLine.replace('%d', oldLineNumber);
                newHtml += unchangedLine.replace('%d', newLineNumber);
                
                oldLineNumber++;
                newLineNumber++;
            }
        });
    });
    
    oldHtml += '</div>';
    newHtml += '</div>';
    
    return `
        <div class="diff-side-by-side">
            <div class="diff-header">
                <div class="diff-header-old">Original</div>
                <div class="diff-header-new">Modified</div>
            </div>
            <div class="diff-content-container">
                ${oldHtml}
                ${newHtml}
            </div>
        </div>
    `;
}

/**
 * Generate diff statistics
 */
function generateDiffStats(oldText, newText) {
    const changes = diff.diffLines(oldText || '', newText || '');
    
    let added = 0;
    let removed = 0;
    let unchanged = 0;
    
    changes.forEach(change => {
        const lineCount = (change.value.match(/\n/g) || []).length;
        
        if (change.added) {
            added += lineCount;
        } else if (change.removed) {
            removed += lineCount;
        } else {
            unchanged += lineCount;
        }
    });
    
    const total = added + removed + unchanged;
    
    return {
        added,
        removed,
        unchanged,
        total,
        percentChanged: total > 0 ? Math.round(((added + removed) / total) * 100) : 0
    };
}

/**
 * Compare note metadata
 */
function compareNoteMetadata(oldNote, newNote) {
    const changes = [];
    
    const fields = ['Title', 'Tags', 'Created', 'Updated', 'Version'];
    
    fields.forEach(field => {
        const oldValue = oldNote[field];
        const newValue = newNote[field];
        
        if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
            changes.push({
                field,
                oldValue,
                newValue,
                type: 'modified'
            });
        }
    });
    
    return changes;
}

/**
 * Escape HTML characters
 */
function escapeHtml(text) {
    if (!text) return '';
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Generate unified diff format (like git diff)
 */
function generateUnifiedDiff(oldText, newText, options = {}) {
    const { 
        oldFileName = 'a/note.txt', 
        newFileName = 'b/note.txt',
        context = 3 
    } = options;
    
    const patch = diff.createPatch(
        'note.txt',
        oldText || '',
        newText || '',
        oldFileName,
        newFileName,
        { context }
    );
    
    return patch;
}

module.exports = {
    generateTextDiff,
    generateWordDiff,
    generateCharDiff,
    generateDiffHtml,
    generateSideBySideDiffHtml,
    generateDiffStats,
    compareNoteMetadata,
    generateUnifiedDiff
};