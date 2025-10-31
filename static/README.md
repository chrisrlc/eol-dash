# Rails/Ruby/Debian EOL Dashboard

A static website dashboard that monitors End-of-Life (EOL) status for Ruby, Rails, and Debian versions across multiple GitHub repositories.

## Features

- Automatically fetches `Gemfile.lock` and `Gemfile` from configured GitHub repositories
- Parses Ruby and Rails versions from project files
- Optionally fetches Dockerfiles to detect Debian version from base images
- Retrieves EOL data from [endoflife.date](https://endoflife.date) API
- Color-coded status indicators (red/yellow/green)
- Sort repositories by urgency, name, or EOL dates
- Responsive design for desktop and mobile
- No backend required - runs entirely in the browser
- Perfect for GitHub Pages deployment

## Quick Start

### 1. Configure Your Repositories

Copy `config.example.js` to `config.js`:

```bash
cp config.example.js config.js
```

Then edit `config.js` to add your repositories:

```javascript
const REPOSITORIES = [
    {
        name: "My Rails App",
        owner: "github-username",
        repo: "repository-name",
        branch: "main",  // or "master"
        path: "",  // Path to Rails app directory (use "" for root, or "myapp/" for subdirectory)
        dockerfile: "Dockerfile"  // Optional: path to Dockerfile for Debian version checking
    },
    // Add more repositories...
];
```

The `config.js` file is in `.gitignore` so your repository list won't be committed to git.

**Configuration Notes:**
- `path`: Directory containing Gemfile/Gemfile.lock (e.g., `""` for root, `"myapp/"` for subdirectory)
- `dockerfile`: Path to Dockerfile from repository root (e.g., `"Dockerfile"`, `"docker/bookworm/Dockerfile"`)

**Debian Version Detection**: If you specify a `dockerfile` path, the dashboard will fetch that Dockerfile and parse the Debian version from Docker base images (e.g., `ruby:3.2-slim-bookworm`). The codename (bookworm, trixie, etc.) is automatically mapped to version numbers using the endoflife.date API, ensuring future-proof detection of new Debian releases.

### 2. Configure GitHub Token (Optional - for Private Repos)

If you need to access private repositories:

1. Copy `token.example.js` to `token.js`:
   ```bash
   cp token.example.js token.js
   ```

2. Create a GitHub Personal Access Token:
   - Go to https://github.com/settings/tokens
   - Click "Generate new token (classic)"
   - Give it a name like "EOL Dashboard"
   - Select scopes:
     - `repo` (for full access to private repos)
     - OR `public_repo` (for public repos only)
   - Click "Generate token"
   - Copy the token

3. Edit `token.js` and replace `YOUR_GITHUB_TOKEN_HERE` with your token

4. The `token.js` file is already in `.gitignore` so it won't be committed to your repository

**Security Note**: The token will be visible in browser dev tools. Only use this approach if:
- You're hosting this dashboard privately (internal network, password-protected, etc.)
- You trust everyone who has access to the dashboard
- For public hosting, consider using GitHub Actions instead to:
  - Run periodically (e.g., daily)
  - Fetch data from private repos using GitHub's built-in secrets
  - Generate a static JSON file with the results
  - Commit it to the repo
  - Dashboard reads from the static JSON file

### 3. Test Locally

Simply open `index.html` in your web browser. No build process or server required!

### 4. Deploy to GitHub Pages

#### Option A: Deploy from this repository

1. Push these files to a GitHub repository
2. Go to repository Settings → Pages
3. Under "Source", select the branch (usually `main` or `master`)
4. Select the root folder `/`
5. Click "Save"
6. Your dashboard will be available at `https://your-username.github.io/your-repo-name/`

#### Option B: Create a dedicated GitHub Pages repository

1. Create a new repository named `your-username.github.io`
2. Push these files to the repository
3. The site will automatically be published at `https://your-username.github.io/`

## Status Indicators

The dashboard uses color-coded indicators to show EOL status:

- **Red (EOL)**: Version is already end-of-life
- **Yellow (Soon EOL)**: Version will reach EOL within 6 months
- **Green (Supported)**: Version is currently supported
- **Gray (Unknown)**: EOL information not available

## Sorting Options

Sort your repositories by:
- **Urgency**: Most critical (EOL/Soon EOL) repositories first
- **Repository Name**: Alphabetical order
- **Ruby EOL Date**: By Ruby version end-of-life date
- **Rails EOL Date**: By Rails version end-of-life date
- **Debian EOL Date**: By Debian version end-of-life date

## How It Works

1. **Fetching**:
   - Fetches `Gemfile.lock` (and falls back to `Gemfile`) from the configured project path in each repository
   - If configured, fetches the specified Dockerfile
2. **Parsing**:
   - Ruby version from `RUBY VERSION` section in Gemfile.lock or `ruby "x.x.x"` in Gemfile
   - Rails version from `rails (x.x.x)` in Gemfile.lock or `gem 'rails'` in Gemfile
   - Debian version from Docker base images (e.g., `slim-bookworm`, `slim-trixie`)
3. **EOL Data**:
   - Queries the endoflife.date API for current EOL information
   - For Debian, automatically maps codenames to version numbers using the API
4. **Display**: Shows all data in an easy-to-read dashboard with status indicators

## Files

- `index.html` - Main HTML page
- `styles.css` - All styling and responsive design
- `app.js` - Dashboard logic and API interactions
- `config.js` - Repository configuration (not tracked in git)
- `config.example.js` - Example config file (tracked in git)
- `token.js` - GitHub Personal Access Token (not tracked in git)
- `token.example.js` - Example token file (tracked in git)
- `.gitignore` - Ensures token.js and config.js are not committed
- `README.md` - This file

## Browser Compatibility

Works in all modern browsers:
- Chrome/Edge (latest)
- Firefox (latest)
- Safari (latest)

## Limitations

- Only works with **public** GitHub repositories (no authentication)
- Requires repositories to have `Gemfile` or `Gemfile.lock` in the root directory
- Fetches data on page load (no real-time updates)
- Subject to API rate limits from GitHub and endoflife.date

## Customization

### Change Colors

Edit the CSS variables in `styles.css`:

```css
:root {
    --color-error: #dc3545;    /* Red for EOL */
    --color-warning: #ffc107;  /* Yellow for Soon EOL */
    --color-success: #28a745;  /* Green for Supported */
    --color-primary: #007bff;  /* Primary UI color */
}
```

### Adjust EOL Warning Threshold

In `app.js`, modify the `calculateStatus` method to change when "Soon EOL" warnings appear (default is 6 months):

```javascript
if (monthsUntilEOL < 6) {  // Change this number
    return 'soon';
}
```

## Troubleshooting

**Repository shows "Not found"**
- Verify the repository is public
- Check that the owner/repo/branch names are correct in `config.js`
- Ensure the repository has a `Gemfile.lock` or `Gemfile` in the root

**EOL data shows "Unknown"**
- The version might be too old or too new for endoflife.date
- Check if the version is listed at https://endoflife.date/ruby or https://endoflife.date/rails

**Dashboard doesn't load**
- Check browser console for errors
- Verify all files (`index.html`, `styles.css`, `app.js`, `config.js`) are in the same directory

## Contributing

This is a static site with no build process. To contribute:

1. Fork the repository
2. Make your changes
3. Test by opening `index.html` in a browser
4. Submit a pull request

## License

MIT License - feel free to use and modify for your needs.

## Credits

- EOL data provided by [endoflife.date](https://endoflife.date)
- Hosted on [GitHub Pages](https://pages.github.com)
