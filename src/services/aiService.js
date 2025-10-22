// AI Service for Secure Smart Notebook
// This is a placeholder implementation for AI features

/**
 * Generate summary of note content
 */
function generateSummary(content, maxLength = 200) {
    if (!content || content.trim().length === 0) {
        return 'No content to summarize';
    }
    
    // Simple extractive summarization
    const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 10);
    
    if (sentences.length === 0) {
        return content.substring(0, maxLength) + (content.length > maxLength ? '...' : '');
    }
    
    // Score sentences by length and position (first sentences are more important)
    const scoredSentences = sentences.map((sentence, index) => ({
        sentence: sentence.trim(),
        score: sentence.length * (1 - index * 0.1) // Longer sentences, earlier position = higher score
    }));
    
    // Sort by score and take top sentences
    scoredSentences.sort((a, b) => b.score - a.score);
    
    let summary = '';
    let currentLength = 0;
    
    for (const item of scoredSentences) {
        if (currentLength + item.sentence.length > maxLength) break;
        summary += item.sentence + '. ';
        currentLength += item.sentence.length + 2;
    }
    
    return summary.trim() || content.substring(0, maxLength) + '...';
}

/**
 * Auto-detect and suggest tags from content
 */
function suggestTags(content, title = '') {
    if (!content && !title) return [];
    
    const text = (title + ' ' + content).toLowerCase();
    
    // Common tag patterns
    const tagPatterns = [
        // Programming
        { pattern: /\b(javascript|js|node|react|vue|angular)\b/g, tag: '#javascript' },
        { pattern: /\b(python|django|flask|pandas)\b/g, tag: '#python' },
        { pattern: /\b(java|spring|maven|gradle)\b/g, tag: '#java' },
        { pattern: /\b(html|css|scss|sass)\b/g, tag: '#frontend' },
        { pattern: /\b(sql|database|mysql|postgres)\b/g, tag: '#database' },
        { pattern: /\b(git|github|version control)\b/g, tag: '#git' },
        { pattern: /\b(api|rest|graphql|endpoint)\b/g, tag: '#api' },
        
        // Work/Business
        { pattern: /\b(meeting|conference|presentation)\b/g, tag: '#meeting' },
        { pattern: /\b(project|deadline|milestone)\b/g, tag: '#project' },
        { pattern: /\b(todo|task|action item)\b/g, tag: '#todo' },
        { pattern: /\b(budget|finance|cost|expense)\b/g, tag: '#finance' },
        
        // Learning
        { pattern: /\b(course|tutorial|learn|study)\b/g, tag: '#learning' },
        { pattern: /\b(book|reading|article)\b/g, tag: '#reading' },
        { pattern: /\b(research|analysis|investigation)\b/g, tag: '#research' },
        
        // Personal
        { pattern: /\b(idea|brainstorm|concept)\b/g, tag: '#ideas' },
        { pattern: /\b(recipe|cooking|food)\b/g, tag: '#recipe' },
        { pattern: /\b(travel|trip|vacation)\b/g, tag: '#travel' },
        { pattern: /\b(health|fitness|exercise)\b/g, tag: '#health' },
        
        // General
        { pattern: /\b(important|urgent|priority)\b/g, tag: '#important' },
        { pattern: /\b(draft|rough|incomplete)\b/g, tag: '#draft' },
        { pattern: /\b(review|feedback|comments)\b/g, tag: '#review' }
    ];
    
    const suggestedTags = new Set();
    
    tagPatterns.forEach(({ pattern, tag }) => {
        if (pattern.test(text)) {
            suggestedTags.add(tag);
        }
    });
    
    // Extract hashtags already in content
    const existingTags = content.match(/#[a-zA-Z0-9_]+/g) || [];
    existingTags.forEach(tag => suggestedTags.add(tag));
    
    return Array.from(suggestedTags).slice(0, 5); // Limit to 5 suggestions
}

/**
 * Generate quiz questions from note content
 */
function generateQuizQuestions(content, count = 5) {
    if (!content || content.trim().length < 50) {
        return [];
    }
    
    const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 20);
    
    if (sentences.length < count) {
        return sentences.map((sentence, index) => ({
            id: index + 1,
            type: 'fill-in-the-blank',
            question: generateFillInTheBlank(sentence.trim()),
            answer: sentence.trim()
        }));
    }
    
    const questions = [];
    const usedSentences = new Set();
    
    while (questions.length < count && usedSentences.size < sentences.length) {
        const randomIndex = Math.floor(Math.random() * sentences.length);
        
        if (!usedSentences.has(randomIndex)) {
            usedSentences.add(randomIndex);
            const sentence = sentences[randomIndex].trim();
            
            questions.push({
                id: questions.length + 1,
                type: 'fill-in-the-blank',
                question: generateFillInTheBlank(sentence),
                answer: sentence
            });
        }
    }
    
    return questions;
}

/**
 * Generate fill-in-the-blank question from sentence
 */
