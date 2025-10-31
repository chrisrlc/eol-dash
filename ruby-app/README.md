# Rails/Ruby/Debian EOL Dashboard (Server-Side)

A **server-side Ruby web application** that monitors End-of-Life (EOL) status for Ruby, Rails, and Debian versions across multiple GitHub repositories, with automated email notifications.

## Features

### Dashboard
- **Server-side architecture** - GitHub tokens remain secure on the server
- Automatically fetches `Gemfile.lock` and `Gemfile` from configured GitHub repositories
- Parses Ruby and Rails versions from project files
- Optionally fetches Dockerfiles to detect Debian version from base images
- Retrieves EOL data from [endoflife.date](https://endoflife.date) API
- Color-coded status indicators (red/yellow/green)
- Sort repositories by urgency, name, or EOL dates
- Responsive design for desktop and mobile
- **Supports private repositories** (token stays server-side)

### Email Notifications
- **Automated daily checks** at midnight Eastern Time
- Notifications at **4 thresholds**: 6 months, 3 months, 1 month, and EOL day
- Applies to **Ruby, Rails, and Debian** versions
- **Consolidated email** with urgent notifications + summary of other apps needing attention
- **Prevents duplicate notifications** via tracking file
- Configurable email recipients and SMTP settings

## Architecture

- **Web Server**: Sinatra (serves dashboard and API)
- **API Endpoint**: `/api/repos` (returns all repo data as JSON)
- **Email Notifier**: Standalone script run via cron
- **Shared Logic**: `lib/` directory contains reusable modules
- **Security**: GitHub token and SMTP credentials stored in `.env` (never exposed to client)

## Quick Start

### Prerequisites

- Ruby 2.7+ installed
- Bundler installed (`gem install bundler`)
- Access to an SMTP server (Microsoft 365, Gmail, etc.)

### 1. Install Dependencies

```bash
cd ruby-app
bundle install
```

### 2. Configure Repositories

Edit `config.js` to add your repositories:

```javascript
const REPOSITORIES = [
    {
        name: "My Rails App",
        owner: "github-username",
        repo: "repository-name",
        branch: "main",
        path: "",  // Path to Rails app directory (use "" for root, or "myapp/" for subdirectory)
        dockerfile: "Dockerfile"  // Optional: path to Dockerfile for Debian version checking
    },
    // Add more repositories...
];
```

**Configuration Notes:**
- `path`: Directory containing Gemfile/Gemfile.lock (e.g., `""` for root, `"myapp/"` for subdirectory)
- `dockerfile`: Path to Dockerfile from repository root (e.g., `"Dockerfile"`, `"docker/bookworm/Dockerfile"`)

### 3. Configure Environment Variables

Copy the example environment file and edit it:

```bash
cp .env.example .env
```

Edit `.env` with your settings:

```bash
# GitHub Personal Access Token
# Create at: https://github.com/settings/tokens
GITHUB_TOKEN=ghp_your_token_here

# Microsoft 365 SMTP Configuration
SMTP_ADDRESS=smtp.office365.com
SMTP_PORT=587
SMTP_USERNAME=your-email@organization.com
SMTP_PASSWORD=your-email-password

# Email Settings
SMTP_FROM=your-email@organization.com
EMAIL_TO=recipient@organization.com

# Application Environment
RACK_ENV=development
```

**GitHub Token Setup:**
1. Go to https://github.com/settings/tokens
2. Click "Generate new token (classic)"
3. Give it a name like "EOL Dashboard"
4. Select scopes:
   - `repo` (for private repos) OR `public_repo` (for public repos only)
5. Generate and copy the token
6. Add to `.env` file

**Microsoft 365 SMTP:**
- If you use 2FA, you may need an app password instead of your regular password
- For Gmail, use `smtp.gmail.com` port `587` and an app password

### 4. Test the Web Server

Start the server locally:

```bash
ruby app.rb
```

Or use Puma (recommended for production):

```bash
bundle exec puma -p 4567
```

Visit http://localhost:4567 in your browser to see the dashboard.

### 5. Test Email Notifications

**Test WITHOUT sending real emails (recommended for testing):**

```bash
ruby eol_notifier.rb --dry-run
```

This will:
- Fetch all repository data
- Check for notification triggers
- **Print the email to console instead of sending**
- NOT update notification history
- Safe to run multiple times

**Test WITH actual email sending:**

```bash
ruby eol_notifier.rb
```

This will:
- Fetch all repository data
- Check for notification triggers
- **Actually send an email** if any thresholds are met
- Update notification history
- Requires valid SMTP credentials in `.env`

## Email Notification System

### How It Works

The email notifier runs **daily at midnight Eastern Time** and checks each repository's Ruby, Rails, and Debian versions against EOL dates.

### Notification Thresholds

Emails are triggered when a version is:
- **6 months** from EOL (exactly 180 days ±1 day)
- **3 months** from EOL (exactly 90 days ±1 day)
- **1 month** from EOL (exactly 30 days ±1 day)
- **At EOL** (EOL date is today ±1 day)

### Email Format

```
Subject: [EOL Alert] 2 Notifications

EOL Dashboard - Notifications for October 23, 2025
======================================================================

🚨 URGENT NOTIFICATIONS

Online Exhibitions
------------------
  • Ruby 3.1.0 reaches EOL in 1 month (2025-03-31)
  • GitHub: https://github.com/cul-it/exhibits-library-cornell-edu

CUGIR
-----
  • Rails 6.1.0 has reached EOL TODAY (2024-10-23)
  • GitHub: https://github.com/cul-it/cugir-geoblacklight

======================================================================
📊 OTHER APPS NEEDING ATTENTION

Digital Collections Portal
---------------------------
  • Ruby 3.0.0: EOL (already ended)
  • Rails 7.0.4: 5 months until EOL (2025-06-01)
  • GitHub: https://github.com/cul-it/digital-library-cornell-edu

======================================================================
View full dashboard for more details.
```

### Preventing Duplicate Notifications

The system tracks sent notifications in `notifications.json`:
- Each notification is keyed by: `app_name-component-version-threshold`
- Example: `"CUGIR-ruby-3.1.0-1month": "2025-09-23"`
- Once sent, the same notification won't be sent again
- If a version is upgraded, tracking resets for the new version

### Setting Up Automated Emails (Cron)

Install the cron job using the `whenever` gem:

```bash
# Update crontab with the schedule from config/schedule.rb
whenever --update-crontab

# Verify the cron job was installed
crontab -l

# View the schedule without installing (dry run)
whenever
```

To remove the cron job:

```bash
whenever --clear-crontab
```

### Customizing the Schedule

Edit `config/schedule.rb` to change when notifications run:

```ruby
# Daily at midnight ET (default)
every 1.day, at: '12:00 am', timezone: 'America/New_York' do
  command "cd /path/to/ruby-app && ruby eol_notifier.rb"
end

# Or weekly on Monday at 9 AM ET
every :monday, at: '9:00 am', timezone: 'America/New_York' do
  command "cd /path/to/ruby-app && ruby eol_notifier.rb"
end
```

After editing, update the crontab:
```bash
whenever --update-crontab
```

## API Documentation

### GET /api/repos

Returns JSON array of all repository data with EOL status.

**Response Format:**
```json
[
  {
    "name": "Online Exhibitions",
    "owner": "cul-it",
    "repo": "exhibits-library-cornell-edu",
    "branch": "main",
    "url": "https://github.com/cul-it/exhibits-library-cornell-edu",
    "ruby": {
      "version": "3.1.4",
      "eol": "2025-03-31",
      "status": "soon"
    },
    "rails": {
      "version": "7.0.8",
      "eol": "2025-06-01",
      "status": "supported"
    },
    "debian": {
      "version": "12",
      "eol": "2028-06-10",
      "status": "supported"
    },
    "error": null
  }
]
```

**Status Values:**
- `eol` - Already end-of-life
- `soon` - EOL within 6 months
- `supported` - Currently supported
- `unknown` - EOL information unavailable

### GET /health

Health check endpoint.

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2025-10-23T16:30:00Z"
}
```

## File Structure

```
ruby-app/
├── app.rb                    # Sinatra web server
├── eol_notifier.rb          # Email notification script
├── Gemfile                   # Ruby dependencies
├── config.ru                 # Rack configuration
├── .env                      # Environment variables (gitignored)
├── .env.example              # Environment template
├── notifications.json        # Email tracking (gitignored)
├── lib/
│   ├── eol_checker.rb       # Core: fetch & parse repo data
│   ├── config_loader.rb     # Parse config.js
│   └── email_sender.rb      # Email notifications
├── public/
│   ├── index.html           # Dashboard UI
│   ├── styles.css           # Styles
│   └── js/
│       └── client.js        # Client-side JavaScript
├── config/
│   └── schedule.rb          # Cron schedule (whenever gem)
├── log/                      # Cron logs (gitignored)
└── config.js                # Repository configuration
```

## Status Indicators

- **Red (EOL)**: Version is already end-of-life
- **Yellow (Soon EOL)**: Version will reach EOL within 6 months
- **Green (Supported)**: Version is currently supported
- **Gray (Unknown)**: EOL information not available

## Sorting Options

- **Urgency**: Most critical (EOL/Soon EOL) repositories first
- **Repository Name**: Alphabetical order
- **Ruby EOL Date**: By Ruby version end-of-life date
- **Rails EOL Date**: By Rails version end-of-life date
- **Debian EOL Date**: By Debian version end-of-life date

## Running in Production

### Using Puma

```bash
bundle exec puma -p 4567 -e production
```

### Using a Process Manager (Systemd)

Create `/etc/systemd/system/eol-dashboard.service`:

```ini
[Unit]
Description=EOL Dashboard
After=network.target

