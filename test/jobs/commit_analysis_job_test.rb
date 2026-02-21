require "test_helper"

class CommitAnalysisJobTest < ActiveSupport::TestCase
  test "calls analyze on the commit" do
    commit = Commit.create!(
      sha: "abc123",
      committed_at: Time.current,
      author: "dev",
      message: "Fix bug",
      files_changed: [],
      full_diff: "",
      repository: "org/repo"
    )

    analyzed = false
    analysis_service = Object.new
    analysis_service.define_singleton_method(:analyze) { |_c| analyzed = true }

    original_new = CommitAnalysisService.method(:new)
    CommitAnalysisService.define_singleton_method(:new) { |**_| analysis_service }

    begin
      CommitAnalysisJob.perform_now(commit.id)
    ensure
      CommitAnalysisService.define_singleton_method(:new, original_new)
    end

    assert analyzed
  end
end