function generateFillInTheBlank(sentence) {
    const words = sentence.split(' ');
    
    if (words.length < 4) return sentence + ' (Complete this statement)';
    
    // Remove a significant word (not articles, prepositions, etc.)
    const significantWords = words.filter((word, index) => {
        const lowerWord = word.toLowerCase();
        const commonWords = ['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by'];
        return !commonWords.includes(lowerWord) && word.length > 3;
    });
    
    if (significantWords.length === 0) {
        return sentence + ' (Complete this statement)';
    }
    
    const wordToRemove = significantWords[Math.floor(Math.random() * significantWords.length)];
    const blank = '_'.repeat(wordToRemove.length);
    
    return sentence.replace(wordToRemove, blank);
}

/**
 * Analyze writing patterns and provide insights
 */
function analyzeWritingPatterns(notes) {
    if (!notes || notes.length === 0) {
        return {
            totalNotes: 0,
            totalWords: 0,
            averageWordsPerNote: 0,
            mostUsedTags: [],
            writingFrequency: {},
            insights: []
        };
    }
    
    const totalWords = notes.reduce((sum, note) => {
        return sum + (note.content ? note.content.split(/\s+/).length : 0);
    }, 0);
    
    const averageWordsPerNote = Math.round(totalWords / notes.length);
    
    // Analyze tags
    const tagFrequency = {};
    notes.forEach(note => {
        if (note.Tags) {
            note.Tags.forEach(tag => {
                tagFrequency[tag] = (tagFrequency[tag] || 0) + 1;
            });
        }
    });
    
    const mostUsedTags = Object.entries(tagFrequency)
        .sort(([,a], [,b]) => b - a)
        .slice(0, 10)
        .map(([tag, count]) => ({ tag, count }));
    
    // Analyze writing frequency by day of week
    const dayFrequency = {};
    notes.forEach(note => {
        if (note.Created) {
            const day = new Date(note.Created).toLocaleDateString('en', { weekday: 'long' });
            dayFrequency[day] = (dayFrequency[day] || 0) + 1;
        }
    });
    
    // Generate insights
    const insights = [];
    
    if (averageWordsPerNote > 500) {
        insights.push('You tend to write detailed, comprehensive notes.');
    } else if (averageWordsPerNote < 100) {
        insights.push('You prefer concise, brief notes.');
    }
    
    if (mostUsedTags.length > 0) {
        insights.push(`Your most common topic is ${mostUsedTags[0].tag}.`);
    }
    
    const mostActiveDay = Object.entries(dayFrequency)
        .sort(([,a], [,b]) => b - a)[0];
    
    if (mostActiveDay) {
        insights.push(`You write most often on ${mostActiveDay[0]}s.`);
    }
    
    return {
        totalNotes: notes.length,
        totalWords,
        averageWordsPerNote,
        mostUsedTags,
        writingFrequency: dayFrequency,
        insights
    };
}

/**
 * Simple chatbot responses based on notes content
 */
function generateChatResponse(question, notes) {
    if (!question || !notes || notes.length === 0) {
        return "I don't have enough information to answer that question.";
    }
    
    const lowerQuestion = question.toLowerCase();
    
    // Simple keyword matching
    const relevantNotes = notes.filter(note => {
        const noteText = (note.Title + ' ' + note.content).toLowerCase();
        const questionWords = lowerQuestion.split(' ').filter(word => word.length > 3);
        return questionWords.some(word => noteText.includes(word));
    });
    
    if (relevantNotes.length === 0) {
        return "I couldn't find any notes related to your question. Try asking about topics you've written about.";
    }
    
    // Return summary of most relevant note
    const mostRelevant = relevantNotes[0];
    const summary = generateSummary(mostRelevant.content, 150);
    
    return `Based on your note "${mostRelevant.Title}": ${summary}`;
}

/**
 * Extract key concepts from content
 */
function extractKeyConcepts(content) {
    if (!content) return [];
    
    // Simple concept extraction based on capitalized words and phrases
    const concepts = new Set();
    
    // Extract capitalized words (potential proper nouns/concepts)
    const capitalizedWords = content.match(/\b[A-Z][a-zA-Z]+\b/g) || [];
    capitalizedWords.forEach(word => {
        if (word.length > 3) concepts.add(word);
    });
    
    // Extract quoted phrases
    const quotedPhrases = content.match(/"([^"]+)"/g) || [];
    quotedPhrases.forEach(phrase => {
        concepts.add(phrase.replace(/"/g, ''));
    });
    
    // Extract technical terms (words with specific patterns)
    const technicalTerms = content.match(/\b[a-zA-Z]+[A-Z][a-zA-Z]*\b/g) || []; // camelCase
    technicalTerms.forEach(term => concepts.add(term));
    
    return Array.from(concepts).slice(0, 10);
}

module.exports = {
    generateSummary,
    suggestTags,
    generateQuizQuestions,
    analyzeWritingPatterns,
    generateChatResponse,
    extractKeyConcepts
};