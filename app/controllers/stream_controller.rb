# frozen_string_literal: true

# SSE streaming endpoint for background analysis alerts.
# Replaces the Python FastAPI /stream/alerts endpoint.

class StreamController < ApplicationController
  include ActionController::Live
  skip_forgery_protection

  # GET /stream/alerts
  def alerts
    response.headers["Content-Type"] = "text/event-stream"
    response.headers["Cache-Control"] = "no-cache"
    response.headers["X-Accel-Buffering"] = "no"

    last_idx = BackgroundAnalyst.queue_size

    loop do
      new_alerts = BackgroundAnalyst.alerts_since(last_idx)
      last_idx += new_alerts.size

      if new_alerts.any?
        new_alerts.each do |alert|
          response.stream.write("data: #{alert.to_json}\n\n")
        end
      else
        response.stream.write("data: #{({ type: 'heartbeat' }).to_json}\n\n")
      end

      sleep 2
    end
  rescue ActionController::Live::ClientDisconnected, IOError
    # Client disconnected — clean exit
  ensure
    response.stream.close
  end
end
