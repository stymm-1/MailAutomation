import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../../');

const EMAILS_FILE = path.join(ROOT_DIR, 'data', 'emails.json');
const HISTORY_FILE = path.join(ROOT_DIR, 'data', 'history.json');

/**
 * Ensure data directory exists
 */
async function ensureDataDir() {
  const dataDir = path.join(ROOT_DIR, 'data');
  await fs.ensureDir(dataDir);
}

/**
 * Create backup of file before writing
 */
async function backupFile(filePath) {
  try {
    if (await fs.pathExists(filePath)) {
      const backupPath = `${filePath}.backup`;
      await fs.copyFile(filePath, backupPath);
    }
  } catch (error) {
    console.warn('Failed to create backup:', error.message);
  }
}

/**
 * Atomic write: write to temp file, then rename
 */
async function atomicWrite(filePath, data) {
  const tempPath = `${filePath}.tmp`;
  await fs.writeJSON(tempPath, data, { spaces: 2 });
  await fs.move(tempPath, filePath, { overwrite: true });
}

/**
 * Read emails from JSON file
 */
export async function readEmails() {
  await ensureDataDir();
  try {
    if (await fs.pathExists(EMAILS_FILE)) {
      const data = await fs.readJSON(EMAILS_FILE);
      return data.emails || [];
    }
    return [];
  } catch (error) {
    console.error('Error reading emails:', error);
    return [];
  }
}

/**
 * Write emails to JSON file
 */
export async function writeEmails(emails) {
  await ensureDataDir();
  await backupFile(EMAILS_FILE);
  const data = { emails };
  await atomicWrite(EMAILS_FILE, data);
}

/**
 * Read history from JSON file
 */
export async function readHistory() {
  await ensureDataDir();
  try {
    if (await fs.pathExists(HISTORY_FILE)) {
      const data = await fs.readJSON(HISTORY_FILE);
      return data.history || [];
    }
    return [];
  } catch (error) {
    console.error('Error reading history:', error);
    return [];
  }
}

/**
 * Append to history (immutable, append-only)
 */
export async function appendHistory(entry) {
  await ensureDataDir();
  const history = await readHistory();
  const newEntry = {
    ...entry,
    timestamp: new Date().toISOString(),
  };
  history.push(newEntry);
  await backupFile(HISTORY_FILE);
  const data = { history };
  await atomicWrite(HISTORY_FILE, data);
}

/**
 * Validate email schema
 */
export function validateEmail(email) {
  const required = ['id', 'from', 'to', 'subject', 'body', 'status'];
  const missing = required.filter(field => !email[field]);
  
  if (missing.length > 0) {
    throw new Error(`Missing required fields: ${missing.join(', ')}`);
  }
  
  if (!Array.isArray(email.to) || email.to.length === 0) {
    throw new Error('"to" must be a non-empty array');
  }
  
  if (!['pending', 'scheduled', 'sent', 'failed'].includes(email.status)) {
    throw new Error(`Invalid status: ${email.status}`);
  }
  
  if (email.body && !['html', 'text'].includes(email.body.type)) {
    throw new Error(`Invalid body type: ${email.body.type}`);
  }
  
  return true;
}

