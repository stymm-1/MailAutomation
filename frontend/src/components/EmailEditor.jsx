import { useState, useEffect } from 'react';
import axios from 'axios';
import EmailForm from './EmailForm';
import ThreadView from './ThreadView';
import { handleAuthError } from '../utils/authErrorHandler';

const API_BASE = '/api';

export default function EmailEditor() {
  const [emails, setEmails] = useState([]);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [replyingToId, setReplyingToId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [viewingThreadId, setViewingThreadId] = useState(null);
  const [showThreadView, setShowThreadView] = useState(false);
  const [sending, setSending] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [showScheduleDialog, setShowScheduleDialog] = useState(false);
  const [scheduleTimes, setScheduleTimes] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [editingThreadName, setEditingThreadName] = useState(null);
  const [threadNameValue, setThreadNameValue] = useState('');
  const [showDropdownForId, setShowDropdownForId] = useState(null);
  const [showBulkReplyDialog, setShowBulkReplyDialog] = useState(false);
  const [bulkReplyData, setBulkReplyData] = useState({
    subject: '',
    body: '',
    bodyType: 'html',
    to: '',
    cc: '',
    bcc: '',
    tags: '',
    attachments: [],
    sendNow: false
  });
  const [bulkReplying, setBulkReplying] = useState(false);

  useEffect(() => {
    loadEmails();
  }, []);

  const groupEmailsByThread = (allEmails) => {
    const threadMap = new Map();
    
    // Group emails by threadUniqueId
    allEmails.forEach(email => {
      const threadId = email.threadUniqueId || email.id; // Use id as fallback if no threadUniqueId
      
      if (!threadMap.has(threadId)) {
        threadMap.set(threadId, []);
      }
      threadMap.get(threadId).push(email);
    });
    
    // Convert to thread objects
    const threads = Array.from(threadMap.entries()).map(([threadId, emails]) => {
      // Sort emails by date to find original
      const sortedEmails = [...emails].sort((a, b) => {
        const dateA = new Date(a.createdAt || 0);
        const dateB = new Date(b.createdAt || 0);
        return dateA - dateB;
      });
      
      // Find original email (first non-reply or first email)
      const originalEmail = sortedEmails.find(e => !e.isReply) || sortedEmails[0];
      
      // Calculate thread metadata
      const latestEmail = sortedEmails.reduce((latest, current) => {
        const latestDate = new Date(latest.sentAt || latest.createdAt || 0);
        const currentDate = new Date(current.sentAt || current.createdAt || 0);
        return currentDate > latestDate ? current : latest;
      }, sortedEmails[0]);
      
      // Get thread name from any email in thread (prefer original)
      const threadName = originalEmail.threadName || emails.find(e => e.threadName)?.threadName || null;
      
      return {
        ...originalEmail,
        threadUniqueId: threadId,
        threadName: threadName,  // Thread name for identification
        threadEmailCount: emails.length,
        threadLatestActivity: latestEmail.sentAt || latestEmail.createdAt,
        threadStatus: latestEmail.status,
        threadEmails: emails // Store all emails for reference
      };
    });
    
    // Sort threads by latest activity
    threads.sort((a, b) => {
      const dateA = new Date(a.threadLatestActivity || 0);
      const dateB = new Date(b.threadLatestActivity || 0);
      return dateB - dateA; // Most recent first
    });
    
    return threads;
  };

  const loadEmails = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_BASE}/emails`);
      const allEmails = response.data.emails || [];
      const groupedThreads = groupEmailsByThread(allEmails);
      setEmails(groupedThreads);
    } catch (error) {
      console.error('Error loading emails:', error);
      alert('Failed to load emails');
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (id) => {
    setSelectedIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const getFilteredThreads = () => {
    return emails.filter(thread => {
      // Search filter
      if (searchTerm) {
        const searchLower = searchTerm.toLowerCase();
        const matchesSearch = 
          (thread.threadName && thread.threadName.toLowerCase().includes(searchLower)) ||
          thread.to.some(email => email.toLowerCase().includes(searchLower)) ||
          thread.subject?.toLowerCase().includes(searchLower) ||
          thread.tags?.some(tag => tag.toLowerCase().includes(searchLower));
        if (!matchesSearch) return false;
      }
      
      // Status filter
      if (statusFilter !== 'all') {
        const threadStatus = thread.threadStatus || thread.status;
        if (threadStatus !== statusFilter) {
          return false;
        }
      }
      
      // Tag filter
      if (tagFilter && (!thread.tags || !thread.tags.includes(tagFilter))) {
        return false;
      }
      
      // Date filters
      if (dateFrom && new Date(thread.createdAt) < new Date(dateFrom)) {
        return false;
      }
      if (dateTo && new Date(thread.createdAt) > new Date(dateTo)) {
        return false;
      }
      
      return true;
    });
  };

  const filteredThreads = getFilteredThreads();
  
  const allTags = Array.from(
    new Set(emails.flatMap(e => e.tags || []))
  );

  const handleSelectAll = () => {
    // Only select threads that can be acted upon (not sent, or sent with thread ID for reply)
    const selectableThreads = filteredThreads.filter(e => e.status !== 'sent' || (e.status === 'sent' && e.gmailThreadId));
    
    if (selectedIds.size === selectableThreads.length && selectableThreads.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(selectableThreads.map(e => e.id)));
    }
  };

  const handleSendSelected = async () => {
    if (selectedIds.size === 0) {
      alert('Please select at least one email');
      return;
    }

    // Check if ANY email is already sent or scheduled - block completely if found
    const sentOrScheduledEmails = Array.from(selectedIds).filter(id => {
      const email = emails.find(e => e.id === id);
      return email && (email.status === 'sent' || email.status === 'scheduled');
    });

    if (sentOrScheduledEmails.length > 0) {
      alert('Cannot send bulk emails: One or more selected emails are already sent or scheduled. Please deselect sent/scheduled emails and try again.');
      return;
    }

    try {
      setSending(true);
      await axios.post(`${API_BASE}/emails/send-bulk`, { emailIds: Array.from(selectedIds) });
      setSelectedIds(new Set());
      await loadEmails();
      alert('Emails sent successfully');
    } catch (error) {
      console.error('Error sending emails:', error);
      
      // Check if it's an authentication error
      if (handleAuthError(error)) {
        alert('Your authentication has expired. Please re-authenticate to continue.');
        return;
      }
      
      alert('Failed to send emails: ' + (error.response?.data?.error || error.message));
    } finally {
      setSending(false);
    }
  };

  const handleScheduleSelected = () => {
    if (selectedIds.size === 0) {
      alert('Please select at least one email');
      return;
    }
    
    // Filter out sent and scheduled emails
    const schedulableIds = Array.from(selectedIds).filter(id => {
      const email = emails.find(e => e.id === id);
      return email && email.status !== 'sent' && email.status !== 'scheduled';
    });

    if (schedulableIds.length === 0) {
      alert('No schedulable emails selected. Sent and scheduled emails cannot be scheduled again.');
      return;
    }

    if (schedulableIds.length < selectedIds.size) {
      const filteredCount = selectedIds.size - schedulableIds.length;
      alert(`${filteredCount} email(s) were filtered out (sent/scheduled). Only ${schedulableIds.length} email(s) will be scheduled.`);
    }
    
    setShowScheduleDialog(true);
    // Initialize schedule times only for schedulable emails
    const times = {};
    schedulableIds.forEach(id => {
      times[id] = '';
    });
    setScheduleTimes(times);
    // Update selectedIds to only include schedulable emails
    setSelectedIds(new Set(schedulableIds));
  };

  const handleConfirmSchedule = async () => {
    try {
      setScheduling(true);
      // Only schedule emails that are not sent
      const schedulableIds = Array.from(selectedIds).filter(id => {
        const email = emails.find(e => e.id === id);
        return email && email.status !== 'sent' && email.status !== 'scheduled';
      });

      const schedules = schedulableIds.map(id => ({
        emailId: id,
        scheduledDateTime: new Date(scheduleTimes[id]).toISOString()
      }));

      await axios.post(`${API_BASE}/emails/schedule-bulk`, { emails: schedules });
      setSelectedIds(new Set());
      setShowScheduleDialog(false);
      setScheduleTimes({});
      await loadEmails();
      alert('Emails scheduled successfully');
    } catch (error) {
      console.error('Error scheduling emails:', error);
      alert('Failed to schedule emails: ' + (error.response?.data?.error || error.message));
    } finally {
      setScheduling(false);
    }
  };

  const handleSendSingle = async (emailId) => {
    try {
      await axios.post(`${API_BASE}/emails/send`, { emailId });
      await loadEmails();
      alert('Email sent successfully');
    } catch (error) {
      console.error('Error sending email:', error);
      
      // Check if it's an authentication error
      if (handleAuthError(error)) {
        alert('Your authentication has expired. Please re-authenticate to continue.');
        return;
      }
      
      alert('Failed to send email: ' + (error.response?.data?.error || error.message));
    }
  };

  const handleScheduleSingle = async (emailId) => {
    const scheduledDateTime = prompt('Enter scheduled date and time (YYYY-MM-DDTHH:mm):');
    if (!scheduledDateTime) return;

    try {
      await axios.post(`${API_BASE}/emails/schedule`, {
        emailId,
        scheduledDateTime: new Date(scheduledDateTime).toISOString()
      });
      await loadEmails();
      alert('Email scheduled successfully');
    } catch (error) {
      console.error('Error scheduling email:', error);
      
      // Check if it's an authentication error
      if (handleAuthError(error)) {
        alert('Your authentication has expired. Please re-authenticate to continue.');
        return;
      }
      
      alert('Failed to schedule email: ' + (error.response?.data?.error || error.message));
    }
  };

  const handleReply = (emailId) => {
    setEditingId(null);
    setReplyingToId(emailId);
    setShowForm(true);
  };

  const handleViewThread = async (threadUniqueId) => {
    setViewingThreadId(threadUniqueId);
    setShowThreadView(true);
  };

  const handleSaveThreadName = async (threadUniqueId) => {
    if (!threadNameValue.trim()) {
      alert('Thread name cannot be empty');
      return;
    }

    try {
      await axios.put(`${API_BASE}/emails/thread/${threadUniqueId}/name`, {
        threadName: threadNameValue.trim()
      });
      setEditingThreadName(null);
      setThreadNameValue('');
      await loadEmails();
    } catch (error) {
      console.error('Error updating thread name:', error);
      alert('Failed to update thread name: ' + (error.response?.data?.error || error.message));
    }
  };

  const handleDelete = async (emailId) => {
    if (!confirm('Are you sure you want to delete this email?')) return;

    try {
      await axios.delete(`${API_BASE}/emails/${emailId}`);
      await loadEmails();
    } catch (error) {
      console.error('Error deleting email:', error);
      alert('Failed to delete email');
    }
  };

  const handleDeleteThread = async (threadUniqueId, emailCount) => {
    if (!confirm(`Are you sure you want to delete this entire thread (${emailCount} emails)?`)) return;

    try {
      await axios.delete(`${API_BASE}/emails/thread/${threadUniqueId}`);
      await loadEmails();
    } catch (error) {
      console.error('Error deleting thread:', error);
      alert('Failed to delete thread: ' + (error.response?.data?.error || error.message));
    }
  };

  const handleCopy = async (emailId) => {
    try {
      await axios.post(`${API_BASE}/emails/${emailId}/copy`);
      setShowDropdownForId(null); // Close dropdown
      await loadEmails(); // Refresh the list to show the new draft
    } catch (error) {
      console.error('Error copying email:', error);
      alert('Failed to copy email: ' + (error.response?.data?.error || error.message));
    }
  };

  const handleBulkReply = () => {
    if (selectedIds.size < 2) {
      alert('Please select at least 2 sent emails to reply to');
      return;
    }

    // Check all selected emails are sent and have thread IDs
    const selectedEmails = Array.from(selectedIds).map(id => emails.find(e => e.id === id));
    const invalidEmails = selectedEmails.filter(e => !e || e.status !== 'sent' || !e.gmailThreadId);
    
    if (invalidEmails.length > 0) {
      alert('All selected emails must be sent and have thread IDs for bulk reply');
      return;
    }

    // Pre-fill form with data from first selected email
    const firstEmail = selectedEmails[0];
    setBulkReplyData({
      subject: firstEmail.subject?.startsWith('Re: ') || firstEmail.subject?.startsWith('RE: ')
        ? firstEmail.subject
        : `Re: ${firstEmail.subject || ''}`,
      body: '',
      bodyType: 'html',
      to: '',
      cc: '',
      bcc: '',
      tags: firstEmail.tags?.join(', ') || '',
      attachments: [],
      sendNow: false
    });
    setShowBulkReplyDialog(true);
  };

  const handleConfirmBulkReply = async () => {
    if (!bulkReplyData.subject || !bulkReplyData.body) {
      alert('Subject and body are required');
      return;
    }

    try {
      setBulkReplying(true);
      
      // Prepare reply data
      const replyData = {
        subject: bulkReplyData.subject,
        body: {
          content: bulkReplyData.body,
          type: bulkReplyData.bodyType
        },
        to: bulkReplyData.to ? bulkReplyData.to.split(',').map(e => e.trim()).filter(e => e) : undefined,
        cc: bulkReplyData.cc ? bulkReplyData.cc.split(',').map(e => e.trim()).filter(e => e) : undefined,
        bcc: bulkReplyData.bcc ? bulkReplyData.bcc.split(',').map(e => e.trim()).filter(e => e) : undefined,
        tags: bulkReplyData.tags ? bulkReplyData.tags.split(',').map(t => t.trim()).filter(t => t) : undefined,
        attachments: bulkReplyData.attachments || []
      };

      const response = await axios.post(`${API_BASE}/emails/reply-bulk`, {
        emailIds: Array.from(selectedIds),
        replyData,
        sendNow: bulkReplyData.sendNow
      });

      const { summary, results } = response.data;
      const successCount = summary.succeeded;
      const failCount = summary.failed;

      let message = `${successCount} reply(ies) ${bulkReplyData.sendNow ? 'sent' : 'created'} successfully`;
      if (failCount > 0) {
        message += `, ${failCount} failed`;
      }

      alert(message);
      
      setShowBulkReplyDialog(false);
      setBulkReplyData({
        subject: '',
        body: '',
        bodyType: 'html',
        to: '',
        cc: '',
        bcc: '',
        tags: '',
        attachments: [],
        sendNow: false
      });
      setSelectedIds(new Set());
      await loadEmails();
    } catch (error) {
      console.error('Error creating bulk replies:', error);
      alert('Failed to create bulk replies: ' + (error.response?.data?.error || error.message));
    } finally {
      setBulkReplying(false);
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.size === 0) {
      alert('Please select at least one email');
      return;
    }

    if (!confirm(`Are you sure you want to delete ${selectedIds.size} email(s)?`)) return;

    try {
      for (const id of selectedIds) {
        await axios.delete(`${API_BASE}/emails/${id}`);
      }
      setSelectedIds(new Set());
      await loadEmails();
    } catch (error) {
      console.error('Error deleting emails:', error);
      alert('Failed to delete emails');
    }
  };

  const getStatusBadge = (status) => {
    const colors = {
      pending: 'bg-gray-100 text-gray-800',
      scheduled: 'bg-yellow-100 text-yellow-800',
      sent: 'bg-green-100 text-green-800',
      failed: 'bg-red-100 text-red-800'
    };
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${colors[status] || colors.pending}`}>
        {status}
      </span>
    );
  };

  if (showForm) {
    return (
      <div className="p-6">
        <div className="mb-4">
          <button
            onClick={() => {
              setShowForm(false);
              setEditingId(null);
              setReplyingToId(null);
            }}
            className="text-blue-600 hover:text-blue-800"
          >
            ← Back to List
          </button>
        </div>
        <EmailForm
          email={editingId ? emails.find(e => e.id === editingId) : null}
          replyToEmail={replyingToId ? emails.find(e => e.id === replyingToId) : null}
          onSave={() => {
            setShowForm(false);
            setEditingId(null);
            setReplyingToId(null);
            loadEmails();
          }}
          onCancel={() => {
            setShowForm(false);
            setEditingId(null);
            setReplyingToId(null);
          }}
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-gray-600">Loading emails...</div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-900">Email Editor</h2>
        <button
          onClick={() => {
            setEditingId(null);
            setShowForm(true);
          }}
          className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
        >
          + New Email
        </button>
      </div>

      {/* Search and Filter Bar */}
      <div className="bg-white p-4 rounded-lg shadow mb-4">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Search
            </label>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by recipient, subject, tags..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            >
              <option value="all">All</option>
              <option value="pending">Pending</option>
              <option value="scheduled">Scheduled</option>
              <option value="sent">Sent</option>
              <option value="failed">Failed</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Tag
            </label>
            <select
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            >
              <option value="">All Tags</option>
              {allTags.map(tag => (
                <option key={tag} value={tag}>{tag}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Date From
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Date To
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>
        </div>
        {(searchTerm || statusFilter !== 'all' || tagFilter || dateFrom || dateTo) && (
          <div className="mt-3">
            <button
              onClick={() => {
                setSearchTerm('');
                setStatusFilter('all');
                setTagFilter('');
                setDateFrom('');
                setDateTo('');
              }}
              className="text-sm text-blue-600 hover:text-blue-800"
            >
              Clear Filters
            </button>
          </div>
        )}
      </div>

      {selectedIds.size > 0 && (
        <div className="mb-4 p-4 bg-blue-50 rounded-lg flex items-center justify-between">
          <span className="text-blue-800 font-medium">
            {selectedIds.size} thread(s) selected
          </span>
          <div className="space-x-2">
            <button
              onClick={handleSendSelected}
              disabled={sending || Array.from(selectedIds).every(id => {
                const thread = emails.find(e => e.id === id);
                return thread && (thread.status === 'sent' || thread.status === 'scheduled');
              })}
              className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
              {sending ? 'Sending...' : 'Send Selected'}
            </button>
            <button
              onClick={handleScheduleSelected}
              disabled={Array.from(selectedIds).every(id => {
                const thread = emails.find(e => e.id === id);
                return thread && (thread.status === 'sent' || thread.status === 'scheduled');
              })}
              className="px-4 py-2 bg-yellow-600 text-white rounded-md hover:bg-yellow-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
              Schedule Selected
            </button>
            <button
              onClick={handleBulkReply}
              disabled={selectedIds.size < 2 || Array.from(selectedIds).some(id => {
                const thread = emails.find(e => e.id === id);
                return !thread || thread.status !== 'sent' || !thread.gmailThreadId;
              })}
              className="px-4 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
              Bulk Reply
            </button>
            <button
              onClick={handleDeleteSelected}
              className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 text-sm"
            >
              Delete Selected
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200" style={{ position: 'relative' }}>
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left">
                <input
                  type="checkbox"
                  checked={selectedIds.size === filteredThreads.filter(e => e.status !== 'sent' || e.gmailThreadId).length && filteredThreads.filter(e => e.status !== 'sent' || e.gmailThreadId).length > 0}
                  onChange={handleSelectAll}
                  className="rounded"
                />
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Name
              </th>
              {/* <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Id
              </th> */}
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Subject
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Thread
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Latest Activity
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Status
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Scheduled
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredThreads.length === 0 ? (
              <tr>
                <td colSpan="9" className="px-6 py-4 text-center text-gray-500">
                  {emails.length === 0 
                    ? 'No threads found. Create a new email to get started.'
                    : 'No threads match your filters.'}
                </td>
              </tr>
            ) : (
              filteredThreads.map((thread) => (
                <tr key={thread.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(thread.id)}
                      onChange={() => handleSelect(thread.id)}
                      disabled={thread.status === 'sent' && !thread.gmailThreadId}
                      className="rounded disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                  </td>
                  <td className="px-6 py-4 text-sm">
                    {editingThreadName === thread.threadUniqueId ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={threadNameValue}
                          onChange={(e) => setThreadNameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              handleSaveThreadName(thread.threadUniqueId);
                            } else if (e.key === 'Escape') {
                              setEditingThreadName(null);
                              setThreadNameValue('');
                            }
                          }}
                          className="px-2 py-1 border border-gray-300 rounded text-sm w-48"
                          autoFocus
                        />
                        <button
                          onClick={() => handleSaveThreadName(thread.threadUniqueId)}
                          className="text-green-600 hover:text-green-800 text-xs"
                        >
                          ✓
                        </button>
                        <button
                          onClick={() => {
                            setEditingThreadName(null);
                            setThreadNameValue('');
                          }}
                          className="text-red-600 hover:text-red-800 text-xs"
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-gray-900 font-medium">
                          {thread.threadName || '(Unnamed Thread)'}
                        </span>
                        <button
                          onClick={() => {
                            setEditingThreadName(thread.threadUniqueId);
                            setThreadNameValue(thread.threadName || '');
                          }}
                          className="text-blue-600 hover:text-blue-800 text-xs"
                          title="Edit thread name"
                        >
                          ✏️
                        </button>
                      </div>
                    )}
                  </td>
                  {/* <td className="px-6 py-4 text-sm text-gray-900 font-mono text-xs">
                    {thread.gmailThreadId ? thread.gmailThreadId.substring(0, 16) + '...' : (thread.threadUniqueId ? thread.threadUniqueId.substring(0, 16) + '...' : '-')}
                  </td> */}
                  <td className="px-6 py-4 text-sm text-gray-900">
                    {thread.subject || '(No subject)'}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">
                    {thread.threadEmailCount > 1 ? (
                      <span className="font-medium">{thread.threadEmailCount} emails</span>
                    ) : (
                      <span className="text-gray-400">1 email</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    {thread.threadLatestActivity
                      ? new Date(thread.threadLatestActivity).toLocaleString()
                      : '-'}
                  </td>
                  <td className="px-6 py-4">
                    {getStatusBadge(thread.threadStatus || thread.status)}
                    {thread.error && (
                      <div className="text-xs text-red-600 mt-1" title={thread.error}>
                        ⚠ Error
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    {thread.scheduledDateTime
                      ? new Date(thread.scheduledDateTime).toLocaleString()
                      : '-'}
                  </td>
                  <td className="px-6 py-4 text-sm" style={{ overflow: 'visible', position: 'relative' }}>
                    <div className="flex items-center space-x-2">
                      {thread.threadUniqueId && (
                        <button
                          onClick={() => handleViewThread(thread.threadUniqueId)}
                          className="text-indigo-600 hover:text-indigo-800"
                        >
                          View
                        </button>
                      )}
                      <div className="relative inline-block">
                        <button
                          onClick={() => setShowDropdownForId(showDropdownForId === thread.id ? null : thread.id)}
                          className="text-gray-600 hover:text-gray-800 px-2 py-1 rounded"
                          title="More options"
                        >
                          ⋮
                        </button>
                        {showDropdownForId === thread.id && (
                          <>
                            <div className="absolute right-0 mt-1 w-48 bg-white rounded-md shadow-lg z-50 border border-gray-200" >
                              <div className="py-1">
                                {thread.status === 'sent' ? (
                                  <>
                                    <button
                                      disabled
                                      className="block w-full text-left px-4 py-2 text-sm text-gray-400 cursor-not-allowed"
                                      title="Sent emails are read-only"
                                    >
                                      Edit
                                    </button>
                                    {thread.gmailThreadId && (
                                      <button
                                        onClick={() => {
                                          handleReply(thread.id);
                                          setShowDropdownForId(null);
                                        }}
                                        className="block w-full text-left px-4 py-2 text-sm text-purple-600 hover:bg-gray-100"
                                      >
                                        Reply
                                      </button>
                                    )}
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        handleCopy(thread.id);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-blue-600 hover:bg-gray-100"
                                    >
                                      Copy as Draft
                                    </button>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        handleDeleteThread(thread.threadUniqueId, thread.threadEmailCount);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-gray-100"
                                    >
                                      Delete
                                    </button>
                                  </>
                                ) : thread.status === 'pending' ? (
                                  <>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        setEditingId(thread.id);
                                        setShowForm(true);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-blue-600 hover:bg-gray-100"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        handleSendSingle(thread.id);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-green-600 hover:bg-gray-100"
                                    >
                                      Send
                                    </button>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        handleScheduleSingle(thread.id);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-yellow-600 hover:bg-gray-100"
                                    >
                                      Schedule
                                    </button>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        handleCopy(thread.id);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-blue-600 hover:bg-gray-100"
                                    >
                                      Copy as Draft
                                    </button>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        handleDeleteThread(thread.threadUniqueId, thread.threadEmailCount);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-gray-100"
                                    >
                                      Delete
                                    </button>
                                  </>
                                ) : thread.status === 'scheduled' ? (
                                  <>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        setEditingId(thread.id);
                                        setShowForm(true);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-blue-600 hover:bg-gray-100"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        handleCopy(thread.id);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-blue-600 hover:bg-gray-100"
                                    >
                                      Copy as Draft
                                    </button>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        handleDeleteThread(thread.threadUniqueId, thread.threadEmailCount);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-gray-100"
                                    >
                                      Delete
                                    </button>
                                  </>
                                ) : thread.status === 'failed' ? (
                                  <>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        setEditingId(thread.id);
                                        setShowForm(true);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-blue-600 hover:bg-gray-100"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        handleSendSingle(thread.id);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-green-600 hover:bg-gray-100"
                                    >
                                      Retry
                                    </button>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        handleCopy(thread.id);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-blue-600 hover:bg-gray-100"
                                    >
                                      Copy as Draft
                                    </button>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        handleDeleteThread(thread.threadUniqueId, thread.threadEmailCount);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-gray-100"
                                    >
                                      Delete
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        setEditingId(thread.id);
                                        setShowForm(true);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-blue-600 hover:bg-gray-100"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        handleCopy(thread.id);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-blue-600 hover:bg-gray-100"
                                    >
                                      Copy as Draft
                                    </button>
                                    <button
                                      onClick={() => {
                                        setShowDropdownForId(null);
                                        handleDeleteThread(thread.threadUniqueId, thread.threadEmailCount);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-gray-100"
                                    >
                                      Delete
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                            <div
                              className="fixed inset-0 z-40"
                              onClick={() => setShowDropdownForId(null)}
                            />
                          </>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showScheduleDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-lg max-w-2xl w-full max-h-[80vh] overflow-y-auto">
            <h3 className="text-lg font-semibold mb-4">Schedule Selected Emails</h3>
            <div className="space-y-4">
              {Array.from(selectedIds).map((emailId) => {
                const email = emails.find(e => e.id === emailId);
                return (
                  <div key={emailId} className="border-b pb-4">
                    <div className="mb-2">
                      <strong>To:</strong> {email?.to.join(', ')}<br />
                      <strong>Subject:</strong> {email?.subject}
                    </div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Scheduled Date & Time
                    </label>
                    <input
                      type="datetime-local"
                      value={scheduleTimes[emailId] || ''}
                      onChange={(e) =>
                        setScheduleTimes(prev => ({
                          ...prev,
                          [emailId]: e.target.value
                        }))
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-md"
                      min={new Date().toISOString().slice(0, 16)}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => {
                  setShowScheduleDialog(false);
                  setScheduleTimes({});
                }}
                className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmSchedule}
                disabled={scheduling || Object.values(scheduleTimes).some(t => !t)}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                {scheduling ? 'Scheduling...' : 'Schedule All'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showBulkReplyDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold mb-4">Bulk Reply to {selectedIds.size} Email(s)</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Subject *
                </label>
                <input
                  type="text"
                  value={bulkReplyData.subject}
                  onChange={(e) => setBulkReplyData(prev => ({ ...prev, subject: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Body Type
                </label>
                <select
                  value={bulkReplyData.bodyType}
                  onChange={(e) => setBulkReplyData(prev => ({ ...prev, bodyType: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                >
                  <option value="html">HTML</option>
                  <option value="text">Plain Text</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Body * (will be sent to all selected emails individually)
                </label>
                <textarea
                  value={bulkReplyData.body}
                  onChange={(e) => setBulkReplyData(prev => ({ ...prev, body: e.target.value }))}
                  rows={12}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md font-mono text-sm"
                  placeholder="Enter your reply message here..."
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  To (optional, comma-separated - overrides auto-filled recipients)
                </label>
                <input
                  type="text"
                  value={bulkReplyData.to}
                  onChange={(e) => setBulkReplyData(prev => ({ ...prev, to: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                  placeholder="Leave empty to use original sender for each email"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  CC (optional, comma-separated)
                </label>
                <input
                  type="text"
                  value={bulkReplyData.cc}
                  onChange={(e) => setBulkReplyData(prev => ({ ...prev, cc: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  BCC (optional, comma-separated)
                </label>
                <input
                  type="text"
                  value={bulkReplyData.bcc}
                  onChange={(e) => setBulkReplyData(prev => ({ ...prev, bcc: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tags (optional, comma-separated)
                </label>
                <input
                  type="text"
                  value={bulkReplyData.tags}
                  onChange={(e) => setBulkReplyData(prev => ({ ...prev, tags: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="sendNow"
                  checked={bulkReplyData.sendNow}
                  onChange={(e) => setBulkReplyData(prev => ({ ...prev, sendNow: e.target.checked }))}
                  className="mr-2"
                />
                <label htmlFor="sendNow" className="text-sm font-medium text-gray-700">
                  Send immediately (unchecked = create as drafts)
                </label>
              </div>
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => {
                  setShowBulkReplyDialog(false);
                  setBulkReplyData({
                    subject: '',
                    body: '',
                    bodyType: 'html',
                    to: '',
                    cc: '',
                    bcc: '',
                    tags: '',
                    attachments: [],
                    sendNow: false
                  });
                }}
                className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmBulkReply}
                disabled={bulkReplying || !bulkReplyData.subject || !bulkReplyData.body}
                className="px-4 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 disabled:opacity-50"
              >
                {bulkReplying ? 'Processing...' : (bulkReplyData.sendNow ? 'Send Replies' : 'Create Replies')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showThreadView && viewingThreadId && (
        <ThreadView
          threadUniqueId={viewingThreadId}
          onClose={() => {
            setShowThreadView(false);
            setViewingThreadId(null);
          }}
          onReply={(emailId) => {
            setShowThreadView(false);
            setViewingThreadId(null);
            setReplyingToId(emailId);
            setShowForm(true);
          }}
        />
      )}
    </div>
  );
}

