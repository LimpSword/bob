# frozen_string_literal: true

# Patch Langchain::Assistant to enforce a maximum number of tool-call iterations.
# Without this, the agent loop can run indefinitely if the LLM keeps making
# tool calls (e.g. repeating the same query expecting different results).

module LangchainMaxIterations
  MAX_ITERATIONS = 15

  def run(auto_tool_execution: false)
    if messages.empty?
      Langchain.logger.warn("#{self.class} - No messages to process")
      @state = :completed
      return messages
    end

    @state = :in_progress
    iterations = 0

    until run_finished?(auto_tool_execution)
      @state = handle_state
      iterations += 1

      if iterations >= MAX_ITERATIONS
        Langchain.logger.warn("#{self.class} - Max iterations (#{MAX_ITERATIONS}) reached, forcing completion")
        @state = :completed
        break
      end
    end

    messages
  end
end

Rails.application.config.after_initialize do
  Langchain::Assistant.prepend(LangchainMaxIterations)
end
