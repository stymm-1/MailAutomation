# Mail Automation Application

A personal, offline-first email automation application that uses the Gmail API (OAuth 2.0) to send, schedule, and manage emails for job applications, referrals, and follow-ups.

## Features

- **Gmail OAuth 2.0 Authentication**: Secure authentication with Google OAuth 2.0
- **Email Management**: Create, edit, and manage emails locally
- **Four Sending Modes**:
  - Single instant send
  - Bulk instant send
  - Single scheduled send
  - Bulk scheduled send
- **Scheduling Engine**: Schedule emails for future delivery (runs when app is active)
- **History & Follow-ups**: Track sent emails and manage follow-ups
- **Attachments**: Support for multiple attachments (up to 25MB per file)
- **Offline-First**: All data stored locally in JSON files
- **Rich Text Editor**: HTML email composition with rich text editor

## Prerequisites

- Node.js (v18 or higher)
- npm or yarn
- Google Cloud Project with Gmail API enabled
- OAuth 2.0 Desktop Application credentials

## Setup Instructions

### 1. Google Cloud Console Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)

2. Create a new project or select an existing one

3. Enable the Gmail API:
   - Navigate to "APIs & Services" > "Library"
   - Search for "Gmail API"
   - Click "Enable"

4. Configure OAuth Consent Screen:
   - Go to "APIs & Services" > "OAuth consent screen"
   - Choose "External" (unless you have a Google Workspace)
   - Fill in the required information
   - Add your email to test users (if in testing mode)
   - Add scope: `https://www.googleapis.com/auth/gmail.send`
   - Save and continue
   
5. Create OAuth 2.0 Credentials:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "OAuth client ID"
   - Select "Desktop app" as the application type
   - Give it a name (e.g., "Mail Automation")
   - Click "Create"
   - Download the credentials JSON file


### 2. Install Dependencies

```bash
# Install root dependencies
npm install

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### 3. Configure OAuth Credentials

1. Create the `config` directory in the project root:
   ```bash
   mkdir -p config
   ```

2. Place your downloaded OAuth credentials file in the `config` directory:
   ```bash
   cp /path/to/your/credentials.json config/oauth_credentials.json
   ```

   The file should have this structure:
   ```json
   {
     "installed": {
       "client_id": "your-client-id",
       "project_id": "your-project-id",
       "auth_uri": "https://accounts.google.com/o/oauth2/auth",
       "token_uri": "https://oauth2.googleapis.com/token",
       "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
       "client_secret": "your-client-secret",
       "redirect_uris": ["http://localhost"]
     }
   }
   ```

### 4. Environment Variables (Optional)

Create a `.env` file in the `backend` directory:

```bash
cd backend
cp .env.example .env
```

Edit `.env` if you need to change default values:
```
PORT=3001
FRONTEND_URL=http://localhost:3000
ENCRYPTION_KEY_PATH=./config/.key
```

### 5. Run the Application

From the project root:

```bash
npm run dev
```

This will start both the backend server (port 3001) and frontend development server (port 3000).

Alternatively, run them separately:

```bash
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend
cd frontend
npm run dev
```

### 6. First-Time Authentication

1. Open your browser and navigate to `http://localhost:3000`
2. Click "Connect Gmail"
3. You'll be redirected to Google's OAuth consent screen
4. Authorize the application
5. You'll be redirected back to the application
6. The app is now ready to use!

## Project Structure

```
MailAutomation/
├── frontend/              # React frontend application
│   ├── src/
│   │   ├── components/   # React components
│   │   ├── App.jsx       # Main app component
│   │   └── index.js      # Entry point
│   └── package.json
├── backend/              # Node.js backend server
│   ├── src/
│   │   ├── config/       # OAuth configuration
│   │   ├── services/     # Business logic services
│   │   ├── routes/       # API routes
│   │   ├── middleware/   # Middleware (token management)
│   │   └── server.js     # Express server
│   └── package.json
├── config/               # Configuration files
│   ├── oauth_credentials.json  # OAuth credentials (user-provided)
│   └── token_store.json        # Encrypted tokens (auto-generated)
├── data/                 # Data storage
│   ├── emails.json       # Email data
│   └── history.json      # Email history
└── logs/                 # Application logs
```

