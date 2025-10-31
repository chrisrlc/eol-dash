// Rails/Ruby/Debian EOL Dashboard - Client Application
// Server-side version: fetches data from /api/repos

class EOLDashboard {
    constructor() {
        this.repoData = [];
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

        try {
            // Fetch all repository data from server API
            const response = await fetch('/api/repos');

            if (!response.ok) {
                throw new Error(`Server error: ${response.status}`);
            }

            this.repoData = await response.json();

            this.sortAndRender(document.getElementById('sortBy').value);
        } catch (error) {
            console.error('Error fetching data:', error);
            document.getElementById('dashboard').innerHTML = `
                <p style="color: red;">Error loading dashboard data: ${error.message}</p>
                <p>Please ensure the server is running and try refreshing the page.</p>
            `;
        } finally {
            this.showLoading(false);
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
                        urgencyOrder[a.rails.status] ?? 3,
                        urgencyOrder[a.debian.status] ?? 3
                    );
                    const bUrgency = Math.min(
                        urgencyOrder[b.ruby.status] ?? 3,
                        urgencyOrder[b.rails.status] ?? 3,
                        urgencyOrder[b.debian.status] ?? 3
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
