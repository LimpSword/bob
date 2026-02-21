require "test_helper"

class GithubSyncControllerTest < ActionDispatch::IntegrationTest
  test "POST github/sync runs sync and analysis synchronously" do
    sync_service = Object.new
    sync_service.define_singleton_method(:sync) { |**_| [] }

    original_sync_new = GithubSyncService.method(:new)
    GithubSyncService.define_singleton_method(:new) { |**_| sync_service }

    begin
      post github_sync_url
    ensure
      GithubSyncService.define_singleton_method(:new, original_sync_new)
    end

    assert_response :ok
    body = JSON.parse(response.body)
    assert_equal 0, body["synced"]
  end
end
