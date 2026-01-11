import { v4 as uuidv4 } from 'uuid';
import { readEmails, writeEmails, appendHistory, validateEmail } from './fileManager.js';
import { sendEmail as sendEmailViaGmail } from './gmailService.js';
import { getUserEmail } from '../middleware/tokenManager.js';

/**
 * Migrate existing emails to add threadUniqueId
 * This should be run once on startup or first access
 */
export async function migrateEmailsForThreadUniqueId() {
  const emails = await readEmails();
  let updated = false;
  
  for (const email of emails) {
    if (!email.threadUniqueId) {
      // If email has gmailThreadId, use it as initial threadUniqueId
      if (email.gmailThreadId) {
        email.threadUniqueId = email.gmailThreadId;
        updated = true;
      }
      // If email is a reply, try to get threadUniqueId from original email
      else if (email.isReply && email.replyToEmailId) {
        const originalEmail = emails.find(e => e.id === email.replyToEmailId);
        if (originalEmail && originalEmail.threadUniqueId) {
          email.threadUniqueId = originalEmail.threadUniqueId;
          updated = true;
        } else if (originalEmail && originalEmail.gmailThreadId) {
          email.threadUniqueId = originalEmail.gmailThreadId;
          updated = true;
        }
      }
      
      // If still no threadUniqueId, generate new one
      if (!email.threadUniqueId) {
        email.threadUniqueId = uuidv4();
        updated = true;
      }
    }
  }
  
  if (updated) {
    await writeEmails(emails);
    console.log('Migrated emails to include threadUniqueId');
  }
  
  return updated;
}

/**
 * Get all emails with optional filters
 */
export async function getAllEmails(filters = {}) {
  let emails = await readEmails();
  
  // Apply filters
  if (filters.status) {
    emails = emails.filter(e => e.status === filters.status);
  }
  
  if (filters.tags && filters.tags.length > 0) {
    emails = emails.filter(e => 
      e.tags && e.tags.some(tag => filters.tags.includes(tag))
    );
  }
  
  if (filters.dateFrom) {
    emails = emails.filter(e => new Date(e.createdAt) >= new Date(filters.dateFrom));
  }
  
  if (filters.dateTo) {
    emails = emails.filter(e => new Date(e.createdAt) <= new Date(filters.dateTo));
  }
  
  return emails;
}

/**
 * Get email by ID
 */
export async function getEmailById(id) {
  const emails = await readEmails();
  return emails.find(e => e.id === id) || null;
}

/**
 * Create single email
 */
export async function createEmail(emailData) {
  const emails = await readEmails();
  
  // Validate threadName for new emails (not replies)
  if (!emailData.isReply && (!emailData.threadName || !emailData.threadName.trim())) {
    throw new Error('Thread Name is required for new emails');
  }
  
  // Generate or inherit threadUniqueId
  let threadUniqueId = emailData.threadUniqueId;
  if (!threadUniqueId) {
    // If it's a reply, inherit from original email
    if (emailData.isReply && emailData.replyToEmailId) {
      const originalEmail = await getEmailById(emailData.replyToEmailId);
      if (originalEmail && originalEmail.threadUniqueId) {
        threadUniqueId = originalEmail.threadUniqueId;
      }
    }
    // If still no threadUniqueId, generate new one
    if (!threadUniqueId) {
      threadUniqueId = uuidv4();
    }
  }

  // If it's a reply, inherit threadName from original email
  let threadName = emailData.threadName;
  if (!threadName && emailData.isReply && emailData.replyToEmailId) {
    const originalEmail = await getEmailById(emailData.replyToEmailId);
    if (originalEmail && originalEmail.threadName) {
      threadName = originalEmail.threadName;
    }
  }
  
  const email = {
    id: uuidv4(),
    threadUniqueId: threadUniqueId,  // NEW: Groups emails in conversation thread
    threadName: threadName || null,  // NEW: Name for thread identification
    from: emailData.from || await getUserEmail() || '',
    to: emailData.to || [],
    cc: emailData.cc || [],
    bcc: emailData.bcc || [],
    subject: emailData.subject || '',
    body: emailData.body || { type: 'text', content: '' },
    // Store both fileName and filePath in database for reliable attachment handling
    attachments: (emailData.attachments || []).map(att => ({
      fileName: att.fileName,
      filePath: att.filePath || null // Store filePath if available
    })),
    sendType: emailData.sendType || 'instant',
    scheduledDateTime: emailData.scheduledDateTime || null,
    status: emailData.status || 'pending',
    tags: emailData.tags || [],
    followUpDate: emailData.followUpDate || null,
    notes: emailData.notes || '',
    createdAt: new Date().toISOString(),
    sentAt: null,
    error: null,
    gmailMessageId: null,
    gmailThreadId: null,
    // Reply fields
    isReply: emailData.isReply || false,
    replyToEmailId: emailData.replyToEmailId || null,
    replyToGmailMessageId: emailData.replyToGmailMessageId || null,
    replyToGmailThreadId: emailData.replyToGmailThreadId || null
  };
  
  validateEmail(email);
  
  emails.push(email);
  await writeEmails(emails);
  
  await appendHistory({
    action: 'created',
    emailId: email.id,
    email: email
  });
  
  return email;
}

