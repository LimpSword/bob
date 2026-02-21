require "test_helper"

class LogsControllerTest < ActionDispatch::IntegrationTest
  test "POST logs/sync runs ingestion synchronously" do
    service = Object.new
    service.define_singleton_method(:ingest) { |**_| [] }

    original_new = LogIngestionService.method(:new)
    LogIngestionService.define_singleton_method(:new) { |**_| service }

    begin
      post logs_sync_url,
        params: { log_group: "/aws/lambda/my-function" }.to_json,
        headers: { "Content-Type" => "application/json" }
    ensure
      LogIngestionService.define_singleton_method(:new, original_new)
    end

    assert_response :ok
    body = JSON.parse(response.body)
    assert_equal 0, body["synced"]
  end
end
