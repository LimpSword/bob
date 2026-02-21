require "test_helper"

class CostsControllerTest < ActionDispatch::IntegrationTest
  test "POST costs/sync runs ingestion synchronously" do
    service = Object.new
    service.define_singleton_method(:ingest) { |**_| [] }

    original_new = CostIngestionService.method(:new)
    CostIngestionService.define_singleton_method(:new) { |**_| service }

    begin
      post costs_sync_url
    ensure
      CostIngestionService.define_singleton_method(:new, original_new)
    end

    assert_response :ok
    body = JSON.parse(response.body)
    assert_equal 0, body["synced"]
  end
end