/**
 * Create multiple emails
 */
export async function createEmailsBulk(emailsData) {
  const results = [];
  
  for (const emailData of emailsData) {
    try {
      const email = await createEmail(emailData);
      results.push({ success: true, emailId: email.id, email });
    } catch (error) {
      results.push({ success: false, error: error.message, emailData });
    }
  }
  
  return {
    results,
    summary: {
      total: emailsData.length,
      succeeded: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length
    }
  };
}

/**
 * Update email
 */
export async function updateEmail(id, updates) {
  const emails = await readEmails();
  const index = emails.findIndex(e => e.id === id);
  
  if (index === -1) {
    throw new Error(`Email with id ${id} not found`);
  }
  
  const updatedEmail = {
    ...emails[index],
    ...updates,
    id // Ensure ID doesn't change
  };
  
  validateEmail(updatedEmail);
  
  emails[index] = updatedEmail;
  await writeEmails(emails);
  
  await appendHistory({
    action: 'updated',
    emailId: id,
    email: updatedEmail
  });
  
  return updatedEmail;
}

/**
 * Update multiple emails
 */
export async function updateEmailsBulk(updates) {
  const results = [];
  
  for (const update of updates) {
    try {
      const { id, ...emailUpdates } = update;
      const email = await updateEmail(id, emailUpdates);
      results.push({ success: true, emailId: id, email });
    } catch (error) {
      results.push({ success: false, emailId: update.id, error: error.message });
    }
  }
  
  return {
    results,
    summary: {
      total: updates.length,
      succeeded: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length
    }
  };
}

/**
 * Delete email
 */
export async function deleteEmail(id) {
  const emails = await readEmails();
  const index = emails.findIndex(e => e.id === id);
  
  if (index === -1) {
    throw new Error(`Email with id ${id} not found`);
  }
  
  const email = emails[index];
  emails.splice(index, 1);
  await writeEmails(emails);
  
  await appendHistory({
    action: 'deleted',
    emailId: id,
    email: email
  });
  
  return true;
}

/**
 * Send single email (instant)
 * @param {string} emailId - The email ID to send
 * @param {boolean} allowScheduled - If true, allows sending scheduled emails (used by scheduler)
 * @param {object} emailOverride - Optional email object to use instead of fetching from DB (for filePath)
 */
