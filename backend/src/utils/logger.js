import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../../');

const LOGS_DIR = path.join(ROOT_DIR, 'logs');
const APP_LOG = path.join(LOGS_DIR, 'app.log');
const ERROR_LOG = path.join(LOGS_DIR, 'error.log');

// Ensure logs directory exists
fs.ensureDirSync(LOGS_DIR);

/**
 * Format log message with timestamp
 */
function formatLog(level, message) {
  const timestamp = new Date().toISOString();
  return `[${timestamp}] [${level.toUpperCase()}] ${message}\n`;
}

/**
 * Write to log file
 */
async function writeLog(file, level, message) {
  try {
    const logMessage = formatLog(level, message);
    await fs.appendFile(file, logMessage);
  } catch (error) {
    console.error('Error writing to log file:', error);
  }
}

/**
 * Log info message
 */
export function info(message) {
  console.log(message);
  writeLog(APP_LOG, 'info', message);
}

/**
 * Log warning message
 */
export function warn(message) {
  console.warn(message);
  writeLog(APP_LOG, 'warn', message);
  writeLog(ERROR_LOG, 'warn', message);
}

/**
 * Log error message
 */
export function error(message, err = null) {
  const errorMessage = err ? `${message}: ${err.message || err}` : message;
  console.error(errorMessage);
  writeLog(APP_LOG, 'error', errorMessage);
  writeLog(ERROR_LOG, 'error', errorMessage);
  
  if (err && err.stack) {
    writeLog(ERROR_LOG, 'error', err.stack);
  }
}

