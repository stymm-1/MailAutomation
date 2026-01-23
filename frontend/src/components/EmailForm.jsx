import { useState, useRef, useEffect } from 'react';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import AttachmentPicker from './AttachmentPicker';
import axios from 'axios';
import { handleAuthError } from '../utils/authErrorHandler';

const API_BASE = '/api';

export default function EmailForm({ email, replyToEmail, onSave, onCancel }) {
  // Determine if this is a reply
  const isReply = !email && replyToEmail;
  const originalEmail = isReply ? replyToEmail : email;
  
  const [formData, setFormData] = useState({
    threadName: !isReply ? (email?.threadName || '') : '', // Only show for new emails, not replies
    to: isReply 
      ? (originalEmail?.from || '') 
      : (email?.to?.join(', ') || ''),
    cc: email?.cc?.join(', ') || '',
    bcc: email?.bcc?.join(', ') || '',
    subject: isReply 
      ? (originalEmail?.subject?.startsWith('Re: ') || originalEmail?.subject?.startsWith('RE: ')
          ? originalEmail.subject
          : `Re: ${originalEmail?.subject || ''}`)
      : (email?.subject || ''),
    body: email?.body?.content || '',
    bodyType: email?.body?.type || 'html',
    tags: email?.tags?.join(', ') || '',
    followUpDate: email?.followUpDate || '',
    notes: email?.notes || '',
    attachments: email?.attachments || []
  });

  const [sending, setSending] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [showScheduleDialog, setShowScheduleDialog] = useState(false);
  const [scheduledDateTime, setScheduledDateTime] = useState('');
  const [htmlInputMode, setHtmlInputMode] = useState('editor'); // 'editor' or 'raw'

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleAttachmentsChange = (attachments) => {
    setFormData(prev => ({ ...prev, attachments }));
  };

  // Email validation function
  const validateEmailAddress = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const validateEmailList = (emailList) => {
    const emails = emailList.split(',').map(e => e.trim()).filter(e => e);
    const invalidEmails = emails.filter(email => !validateEmailAddress(email));
    if (invalidEmails.length > 0) {
      throw new Error(`Invalid email address(es): ${invalidEmails.join(', ')}`);
    }
    return emails;
  };

  const prepareEmailData = () => {
    // Validate thread name for new emails
    if (!isReply && !formData.threadName.trim()) {
      throw new Error('Thread Name is required');
    }
    
    // Validate email addresses
    if (!formData.to.trim()) {
      throw new Error('At least one recipient (To) is required');
    }
    
    const toEmails = validateEmailList(formData.to);
    const ccEmails = formData.cc.trim() ? validateEmailList(formData.cc) : [];
    const bccEmails = formData.bcc.trim() ? validateEmailList(formData.bcc) : [];
    
    return {
      threadName: !isReply ? formData.threadName.trim() : undefined, // Only include for new emails, mandatory
      to: toEmails,
      cc: ccEmails,
      bcc: bccEmails,
      subject: formData.subject,
      body: {
        type: formData.bodyType,
        content: formData.body
      },
      tags: formData.tags.split(',').map(t => t.trim()).filter(t => t),
      followUpDate: formData.followUpDate || null,
      notes: formData.notes || '',
      attachments: formData.attachments
        .filter(a => a.fileName) // Only include attachments with file names
        .map(a => ({
          fileName: a.fileName,
          filePath: a.filePath // Keep filePath for sending, but only fileName will be stored in DB
        }))
    };
  };

  const handleSendNow = async () => {
    let emailData;
    try {
      setSending(true);
      emailData = prepareEmailData();
    } catch (error) {
      if (error.message === 'Thread Name is required') {
        alert('Thread Name is required. Please enter a name for this thread.');
        setSending(false);
        return;
      }
      if (error.message.includes('Invalid email address') || error.message.includes('recipient')) {
        alert(error.message);
        setSending(false);
        return;
      }
      throw error;
    }
    
    try {
      
      if (isReply && originalEmail) {
        // Create and send single reply
        await axios.post(`${API_BASE}/emails/${originalEmail.id}/reply`, {
          ...emailData,
          sendNow: true
        });
      } else if (email?.id) {
        // Update existing email first
        await axios.put(`${API_BASE}/emails/${email.id}`, emailData);
        await axios.post(`${API_BASE}/emails/send`, { emailId: email.id });
      } else {
        // Create and send new email
        await axios.post(`${API_BASE}/emails/send`, { email: emailData });
      }
      
      if (onSave) onSave();
    } catch (error) {
      console.error('Error sending email:', error);
      
      // Check if it's an authentication error
      if (handleAuthError(error)) {
        alert('Your authentication has expired. Please re-authenticate to continue.');
        return;
      }
      
      alert('Failed to send email: ' + (error.response?.data?.error || error.message));
      setSending(false);
    }
  };

  const handleSchedule = async () => {
    if (!scheduledDateTime) {
      alert('Please select a date and time');
      return;
    }

    let emailData;
    try {
      setScheduling(true);
      emailData = prepareEmailData();
    } catch (error) {
      if (error.message === 'Thread Name is required') {
        alert('Thread Name is required. Please enter a name for this thread.');
        setScheduling(false);
        return;
      }
      if (error.message.includes('Invalid email address') || error.message.includes('recipient')) {
        alert(error.message);
        setScheduling(false);
        return;
      }
      throw error;
    }
    
    try {
      if (isReply && originalEmail) {
        // Create reply and schedule it
        const replyEmail = await axios.post(`${API_BASE}/emails/${originalEmail.id}/reply`, emailData);
        await axios.post(`${API_BASE}/emails/schedule`, {
          emailId: replyEmail.data.email.id,
          scheduledDateTime: new Date(scheduledDateTime).toISOString()
        });
      } else if (email?.id) {
        // Update existing email first
        await axios.put(`${API_BASE}/emails/${email.id}`, emailData);
        await axios.post(`${API_BASE}/emails/schedule`, {
          emailId: email.id,
          scheduledDateTime: new Date(scheduledDateTime).toISOString()
        });
      } else {
        // Create and schedule new email
        await axios.post(`${API_BASE}/emails/schedule`, {
          email: emailData,
          scheduledDateTime: new Date(scheduledDateTime).toISOString()
        });
      }
      
      setShowScheduleDialog(false);
      if (onSave) onSave();
    } catch (error) {
      console.error('Error scheduling email:', error);
      
      // Check if it's an authentication error
      if (handleAuthError(error)) {
        alert('Your authentication has expired. Please re-authenticate to continue.');
        return;
      }
      
      alert('Failed to schedule email: ' + (error.response?.data?.error || error.message));
      setScheduling(false);
    }
  };

  const handleSaveDraft = async () => {
    let emailData;
    try {
      emailData = prepareEmailData();
    } catch (error) {
      if (error.message === 'Thread Name is required') {
        alert('Thread Name is required. Please enter a name for this thread.');
        return;
      }
      if (error.message.includes('Invalid email address') || error.message.includes('recipient')) {
        alert(error.message);
        return;
      }
      throw error;
    }
    
    try {
      if (isReply && originalEmail) {
        // Create reply as draft
        await axios.post(`${API_BASE}/emails/${originalEmail.id}/reply`, {
          ...emailData,
          status: 'pending'
        });
      } else if (email?.id) {
        await axios.put(`${API_BASE}/emails/${email.id}`, { ...emailData, status: 'pending' });
      } else {
        await axios.post(`${API_BASE}/emails`, { ...emailData, status: 'pending' });
      }
      
      if (onSave) onSave();
    } catch (error) {
      console.error('Error saving draft:', error);
      alert('Failed to save draft: ' + (error.response?.data?.error || error.message));
    }
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow">
      {isReply && originalEmail && (
        <div className="mb-4 p-3 bg-purple-50 border border-purple-200 rounded-md">
          <p className="text-sm text-purple-800">
            <strong>Replying to:</strong> {originalEmail.subject}
          </p>
        </div>
      )}
      <div className="space-y-4">
        {!isReply && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Thread Name
            </label>
            <input
              type="text"
              value={formData.threadName}
              onChange={(e) => handleChange('threadName', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
              placeholder="Enter a name for this thread"
            />
            <p className="text-xs text-gray-500 mt-1">
              Give this thread a name to help identify it later
            </p>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              To *
            </label>
            <input
              type="text"
              value={formData.to}
              onChange={(e) => handleChange('to', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
              placeholder="email@example.com, email2@example.com"
            />
            <p className="text-xs text-gray-500 mt-1">
              Multiple emails separated by commas
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              CC
            </label>
            <input
              type="text"
              value={formData.cc}
              onChange={(e) => handleChange('cc', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
              placeholder="email@example.com, email2@example.com"
            />
            <p className="text-xs text-gray-500 mt-1">
              Multiple emails separated by commas
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              BCC
            </label>
            <input
              type="text"
              value={formData.bcc}
              onChange={(e) => handleChange('bcc', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
              placeholder="email@example.com, email2@example.com"
            />
            <p className="text-xs text-gray-500 mt-1">
              Multiple emails separated by commas
            </p>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Subject *
          </label>
          <input
            type="text"
            value={formData.subject}
            onChange={(e) => handleChange('subject', e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
            placeholder="Email subject"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-sm font-medium text-gray-700">
              Body *
            </label>
            <select
              value={formData.bodyType}
              onChange={(e) => {
                handleChange('bodyType', e.target.value);
                if (e.target.value === 'html') {
                  setHtmlInputMode('editor'); // Reset to editor when switching to HTML
                }
              }}
              className="px-3 py-1 border border-gray-300 rounded-md text-sm"
            >
              <option value="text">Plain Text</option>
              <option value="html">HTML</option>
            </select>
          </div>
          {formData.bodyType === 'html' ? (
            <div>
              <div className="flex items-center gap-2 mb-2">
                <button
                  type="button"
                  onClick={() => setHtmlInputMode('editor')}
                  className={`px-3 py-1 text-sm rounded transition-colors ${
                    htmlInputMode === 'editor'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                  }`}
                >
                  Rich Editor
                </button>
                <button
                  type="button"
                  onClick={() => setHtmlInputMode('raw')}
                  className={`px-3 py-1 text-sm rounded transition-colors ${
                    htmlInputMode === 'raw'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                  }`}
                >
                  Raw HTML
                </button>
                <span className="text-xs text-gray-500 ml-2">
                  {htmlInputMode === 'raw' ? 'Paste your HTML template directly' : 'Use rich text editor'}
                </span>
              </div>
              {htmlInputMode === 'editor' ? (
                <div className="react-quill-wrapper">
                  <ReactQuill
                    theme="snow"
                    value={formData.body}
                    onChange={(value) => handleChange('body', value)}
                    className="bg-white"
                    modules={{
                      clipboard: {
                        matchVisual: false, // Preserve HTML structure when pasting
                      }
                    }}
                    formats={[
                      'header', 'font', 'size',
                      'bold', 'italic', 'underline', 'strike', 'blockquote',
                      'list', 'bullet', 'indent',
                      'link', 'image', 'video',
                      'align', 'color', 'background'
                    ]}
                  />
                </div>
              ) : (
                <textarea
                  value={formData.body}
                  onChange={(e) => handleChange('body', e.target.value)}
                  rows={20}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md font-mono text-sm"
                  placeholder="Paste your HTML template here... (e.g., &lt;!DOCTYPE html&gt;&lt;html&gt;...)"
                />
              )}
            </div>
          ) : (
            <textarea
              value={formData.body}
              onChange={(e) => handleChange('body', e.target.value)}
              rows={10}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
              placeholder="Email body"
            />
          )}
        </div>

        <AttachmentPicker
          attachments={formData.attachments}
          onChange={handleAttachmentsChange}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Tags
            </label>
            <input
              type="text"
              value={formData.tags}
              onChange={(e) => handleChange('tags', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
              placeholder="job, referral"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Follow-up Date
            </label>
            <input
              type="date"
              value={formData.followUpDate}
              onChange={(e) => handleChange('followUpDate', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Notes
          </label>
          <textarea
            value={formData.notes}
            onChange={(e) => handleChange('notes', e.target.value)}
            rows={3}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
            placeholder="Additional notes..."
          />
        </div>

        <div className="flex justify-end space-x-3 pt-4 border-t">
          {onCancel && (
            <button
              onClick={onCancel}
              className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
            >
              Cancel
            </button>
          )}
          <button
            onClick={handleSaveDraft}
            className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
          >
            Save Draft
          </button>
          <button
            onClick={() => setShowScheduleDialog(true)}
            disabled={scheduling}
            className="px-4 py-2 bg-yellow-600 text-white rounded-md hover:bg-yellow-700 disabled:opacity-50"
          >
            Schedule
          </button>
          <button
            onClick={handleSendNow}
            disabled={sending}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            {sending ? 'Sending...' : 'Send Now'}
          </button>
        </div>
      </div>

      {showScheduleDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-lg max-w-md w-full">
            <h3 className="text-lg font-semibold mb-4">Schedule Email</h3>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date & Time
              </label>
              <input
                type="datetime-local"
                value={scheduledDateTime}
                onChange={(e) => setScheduledDateTime(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                min={new Date().toISOString().slice(0, 16)}
              />
            </div>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setShowScheduleDialog(false)}
                className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSchedule}
                disabled={scheduling || !scheduledDateTime}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                {scheduling ? 'Scheduling...' : 'Schedule'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

