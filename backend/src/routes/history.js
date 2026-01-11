import express from 'express';
import { readHistory } from '../services/fileManager.js';
import { getAllEmails } from '../services/emailService.js';

const router = express.Router();

/**
 * GET /api/history
 * Get email history with optional filters
 */
router.get('/', async (req, res) => {
  try {
    let history = await readHistory();
    
    // Apply filters
    if (req.query.action) {
      history = history.filter(h => h.action === req.query.action);
    }
    
    if (req.query.emailId) {
      history = history.filter(h => h.emailId === req.query.emailId);
    }
    
    if (req.query.dateFrom) {
      history = history.filter(h => new Date(h.timestamp) >= new Date(req.query.dateFrom));
    }
    
    if (req.query.dateTo) {
      history = history.filter(h => new Date(h.timestamp) <= new Date(req.query.dateTo));
    }
    
    // Sort by timestamp (newest first)
    history.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    
    res.json({ history });
  } catch (error) {
    console.error('Error getting history:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/history/followups
 * Get emails needing follow-up
 */
router.get('/followups', async (req, res) => {
  try {
    const emails = await getAllEmails({ status: 'sent' });
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const followups = emails.filter(email => {
      if (!email.followUpDate) return false;
      
      const followUpDate = new Date(email.followUpDate);
      followUpDate.setHours(0, 0, 0, 0);
      
      return followUpDate <= today;
    });
    
    // Separate into overdue and upcoming
    const overdue = followups.filter(e => {
      const followUpDate = new Date(e.followUpDate);
      followUpDate.setHours(0, 0, 0, 0);
      return followUpDate < today;
    });
    
    const upcoming = followups.filter(e => {
      const followUpDate = new Date(e.followUpDate);
      followUpDate.setHours(0, 0, 0, 0);
      return followUpDate.getTime() === today.getTime();
    });
    
    res.json({
      overdue,
      upcoming,
      all: followups
    });
  } catch (error) {
    console.error('Error getting followups:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/history/stats
 * Get statistics
 */
router.get('/stats', async (req, res) => {
  try {
    const emails = await getAllEmails();
    
    const stats = {
      total: emails.length,
      pending: emails.filter(e => e.status === 'pending').length,
      scheduled: emails.filter(e => e.status === 'scheduled').length,
      sent: emails.filter(e => e.status === 'sent').length,
      failed: emails.filter(e => e.status === 'failed').length
    };
    
    res.json(stats);
  } catch (error) {
    console.error('Error getting stats:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;

