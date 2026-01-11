import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.js';
import emailRoutes from './routes/emails.js';
import historyRoutes from './routes/history.js';
import uploadRoutes from './routes/uploads.js';
import { loadScheduledEmails, clearAllJobs } from './services/schedulerService.js';
import { loadCredentials } from './config/oauth.js';
import { migrateEmailsForThreadUniqueId } from './services/emailService.js';
import * as logger from './utils/logger.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5081;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5080';

// Middleware
app.use(cors({
  origin: FRONTEND_URL,
  credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.path}`);
  next();
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/emails', emailRoutes);
app.use('/api/history', historyRoutes);
app.use('/api/uploads', uploadRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handling middleware
app.use((err, req, res, next) => {
  logger.error('Unhandled error:', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Initialize application
async function initialize() {
  try {
    logger.info('Initializing Mail Automation Backend...');
    
    // Load OAuth credentials
    await loadCredentials();
    logger.info('OAuth credentials loaded');
    
    // Migrate existing emails to add threadUniqueId
    await migrateEmailsForThreadUniqueId();
    logger.info('Email migration completed');
    
    // Load scheduled emails
    await loadScheduledEmails();
    logger.info('Scheduled emails loaded');
    
    // Start server
    app.listen(PORT, () => {
      logger.info(`Server running on port ${PORT}`);
      logger.info(`Frontend URL: ${FRONTEND_URL}`);
    });
  } catch (error) {
    logger.error('Failed to initialize application:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully...');
  clearAllJobs();
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully...');
  clearAllJobs();
  process.exit(0);
});

// Start the application
initialize();

