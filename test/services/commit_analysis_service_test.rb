require "test_helper"

class CommitAnalysisServiceTest < ActiveSupport::TestCase
  setup do
    @commit = Commit.create!(
      sha: "abc123",
      committed_at: Time.current,
      author: "dev",
      message: "Fix timeout",
      files_changed: [ "app/foo.rb" ],
      full_diff: "diff content",
      repository: "org/repo"
    )

    @ai_response = {
      "summary" => "Fixed Lambda timeout",
      "concerns" => [ "timeout change" ],
      "risk_score" => 5,
      "tags" => [ "infrastructure" ],
      "key_snippets" => [ "timeout = 30" ]
    }
  end

  test "analyze updates commit with AI analysis" do
    response_text = OpenStruct.new(text: @ai_response.to_json)
    response = OpenStruct.new(content: [ response_text ])

    messages = Object.new
    messages.define_singleton_method(:create) { |**_| response }

    mock_client = OpenStruct.new(messages: messages)

    svc = CommitAnalysisService.new(client: mock_client)
    result = svc.analyze(@commit)

    assert_equal "Fixed Lambda timeout", result.ai_summary
    assert_equal 5, result.risk_score
    assert_not_nil result.analyzed_at
  end

  test "analyze wraps Anthropic API errors" do
    messages = Object.new
    messages.define_singleton_method(:create) do |**_|
      raise Anthropic::Errors::APIStatusError.new(
        message: "rate limited",
        status: 429,
        body: nil,
        url: "https://api.anthropic.com",
        headers: {},
        request: nil,
        response: nil
      )
    end

    mock_client = OpenStruct.new(messages: messages)

    svc = CommitAnalysisService.new(client: mock_client)
    assert_raises(CommitAnalysisService::Error) { svc.analyze(@commit) }
  end

  test "analyze wraps JSON parse errors" do
    response_text = OpenStruct.new(text: "not valid json")
    response = OpenStruct.new(content: [ response_text ])

    messages = Object.new
    messages.define_singleton_method(:create) { |**_| response }

    mock_client = OpenStruct.new(messages: messages)

    svc = CommitAnalysisService.new(client: mock_client)
    assert_raises(CommitAnalysisService::Error) { svc.analyze(@commit) }
  end
end
