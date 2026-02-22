# frozen_string_literal: true

# Start the background analyst thread when Rails boots (server mode only).
# Skip in console, rake tasks, and test environments.

if defined?(Rails::Server) && !Rails.env.test?
  Rails.application.config.after_initialize do
    BackgroundAnalyst.start!
  end
end
