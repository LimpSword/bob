# Suppress verbose Net::HTTP debug logging from gemini-ai gem
module GeminiHttpSilencer
  def request(...)
    old_debug = @debug_output
    @debug_output = nil
    super
  ensure
    @debug_output = old_debug
  end
end

Net::HTTP.prepend(GeminiHttpSilencer)
