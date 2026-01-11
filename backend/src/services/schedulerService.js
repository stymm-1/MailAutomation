import { getAllEmails } from './emailService.js';
import { sendEmailInstant } from './emailService.js';

const scheduledJobs = new Map();
const attachmentPathsCache = new Map(); // Store file paths for scheduled emails: emailId -> [filePaths]
const MAX_RETRIES = 3;
const RETRY_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const CHECK_INTERVAL_MS = 5 * 60 * 1000; // Check every 5 minutes
let checkInterval = null;

/**
 * Store attachment file paths for a scheduled email
 */
export function storeAttachmentPaths(emailId, filePaths, attachments) {
  // Map original fileName to actual filePath
  const pathMap = {};
  if (attachments && filePaths) {
    attachments.forEach((att, idx) => {
      if (att.fileName && filePaths[idx]) {
        pathMap[att.fileName] = filePaths[idx];
      }
    });
  }
  attachmentPathsCache.set(emailId, pathMap);
  console.log(`Stored attachment paths for email ${emailId}`);
}

/**
 * Get stored attachment file paths for an email
 */
export function getStoredAttachmentPaths(emailId) {
  return attachmentPathsCache.get(emailId) || null;
}

/**
 * Remove stored attachment paths (after successful send or cancellation)
 */
export function clearAttachmentPaths(emailId) {
  attachmentPathsCache.delete(emailId);
}

/**
 * Execute scheduled email with retry logic
 */
async function executeScheduledEmail(emailId, retryCount = 0) {
  try {
    console.log(`Executing scheduled email: ${emailId}${retryCount > 0 ? ` (retry ${retryCount})` : ''}`);
    // Allow scheduled emails to be sent when called from scheduler
    await sendEmailInstant(emailId, true);
    
    // Remove job and attachment paths after successful execution
    scheduledJobs.delete(emailId);
    clearAttachmentPaths(emailId);
    return true;
  } catch (error) {
    console.error(`Error executing scheduled email ${emailId}:`, error);
    
    if (retryCount < MAX_RETRIES) {
      console.log(`Retrying email ${emailId} (attempt ${retryCount + 1}/${MAX_RETRIES})`);
      
      // Schedule retry
      setTimeout(async () => {
        await executeScheduledEmail(emailId, retryCount + 1);
      }, RETRY_INTERVAL_MS);
    } else {
      console.error(`Max retries reached for email ${emailId}`);
      scheduledJobs.delete(emailId);
      clearAttachmentPaths(emailId);
    }
    
    return false;
  }
}

/**
 * Check and execute scheduled emails
 */
async function checkScheduledEmails() {
  const now = new Date();
  
  for (const [emailId, jobData] of scheduledJobs.entries()) {
    const scheduledDate = new Date(jobData.email.scheduledDateTime);
    
    // Execute if time has come (with 1 minute tolerance)
    if (scheduledDate <= now) {
      await executeScheduledEmail(emailId);
    }
  }
}

/**
 * Start the scheduler polling
 */
function startScheduler() {
  if (checkInterval) {
    return; // Already running
  }
  
  checkInterval = setInterval(checkScheduledEmails, CHECK_INTERVAL_MS);
  console.log('Scheduler started (checking every 5 minutes)');
}

/**
 * Stop the scheduler polling
 */
function stopScheduler() {
  if (checkInterval) {
    clearInterval(checkInterval);
    checkInterval = null;
    console.log('Scheduler stopped');
  }
}

/**
 * Schedule a single email
 */
export function scheduleEmailJob(email) {
  const emailId = email.id;
  const scheduledDate = new Date(email.scheduledDateTime);
  
  // Remove existing job if any
  if (scheduledJobs.has(emailId)) {
    scheduledJobs.delete(emailId);
  }
  
  // Only schedule if in the future
  if (scheduledDate <= new Date()) {
    console.warn(`Cannot schedule email ${emailId} in the past`);
    return;
  }
  
  // Store job with metadata
  scheduledJobs.set(emailId, {
    email,
    scheduledDate,
    retryCount: 0
  });
  
  // Start scheduler if not running
  startScheduler();
  
  console.log(`Scheduled email ${emailId} for ${scheduledDate.toISOString()}`);
}

/**
 * Remove scheduled email job
 */
export function unscheduleEmailJob(emailId) {
  if (scheduledJobs.has(emailId)) {
    scheduledJobs.delete(emailId);
    clearAttachmentPaths(emailId);
    console.log(`Unscheduled email: ${emailId}`);
  }
}

/**
 * Load all scheduled emails and create jobs
 */
export async function loadScheduledEmails() {
  try {
    const scheduledEmails = await getAllEmails({ status: 'scheduled' });
    
    console.log(`Loading ${scheduledEmails.length} scheduled emails...`);
    
    for (const email of scheduledEmails) {
      if (email.scheduledDateTime) {
        const scheduledDate = new Date(email.scheduledDateTime);
        
        // Only schedule if in the future
        if (scheduledDate > new Date()) {
          scheduleEmailJob(email);
        } else {
          console.warn(`Skipping past scheduled email: ${email.id} (${email.scheduledDateTime})`);
        }
      }
    }
    
    // Start scheduler if we have scheduled emails
    if (scheduledJobs.size > 0) {
      startScheduler();
    }
    
    console.log(`Loaded ${scheduledJobs.size} scheduled email jobs`);
  } catch (error) {
    console.error('Error loading scheduled emails:', error);
  }
}

/**
 * Get all scheduled jobs
 */
export function getScheduledJobs() {
  return Array.from(scheduledJobs.values()).map(jobData => ({
    emailId: jobData.email.id,
    scheduledDate: jobData.scheduledDate.toISOString(),
    retryCount: jobData.retryCount || 0
  }));
}

/**
 * Clear all scheduled jobs (for shutdown)
 */
export function clearAllJobs() {
  stopScheduler();
  scheduledJobs.clear();
  attachmentPathsCache.clear();
  console.log('Cleared all scheduled jobs and attachment paths');
}

