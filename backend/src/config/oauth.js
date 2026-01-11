import { google } from 'googleapis';
import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../../');

const CREDENTIALS_PATH = path.join(ROOT_DIR, 'config', 'oauth_credentials.json');
const SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.metadata'
];
const REDIRECT_URI = 'http://localhost:5081/api/auth/callback';

let oauth2Client = null;

/**
 * Load OAuth credentials from config file
 */
export async function loadCredentials() {
  try {
    if (!(await fs.pathExists(CREDENTIALS_PATH))) {
      throw new Error('OAuth credentials file not found. Please place oauth_credentials.json in the config directory.');
    }
    
    const credentials = await fs.readJSON(CREDENTIALS_PATH);
    
    if (!credentials.installed && !credentials.web) {
      throw new Error('Invalid credentials format. Expected "installed" or "web" property.');
    }
    
    const clientConfig = credentials.installed || credentials.web;
    
    oauth2Client = new google.auth.OAuth2(
      clientConfig.client_id,
      clientConfig.client_secret,
      REDIRECT_URI
    );
    
    return oauth2Client;
  } catch (error) {
    console.error('Error loading OAuth credentials:', error);
    throw error;
  }
}

/**
 * Get OAuth2 client instance
 */
export function getOAuth2Client() {
  if (!oauth2Client) {
    throw new Error('OAuth2 client not initialized. Call loadCredentials() first.');
  }
  return oauth2Client;
}

/**
 * Generate OAuth authorization URL
 */
export function getAuthUrl() {
  const client = getOAuth2Client();
  
  return client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    prompt: 'consent', // Force consent to get refresh token
  });
}

/**
 * Exchange authorization code for tokens
 */
export async function getTokens(code) {
  const client = getOAuth2Client();
  
  try {
    const { tokens } = await client.getToken(code);
    return tokens;
  } catch (error) {
    console.error('Error getting tokens:', error);
    throw error;
  }
}

/**
 * Set credentials for OAuth2 client
 */
export function setCredentials(tokens) {
  const client = getOAuth2Client();
  client.setCredentials(tokens);
  return client;
}

