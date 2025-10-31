require 'json'

# Loads and parses the config.js file containing repository configurations
class ConfigLoader
  def self.load_repositories(config_path = 'config.js')
    content = File.read(config_path)

    # Extract the REPOSITORIES array from the JavaScript file
    # Look for: const REPOSITORIES = [...]
    match = content.match(/const\s+REPOSITORIES\s*=\s*(\[[\s\S]*?\]);/m)

    unless match
      raise "Could not find REPOSITORIES array in #{config_path}"
    end

    js_array = match[1]

    # Convert JavaScript object notation to JSON
    # Replace single quotes with double quotes
    json_str = js_array
      .gsub(/\/\/[^\n]*/, '')           # Remove single-line comments
      .gsub(/\/\*[\s\S]*?\*\//, '')     # Remove multi-line comments
      .gsub(/\s+/, ' ')                 # Normalize whitespace
      .gsub(/,\s*\]/, ']')              # Remove trailing commas before ]
      .gsub(/,\s*\}/, '}')              # Remove trailing commas before }
      .gsub(/(\w+):\s*/, '"\1": ')      # Quote keys
      .gsub(/'([^']*)'/, '"\1"')        # Replace single quotes with double quotes

    # Parse the JSON
    repositories = JSON.parse(json_str)

    # Convert to symbol keys for easier Ruby access
    repositories.map do |repo|
      repo.transform_keys(&:to_sym)
    end
  rescue JSON::ParserError => e
    raise "Failed to parse config.js: #{e.message}"
  rescue Errno::ENOENT
    raise "Config file not found: #{config_path}"
  end
end
