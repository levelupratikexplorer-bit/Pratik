const fs = require('fs').promises;
const path = require('path');

/**
 * Ensure all required directories exist
 */
async function ensureDirectories() {
  const directories = [
    path.join(process.cwd(), 'notes'),
    path.join(process.cwd(), 'notes', 'history'),
    path.join(process.cwd(), 'public'),
    path.join(process.cwd(), 'backups')
  ];

  for (const dir of directories) {
    try {
      await fs.access(dir);
    } catch (error) {
      if (error.code === 'ENOENT') {
        await fs.mkdir(dir, { recursive: true });
        console.log(`📁 Created directory: ${dir}`);
      } else {
        throw error;
      }
    }
  }
}

/**
 * Check if a file exists
 */
async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Get file stats safely
 */
async function getFileStats(filePath) {
  try {
    return await fs.stat(filePath);
  } catch {
    return null;
  }
}

/**
 * Read file safely with encoding
 */
async function readFileSafe(filePath, encoding = 'utf8') {
  try {
    return await fs.readFile(filePath, encoding);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

/**
 * Write file safely with atomic operation
 */
async function writeFileSafe(filePath, content, encoding = 'utf8') {
  const tempPath = `${filePath}.tmp`;
  
  try {
    await fs.writeFile(tempPath, content, encoding);
    await fs.rename(tempPath, filePath);
  } catch (error) {
    // Clean up temp file if it exists
    try {
      await fs.unlink(tempPath);
    } catch {}
    throw error;
  }
}

/**
 * Delete file safely
 */
async function deleteFileSafe(filePath) {
  try {
    await fs.unlink(filePath);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') {
      return false; // File didn't exist
    }
    throw error;
  }
}

/**
 * List files in directory with optional filtering
 */
async function listFiles(dirPath, filter = null) {
  try {
    const files = await fs.readdir(dirPath);
    
    if (filter) {
      return files.filter(filter);
    }
    
    return files;
  } catch (error) {
    if (error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

/**
 * Get directory size recursively
 */
async function getDirectorySize(dirPath) {
  let totalSize = 0;
  
  try {
    const files = await fs.readdir(dirPath);
    
    for (const file of files) {
      const filePath = path.join(dirPath, file);
      const stats = await fs.stat(filePath);
      
      if (stats.isDirectory()) {
        totalSize += await getDirectorySize(filePath);
      } else {
        totalSize += stats.size;
      }
    }
  } catch (error) {
    // Ignore errors for individual files/directories
  }
  
  return totalSize;
}

/**
 * Create backup of a file
 */
async function createBackup(filePath, backupDir) {
  const fileName = path.basename(filePath);
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFileName = `${timestamp}_${fileName}`;
  const backupPath = path.join(backupDir, backupFileName);
  
  try {
    const content = await fs.readFile(filePath);
    await fs.writeFile(backupPath, content);
    return backupPath;
  } catch (error) {
    throw new Error(`Failed to create backup: ${error.message}`);
  }
}

/**
 * Clean old backup files (keep only the most recent N files)
 */
async function cleanOldBackups(backupDir, keepCount = 10) {
  try {
    const files = await fs.readdir(backupDir);
    const fileStats = [];
    
    for (const file of files) {
      const filePath = path.join(backupDir, file);
      const stats = await fs.stat(filePath);
      fileStats.push({ file, path: filePath, mtime: stats.mtime });
    }
    
    // Sort by modification time (newest first)
    fileStats.sort((a, b) => b.mtime - a.mtime);
    
    // Delete files beyond keepCount
    const filesToDelete = fileStats.slice(keepCount);
    
    for (const { path: filePath } of filesToDelete) {
      await fs.unlink(filePath);
    }
    
    return filesToDelete.length;
  } catch (error) {
    console.error('Error cleaning old backups:', error);
    return 0;
  }
}

module.exports = {
  ensureDirectories,
  fileExists,
  getFileStats,
  readFileSafe,
  writeFileSafe,
  deleteFileSafe,
  listFiles,
  getDirectorySize,
  createBackup,
  cleanOldBackups
};