## Usage

### Creating and Sending Emails

1. **Single Email**:
   - Go to "Email Editor"
   - Click "New Email"
   - Fill in the email details
   - Click "Send Now" for instant send or "Schedule" to schedule it

2. **Bulk Emails**:
   - Create multiple emails in the table
   - Select multiple emails using checkboxes
   - Click "Send Selected" for instant bulk send
   - Or click "Schedule Selected" to schedule multiple emails

### Scheduling Emails

- Emails can be scheduled for future delivery
- The scheduler runs only when the application is active
- Scheduled emails are loaded on application startup
- Failed scheduled emails are retried up to 3 times with 5-minute intervals

### Managing Follow-ups

- Set a follow-up date when creating emails
- View follow-ups in the "History" dashboard
- Follow-ups are separated into "Overdue" and "Upcoming"

### Attachments

- Click "Choose Files" in the email form to select files
- **Important**: For attachments to work, you need to provide absolute file paths that the backend server can access
- After selecting files in the browser, you may need to manually edit the file paths to use absolute paths (e.g., `/Users/username/Documents/resume.pdf`)
- Maximum file size: 25MB per attachment
- Supported file types: All (Gmail API handles MIME types)
- **Note**: In a web browser environment, file paths cannot be automatically determined. You may need to:
  1. Select files to get their names
  2. Manually enter the absolute file path in the attachment object, or
  3. Use a file upload mechanism (enhancement for future versions)

## API Endpoints

### Authentication
- `GET /api/auth/url` - Get OAuth authorization URL
- `GET /api/auth/callback` - OAuth callback handler
- `GET /api/auth/status` - Check authentication status
- `POST /api/auth/refresh` - Manually refresh access token

### Emails
- `GET /api/emails` - List all emails (with filters)
- `GET /api/emails/:id` - Get single email
- `POST /api/emails` - Create single email
- `POST /api/emails/bulk` - Create multiple emails
- `PUT /api/emails/:id` - Update email
- `PUT /api/emails/bulk` - Update multiple emails
- `DELETE /api/emails/:id` - Delete email
- `POST /api/emails/send` - Send single email (instant)
- `POST /api/emails/send-bulk` - Send multiple emails (bulk instant)
- `POST /api/emails/schedule` - Schedule single email
- `POST /api/emails/schedule-bulk` - Schedule multiple emails

### History
- `GET /api/history` - Get email history
- `GET /api/history/followups` - Get follow-up emails
- `GET /api/history/stats` - Get statistics

## Security

- OAuth tokens are encrypted at rest using AES-256-GCM
- Encryption key is stored in `config/.key` with restricted permissions (600)
- Tokens are automatically refreshed when expired
- All data is stored locally - no cloud backend

## Troubleshooting

### OAuth Errors

- **"OAuth credentials file not found"**: Make sure `config/oauth_credentials.json` exists
- **"Invalid credentials format"**: Check that your credentials file has the correct structure
- **"Access denied"**: Make sure you've added your email to test users in OAuth consent screen

### Email Sending Errors

- **"No tokens available"**: Re-authenticate by clicking "Connect Gmail" again
- **"Token expired"**: Tokens should auto-refresh, but you can manually refresh via `/api/auth/refresh`
- **"Attachment file not found"**: Make sure attachment file paths are absolute and files exist

### Scheduler Issues

- **Scheduled emails not sending**: Make sure the application is running at the scheduled time
- **Past scheduled emails**: Past scheduled emails are skipped on startup

## Development

### Backend Development

```bash
cd backend
npm run dev  # Uses node --watch for auto-reload
```

### Frontend Development

```bash
cd frontend
npm run dev  # Vite dev server with hot reload
```

### Building for Production

```bash
# Frontend
cd frontend
npm run build

# Backend
cd backend
npm start
```

## Limitations

- Scheduler only runs when the application is active
- No email templates (can be added as enhancement)
- No email tracking (read receipts)
- File attachments must be accessible from the server (absolute paths)

## License

This is a personal project for offline email automation.

## Support

For issues or questions, please check the troubleshooting section or review the code comments for implementation details.

