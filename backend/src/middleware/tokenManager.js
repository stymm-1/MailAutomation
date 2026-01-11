import crypto from 'crypto';
import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';
import { getOAuth2Client, setCredentials } from '../config/oauth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../../');

const TOKEN_STORE_PATH = path.join(ROOT_DIR, 'config', 'token_store.json');
const KEY_PATH = path.join(ROOT_DIR, 'config', '.key');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const SALT_LENGTH = 64;
const TAG_LENGTH = 16;
const KEY_LENGTH = 32;
const ITERATIONS = 100000;

/**
 * Get or generate encryption key
 */
async function getEncryptionKey() {
  let key;
  
  // Try to load existing key
  if (await fs.pathExists(KEY_PATH)) {
    key = await fs.readFile(KEY_PATH, 'utf8');
  } else {
    // Generate new key
    key = crypto.randomBytes(32).toString('hex');
    await fs.ensureDir(path.dirname(KEY_PATH));
    await fs.writeFile(KEY_PATH, key, { mode: 0o600 }); // Read/write for owner only
  }
  
  return Buffer.from(key, 'hex');
}

/**
 * Encrypt token data
 */
async function encryptToken(tokenData) {
  const key = await getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(tokenData), 'utf8'),
    cipher.final()
  ]);
  
  const tag = cipher.getAuthTag();
  
  // Combine iv, tag, and encrypted data
  const combined = Buffer.concat([
    iv,
    tag,
    encrypted
  ]);
  
  return combined.toString('base64');
}

/**
 * Decrypt token data
 */
async function decryptToken(encryptedData) {
  const key = await getEncryptionKey();
  const combined = Buffer.from(encryptedData, 'base64');
  
  const iv = combined.slice(0, IV_LENGTH);
  const tag = combined.slice(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const encrypted = combined.slice(IV_LENGTH + TAG_LENGTH);
  
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final()
  ]);
  
  return JSON.parse(decrypted.toString('utf8'));
}

/**
 * Load tokens from storage
 */
export async function loadTokens() {
  try {
    if (!(await fs.pathExists(TOKEN_STORE_PATH))) {
      return null;
    }
    
    const encrypted = await fs.readJSON(TOKEN_STORE_PATH);
    const tokens = await decryptToken(encrypted.data);
    
    // Set credentials in OAuth2 client
    setCredentials(tokens);
    
    return tokens;
  } catch (error) {
    console.error('Error loading tokens:', error);
    return null;
  }
}

/**
 * Save tokens to storage
 */
export async function saveTokens(tokens) {
  try {
    await fs.ensureDir(path.dirname(TOKEN_STORE_PATH));
    const encrypted = await encryptToken(tokens);
    
    await fs.writeJSON(TOKEN_STORE_PATH, { data: encrypted }, { spaces: 2, mode: 0o600 });
    
    // Set credentials in OAuth2 client
    setCredentials(tokens);
    
    return true;
  } catch (error) {
    console.error('Error saving tokens:', error);
    throw error;
  }
}

/**
 * Refresh access token using refresh token
 */
export async function refreshAccessToken() {
  try {
    const tokens = await loadTokens();
    
    if (!tokens || !tokens.refresh_token) {
      throw new Error('No refresh token available');
    }
    
    const client = getOAuth2Client();
    client.setCredentials({
      refresh_token: tokens.refresh_token
    });
    
    const { credentials } = await client.refreshAccessToken();
    
    // Merge new tokens with existing ones
    const updatedTokens = {
      ...tokens,
      ...credentials
    };
    
    await saveTokens(updatedTokens);
    
    return updatedTokens;
  } catch (error) {
    console.error('Error refreshing token:', error);
    throw error;
  }
}

/**
 * Get valid access token (refresh if needed)
 */
export async function getValidAccessToken() {
  try {
    let tokens = await loadTokens();
    
    if (!tokens) {
      throw new Error('No tokens available. Please authenticate first.');
    }
    
    // Check if token is expired (with 5 minute buffer)
    const expiryTime = tokens.expiry_date;
    const now = Date.now();
    const buffer = 5 * 60 * 1000; // 5 minutes
    
    if (expiryTime && (now + buffer) >= expiryTime) {
      // Token expired or about to expire, refresh it
      tokens = await refreshAccessToken();
    }
    
    return tokens.access_token;
  } catch (error) {
    console.error('Error getting valid access token:', error);
    throw error;
  }
}

/**
 * Check if user is authenticated
 */
export async function isAuthenticated() {
  try {
    const tokens = await loadTokens();
    return tokens !== null && tokens.access_token !== undefined;
  } catch (error) {
    return false;
  }
}

/**
 * Get user email from token
 */
export async function getUserEmail() {
  try {
    const tokens = await loadTokens();
    return tokens.email || null;
  } catch (error) {
    return null;
  }
}

