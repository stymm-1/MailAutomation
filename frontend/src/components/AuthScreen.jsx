import { useState, useEffect } from 'react';
import axios from 'axios';

const API_BASE = '/api';

export default function AuthScreen({ onAuthenticated }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [email, setEmail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    // Check for auth callback in URL
    const params = new URLSearchParams(window.location.search);
    const authStatus = params.get('auth');
    
    if (authStatus === 'success') {
      // Remove query params
      window.history.replaceState({}, document.title, window.location.pathname);
      // Check auth status after successful authentication
      checkAuthStatus();
    } else if (authStatus === 'error') {
      const message = params.get('message');
      // Remove query params
      window.history.replaceState({}, document.title, window.location.pathname);
      // Show error message
      if (message) {
        alert(`Authentication failed: ${decodeURIComponent(message)}`);
      }
      checkAuthStatus();
    } else {
      checkAuthStatus();
    }
  }, []);

  const checkAuthStatus = async () => {
    try {
      const response = await axios.get(`${API_BASE}/auth/status`);
      setAuthenticated(response.data.authenticated);
      setEmail(response.data.email);
      if (response.data.authenticated && onAuthenticated) {
        onAuthenticated(response.data.email);
      }
    } catch (error) {
      console.error('Error checking auth status:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = async () => {
    try {
      setConnecting(true);
      const response = await axios.get(`${API_BASE}/auth/url`);
      window.location.href = response.data.authUrl;
    } catch (error) {
      console.error('Error getting auth URL:', error);
      alert('Failed to get authentication URL');
      setConnecting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  if (authenticated) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="bg-white p-8 rounded-lg shadow-md max-w-md w-full">
          <div className="text-center">
            <div className="mb-4">
              <svg className="mx-auto h-12 w-12 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Connected to Gmail</h2>
            <p className="text-gray-600 mb-4">{email}</p>
            <button
              onClick={checkAuthStatus}
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              Refresh Status
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-50">
      <div className="bg-white p-8 rounded-lg shadow-md max-w-md w-full">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-gray-900 mb-4">Mail Automation</h1>
          <p className="text-gray-600 mb-6">
            Connect your Gmail account to start automating your emails
          </p>
          <button
            onClick={handleConnect}
            disabled={connecting}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
          >
            {connecting ? 'Connecting...' : 'Connect Gmail'}
          </button>
          <p className="text-sm text-gray-500 mt-4">
            You will be redirected to Google to authorize the application
          </p>
        </div>
      </div>
    </div>
  );
}

