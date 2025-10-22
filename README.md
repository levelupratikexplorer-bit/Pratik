# 📘 Secure Smart Notebook

A modern, privacy-focused digital notebook that stores notes as individual files on your local system, ensuring complete data ownership and offline access.

## 🚀 Features

- **File-based Storage**: Each note is stored as a `.txt` or `.md` file
- **Privacy-First**: Password protection with SHA-256 hashing
- **Version History**: Automatic versioning with diff viewing
- **AI Integration**: Smart summarization, auto-tagging, and chat assistant
- **Modern UI**: Clean, responsive interface with dark/light themes
- **Export & Backup**: Multiple export formats with encryption support
- **Cross-linking**: Create knowledge webs with `[[Note Title]]` syntax
- **Search & Filter**: Powerful search across all notes and metadata

## 📁 Project Structure

```
/workspace/
├── server.js              # Main server file
├── package.json           # Dependencies and scripts
├── /src/                  # Source code
│   ├── /middleware/       # Express middleware
│   ├── /routes/          # API route handlers
│   ├── /services/        # Business logic services
│   └── /utils/           # Utility functions
├── /public/              # Frontend assets
│   ├── /css/            # Stylesheets
│   ├── /js/             # JavaScript files
│   └── /assets/         # Images, fonts, etc.
├── /notes/              # User notes storage
│   └── /history/        # Version history
└── auth.json            # Authentication data (created on setup)
```

## 🛠️ Installation

1. **Clone the repository**:
   ```bash
   git clone <repository-url>
   cd secure-smart-notebook
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Start the server**:
   ```bash
   npm start
   ```
   
   For development with auto-reload:
   ```bash
   npm run dev
   ```

4. **Access the application**:
   Open your browser and navigate to `http://localhost:3000`

## 🔐 First-Time Setup

1. Navigate to the application in your browser
2. You'll be prompted to create an admin password
3. Enter a strong password (minimum 8 characters)
4. The system will create encrypted authentication credentials

## 📝 Note Format

Notes are stored with embedded metadata:

```
Title: My Study Notes
Created: 2025-10-22T10:00:00.000Z
Updated: 2025-10-22T10:30:00.000Z
LastOpened: 2025-10-22T10:35:00.000Z
Version: 3
Tags: #study #notes
ID: 1705321800000

This is the actual content of your note.
You can write in plain text or Markdown format.
```

## 🎯 API Endpoints

### Authentication
- `POST /api/auth/setup` - Create admin credentials
- `POST /api/auth/login` - User login
- `GET /api/auth/check` - Session validation
- `POST /api/auth/logout` - User logout

### Notes Management
- `GET /api/notes` - List all notes
- `GET /api/notes/:id` - Get specific note
- `POST /api/notes` - Create new note
- `PUT /api/notes/:id` - Update note
- `DELETE /api/notes/:id` - Delete note
- `GET /api/notes/:id/history` - Get note version history

## 🔧 Configuration

The application uses environment variables for configuration:

```bash
PORT=3000                    # Server port
SESSION_SECRET=your-secret   # Session encryption key
NODE_ENV=production         # Environment mode
```

## 🛡️ Security Features

- Password hashing with bcrypt
- Session-based authentication
- Rate limiting on API endpoints
- CORS protection
- Helmet security headers
- Optional note encryption

## 📊 Development

### Running Tests
```bash
npm test
```

### Project Dependencies
- **Express.js**: Web framework
- **bcrypt**: Password hashing
- **express-session**: Session management
- **marked**: Markdown parsing
- **diff**: Text comparison
- **archiver**: Backup creation

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 🆘 Support

For issues and questions, please create an issue in the GitHub repository.