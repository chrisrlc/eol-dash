// Rails/Ruby EOL Dashboard Application

class EOLDashboard {
    constructor() {
        this.repos = REPOSITORIES;
        this.repoData = [];
        this.eolCache = {};
        this.debianCodenameMap = null;
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.fetchAllData();
    }

    setupEventListeners() {
        document.getElementById('sortBy').addEventListener('change', (e) => {
            this.sortAndRender(e.target.value);
        });
    }

    async fetchAllData() {
        this.showLoading(true);
        this.repoData = [];

        const promises = this.repos.map(repo => this.fetchRepoData(repo));
        await Promise.allSettled(promises);

        this.sortAndRender(document.getElementById('sortBy').value);
        this.showLoading(false);
    }

    async fetchRepoData(repo) {
        const repoInfo = {
            name: repo.name,
            owner: repo.owner,
            repo: repo.repo,
            branch: repo.branch,
            url: `https://github.com/${repo.owner}/${repo.repo}`,
            ruby: { version: null, eol: null, status: 'unknown' },
            rails: { version: null, eol: null, status: 'unknown' },
            debian: { version: null, eol: null, status: 'unknown' },
            error: null
        };

        try {
            // Get the project path (default to root if not specified)
            const projectPath = repo.path || '';

            // Try to fetch Gemfile.lock
            const gemfileLockUrl = `https://raw.githubusercontent.com/${repo.owner}/${repo.repo}/${repo.branch}/${projectPath}Gemfile.lock`;
            let content = await this.fetchFile(gemfileLockUrl);
            let foundInLock = false;

            if (content) {
                // Parse Gemfile.lock
                const rubyVersion = this.parseRubyVersionFromLock(content);
                const railsVersion = this.parseRailsVersionFromLock(content);

                if (rubyVersion) {
                    repoInfo.ruby.version = rubyVersion;
                    foundInLock = true;
                }
                if (railsVersion) {
                    repoInfo.rails.version = railsVersion;
                }
            }

            // If Ruby version not found in Gemfile.lock, try Gemfile
            if (!foundInLock) {
                const gemfileUrl = `https://raw.githubusercontent.com/${repo.owner}/${repo.repo}/${repo.branch}/${projectPath}Gemfile`;
                content = await this.fetchFile(gemfileUrl);

                if (content) {
                    const rubyVersion = this.parseRubyVersionFromGemfile(content);
                    if (rubyVersion) {
                        repoInfo.ruby.version = rubyVersion;
                    }

                    // Also check for Rails in Gemfile if not found in lock
                    if (!repoInfo.rails.version) {
                        const railsVersion = this.parseRailsVersionFromGemfile(content);
                        if (railsVersion) {
                            repoInfo.rails.version = railsVersion;
                        }
                    }
                }
            }

            // Try to fetch Dockerfile if path is specified
            if (repo.dockerfile) {
                const dockerfileUrl = `https://raw.githubusercontent.com/${repo.owner}/${repo.repo}/${repo.branch}/${repo.dockerfile}`;
                const dockerfileContent = await this.fetchFile(dockerfileUrl);

                if (dockerfileContent) {
                    const debianVersion = await this.parseDebianVersionFromDockerfile(dockerfileContent);
                    if (debianVersion) {
                        repoInfo.debian.version = debianVersion;
                    }
                }
            }

            // Fetch EOL data for Ruby, Rails, and Debian
            if (repoInfo.ruby.version) {
                const rubyEOL = await this.fetchEOLData('ruby', repoInfo.ruby.version);
                repoInfo.ruby.eol = rubyEOL.eol;
                repoInfo.ruby.status = rubyEOL.status;
            }

            if (repoInfo.rails.version) {
                const railsEOL = await this.fetchEOLData('rails', repoInfo.rails.version);
                repoInfo.rails.eol = railsEOL.eol;
                repoInfo.rails.status = railsEOL.status;
            }

            if (repoInfo.debian.version) {
                const debianEOL = await this.fetchEOLData('debian', repoInfo.debian.version);
                repoInfo.debian.eol = debianEOL.eol;
                repoInfo.debian.status = debianEOL.status;
            }

        } catch (error) {
            repoInfo.error = error.message;
        }

        this.repoData.push(repoInfo);
    }

