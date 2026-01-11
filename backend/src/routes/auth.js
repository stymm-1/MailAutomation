import express from 'express';
import { loadCredentials, getAuthUrl, getTokens } from '../config/oauth.js';
import { saveTokens, isAuthenticated, getUserEmail, getValidAccessToken } from '../middleware/tokenManager.js';
import { google } from 'googleapis';

const router = express.Router();

// Initialize OAuth on module load
loadCredentials().catch(err => {
  console.error('Failed to load OAuth credentials:', err);
});

/**
 * GET /api/auth/url
 * Generate OAuth authorization URL
 */
router.get('/url', async (req, res) => {
  try {
    const authUrl = getAuthUrl();
    res.json({ authUrl });
  } catch (error) {
    console.error('Error generating auth URL:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/auth/callback
 * Handle OAuth callback and exchange code for tokens
 */
router.get('/callback', async (req, res) => {
  const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5080';
  
  try {
    const { code, error } = req.query;
    
    if (error) {
      return res.redirect(`${FRONTEND_URL}?auth=error&message=${encodeURIComponent(error)}`);
    }
    
    if (!code) {
      return res.redirect(`${FRONTEND_URL}?auth=error&message=${encodeURIComponent('Authorization code not provided')}`);
    }
    
    // Exchange code for tokens
    const tokens = await getTokens(code);
    
    // Get user email
    const oauth2Client = await loadCredentials();
    oauth2Client.setCredentials(tokens);
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
    const profile = await gmail.users.getProfile({ userId: 'me' });
    const email = profile.data.emailAddress;
    
    // Save tokens with email
    await saveTokens({ ...tokens, email });
    
    // Redirect to frontend with success
    res.redirect(`${FRONTEND_URL}?auth=success`);
  } catch (error) {
    console.error('Error in OAuth callback:', error);
    res.redirect(`${FRONTEND_URL}?auth=error&message=${encodeURIComponent(error.message)}`);
  }
});

/**
 * GET /api/auth/status
 * Check authentication status
 */
router.get('/status', async (req, res) => {
  try {
    const authenticated = await isAuthenticated();
    const email = authenticated ? await getUserEmail() : null;
    
    res.json({
      authenticated,
      email
    });
  } catch (error) {
    console.error('Error checking auth status:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/auth/refresh
 * Manually refresh access token
 */
router.post('/refresh', async (req, res) => {
  try {
    const { refreshAccessToken } = await import('../middleware/tokenManager.js');
    const tokens = await refreshAccessToken();
    res.json({ success: true, email: tokens.email });
  } catch (error) {
    console.error('Error refreshing token:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;

