import { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import axios from 'axios';
import AuthScreen from './components/AuthScreen';
import EmailEditor from './components/EmailEditor';
import SchedulerView from './components/SchedulerView';
import HistoryDashboard from './components/HistoryDashboard';

const API_BASE = '/api';

function Navigation() {
  const location = useLocation();
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const response = await axios.get(`${API_BASE}/auth/status`);
      setAuthenticated(response.data.authenticated);
    } catch (error) {
      setAuthenticated(false);
    }
  };

  if (!authenticated) return null;

  const navItems = [
    { path: '/emails', label: 'Email Editor' },
    { path: '/scheduler', label: 'Scheduler' },
    { path: '/history', label: 'History' }
  ];

  return (
    <nav className="bg-white shadow-sm border-b">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex">
            <div className="flex-shrink-0 flex items-center">
              <h1 className="text-xl font-bold text-gray-900">Mail Automation</h1>
            </div>
            <div className="hidden sm:ml-6 sm:flex sm:space-x-8">
              {navItems.map(item => (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium ${
                    location.pathname === item.path
                      ? 'border-blue-500 text-gray-900'
                      : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}

function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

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

    // Listen for auth errors from other components
    const handleAuthError = () => {
      checkAuthStatus();
    };
    
    window.addEventListener('auth-error', handleAuthError);
    
    return () => {
      window.removeEventListener('auth-error', handleAuthError);
    };
  }, []);

  const checkAuthStatus = async () => {
    try {
      const response = await axios.get(`${API_BASE}/auth/status`);
      setAuthenticated(response.data.authenticated);
    } catch (error) {
      setAuthenticated(false);
    } finally {
      setLoading(false);
    }
  };

  const handleAuthenticated = (email) => {
    setAuthenticated(true);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  if (!authenticated) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <Router>
      <div className="min-h-screen bg-gray-50">
        <Navigation />
        <Routes>
          <Route path="/" element={<Navigate to="/emails" replace />} />
          <Route path="/emails" element={<EmailEditor />} />
          <Route path="/scheduler" element={<SchedulerView />} />
          <Route path="/history" element={<HistoryDashboard />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;