    async fetchFile(url) {
        try {
            const headers = {};
            let fetchUrl = url;

            // Check if we have a GitHub token and need to use the API instead of raw URLs
            const useToken = typeof GITHUB_TOKEN !== 'undefined' &&
                           GITHUB_TOKEN &&
                           GITHUB_TOKEN !== 'YOUR_GITHUB_TOKEN_HERE';

            if (useToken && url.includes('raw.githubusercontent.com')) {
                // Convert raw.githubusercontent.com URL to GitHub API URL
                // From: https://raw.githubusercontent.com/owner/repo/branch/path
                // To: https://api.github.com/repos/owner/repo/contents/path?ref=branch
                const rawMatch = url.match(/raw\.githubusercontent\.com\/([^\/]+)\/([^\/]+)\/([^\/]+)\/(.+)/);
                if (rawMatch) {
                    const [, owner, repo, branch, path] = rawMatch;
                    fetchUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${branch}`;
                    headers['Authorization'] = `token ${GITHUB_TOKEN}`;
                    headers['Accept'] = 'application/vnd.github.v3.raw';
                }
            }

            const response = await fetch(fetchUrl, { headers });
            if (!response.ok) {
                return null;
            }
            return await response.text();
        } catch (error) {
            return null;
        }
    }

    parseRubyVersionFromLock(content) {
        // Look for "RUBY VERSION" section
        const rubyVersionMatch = content.match(/RUBY VERSION\s+ruby\s+([\d.]+)/);
        if (rubyVersionMatch) {
            return rubyVersionMatch[1];
        }
        return null;
    }

    parseRailsVersionFromLock(content) {
        // Look for rails gem in GEM section
        const railsMatch = content.match(/^\s{4}rails\s+\(([\d.]+)\)/m);
        if (railsMatch) {
            return railsMatch[1];
        }
        return null;
    }

    parseRubyVersionFromGemfile(content) {
        // Look for ruby "x.x.x" line
        const rubyMatch = content.match(/ruby\s+['"]([^'"]+)['"]/);
        if (rubyMatch) {
            return rubyMatch[1];
        }
        return null;
    }

    parseRailsVersionFromGemfile(content) {
        // Look for gem 'rails' with version
        const railsMatch = content.match(/gem\s+['"]rails['"]\s*,\s*['"]([^'"]+)['"]/);
        if (railsMatch) {
            // Remove version operators like ~>, >=, etc.
            return railsMatch[1].replace(/[~><=\s]/g, '');
        }

        // Also try without explicit version
        const railsSimpleMatch = content.match(/gem\s+['"]rails['"]/);
        if (railsSimpleMatch) {
            return 'latest'; // Indicates it's using latest
        }

        return null;
    }

    async fetchDebianCodenameMap() {
        // Fetch once and cache the Debian codename to version number mapping
        if (this.debianCodenameMap) {
            return this.debianCodenameMap;
        }

        try {
            const response = await fetch('https://endoflife.date/api/debian.json');
            if (!response.ok) {
                return null;
            }

            const data = await response.json();
            const map = {};

            // Build a map of codename (lowercase) to version number
            data.forEach(release => {
                if (release.codename) {
                    map[release.codename.toLowerCase()] = release.cycle;
                }
            });

            this.debianCodenameMap = map;
            return map;

        } catch (error) {
            return null;
        }
    }

    async parseDebianVersionFromDockerfile(content) {
        // Look for patterns like: slim-bookworm, slim-trixie, etc.
        const debianMatch = content.match(/slim-([a-z]+)/i);
        if (!debianMatch) {
            return null;
        }

        const codename = debianMatch[1].toLowerCase();

        // Fetch the mapping from API (cached after first call)
        const codenameMap = await this.fetchDebianCodenameMap();
        if (!codenameMap) {
            return null;
        }

        // Return the version number for this codename
        return codenameMap[codename] || null;
    }

    async fetchEOLData(product, version) {
        const cacheKey = `${product}-${version}`;

        // Return cached data if available
        if (this.eolCache[cacheKey]) {
            return this.eolCache[cacheKey];
        }

        try {
            // Extract major.minor version for API call
            const majorMinor = version.match(/^(\d+\.\d+)/)?.[1] || version;

            const response = await fetch(`https://endoflife.date/api/${product}/${majorMinor}.json`);

            if (!response.ok) {
                return { eol: null, status: 'unknown' };
            }

            const data = await response.json();
            const eolDate = data.eol;
            const status = this.calculateStatus(eolDate);

            const result = { eol: eolDate, status };
            this.eolCache[cacheKey] = result;
            return result;

        } catch (error) {
            return { eol: null, status: 'unknown' };
        }
    }

    calculateStatus(eolDate) {
        if (!eolDate || eolDate === true) {
            return 'unknown';
        }

        const today = new Date();
        const eol = new Date(eolDate);
        const monthsUntilEOL = (eol - today) / (1000 * 60 * 60 * 24 * 30);

        if (monthsUntilEOL < 0) {
            return 'eol'; // Already EOL
        } else if (monthsUntilEOL < 6) {
            return 'soon'; // EOL within 6 months
        } else {
            return 'supported';
        }
    }

    sortAndRender(sortBy) {
        let sorted = [...this.repoData];

        switch (sortBy) {
            case 'urgency':
                sorted.sort((a, b) => {
                    const urgencyOrder = { 'eol': 0, 'soon': 1, 'supported': 2, 'unknown': 3 };
                    const aUrgency = Math.min(
                        urgencyOrder[a.ruby.status] ?? 3,
                        urgencyOrder[a.rails.status] ?? 3
                    );
                    const bUrgency = Math.min(
                        urgencyOrder[b.ruby.status] ?? 3,
                        urgencyOrder[b.rails.status] ?? 3
                    );
                    return aUrgency - bUrgency;
                });
                break;

            case 'name':
                sorted.sort((a, b) => a.name.localeCompare(b.name));
                break;

            case 'ruby-eol':
                sorted.sort((a, b) => {
                    if (!a.ruby.eol) return 1;
                    if (!b.ruby.eol) return -1;
                    return new Date(a.ruby.eol) - new Date(b.ruby.eol);
                });
                break;

            case 'rails-eol':
                sorted.sort((a, b) => {
                    if (!a.rails.eol) return 1;
                    if (!b.rails.eol) return -1;
                    return new Date(a.rails.eol) - new Date(b.rails.eol);
                });
                break;

            case 'debian-eol':
                sorted.sort((a, b) => {
                    if (!a.debian.eol) return 1;
                    if (!b.debian.eol) return -1;
                    return new Date(a.debian.eol) - new Date(b.debian.eol);
                });
                break;
        }

        this.renderDashboard(sorted);
        this.renderSummary(sorted);
    }

    renderSummary(repos) {
        const summary = {
            total: repos.length,
            eol: 0,
            soon: 0,
            supported: 0
        };

        repos.forEach(repo => {
            const worstStatus = this.getWorstStatus(repo.ruby.status, repo.rails.status, repo.debian.status);
            if (worstStatus === 'eol') summary.eol++;
            else if (worstStatus === 'soon') summary.soon++;
            else if (worstStatus === 'supported') summary.supported++;
        });

        const needsAttention = summary.eol + summary.soon;

        const summaryHTML = `
            <h2>Summary</h2>
            <div class="summary-stats">
                <div class="stat stat-error">${summary.eol} EOL</div>
                <div class="stat stat-warning">${summary.soon} Soon EOL</div>
                <div class="stat stat-success">${summary.supported} Supported</div>
            </div>
            <p style="margin-top: 15px; font-size: 1.1rem;">
                <strong>${needsAttention}</strong> ${needsAttention === 1 ? 'repository needs' : 'repositories need'} attention
            </p>
        `;

        document.getElementById('summary').innerHTML = summaryHTML;
    }

    getWorstStatus(...statuses) {
        const statusOrder = { 'eol': 0, 'soon': 1, 'supported': 2, 'unknown': 3 };

        const worstOrder = Math.min(...statuses.map(s => statusOrder[s] ?? 3));
        return Object.keys(statusOrder).find(key => statusOrder[key] === worstOrder);
    }

    renderDashboard(repos) {
        const dashboard = document.getElementById('dashboard');

        if (repos.length === 0) {
            dashboard.innerHTML = '<p>No repositories configured. Please add repositories to config.js</p>';
            return;
        }

        const cardsHTML = repos.map(repo => this.createRepoCard(repo)).join('');
        dashboard.innerHTML = cardsHTML;
    }

    createRepoCard(repo) {
        const worstStatus = this.getWorstStatus(repo.ruby.status, repo.rails.status, repo.debian.status);
        const cardClass = worstStatus === 'unknown' ? '' : worstStatus;

        const errorHTML = repo.error ? `
            <div class="error-message">
                Error: ${repo.error}
            </div>
        ` : '';

        return `
            <div class="repo-card ${cardClass}">
                <div class="repo-header">
                    <div class="repo-name">
                        <a href="${repo.url}" target="_blank">${repo.name}</a>
                    </div>
                    <div class="repo-path">
                        <a href="${repo.url}" target="_blank">${repo.owner}/${repo.repo}</a>
                    </div>
                </div>

                <div class="version-info">
                    ${this.createVersionItem('Ruby', repo.ruby)}
                    ${this.createVersionItem('Rails', repo.rails)}
                    ${repo.debian.version ? this.createVersionItem('Debian', repo.debian) : ''}
                </div>

                ${errorHTML}
            </div>
        `;
    }

    createVersionItem(label, versionData) {
        const statusLabels = {
            'eol': 'EOL',
            'soon': 'Soon EOL',
            'supported': 'Supported',
            'unknown': 'Unknown'
        };

        const versionDisplay = versionData.version || 'Not found';
        const eolDisplay = versionData.eol ?
            `EOL: ${new Date(versionData.eol).toLocaleDateString()}` :
            'EOL date unknown';

        // Generate endoflife.date URL for the product
        const eolUrl = `https://endoflife.date/${label.toLowerCase()}`;

        return `
            <div class="version-item">
                <div class="version-label">
                    ${label}
                    <a href="${eolUrl}" target="_blank" class="status-badge status-${versionData.status}">
                        ${statusLabels[versionData.status]}
                    </a>
                </div>
                <div class="version-number">${versionDisplay}</div>
                ${versionData.eol ? `<div class="eol-date">${eolDisplay}</div>` : ''}
            </div>
        `;
    }

    showLoading(show) {
        document.getElementById('loading').style.display = show ? 'block' : 'none';
        document.getElementById('dashboard').style.display = show ? 'none' : 'grid';
        document.getElementById('summary').style.display = show ? 'none' : 'block';
    }
}

// Initialize the dashboard when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new EOLDashboard();
});
