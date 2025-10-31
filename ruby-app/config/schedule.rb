# Whenever cron schedule configuration
# Learn more: http://github.com/javan/whenever

# Set the output location for cron logs
set :output, 'log/cron.log'

# Set the PATH to include common locations
env :PATH, ENV['PATH']

# Run the EOL notifier daily at midnight Eastern Time
every 1.day, at: '12:00 am', timezone: 'America/New_York' do
  command "cd #{File.expand_path('../..', __FILE__)} && ruby eol_notifier.rb"
end

# Example: Run every Monday at 9 AM ET (uncomment if you want weekly instead of daily)
# every :monday, at: '9:00 am', timezone: 'America/New_York' do
#   command "cd #{File.expand_path('../..', __FILE__)} && ruby eol_notifier.rb"
# end

# To update crontab, run:
#   whenever --update-crontab
#
# To view the generated cron syntax:
#   whenever
#
# To clear the crontab:
#   whenever --clear-crontab
