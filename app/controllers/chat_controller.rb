# frozen_string_literal: true

# SSE streaming chat endpoint — replaces the Python FastAPI /chat endpoint.
# Uses ActionController::Live to stream events as the orchestrator works.

class ChatController < ApplicationController
  include ActionController::Live
  skip_forgery_protection

  # POST /chat
  # Body: { "message": "..." }
  # Response: SSE stream with type=step, type=answer, then [DONE]
  def create
    response.headers["Content-Type"] = "text/event-stream"
    response.headers["Cache-Control"] = "no-cache"
    response.headers["X-Accel-Buffering"] = "no" # disable nginx buffering

    body = JSON.parse(request.body.read) rescue {}
    message = body["message"].to_s.strip
    session_id = body["session_id"] || request.headers["X-Session-Id"] || SecureRandom.uuid

    if message.empty?
      sse_write(type: "answer", content: "Please provide a message.")
      sse_done
      return
    end

    # Send initial thinking step
    sse_write(type: "step", content: "Processing your request...")

    begin
      result = OrchestratorAgent.chat(message, session_id: session_id)

      # Check for chart data
      if result.include?("%%CHART%%")
        sse_write(type: "answer", content: result)
      else
        sse_write(type: "answer", content: result)
      end
    rescue => e
      Rails.logger.error("[ChatController] Agent error: #{e.message}")
      sse_write(type: "answer", content: "I encountered an error: #{e.message}")
    end

    sse_done
  ensure
    response.stream.close
  end

  private

  def sse_write(data)
    response.stream.write("data: #{data.to_json}\n\n")
  end

  def sse_done
    response.stream.write("data: [DONE]\n\n")
  end
end
