class CommitAnalysisService
  class Error < StandardError; end

  def initialize(client: nil)
    @client = client
  end

  def analyze(commit)
    prompt = build_prompt(commit)

    response = client.messages.create(
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      messages: [ { role: "user", content: prompt } ]
    )

    text = response.content.first.text
    text = text.gsub(/\A```json\s*\n?/, "").gsub(/\n?```\s*\z/, "")
    result = JSON.parse(text)

    commit.update!(
      ai_summary: result["summary"],
      concerns: result["concerns"],
      risk_score: result["risk_score"],
      tags: result["tags"],
      key_snippets: result["key_snippets"],
      analyzed_at: Time.current
    )

    commit
  rescue Anthropic::Errors::APIStatusError => e
    raise Error, "Anthropic API error: #{e.message}"
  rescue JSON::ParserError => e
    raise Error, "Failed to parse AI response: #{e.message}"
  end

  private

  def build_prompt(commit)
    <<~PROMPT
      Analyze this Git commit for operational impact on AWS infrastructure.

      Repository: #{commit.repository}
      Author: #{commit.author}
      Date: #{commit.committed_at}
      Message: #{commit.message}

      Files changed: #{commit.files_changed.to_json}

      Diff:
      #{commit.full_diff}

      Return ONLY valid JSON with these fields:
      - "summary": A concise summary of what changed and its operational impact (string)
      - "concerns": Array of operational concerns (e.g., "increases Lambda memory", "adds new API endpoint") (array of strings)
      - "risk_score": 1-10 rating of operational risk (integer)
      - "tags": Categorization tags (e.g., "infrastructure", "performance", "security") (array of strings)
      - "key_snippets": Array of important code snippets from the diff (array of strings)
    PROMPT
  end

  def client
    @client ||= Anthropic::Client.new
  end
end
