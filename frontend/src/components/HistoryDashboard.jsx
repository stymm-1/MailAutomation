import { useState, useEffect } from 'react';
import axios from 'axios';

const API_BASE = '/api';

export default function HistoryDashboard() {
  const [emails, setEmails] = useState([]);
  const [followups, setFollowups] = useState({ overdue: [], upcoming: [], all: [] });
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('');
  const [viewingEmail, setViewingEmail] = useState(null);
  const [showEmailModal, setShowEmailModal] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [emailsRes, followupsRes, statsRes] = await Promise.all([
        axios.get(`${API_BASE}/emails`),
        axios.get(`${API_BASE}/history/followups`),
        axios.get(`${API_BASE}/history/stats`)
      ]);

      setEmails(emailsRes.data.emails || []);
      setFollowups(followupsRes.data);
      setStats(statsRes.data);
    } catch (error) {
      console.error('Error loading data:', error);
      alert('Failed to load data');
    } finally {
      setLoading(false);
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

  const filteredEmails = emails.filter(email => {
    if (statusFilter !== 'all' && email.status !== statusFilter) {
      return false;
    }

    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      const matchesSearch =
        (email.threadName && email.threadName.toLowerCase().includes(searchLower)) ||
        email.to.some(t => t.toLowerCase().includes(searchLower)) ||
        email.subject?.toLowerCase().includes(searchLower) ||
        email.tags?.some(t => t.toLowerCase().includes(searchLower)) ||
        email.id.toLowerCase().includes(searchLower) ||
        (email.threadUniqueId && email.threadUniqueId.toLowerCase().includes(searchLower));

      if (!matchesSearch) return false;
    }

    if (tagFilter && (!email.tags || !email.tags.includes(tagFilter))) {
      return false;
    }

    return true;
  });

  const allTags = Array.from(
    new Set(emails.flatMap(e => e.tags || []))
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <h2 className="text-2xl font-bold text-gray-900">History & Dashboard</h2>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-lg shadow">
          <div className="text-sm text-gray-600">Total</div>
          <div className="text-2xl font-bold text-gray-900">{stats.total || 0}</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow">
          <div className="text-sm text-gray-600">Pending</div>
          <div className="text-2xl font-bold text-yellow-600">{stats.pending || 0}</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow">
          <div className="text-sm text-gray-600">Scheduled</div>
          <div className="text-2xl font-bold text-blue-600">{stats.scheduled || 0}</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow">
          <div className="text-sm text-gray-600">Sent</div>
          <div className="text-2xl font-bold text-green-600">{stats.sent || 0}</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow">
          <div className="text-sm text-gray-600">Failed</div>
          <div className="text-2xl font-bold text-red-600">{stats.failed || 0}</div>
        </div>
      </div>

      {/* Follow-ups Section */}
      {(followups.overdue.length > 0 || followups.upcoming.length > 0) && (
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold mb-4">Follow-ups</h3>
          
          {followups.overdue.length > 0 && (
            <div className="mb-4">
              <h4 className="text-sm font-medium text-red-600 mb-2">Overdue ({followups.overdue.length})</h4>
              <div className="space-y-2">
                {followups.overdue.map(email => (
                  <div key={email.id} className="p-3 bg-red-50 rounded border border-red-200">
                    <div className="font-medium">{email.to.join(', ')}</div>
                    <div className="text-sm text-gray-600">{email.subject}</div>
                    <div className="text-xs text-red-600 mt-1">
                      Follow-up date: {new Date(email.followUpDate).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {followups.upcoming.length > 0 && (
            <div>
              <h4 className="text-sm font-medium text-yellow-600 mb-2">Upcoming ({followups.upcoming.length})</h4>
              <div className="space-y-2">
                {followups.upcoming.map(email => (
                  <div key={email.id} className="p-3 bg-yellow-50 rounded border border-yellow-200">
                    <div className="font-medium">{email.to.join(', ')}</div>
                    <div className="text-sm text-gray-600">{email.subject}</div>
                    <div className="text-xs text-yellow-600 mt-1">
                      Follow-up date: {new Date(email.followUpDate).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Search
            </label>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by name, recipient, subject, tag, email ID, or thread ID..."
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
        </div>
      </div>

      {/* Email History Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Email ID
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Thread ID
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Name
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Status
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Tags
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredEmails.length === 0 ? (
              <tr>
                <td colSpan="6" className="px-6 py-4 text-center text-gray-500">
                  No emails found.
                </td>
              </tr>
            ) : (
              filteredEmails.map((email) => (
                <tr key={email.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-sm">
                    <span
                      className="font-mono text-gray-700 cursor-pointer hover:text-blue-600"
                      title={email.id}
                      onClick={() => {
                        navigator.clipboard.writeText(email.id);
                        alert('Email ID copied to clipboard!');
                      }}
                    >
                      {email.id.substring(0, 8)}...
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm">
                    {email.threadUniqueId ? (
                      <span
                        className="font-mono text-gray-700 cursor-pointer hover:text-blue-600"
                        title={email.threadUniqueId}
                        onClick={() => {
                          navigator.clipboard.writeText(email.threadUniqueId);
                          alert('Thread ID copied to clipboard!');
                        }}
                      >
                        {email.threadUniqueId.substring(0, 8)}...
                      </span>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-900 font-medium">
                    {email.threadName || '(Unnamed Thread)'}
                  </td>
                  <td className="px-6 py-4">
                    {getStatusBadge(email.status)}
                    {email.error && (
                      <div className="text-xs text-red-600 mt-1" title={email.error}>
                        ⚠ {email.error.substring(0, 50)}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    {email.tags && email.tags.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {email.tags.map(tag => (
                          <span key={tag} className="px-2 py-1 bg-gray-100 rounded text-xs">
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm space-x-2">
                    <button
                      onClick={() => {
                        setViewingEmail(email);
                        setShowEmailModal(true);
                      }}
                      className="text-indigo-600 hover:text-indigo-800"
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Email Detail Modal */}
      {showEmailModal && viewingEmail && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-lg max-w-3xl w-full h-[90vh] flex flex-col">
            <div className="flex justify-between items-center mb-4 border-b pb-3">
              <h2 className="text-xl font-bold text-gray-900">Email Details</h2>
              <button
                onClick={() => {
                  setShowEmailModal(false);
                  setViewingEmail(null);
                }}
                className="px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700"
              >
                Close
              </button>
            </div>

            <div className="overflow-y-auto flex-1 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-gray-600">Email ID</label>
                  <div className="mt-1 font-mono text-sm text-gray-900">
                    {viewingEmail.id}
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(viewingEmail.id);
                        alert('Email ID copied to clipboard!');
                      }}
                      className="ml-2 text-blue-500 hover:text-blue-700 text-xs"
                    >
                      📋
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600">Thread ID</label>
                  <div className="mt-1 font-mono text-sm text-gray-900">
                    {viewingEmail.threadUniqueId || '-'}
                    {viewingEmail.threadUniqueId && (
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(viewingEmail.threadUniqueId);
                          alert('Thread ID copied to clipboard!');
                        }}
                        className="ml-2 text-blue-500 hover:text-blue-700 text-xs"
                      >
                        📋
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600">Thread Name</label>
                  <div className="mt-1 text-sm text-gray-900">
                    {viewingEmail.threadName || '(Unnamed Thread)'}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600">Status</label>
                  <div className="mt-1">
                    {getStatusBadge(viewingEmail.status)}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600">From</label>
                  <div className="mt-1 text-sm text-gray-900">
                    {viewingEmail.from || '-'}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600">To</label>
                  <div className="mt-1 text-sm text-gray-900">
                    {viewingEmail.to.join(', ') || '-'}
                  </div>
                </div>
                {viewingEmail.cc && viewingEmail.cc.length > 0 && (
                  <div>
                    <label className="text-sm font-medium text-gray-600">CC</label>
                    <div className="mt-1 text-sm text-gray-900">
                      {viewingEmail.cc.join(', ')}
                    </div>
                  </div>
                )}
                {viewingEmail.bcc && viewingEmail.bcc.length > 0 && (
                  <div>
                    <label className="text-sm font-medium text-gray-600">BCC</label>
                    <div className="mt-1 text-sm text-gray-900">
                      {viewingEmail.bcc.join(', ')}
                    </div>
                  </div>
                )}
                <div>
                  <label className="text-sm font-medium text-gray-600">Subject</label>
                  <div className="mt-1 text-sm text-gray-900">
                    {viewingEmail.subject || '(No subject)'}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600">Created At</label>
                  <div className="mt-1 text-sm text-gray-900">
                    {viewingEmail.createdAt ? new Date(viewingEmail.createdAt).toLocaleString() : '-'}
                  </div>
                </div>
                {viewingEmail.sentAt && (
                  <div>
                    <label className="text-sm font-medium text-gray-600">Sent At</label>
                    <div className="mt-1 text-sm text-gray-900">
                      {new Date(viewingEmail.sentAt).toLocaleString()}
                    </div>
                  </div>
                )}
                {viewingEmail.scheduledDateTime && (
                  <div>
                    <label className="text-sm font-medium text-gray-600">Scheduled For</label>
                    <div className="mt-1 text-sm text-gray-900">
                      {new Date(viewingEmail.scheduledDateTime).toLocaleString()}
                    </div>
                  </div>
                )}
                {viewingEmail.followUpDate && (
                  <div>
                    <label className="text-sm font-medium text-gray-600">Follow-up Date</label>
                    <div className="mt-1 text-sm text-gray-900">
                      {new Date(viewingEmail.followUpDate).toLocaleString()}
                    </div>
                  </div>
                )}
                {viewingEmail.gmailMessageId && (
                  <div>
                    <label className="text-sm font-medium text-gray-600">Gmail Message ID</label>
                    <div className="mt-1 font-mono text-sm text-gray-900">
                      {viewingEmail.gmailMessageId}
                    </div>
                  </div>
                )}
                {viewingEmail.gmailThreadId && (
                  <div>
                    <label className="text-sm font-medium text-gray-600">Gmail Thread ID</label>
                    <div className="mt-1 font-mono text-sm text-gray-900">
                      {viewingEmail.gmailThreadId}
                    </div>
                  </div>
                )}
              </div>

              {viewingEmail.tags && viewingEmail.tags.length > 0 && (
                <div>
                  <label className="text-sm font-medium text-gray-600">Tags</label>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {viewingEmail.tags.map(tag => (
                      <span key={tag} className="px-2 py-1 bg-gray-100 rounded text-sm">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {viewingEmail.notes && (
                <div>
                  <label className="text-sm font-medium text-gray-600">Notes</label>
                  <div className="mt-1 text-sm text-gray-900 p-3 bg-gray-50 rounded">
                    {viewingEmail.notes}
                  </div>
                </div>
              )}

              {viewingEmail.body && (
                <div>
                  <label className="text-sm font-medium text-gray-600">Body</label>
                  <div className="mt-1 text-sm text-gray-900 p-3 bg-gray-50 rounded max-h-64 overflow-y-auto">
                    {viewingEmail.body.type === 'html' ? (
                      <div
                        dangerouslySetInnerHTML={{ __html: viewingEmail.body.content }}
                        className="prose prose-sm max-w-none"
                      />
                    ) : (
                      <pre className="whitespace-pre-wrap font-sans">{viewingEmail.body.content}</pre>
                    )}
                  </div>
                </div>
              )}

              {viewingEmail.attachments && viewingEmail.attachments.length > 0 && (
                <div>
                  <label className="text-sm font-medium text-gray-600">Attachments ({viewingEmail.attachments.length})</label>
                  <div className="mt-1 space-y-1">
                    {viewingEmail.attachments.map((att, idx) => {
                      const fileName = typeof att === 'string' ? att : (att.fileName || att);
                      return (
                        <div key={idx} className="text-sm text-gray-900 p-2 bg-gray-50 rounded flex items-center gap-2">
                          <span>📎</span>
                          <span>{fileName}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {viewingEmail.error && (
                <div>
                  <label className="text-sm font-medium text-red-600">Error</label>
                  <div className="mt-1 text-sm text-red-600 p-3 bg-red-50 rounded">
                    {viewingEmail.error}
                  </div>
                </div>
              )}

              {viewingEmail.isReply && (
                <div className="p-3 bg-purple-50 rounded border border-purple-200">
                  <div className="text-sm font-medium text-purple-800">This is a reply email</div>
                  {viewingEmail.replyToEmailId && (
                    <div className="text-xs text-purple-600 mt-1">
                      Reply to Email ID: {viewingEmail.replyToEmailId}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