[Service]
Type=simple
User=your-user
WorkingDirectory=/path/to/ruby-app
Environment="RACK_ENV=production"
ExecStart=/usr/bin/bundle exec puma -p 4567
Restart=always

[Install]
WantedBy=multi-user.target
```

Enable and start:
```bash
sudo systemctl enable eol-dashboard
sudo systemctl start eol-dashboard
```

### Behind a Reverse Proxy (Nginx)

```nginx
server {
    listen 80;
    server_name eol-dashboard.example.com;

    location / {
        proxy_pass http://localhost:4567;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

## Security Considerations

### What's Secure Now
✅ **GitHub token never exposed to browser** - stays in `.env` on server
✅ **SMTP credentials secure** - stored in `.env`, never sent to client
✅ **Private repos fully supported** - token handled server-side
✅ **Safe for public hosting** - no sensitive data in client code

### Best Practices
- Keep `.env` file secure with proper file permissions (`chmod 600 .env`)
- Use environment-specific credentials for development vs production
- Rotate GitHub tokens periodically
- Use app passwords for email accounts with 2FA
- Consider HTTPS for production deployments

## Troubleshooting

### Dashboard shows "Error loading dashboard data"
- Check that the web server is running (`ruby app.rb`)
- Verify `.env` file exists and has correct GitHub token
- Check browser console for error details
- Visit `/health` endpoint to verify server is responding

### Email notifications not sending
- Run `ruby eol_notifier.rb` manually to see errors
- Verify SMTP settings in `.env`
- Check if email account requires app password (2FA accounts)
- Review `log/cron.log` for automated run errors

### Repository shows "Not found"
- Verify repository is accessible with your GitHub token
- Check owner/repo/branch names in `config.js`
- For private repos, ensure token has `repo` scope

### Cron job not running
- Verify cron is installed: `crontab -l`
- Check cron logs: `tail -f log/cron.log`
- Ensure full paths are used in `config/schedule.rb`
- Verify timezone is correct (default: America/New_York)

### EOL data shows "Unknown"
- Version might be too old or too new for endoflife.date
- Check https://endoflife.date/ruby, /rails, or /debian
- Verify version parsing is correct (check API response)

## Comparison with Static Version

This repository (`ruby-app/`) is the **server-side version** with email notifications.

The original **static version** (`static/`) is still available:
- No server required (runs in browser)
- No email notifications
- GitHub token exposed in browser (public repos only)
- Can be hosted on GitHub Pages

**Choose server-side if you need:**
- Private repository support
- Email notifications
- Token security

**Choose static if you need:**
- Simple GitHub Pages deployment
- No server maintenance
- Public repositories only

## Customization

### Change EOL Warning Threshold

In `lib/eol_checker.rb`, modify the `calculate_status` method:

```ruby
if months_until_eol < 6  # Change this number (default: 6 months)
  'soon'
else
  'supported'
end
```

### Change Notification Thresholds

In `lib/email_sender.rb`, modify the `THRESHOLDS` constant:

```ruby
THRESHOLDS = {
  '6months' => 180,
  '3months' => 90,
  '1month' => 30,
  'eol' => 0
}
```

### Change Dashboard Colors

Edit `public/styles.css`:

```css
:root {
    --color-error: #dc3545;    /* Red for EOL */
    --color-warning: #ffc107;  /* Yellow for Soon EOL */
    --color-success: #28a745;  /* Green for Supported */
    --color-primary: #007bff;  /* Primary UI color */
}
```

## Contributing

1. Fork the repository
2. Make your changes
3. Test thoroughly (web server + email notifications)
4. Submit a pull request

## License

MIT License - feel free to use and modify for your needs.

## Credits

- EOL data provided by [endoflife.date](https://endoflife.date)
- Web framework: [Sinatra](http://sinatrarb.com/)
- Email: [Mail gem](https://github.com/mikel/mail)
- Cron: [Whenever gem](https://github.com/javan/whenever)
