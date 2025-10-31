#!/usr/bin/env ruby

require 'dotenv/load'
require_relative 'lib/config_loader'
require_relative 'lib/eol_checker'
require_relative 'lib/email_sender'

# Script to check EOL status and send email notifications
# Designed to be run daily via cron
#
# Usage:
#   ruby eol_notifier.rb           # Normal mode (sends emails)
#   ruby eol_notifier.rb --dry-run # Test mode (no emails sent)

def main(dry_run = false)
  mode = dry_run ? "DRY RUN MODE (no emails will be sent)" : "LIVE MODE"
  puts "[#{Time.now}] Starting EOL notification check... [#{mode}]"

  begin
    # Load configuration
    repositories = ConfigLoader.load_repositories
    puts "Loaded #{repositories.length} repositories from config.js"

    # Initialize EOL checker with GitHub token
    github_token = ENV['GITHUB_TOKEN']
    checker = EOLChecker.new(github_token)

    # Fetch data for all repositories
    puts "Fetching repository data..."
    repos_data = repositories.map do |repo|
      puts "  Checking #{repo[:name]}..."
      checker.fetch_repo_data(repo)
    end

    # Initialize email sender
    smtp_config = {
      address: ENV['SMTP_ADDRESS'],
      port: ENV['SMTP_PORT'].to_i,
      username: ENV['SMTP_USERNAME'],
      password: ENV['SMTP_PASSWORD'],
      from: ENV['SMTP_FROM']
    }
    recipient = ENV['EMAIL_TO']

    email_sender = EmailSender.new(smtp_config, recipient, checker, dry_run: dry_run)

    # Check for notifications and send email if needed
    puts "Checking for notification triggers..."
    notifications_sent = email_sender.check_and_notify(repos_data)

    if dry_run
      if notifications_sent
        puts "\n" + "=" * 70
        puts "📧 DRY RUN: Email would have been sent to #{recipient}"
        puts "=" * 70
      else
        puts "ℹ️  DRY RUN: No notifications needed at this time"
      end
    else
      if notifications_sent
        puts "✅ Email notification sent to #{recipient}"
      else
        puts "ℹ️  No notifications needed at this time"
      end
    end

    puts "[#{Time.now}] EOL notification check complete"

  rescue => e
    puts "❌ Error: #{e.message}"
    puts e.backtrace.first(5)
    exit 1
  end
end

# Run if executed directly
if __FILE__ == $0
  dry_run = ARGV.include?('--dry-run') || ARGV.include?('-d')
  main(dry_run)
end