export async function sendEmailInstant(emailId, allowScheduled = false, emailOverride = null) {
  let email = emailOverride || await getEmailById(emailId);
  
  if (!email) {
    throw new Error(`Email with id ${emailId} not found`);
  }
  
  // Prevent sending emails that are already sent
  if (email.status === 'sent') {
    throw new Error('Cannot send email that is already sent');
  }
  
  // Prevent sending scheduled emails directly (must cancel schedule first)
  // Unless allowScheduled is true (used by scheduler)
  if (email.status === 'scheduled' && !allowScheduled) {
    throw new Error('Cannot send scheduled email directly. Please cancel the schedule first or wait for it to execute.');
  }
  
  try {
    // If emailOverride not provided, ensure attachments have filePath from database
    // filePath should be stored in database, but handle legacy data or missing paths
    if (!emailOverride && email.attachments && email.attachments.length > 0) {
      const path = await import('path');
      const fs = await import('fs-extra');
      
      for (let i = 0; i < email.attachments.length; i++) {
        const attachment = email.attachments[i];
        // Handle both string and object formats for backward compatibility
        const fileName = typeof attachment === 'string' ? attachment : attachment.fileName;
        
        // If no filePath in database, try to find it in uploads directory (fallback for legacy data)
        if (fileName && (!attachment.filePath || typeof attachment === 'string')) {
          const uploadsDir = path.join(process.cwd(), 'uploads');
          
          if (await fs.pathExists(uploadsDir)) {
            try {
              const files = await fs.readdir(uploadsDir);
              // Try exact match first, then partial match
              let matchingFile = files.find(f => f === fileName || f.endsWith(fileName));
              if (!matchingFile) {
                // Try to find by base name (without extension)
                const baseName = path.basename(fileName, path.extname(fileName));
                matchingFile = files.find(f => f.includes(baseName));
              }
              
              if (matchingFile) {
                // Convert to object format if it was a string
                if (typeof attachment === 'string') {
                  email.attachments[i] = {
                    fileName: fileName,
                    filePath: path.join(uploadsDir, matchingFile)
                  };
                } else {
                  attachment.filePath = path.join(uploadsDir, matchingFile);
                }
              } else {
                console.warn(`Attachment ${fileName} has no filePath and could not be found in uploads directory`);
              }
            } catch (err) {
              console.warn(`Could not search uploads directory for ${fileName}:`, err.message);
            }
          }
        }
      }
    }
    
    // Send via Gmail API
    const result = await sendEmailViaGmail(email);
    
    // Update email status
    const updatedEmail = await updateEmail(emailId, {
      status: 'sent',
      sentAt: result.sentAt,
      gmailMessageId: result.messageId,
      gmailThreadId: result.threadId,
      error: null
    });
    
    await appendHistory({
      action: 'sent',
      emailId: emailId,
      email: updatedEmail,
      gmailMessageId: result.messageId
    });
    
    return {
      success: true,
      emailId: emailId,
      gmailMessageId: result.messageId,
      sentAt: result.sentAt
    };
  } catch (error) {
    // Update email status to failed
    await updateEmail(emailId, {
      status: 'failed',
      error: error.message
    });
    
    await appendHistory({
      action: 'send_failed',
      emailId: emailId,
      email: email,
      error: error.message
    });
    
    throw error;
  }
}

/**
 * Send multiple emails (bulk instant)
 */
export async function sendEmailsBulkInstant(emailIds) {
  const results = [];
  
  for (const emailId of emailIds) {
    try {
      const result = await sendEmailInstant(emailId);
      results.push({ success: true, emailId, ...result });
    } catch (error) {
      results.push({ success: false, emailId, error: error.message });
    }
  }
  
  return {
    results,
    summary: {
      total: emailIds.length,
      succeeded: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length
    }
  };
}

/**
 * Schedule single email
 */
export async function scheduleEmail(emailId, scheduledDateTime) {
  const email = await getEmailById(emailId);
  
  if (!email) {
    throw new Error(`Email with id ${emailId} not found`);
  }
  
  if (!scheduledDateTime) {
    throw new Error('scheduledDateTime is required');
  }
  
  // Validate scheduled date is in the future
  const scheduledDate = new Date(scheduledDateTime);
  if (scheduledDate <= new Date()) {
    throw new Error('scheduledDateTime must be in the future');
  }
  
  const updatedEmail = await updateEmail(emailId, {
    status: 'scheduled',
    sendType: 'scheduled',
    scheduledDateTime: scheduledDateTime
  });
  
  await appendHistory({
    action: 'scheduled',
    emailId: emailId,
    email: updatedEmail,
    scheduledDateTime: scheduledDateTime
  });
  
  return {
    success: true,
    emailId: emailId,
    status: 'scheduled',
    scheduledDateTime: scheduledDateTime
  };
}

