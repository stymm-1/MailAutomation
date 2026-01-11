import { useState, useEffect } from 'react';
import axios from 'axios';

const API_BASE = '/api';

export default function ThreadView({ threadUniqueId, onClose, onReply }) {
  const [threadEmails, setThreadEmails] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (threadUniqueId) {
      loadThread();
    }
  }, [threadUniqueId]);

  const loadThread = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await axios.get(`${API_BASE}/emails/thread/${threadUniqueId}`);
      setThreadEmails(response.data.emails || []);
    } catch (err) {
      console.error('Error loading thread:', err);
      setError(err.response?.data?.error || 'Failed to load thread');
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

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleString();
  };

  const getEmailType = (email, index) => {
    if (index === 0) return 'Original';
    if (email.isReply) return 'Reply';
    return 'Email';
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white p-6 rounded-lg shadow-lg max-w-4xl w-full mx-4">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading thread...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white p-6 rounded-lg shadow-lg max-w-4xl w-full mx-4">
          <div className="mb-4">
            <h2 className="text-xl font-semibold mb-2">Thread View</h2>
            <p className="text-red-600">{error}</p>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 overflow-y-auto">
      <div className="bg-white rounded-lg shadow-lg max-w-5xl w-full mx-4 my-8 max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-2xl font-semibold mb-2">Thread View</h2>
              <div className="text-sm text-gray-600 space-y-1">
                <p>
                  <span className="font-medium">Thread Name:</span>{' '}
                  <span className="font-semibold text-gray-900">
                    {threadEmails.length > 0 && threadEmails[0].threadName 
                      ? threadEmails[0].threadName 
                      : '(Unnamed Thread)'}
                  </span>
                </p>
                <p>
                  <span className="font-medium">Thread ID:</span>{' '}
                  <span className="font-mono text-xs">{threadUniqueId}</span>
                </p>
                <p>
                  <span className="font-medium">Email Count:</span> {threadEmails.length}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700"
            >
              Close
            </button>
          </div>

          <div className="space-y-4">
            {threadEmails.length === 0 ? (
              <div className="text-center text-gray-500 py-8">
                No emails found in this thread.
              </div>
            ) : (
              threadEmails.map((email, index) => (
                <div
                  key={email.id}
                  className={`border rounded-lg p-4 ${
                    index === 0 ? 'bg-blue-50 border-blue-200' : 'bg-white border-gray-200'
                  }`}
                >
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-semibold text-gray-600">
                          {getEmailType(email, index)}
                        </span>
                        {getStatusBadge(email.status)}
                        {email.isReply && (
                          <span className="text-xs text-purple-600">
                            (Reply to: {email.replyToEmailId?.substring(0, 8)}...)
                          </span>
                        )}
                      </div>
                      <h3 className="font-semibold text-gray-900 mb-1">
                        {email.subject || '(No subject)'}
                      </h3>
                      <div className="text-sm text-gray-600 space-y-1">
                        <p>
                          <span className="font-medium">From:</span> {email.from}
                        </p>
                        <p>
                          <span className="font-medium">To:</span> {email.to.join(', ')}
                        </p>
                        {email.cc && email.cc.length > 0 && (
                          <p>
                            <span className="font-medium">CC:</span> {email.cc.join(', ')}
                          </p>
                        )}
                        <p>
                          <span className="font-medium">Date:</span> {formatDate(email.sentAt || email.createdAt)}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <p className="font-mono text-xs text-gray-500">
                            Email ID: 
                          </p>
                          <span
                            className="font-mono text-xs text-blue-600 cursor-pointer hover:text-blue-800 hover:underline"
                            title={email.id}
                            onClick={() => {
                              navigator.clipboard.writeText(email.id);
                              alert('Email ID copied to clipboard!');
                            }}
                          >
                            {email.id.substring(0, 12)}...
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                        {email.body && (
                          <div className="mt-3 pt-3 border-t border-gray-200">
                            <div className="text-sm text-gray-700">
                              {email.body.type === 'html' ? (
                                <div
                                  dangerouslySetInnerHTML={{ __html: email.body.content }}
                                  className="prose prose-sm max-w-none"
                                />
                              ) : (
                                <pre className="whitespace-pre-wrap font-sans">{email.body.content}</pre>
                              )}
                            </div>
                          </div>
                        )}

                        {email.attachments && email.attachments.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-gray-200">
                            <div className="text-xs font-medium text-gray-600 mb-1">
                              Attachments ({email.attachments.length}):
                            </div>
                            <div className="space-y-1">
                              {email.attachments.map((att, idx) => {
                                const fileName = typeof att === 'string' ? att : (att.fileName || att);
                                return (
                                  <div key={idx} className="text-xs text-gray-700 flex items-center gap-1">
                                    <span>📎</span>
                                    <span>{fileName}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                  {email.status === 'sent' && email.gmailThreadId && (
                    <div className="mt-3 pt-3 border-t border-gray-200">
                      <button
                        onClick={() => onReply && onReply(email.id)}
                        className="px-3 py-1 bg-purple-600 text-white text-sm rounded-md hover:bg-purple-700"
                      >
                        Reply
                      </button>
                    </div>
                  )}

                  {email.error && (
                    <div className="mt-2 text-xs text-red-600">
                      ⚠ Error: {email.error}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

