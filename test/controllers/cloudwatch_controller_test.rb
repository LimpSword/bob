require "test_helper"

class CloudwatchControllerTest < ActionDispatch::IntegrationTest
  test "POST cloudwatch/sync runs ingestion synchronously" do
    service = Object.new
    service.define_singleton_method(:ingest) { |**_| [] }

    original_new = CloudwatchIngestionService.method(:new)
    CloudwatchIngestionService.define_singleton_method(:new) { |**_| service }

    begin
      post cloudwatch_sync_url,
        params: {
          namespace: "AWS/Lambda",
          metric_name: "Invocations",
          resource_id: "my-function",
          dimensions: { "FunctionName" => "my-function" }
        }.to_json,
        headers: { "Content-Type" => "application/json" }
    ensure
      CloudwatchIngestionService.define_singleton_method(:new, original_new)
    end

    assert_response :ok
    body = JSON.parse(response.body)
    assert_equal 0, body["synced"]
  end
end
