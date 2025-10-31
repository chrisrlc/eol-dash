require 'sinatra'
require 'sinatra/json'
require 'dotenv/load'
require_relative 'lib/config_loader'
require_relative 'lib/eol_checker'

# Enable sessions for caching (optional)
enable :sessions

# Serve static files from public directory
set :public_folder, 'public'

# Main route - serve the dashboard
get '/' do
  send_file File.join(settings.public_folder, 'index.html')
end

# API endpoint to get all repository data
get '/api/repos' do
  content_type :json

  begin
    # Load repositories from config.js
    repositories = ConfigLoader.load_repositories

    # Initialize EOL checker with GitHub token
    github_token = ENV['GITHUB_TOKEN']
    checker = EOLChecker.new(github_token)

    # Fetch data for all repositories
    repos_data = repositories.map do |repo|
      checker.fetch_repo_data(repo)
    end

    # Return as JSON
    json repos_data

  rescue => e
    status 500
    json error: e.message, backtrace: e.backtrace.first(5)
  end
end

# Optional: Force refresh endpoint
post '/api/refresh' do
  content_type :json

  begin
    # Clear any caches and refetch
    repositories = ConfigLoader.load_repositories
    github_token = ENV['GITHUB_TOKEN']
    checker = EOLChecker.new(github_token)

    repos_data = repositories.map do |repo|
      checker.fetch_repo_data(repo)
    end

    json repos_data

  rescue => e
    status 500
    json error: e.message
  end
end

# Health check endpoint
get '/health' do
  content_type :json
  json status: 'ok', timestamp: Time.now.iso8601
end
