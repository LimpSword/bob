require "test_helper"

class GithubSyncJobTest < ActiveSupport::TestCase
  include ActiveJob::TestHelper
  test "enqueues analysis jobs for unanalyzed commits" do
    Commit.create!(
      sha: "abc123",
      committed_at: Time.current,
      author: "dev",
      message: "Fix bug",
      files_changed: [],
      full_diff: "",
      repository: "org/repo"
    )

    # Stub GithubSyncService.new to return a no-op service
    sync_service = Object.new
    sync_service.define_singleton_method(:sync) { |**_| [] }

    original_new = GithubSyncService.method(:new)
    GithubSyncService.define_singleton_method(:new) { |**_| sync_service }

    begin
      assert_enqueued_with(job: CommitAnalysisJob) do
        GithubSyncJob.perform_now
      end
    ensure
      GithubSyncService.define_singleton_method(:new, original_new)
    end
  end
end
