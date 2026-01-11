import { useState, useEffect } from 'react';
import axios from 'axios';

const API_BASE = '/api';

export default function SchedulerView() {
  const [emails, setEmails] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all, upcoming, past

  useEffect(() => {
    loadScheduledEmails();
  }, []);

  const loadScheduledEmails = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_BASE}/emails?status=scheduled`);
      setEmails(response.data.emails || []);
    } catch (error) {
      console.error('Error loading scheduled emails:', error);
      alert('Failed to load scheduled emails');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async (emailId) => {
    if (!confirm('Are you sure you want to cancel this scheduled email?')) return;

    try {
      // Update status to pending
      await axios.put(`${API_BASE}/emails/${emailId}`, { status: 'pending' });
      await loadScheduledEmails();
      alert('Scheduled email cancelled');
    } catch (error) {
      console.error('Error cancelling scheduled email:', error);
      alert('Failed to cancel scheduled email');
    }
  };

  const handleEditSchedule = async (emailId) => {
    const newDateTime = prompt('Enter new scheduled date and time (YYYY-MM-DDTHH:mm):');
    if (!newDateTime) return;

    try {
      await axios.post(`${API_BASE}/emails/schedule`, {
        emailId,
        scheduledDateTime: new Date(newDateTime).toISOString()
      });
      await loadScheduledEmails();
      alert('Schedule updated successfully');
    } catch (error) {
      console.error('Error updating schedule:', error);
      alert('Failed to update schedule: ' + (error.response?.data?.error || error.message));
    }
  };

  const filteredEmails = emails.filter(email => {
    if (!email.scheduledDateTime) return false;
    const scheduledDate = new Date(email.scheduledDateTime);
    const now = new Date();

    if (filter === 'upcoming') {
      return scheduledDate > now;
    } else if (filter === 'past') {
      return scheduledDate <= now;
    }
    return true;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-gray-600">Loading scheduled emails...</div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-900">Scheduled Emails</h2>
        <div className="flex space-x-2">
          <button
            onClick={() => setFilter('all')}
            className={`px-4 py-2 rounded-md ${
              filter === 'all'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            All
          </button>
          <button
            onClick={() => setFilter('upcoming')}
            className={`px-4 py-2 rounded-md ${
              filter === 'upcoming'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            Upcoming
          </button>
          <button
            onClick={() => setFilter('past')}
            className={`px-4 py-2 rounded-md ${
              filter === 'past'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            Past
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Name
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                To
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Subject
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Scheduled Date & Time
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Status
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
                  No scheduled emails found.
                </td>
              </tr>
            ) : (
              filteredEmails.map((email) => {
                const scheduledDate = new Date(email.scheduledDateTime);
                const now = new Date();
                const isPast = scheduledDate <= now;

                return (
                  <tr key={email.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm text-gray-900 font-medium">
                      {email.threadName || '(Unnamed Thread)'}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">
                      {email.to.join(', ')}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">
                      {email.subject || '(No subject)'}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      <div className={isPast ? 'text-red-600' : ''}>
                        {scheduledDate.toLocaleString()}
                      </div>
                      {isPast && (
                        <div className="text-xs text-red-500 mt-1">Past due</div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-2 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                        scheduled
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm space-x-2">
                      <button
                        onClick={() => handleEditSchedule(email.id)}
                        className="text-blue-600 hover:text-blue-800"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleCancel(email.id)}
                        className="text-red-600 hover:text-red-800"
                      >
                        Cancel
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

