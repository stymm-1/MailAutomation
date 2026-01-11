import express from 'express';
import {
  getAllEmails,
  getEmailById,
  createEmail,
  createEmailsBulk,
  updateEmail,
  updateEmailsBulk,
  deleteEmail,
  sendEmailInstant,
  sendEmailsBulkInstant,
  scheduleEmail,
  scheduleEmailsBulk,
  createReplyEmail,
  getEmailsByThreadUniqueId,
  updateThreadName,
  copyEmail
} from '../services/emailService.js';
import { scheduleEmailJob, unscheduleEmailJob } from '../services/schedulerService.js';

const router = express.Router();

/**
 * GET /api/emails
 * List all emails with optional filters
 */
router.get('/', async (req, res) => {
  try {
    const filters = {
      status: req.query.status,
      tags: req.query.tags ? req.query.tags.split(',') : undefined,
      dateFrom: req.query.dateFrom,
      dateTo: req.query.dateTo
    };
    
    const emails = await getAllEmails(filters);
    res.json({ emails });
  } catch (error) {
    console.error('Error getting emails:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/emails/:id
 * Get single email by ID
 */
router.get('/:id', async (req, res) => {
  try {
    const email = await getEmailById(req.params.id);
    
    if (!email) {
      return res.status(404).json({ error: 'Email not found' });
    }
    
    res.json({ email });
  } catch (error) {
    console.error('Error getting email:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/emails
 * Create single email (does not send)
 */
router.post('/', async (req, res) => {
  try {
    const email = await createEmail(req.body);
    res.status(201).json({ email });
  } catch (error) {
    console.error('Error creating email:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /api/emails/bulk
 * Create multiple emails (does not send)
 */
router.post('/bulk', async (req, res) => {
  try {
    const { emails: emailsData } = req.body;
    
    if (!Array.isArray(emailsData)) {
      return res.status(400).json({ error: 'emails must be an array' });
    }
    
    const result = await createEmailsBulk(emailsData);
    res.status(201).json(result);
  } catch (error) {
    console.error('Error creating emails:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * PUT /api/emails/:id
 * Update email
 */
router.put('/:id', async (req, res) => {
  try {
    const email = await updateEmail(req.params.id, req.body);
    res.json({ email });
  } catch (error) {
    console.error('Error updating email:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * PUT /api/emails/bulk
 * Update multiple emails
 */
router.put('/bulk', async (req, res) => {
  try {
    const { emails: updates } = req.body;
    
    if (!Array.isArray(updates)) {
      return res.status(400).json({ error: 'emails must be an array' });
    }
    
    const result = await updateEmailsBulk(updates);
    res.json(result);
  } catch (error) {
    console.error('Error updating emails:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /api/emails/:id/copy
 * Copy an email as a new draft
 */
router.post('/:id/copy', async (req, res) => {
  try {
    const copiedEmail = await copyEmail(req.params.id);
    res.json({ success: true, email: copiedEmail });
  } catch (error) {
    console.error('Error copying email:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * DELETE /api/emails/:id
 * Delete email
 */
router.delete('/:id', async (req, res) => {
  try {
    // Remove from scheduler if scheduled
    unscheduleEmailJob(req.params.id);
    
    await deleteEmail(req.params.id);
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting email:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /api/emails/send
 * Send single email (instant)
 */
router.post('/send', async (req, res) => {
  try {
    const { emailId, email } = req.body;
    
    // If emailId provided, validate it's not already sent
    if (emailId) {
      const existingEmail = await getEmailById(emailId);
      if (existingEmail && existingEmail.status === 'sent') {
        return res.status(400).json({ error: 'Cannot send email that is already sent' });
      }
    }
    
    let result;
    
    if (email) {
      // Store filePath temporarily for sending, then remove it
      const attachmentFilePaths = email.attachments?.map(att => att.filePath) || [];
      
      // Create email first (this will store only fileName in DB)
      const createdEmail = await createEmail(email);
      
      // Restore filePath for sending
      if (createdEmail.attachments && attachmentFilePaths.length > 0) {
        createdEmail.attachments = createdEmail.attachments.map((att, idx) => ({
          ...att,
          filePath: attachmentFilePaths[idx]
        }));
      }
      
      // Send with filePath
      result = await sendEmailInstant(createdEmail.id, false, createdEmail);
    } else if (emailId) {
      result = await sendEmailInstant(emailId);
    } else {
      return res.status(400).json({ error: 'emailId or email is required' });
    }
    
    res.json(result);
  } catch (error) {
    console.error('Error sending email:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /api/emails/send-bulk
 * Send multiple emails (bulk instant)
 */
router.post('/send-bulk', async (req, res) => {
  try {
    const { emailIds, emails } = req.body;
    
    let ids = [];
    
    if (emails && Array.isArray(emails)) {
      // Create emails first, then send
      const createResult = await createEmailsBulk(emails);
      ids = createResult.results
        .filter(r => r.success)
        .map(r => r.emailId);
    } else if (emailIds && Array.isArray(emailIds)) {
      // Filter out sent emails before sending
      const validIds = [];
      for (const id of emailIds) {
        const email = await getEmailById(id);
        if (email && email.status !== 'sent') {
          validIds.push(id);
        }
      }
      ids = validIds;
      
      if (ids.length === 0) {
        return res.status(400).json({ error: 'No sendable emails selected. Cannot send emails that are already sent.' });
      }
      
      if (ids.length < emailIds.length) {
        // Some emails were filtered out
        console.warn(`Filtered out ${emailIds.length - ids.length} sent emails from bulk send`);
      }
    } else {
      return res.status(400).json({ error: 'emailIds or emails array is required' });
    }
    
    const result = await sendEmailsBulkInstant(ids);
    res.json(result);
  } catch (error) {
    console.error('Error sending emails:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /api/emails/schedule
 * Schedule single email
 */
router.post('/schedule', async (req, res) => {
  try {
    const { emailId, email, scheduledDateTime } = req.body;
    
    let id = emailId;
    
    if (email) {
      // Create email first, then schedule
      // filePath is now stored in database, no need for cache
      const createdEmail = await createEmail(email);
      id = createdEmail.id;
    }
    
    if (!id || !scheduledDateTime) {
      return res.status(400).json({ error: 'emailId (or email) and scheduledDateTime are required' });
    }
    
    const result = await scheduleEmail(id, scheduledDateTime);
    
    // Add to scheduler
    const emailData = await getEmailById(id);
    if (emailData) {
      scheduleEmailJob(emailData);
    }
    
    res.json(result);
  } catch (error) {
    console.error('Error scheduling email:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /api/emails/schedule-bulk
 * Schedule multiple emails (bulk)
 */
router.post('/schedule-bulk', async (req, res) => {
  try {
    const { emails: schedules } = req.body;
    
    if (!Array.isArray(schedules)) {
      return res.status(400).json({ error: 'emails array is required' });
    }
    
    const result = await scheduleEmailsBulk(schedules);
    
    // Add all to scheduler
    for (const scheduleResult of result.results) {
      if (scheduleResult.success) {
        const emailData = await getEmailById(scheduleResult.emailId);
        if (emailData) {
          scheduleEmailJob(emailData);
        }
      }
    }
    
    res.json(result);
  } catch (error) {
    console.error('Error scheduling emails:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /api/emails/:id/reply
 * Create a reply to an email
 */
router.post('/:id/reply', async (req, res) => {
  try {
    const { id } = req.params;
    const replyData = req.body;
    
    // Create reply email
    const replyEmail = await createReplyEmail(id, replyData);
    
    // Optionally send immediately
    if (req.body.sendNow) {
      const result = await sendEmailInstant(replyEmail.id);
      res.json({ email: replyEmail, ...result });
    } else {
      res.json({ email: replyEmail });
    }
  } catch (error) {
    console.error('Error creating reply:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * GET /api/emails/thread/:threadUniqueId
 * Get all emails in a thread
 */
router.get('/thread/:threadUniqueId', async (req, res) => {
  try {
    const { threadUniqueId } = req.params;
    const threadEmails = await getEmailsByThreadUniqueId(threadUniqueId);
    
    // Sort emails by date (createdAt or sentAt)
    threadEmails.sort((a, b) => {
      const dateA = a.sentAt || a.createdAt;
      const dateB = b.sentAt || b.createdAt;
      return new Date(dateA) - new Date(dateB);
    });
    
    // Get thread name from first email
    const threadName = threadEmails.length > 0 ? threadEmails[0].threadName : null;
    
    res.json({ 
      emails: threadEmails, 
      threadUniqueId,
      threadName,
      count: threadEmails.length
    });
  } catch (error) {
    console.error('Error getting thread emails:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * PUT /api/emails/thread/:threadUniqueId/name
 * Update thread name
 */
router.put('/thread/:threadUniqueId/name', async (req, res) => {
  try {
    const { threadUniqueId } = req.params;
    const { threadName } = req.body;
    
    if (!threadName || typeof threadName !== 'string' || threadName.trim().length === 0) {
      return res.status(400).json({ error: 'threadName is required and must be a non-empty string' });
    }
    
    await updateThreadName(threadUniqueId, threadName.trim());
    res.json({ success: true, threadUniqueId, threadName: threadName.trim() });
  } catch (error) {
    console.error('Error updating thread name:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;

