require "test_helper"

class ResourceTagsControllerTest < ActionDispatch::IntegrationTest
  test "POST resource_tags/sync runs sync synchronously" do
    service = Object.new
    service.define_singleton_method(:sync) { |**_| [] }

    original_new = ResourceTagSyncService.method(:new)
    ResourceTagSyncService.define_singleton_method(:new) { |**_| service }

    begin
      post resource_tags_sync_url
    ensure
      ResourceTagSyncService.define_singleton_method(:new, original_new)
    end

    assert_response :ok
    body = JSON.parse(response.body)
    assert_equal 0, body["synced"]
  end
end