/**
 * Create a reply email
 */
export async function createReplyEmail(originalEmailId, replyData) {
  const originalEmail = await getEmailById(originalEmailId);
  
  if (!originalEmail) {
    throw new Error(`Original email with id ${originalEmailId} not found`);
  }
  
  if (!originalEmail.gmailThreadId) {
    throw new Error('Original email does not have a thread ID. Cannot create reply.');
  }
  
  // Prepare reply email data
  const replyEmailData = {
    ...replyData,
    isReply: true,
    replyToEmailId: originalEmailId,
    replyToGmailMessageId: originalEmail.gmailMessageId,
    replyToGmailThreadId: originalEmail.gmailThreadId,
    // Inherit threadUniqueId from original email
    threadUniqueId: originalEmail.threadUniqueId || originalEmail.gmailThreadId || uuidv4(),
    // Auto-populate recipient from original email's sender
    to: replyData.to && replyData.to.length > 0 
      ? replyData.to 
      : [originalEmail.from],
    // Auto-populate subject with "Re: " prefix if not already present
    subject: replyData.subject || (
      originalEmail.subject.startsWith('Re: ') || originalEmail.subject.startsWith('RE: ')
        ? originalEmail.subject
        : `Re: ${originalEmail.subject}`
    ),
    // Inherit tags from original email if not provided
    tags: replyData.tags || originalEmail.tags || [],
    status: replyData.status || 'pending'
  };
  
  return await createEmail(replyEmailData);
}

/**
 * Create a reply to multiple emails (combines recipients)
 */
export async function createMultiReplyEmail(emailIds, replyData) {
  if (!Array.isArray(emailIds) || emailIds.length === 0) {
    throw new Error('emailIds must be a non-empty array');
  }
  
  // Load all original emails
  const originalEmails = [];
  for (const emailId of emailIds) {
    const email = await getEmailById(emailId);
    if (!email) {
      throw new Error(`Email with id ${emailId} not found`);
    }
    if (email.status !== 'sent') {
      throw new Error(`Cannot reply to email ${emailId} that is not sent`);
    }
    if (!email.gmailThreadId && !email.threadUniqueId) {
      throw new Error(`Email ${emailId} does not have a thread ID. Cannot create reply.`);
    }
    originalEmails.push(email);
  }
  
  // Use first email as primary for subject and thread ID
  const firstEmail = originalEmails[0];
  
  // Combine all recipients (unique)
  const allTo = new Set();
  const allCc = new Set();
  const allBcc = new Set();
  
  originalEmails.forEach(email => {
    // Add sender of each email to "To" list
    if (email.from) {
      allTo.add(email.from);
    }
    // Add CC and BCC recipients
    if (email.cc) {
      email.cc.forEach(addr => allCc.add(addr));
    }
    if (email.bcc) {
      email.bcc.forEach(addr => allBcc.add(addr));
    }
  });
  
  // Get threadUniqueId from first email (or use gmailThreadId as fallback)
  const threadUniqueId = firstEmail.threadUniqueId || firstEmail.gmailThreadId || uuidv4();
  
  // Prepare reply email data
  const replyEmailData = {
    ...replyData,
    isReply: true,
    replyToEmailId: firstEmail.id, // Reference first email as primary
    replyToGmailMessageId: firstEmail.gmailMessageId,
    replyToGmailThreadId: firstEmail.gmailThreadId,
    threadUniqueId: threadUniqueId,
    // Combined recipients
    to: replyData.to && replyData.to.length > 0 
      ? replyData.to 
      : Array.from(allTo),
    cc: replyData.cc && replyData.cc.length > 0
      ? replyData.cc
      : Array.from(allCc),
    bcc: replyData.bcc && replyData.bcc.length > 0
      ? replyData.bcc
      : Array.from(allBcc),
    // Use first email's subject
    subject: replyData.subject || (
      firstEmail.subject.startsWith('Re: ') || firstEmail.subject.startsWith('RE: ')
        ? firstEmail.subject
        : `Re: ${firstEmail.subject}`
    ),
    // Inherit tags from first email if not provided
    tags: replyData.tags || firstEmail.tags || [],
    status: replyData.status || 'pending'
  };
  
  return await createEmail(replyEmailData);
}

