require 'mail'
require 'json'
require 'date'
require 'fileutils'

# Handles email notifications for EOL status
class EmailSender
  NOTIFICATION_FILE = 'notifications.json'

  # Notification thresholds in days
  THRESHOLDS = {
    '6months' => 180,
    '3months' => 90,
    '1month' => 30,
    'eol' => 0
  }

  def initialize(smtp_config, recipient, eol_checker, dry_run: false)
    @smtp_config = smtp_config
    @recipient = recipient
    @eol_checker = eol_checker
    @dry_run = dry_run
    @notification_history = load_notification_history
  end

  # Check all repos and send notifications if needed
  def check_and_notify(repos_data)
    triggered = []
    summary = []

    repos_data.each do |repo|
      repo_triggers = check_repo_notifications(repo)
      triggered.concat(repo_triggers) if repo_triggers.any?

      # Add to summary if EOL or soon EOL
      if needs_attention?(repo)
        summary << repo
      end
    end

    # Send email if there are any triggered notifications
    if triggered.any?
      send_notification_email(triggered, summary)
      # Only update history if actually sending emails (not in dry-run mode)
      update_notification_history(triggered) unless @dry_run
      return true
    end

    false
  end

  private

  # Check if a repo needs notifications
  def check_repo_notifications(repo)
    triggers = []

    ['ruby', 'rails', 'debian'].each do |component|
      comp_data = repo[component.to_sym]
      next unless comp_data[:version] && comp_data[:eol]

      days_until = @eol_checker.calculate_days_until_eol(comp_data[:eol])
      next if days_until.nil?

      THRESHOLDS.each do |threshold_name, threshold_days|
        # Check if we're within 1 day of the threshold (to account for daily runs)
        if (days_until - threshold_days).abs <= 1
          notification_key = "#{repo[:name]}-#{component}-#{comp_data[:version]}-#{threshold_name}"

          # Only notify if we haven't already sent this notification
          unless @notification_history[notification_key]
            triggers << {
              repo: repo,
              component: component,
              version: comp_data[:version],
              eol: comp_data[:eol],
              threshold: threshold_name,
              days_until: days_until,
              notification_key: notification_key
            }
          end
        end
      end
    end

    triggers
  end

  # Check if repo needs attention (for summary section)
  def needs_attention?(repo)
    ['ruby', 'rails', 'debian'].any? do |component|
      status = repo[component.to_sym][:status]
      status == 'eol' || status == 'soon'
    end
  end

  # Send notification email
  def send_notification_email(triggered, summary)
    subject = "[EOL Alert] #{triggered.length} Notification#{triggered.length > 1 ? 's' : ''}"
    body = format_email(triggered, summary)

    if @dry_run
      # In dry-run mode, just print the email to console
      puts "\n" + "=" * 70
      puts "DRY RUN - Email Preview"
      puts "=" * 70
      puts "From: #{@smtp_config[:from]}"
      puts "To: #{@recipient}"
      puts "Subject: #{subject}"
      puts "=" * 70
      puts body
      puts "=" * 70
      puts "\n(Email NOT sent - this is a dry run)"
    else
      # Actually send the email
      mail = Mail.new do
        from     @smtp_config[:from]
        to       @recipient
        subject  subject
        body     body
      end

      # Configure SMTP
      mail.delivery_method :smtp, {
        address: @smtp_config[:address],
        port: @smtp_config[:port],
        user_name: @smtp_config[:username],
        password: @smtp_config[:password],
        authentication: :login,
        enable_starttls_auto: true
      }

      mail.deliver!
    end
  end

  # Format email body
  def format_email(triggered, summary)
    email = []
    email << "EOL Dashboard - Notifications for #{Date.today.strftime('%B %d, %Y')}"
    email << "=" * 70
    email << ""

    # Urgent notifications section
    email << "🚨 URGENT NOTIFICATIONS"
    email << ""

    # Group by repo
    grouped = triggered.group_by { |t| t[:repo][:name] }

    grouped.each do |repo_name, triggers|
      repo = triggers.first[:repo]
      email << repo_name
      email << "-" * repo_name.length

      triggers.each do |trigger|
        threshold_text = case trigger[:threshold]
        when '6months' then 'reaches EOL in 6 months'
        when '3months' then 'reaches EOL in 3 months'
        when '1month' then 'reaches EOL in 1 month'
        when 'eol' then 'has reached EOL TODAY'
        end

        email << "  • #{trigger[:component].capitalize} #{trigger[:version]} #{threshold_text} (#{trigger[:eol]})"
      end

      email << "  • GitHub: #{repo[:url]}"
      email << ""
    end

    # Summary section for other apps needing attention
    other_apps = summary.reject { |r| grouped.key?(r[:name]) }
    if other_apps.any?
      email << "=" * 70
      email << "📊 OTHER APPS NEEDING ATTENTION"
      email << ""

      other_apps.each do |repo|
        email << repo[:name]
        email << "-" * repo[:name].length

        ['ruby', 'rails', 'debian'].each do |component|
          comp_data = repo[component.to_sym]
          next unless comp_data[:version] && (comp_data[:status] == 'eol' || comp_data[:status] == 'soon')

          status_text = comp_data[:status] == 'eol' ? 'EOL (already ended)' : 'approaching EOL'
          days_until = @eol_checker.calculate_days_until_eol(comp_data[:eol])

          if days_until && days_until > 0
            months = (days_until / 30.0).round(1)
            email << "  • #{component.capitalize} #{comp_data[:version]}: #{months} months until EOL (#{comp_data[:eol]})"
          else
            email << "  • #{component.capitalize} #{comp_data[:version]}: #{status_text}"
          end
        end

        email << "  • GitHub: #{repo[:url]}"
        email << ""
      end
    end

    email << "=" * 70
    email << "View full dashboard for more details."
    email << ""

    email.join("\n")
  end

  # Load notification history from file
  def load_notification_history
    return {} unless File.exist?(NOTIFICATION_FILE)

    JSON.parse(File.read(NOTIFICATION_FILE))
  rescue JSON::ParserError
    {}
  end

  # Update notification history
  def update_notification_history(triggered)
    triggered.each do |trigger|
      @notification_history[trigger[:notification_key]] = Date.today.to_s
    end

    # Ensure directory exists
    FileUtils.mkdir_p(File.dirname(NOTIFICATION_FILE)) unless File.dirname(NOTIFICATION_FILE) == '.'

    File.write(NOTIFICATION_FILE, JSON.pretty_generate(@notification_history))
  end
end
