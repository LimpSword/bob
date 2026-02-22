# frozen_string_literal: true

# Workaround for Gemini sometimes returning function names without the tool prefix.
# e.g., Gemini calls "run_custom_query" instead of "db_tools__run_custom_query".
# This patch falls back to matching by method name when the tool_name lookup fails.

module LangchainAssistantToolFix
  def run_tool(tool_call)
    tool_call_id, tool_name, method_name, tool_arguments = @llm_adapter.extract_tool_call_args(tool_call: tool_call)

    tool_instance = tools.find { |t| t.class.tool_name == tool_name }

    # Fallback: Gemini sometimes strips the "db_tools__" prefix, returning just
    # "run_custom_query" instead of "db_tools__run_custom_query". In that case
    # split("__") yields tool_name="run_custom_query" and method_name=nil.
    if tool_instance.nil?
      actual_method = method_name || tool_name
      tool_instance = tools.find { |t| t.respond_to?(actual_method) }
      if tool_instance
        method_name = actual_method
      end
    end

    raise ArgumentError, "Tool: #{tool_name || method_name} not found in assistant.tools" unless tool_instance

    tool_execution_callback&.call(tool_call_id, tool_name, method_name, tool_arguments)

    output = tool_instance.send(method_name, **tool_arguments)

    if output.is_a?(Langchain::ToolResponse)
      add_message(role: @llm_adapter.tool_role, content: output.content, image_url: output.image_url, tool_call_id: tool_call_id)
    else
      submit_tool_output(tool_call_id: tool_call_id, output: output)
    end
  end
end

Rails.application.config.after_initialize do
  Langchain::Assistant.prepend(LangchainAssistantToolFix)
end
