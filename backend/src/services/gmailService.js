import { google } from 'googleapis';
import fs from 'fs-extra';
import path from 'path';
import mime from 'mime-types';
import { getOAuth2Client, setCredentials } from '../config/oauth.js';
import { getValidAccessToken } from '../middleware/tokenManager.js';

const MAX_ATTACHMENT_SIZE = 25 * 1024 * 1024; // 25MB

/**
 * Validate attachment file
 */
export async function validateAttachment(filePath) {
  if (!(await fs.pathExists(filePath))) {
    throw new Error(`Attachment file not found: ${filePath}`);
  }
  
  const stats = await fs.stat(filePath);
  
  if (stats.size > MAX_ATTACHMENT_SIZE) {
    throw new Error(`Attachment file too large: ${stats.size} bytes (max: ${MAX_ATTACHMENT_SIZE} bytes)`);
  }
  
  return true;
}

/**
 * Build MIME message from email object
 */
export async function buildMimeMessage(email) {
  const boundary = `----=_Part_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const lines = [];
  
  // Headers
  lines.push(`From: ${email.from}`);
  lines.push(`To: ${email.to.join(', ')}`);
  
  if (email.cc && email.cc.length > 0) {
    lines.push(`Cc: ${email.cc.join(', ')}`);
  }
  
  if (email.bcc && email.bcc.length > 0) {
    lines.push(`Bcc: ${email.bcc.join(', ')}`);
  }
  
  // Handle reply headers
  let subject = email.subject;
  if (email.isReply && email.replyToGmailMessageId) {
    // Add In-Reply-To and References headers for threading
    lines.push(`In-Reply-To: <${email.replyToGmailMessageId}@mail.gmail.com>`);
    lines.push(`References: <${email.replyToGmailMessageId}@mail.gmail.com>`);
    
    // Ensure subject starts with "Re: " if not already
    if (!subject.startsWith('Re: ') && !subject.startsWith('RE: ')) {
      subject = `Re: ${subject}`;
    }
  }
  
  lines.push(`Subject: ${subject}`);
  lines.push(`MIME-Version: 1.0`);
  
  // Determine if we need multipart
  const hasAttachments = email.attachments && email.attachments.length > 0;
  const hasHtml = email.body.type === 'html';
  const hasText = email.body.type === 'text';
  
  if (hasAttachments) {
    lines.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
    lines.push('');
    lines.push(`--${boundary}`);
  }
  
  // Body content
  if (hasHtml && hasText) {
    // Multipart alternative for html + text
    const altBoundary = `----=_Part_${Date.now()}_alt_${Math.random().toString(36).substr(2, 9)}`;
    lines.push(`Content-Type: multipart/alternative; boundary="${altBoundary}"`);
    lines.push('');
    lines.push(`--${altBoundary}`);
    lines.push('Content-Type: text/plain; charset=utf-8');
    lines.push('Content-Transfer-Encoding: 7bit');
    lines.push('');
    lines.push(email.body.content.replace(/<[^>]*>/g, '')); // Strip HTML tags for text version
    lines.push('');
    lines.push(`--${altBoundary}`);
    lines.push('Content-Type: text/html; charset=utf-8');
    lines.push('Content-Transfer-Encoding: base64');
    lines.push('');
    // Encode HTML content as base64
    const htmlBase64 = Buffer.from(email.body.content, 'utf-8').toString('base64');
    // Split into 76-character lines (RFC 2045)
    for (let i = 0; i < htmlBase64.length; i += 76) {
      lines.push(htmlBase64.substr(i, 76));
    }
    lines.push('');
    lines.push(`--${altBoundary}--`);
  } else if (hasHtml) {
    lines.push(`Content-Type: text/html; charset=utf-8`);
    lines.push('Content-Transfer-Encoding: base64');
    lines.push('');
    // Encode HTML content as base64
    const htmlBase64 = Buffer.from(email.body.content, 'utf-8').toString('base64');
    // Split into 76-character lines (RFC 2045)
    for (let i = 0; i < htmlBase64.length; i += 76) {
      lines.push(htmlBase64.substr(i, 76));
    }
  } else {
    lines.push(`Content-Type: text/plain; charset=utf-8`);
    lines.push('Content-Transfer-Encoding: 7bit');
    lines.push('');
    lines.push(email.body.content);
  }
  
  // Attachments
  if (hasAttachments) {
    for (const attachment of email.attachments) {
      // Handle both object format {fileName, filePath} and string format
      const fileName = typeof attachment === 'string' ? attachment : (attachment.fileName || path.basename(attachment.filePath || ''));
      const filePath = typeof attachment === 'string' ? null : attachment.filePath;
      
      // If no filePath, skip this attachment (can't send without file)
      if (!filePath) {
        console.warn(`Skipping attachment ${fileName} - no file path available`);
        continue;
      }
      
      await validateAttachment(filePath);
      
      lines.push('');
      lines.push(`--${boundary}`);
      
      const mimeType = mime.lookup(filePath) || 'application/octet-stream';
      const fileContent = await fs.readFile(filePath);
      const base64Content = fileContent.toString('base64');
      
      lines.push(`Content-Type: ${mimeType}; name="${fileName}"`);
      lines.push('Content-Transfer-Encoding: base64');
      lines.push(`Content-Disposition: attachment; filename="${fileName}"`);
      lines.push('');
      
      // Split base64 into 76-character lines (RFC 2045)
      for (let i = 0; i < base64Content.length; i += 76) {
        lines.push(base64Content.substr(i, 76));
      }
    }
    
    lines.push('');
    lines.push(`--${boundary}--`);
  }
  
  return lines.join('\r\n');
}

/**
 * Encode message for Gmail API (Base64URL)
 */
function encodeMessage(message) {
  return Buffer.from(message)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Send email via Gmail API
 */
export async function sendEmail(email) {
  try {
    // Get valid access token
    const accessToken = await getValidAccessToken();
    
    // Build MIME message
    const rawMessage = await buildMimeMessage(email);
    
    // Encode for Gmail API
    const encodedMessage = encodeMessage(rawMessage);
    
    // Set up Gmail API client
    const tokens = await import('../middleware/tokenManager.js').then(m => m.loadTokens());
    const oauth2Client = await import('../config/oauth.js').then(m => m.getOAuth2Client());
    oauth2Client.setCredentials(tokens);
    
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
    
    // Prepare request body
    const requestBody = {
      raw: encodedMessage
    };
    
    // If it's a reply, include threadId to maintain thread
    if (email.isReply && email.replyToGmailThreadId) {
      requestBody.threadId = email.replyToGmailThreadId;
    }
    
    // Send email
    const response = await gmail.users.messages.send({
      userId: 'me',
      requestBody: requestBody
    });
    
    return {
      success: true,
      messageId: response.data.id,
      threadId: response.data.threadId,
      sentAt: new Date().toISOString()
    };
  } catch (error) {
    console.error('Error sending email:', error);
    
    // Extract error message
    let errorMessage = error.message;
    if (error.response && error.response.data) {
      errorMessage = JSON.stringify(error.response.data);
    }
    
    throw new Error(`Failed to send email: ${errorMessage}`);
  }
}