/**
 * Get emails by thread unique ID
 */
export async function getEmailsByThreadUniqueId(threadUniqueId) {
  const emails = await readEmails();
  return emails.filter(e => e.threadUniqueId === threadUniqueId);
}

/**
 * Update thread name for all emails in a thread
 */
export async function updateThreadName(threadUniqueId, threadName) {
  const emails = await readEmails();
  let updated = false;
  
  for (const email of emails) {
    if (email.threadUniqueId === threadUniqueId) {
      email.threadName = threadName;
      updated = true;
    }
  }
  
  if (updated) {
    await writeEmails(emails);
    await appendHistory({
      action: 'thread_name_updated',
      threadUniqueId: threadUniqueId,
      threadName: threadName
    });
  }
  
  return updated;
}

/**
 * Schedule multiple emails (bulk)
 */
export async function scheduleEmailsBulk(schedules) {
  const results = [];
  
  for (const schedule of schedules) {
    try {
      const { emailId, scheduledDateTime } = schedule;
      const result = await scheduleEmail(emailId, scheduledDateTime);
      results.push({ success: true, ...result });
    } catch (error) {
      results.push({ 
        success: false, 
        emailId: schedule.emailId, 
        error: error.message 
      });
    }
  }
  
  return {
    results,
    summary: {
      total: schedules.length,
      succeeded: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length
    }
  };
}

/**
 * Copy an email as a new draft
 * Creates a duplicate with new IDs but preserves all content including filePath
 */
export async function copyEmail(emailId) {
  const emails = await readEmails();
  const originalEmail = emails.find(e => e.id === emailId);
  
  if (!originalEmail) {
    throw new Error(`Email with id ${emailId} not found`);
  }
  
  // Create a copy with new IDs but same content
  const copiedEmail = {
    id: uuidv4(),
    threadUniqueId: uuidv4(), // New thread
    threadName: originalEmail.threadName, // Keep same thread name
    from: originalEmail.from,
    to: [...originalEmail.to],
    cc: [...(originalEmail.cc || [])],
    bcc: [...(originalEmail.bcc || [])],
    subject: originalEmail.subject,
    body: {
      type: originalEmail.body?.type || 'text',
      content: originalEmail.body?.content || ''
    },
    attachments: originalEmail.attachments ? originalEmail.attachments.map(att => ({
      fileName: att.fileName,
      filePath: att.filePath || null // Preserve filePath if available
    })) : [],
    sendType: 'instant',
    scheduledDateTime: null, // Clear scheduled time
    status: 'pending', // Reset to pending
    tags: [...(originalEmail.tags || [])],
    followUpDate: originalEmail.followUpDate || null,
    notes: originalEmail.notes || '',
    createdAt: new Date().toISOString(),
    sentAt: null,
    error: null,
    gmailMessageId: null,
    gmailThreadId: null,
    // Clear reply fields (copy is a new email, not a reply)
    isReply: false,
    replyToEmailId: null,
    replyToGmailMessageId: null,
    replyToGmailThreadId: null
  };
  
  validateEmail(copiedEmail);
  
  emails.push(copiedEmail);
  await writeEmails(emails);
  
  await appendHistory({
    action: 'copied',
    emailId: copiedEmail.id,
    originalEmailId: emailId,
    email: copiedEmail
  });
  
  return copiedEmail;
}

