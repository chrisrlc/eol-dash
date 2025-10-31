require 'httparty'
require 'json'
require 'date'

# Core logic for fetching and checking EOL status for repositories
class EOLChecker
  attr_reader :eol_cache, :debian_codename_map

  def initialize(github_token = nil)
    @github_token = github_token
    @eol_cache = {}
    @debian_codename_map = nil
  end

  # Fetch all data for a single repository
  def fetch_repo_data(repo)
    repo_info = {
      name: repo[:name],
      owner: repo[:owner],
      repo: repo[:repo],
      branch: repo[:branch],
      url: "https://github.com/#{repo[:owner]}/#{repo[:repo]}",
      ruby: { version: nil, eol: nil, status: 'unknown' },
      rails: { version: nil, eol: nil, status: 'unknown' },
      debian: { version: nil, eol: nil, status: 'unknown' },
      error: nil
    }

    begin
      # Get the project path (default to root if not specified)
      project_path = repo[:path] || ''

      # Try to fetch Gemfile.lock
      gemfile_lock_url = "https://raw.githubusercontent.com/#{repo[:owner]}/#{repo[:repo]}/#{repo[:branch]}/#{project_path}Gemfile.lock"
      content = fetch_github_file(gemfile_lock_url)
      found_in_lock = false

      if content
        # Parse Gemfile.lock
        ruby_version = parse_ruby_version_from_lock(content)
        rails_version = parse_rails_version_from_lock(content)

        if ruby_version
          repo_info[:ruby][:version] = ruby_version
          found_in_lock = true
        end
        if rails_version
          repo_info[:rails][:version] = rails_version
        end
      end

      # If Ruby version not found in Gemfile.lock, try Gemfile
      unless found_in_lock
        gemfile_url = "https://raw.githubusercontent.com/#{repo[:owner]}/#{repo[:repo]}/#{repo[:branch]}/#{project_path}Gemfile"
        content = fetch_github_file(gemfile_url)

        if content
          ruby_version = parse_ruby_version_from_gemfile(content)
          repo_info[:ruby][:version] = ruby_version if ruby_version

          # Also check for Rails in Gemfile if not found in lock
          unless repo_info[:rails][:version]
            rails_version = parse_rails_version_from_gemfile(content)
            repo_info[:rails][:version] = rails_version if rails_version
          end
        end
      end

      # Try to fetch Dockerfile if path is specified
      if repo[:dockerfile]
        dockerfile_url = "https://raw.githubusercontent.com/#{repo[:owner]}/#{repo[:repo]}/#{repo[:branch]}/#{repo[:dockerfile]}"
        dockerfile_content = fetch_github_file(dockerfile_url)

        if dockerfile_content
          debian_version = parse_debian_version_from_dockerfile(dockerfile_content)
          repo_info[:debian][:version] = debian_version if debian_version
        end
      end

      # Fetch EOL data for Ruby, Rails, and Debian
      if repo_info[:ruby][:version]
        eol_data = fetch_eol_data('ruby', repo_info[:ruby][:version])
        repo_info[:ruby][:eol] = eol_data[:eol]
        repo_info[:ruby][:status] = eol_data[:status]
      end

      if repo_info[:rails][:version]
        eol_data = fetch_eol_data('rails', repo_info[:rails][:version])
        repo_info[:rails][:eol] = eol_data[:eol]
        repo_info[:rails][:status] = eol_data[:status]
      end

      if repo_info[:debian][:version]
        eol_data = fetch_eol_data('debian', repo_info[:debian][:version])
        repo_info[:debian][:eol] = eol_data[:eol]
        repo_info[:debian][:status] = eol_data[:status]
      end

    rescue => e
      repo_info[:error] = e.message
    end

    repo_info
  end

  # Fetch a file from GitHub (with optional authentication)
  def fetch_github_file(url)
    headers = {}

    # Use GitHub API if token is available
    if @github_token && url.include?('raw.githubusercontent.com')
      # Convert raw.githubusercontent.com URL to GitHub API URL
      raw_match = url.match(%r{raw\.githubusercontent\.com/([^/]+)/([^/]+)/([^/]+)/(.+)})
      if raw_match
        owner, repo, branch, path = raw_match[1..4]
        url = "https://api.github.com/repos/#{owner}/#{repo}/contents/#{path}?ref=#{branch}"
        headers['Authorization'] = "token #{@github_token}"
        headers['Accept'] = 'application/vnd.github.v3.raw'
      end
    end

    response = HTTParty.get(url, headers: headers, timeout: 10)
    return nil unless response.success?

    response.body
  rescue => e
    nil
  end

  # Parse Ruby version from Gemfile.lock
  def parse_ruby_version_from_lock(content)
    match = content.match(/RUBY VERSION\s+ruby\s+([\d.]+)/)
    match ? match[1] : nil
  end

  # Parse Rails version from Gemfile.lock
  def parse_rails_version_from_lock(content)
    match = content.match(/^\s{4}rails\s+\(([\d.]+)\)/m)
    match ? match[1] : nil
  end

  # Parse Ruby version from Gemfile
  def parse_ruby_version_from_gemfile(content)
    match = content.match(/ruby\s+['"]([^'"]+)['"]/)
    match ? match[1] : nil
  end

  # Parse Rails version from Gemfile
  def parse_rails_version_from_gemfile(content)
    match = content.match(/gem\s+['"]rails['"]\s*,\s*['"]([^'"]+)['"]/)
    if match
      # Remove version operators like ~>, >=, etc.
      return match[1].gsub(/[~><=\s]/, '')
    end

    # Also try without explicit version
    match = content.match(/gem\s+['"]rails['"]/)
    match ? 'latest' : nil
  end

  # Fetch Debian codename to version mapping
  def fetch_debian_codename_map
    return @debian_codename_map if @debian_codename_map

    response = HTTParty.get('https://endoflife.date/api/debian.json', timeout: 10)
    return nil unless response.success?

    data = JSON.parse(response.body)
    map = {}

    data.each do |release|
      map[release['codename'].downcase] = release['cycle'] if release['codename']
    end

    @debian_codename_map = map
  rescue => e
    nil
  end

  # Parse Debian version from Dockerfile
  def parse_debian_version_from_dockerfile(content)
    # Look for patterns like: slim-bookworm, slim-trixie, etc.
    match = content.match(/slim-([a-z]+)/i)
    return nil unless match

    codename = match[1].downcase

    # Fetch the mapping from API (cached after first call)
    codename_map = fetch_debian_codename_map
    return nil unless codename_map

    # Return the version number for this codename
    codename_map[codename]
  end

  # Fetch EOL data from endoflife.date API
  def fetch_eol_data(product, version)
    cache_key = "#{product}-#{version}"

    # Return cached data if available
    return @eol_cache[cache_key] if @eol_cache[cache_key]

    # Extract major.minor version for API call
    match = version.match(/^(\d+\.\d+)/)
    major_minor = match ? match[1] : version

    response = HTTParty.get("https://endoflife.date/api/#{product}/#{major_minor}.json", timeout: 10)

    unless response.success?
      return { eol: nil, status: 'unknown' }
    end

    data = JSON.parse(response.body)
    eol_date = data['eol']
    status = calculate_status(eol_date)

    result = { eol: eol_date, status: status }
    @eol_cache[cache_key] = result
    result
  rescue => e
    { eol: nil, status: 'unknown' }
  end

  # Calculate status based on EOL date
  def calculate_status(eol_date)
    return 'unknown' if eol_date.nil? || eol_date == true

    today = Date.today
    eol = Date.parse(eol_date.to_s)
    months_until_eol = ((eol - today).to_f / 30)

    if months_until_eol < 0
      'eol'           # Already EOL
    elsif months_until_eol < 6
      'soon'          # EOL within 6 months
    else
      'supported'
    end
  rescue => e
    'unknown'
  end

  # Calculate days until EOL (for notification thresholds)
  def calculate_days_until_eol(eol_date)
    return nil if eol_date.nil? || eol_date == true

    today = Date.today
    eol = Date.parse(eol_date.to_s)
    (eol - today).to_i
  rescue => e
    nil
  end
end
