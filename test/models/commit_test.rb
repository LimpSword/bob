require "test_helper"

class CommitTest < ActiveSupport::TestCase
  setup do
    @now = Time.current
    @commit = Commit.create!(
      sha: "abc123",
      committed_at: @now - 1.hour,
      author: "dev",
      message: "Fix Lambda timeout",
      files_changed: [ "app/services/foo.rb", "config/settings.yml" ],
      full_diff: "diff --git a/app/services/foo.rb\n+timeout = 30",
      ai_summary: "Increased Lambda timeout to 30s",
      concerns: [ "increases Lambda timeout" ],
      risk_score: 8,
      tags: [ "infrastructure", "performance" ],
      key_snippets: [ "timeout = 30" ],
      analyzed_at: @now,
      repository: "org/repo"
    )
    @commit2 = Commit.create!(
      sha: "def456",
      committed_at: @now - 3.days,
      author: "dev2",
      message: "Update README",
      files_changed: [ "README.md" ],
      full_diff: "diff --git a/README.md\n+docs",
      risk_score: 1,
      tags: [ "docs" ],
      concerns: [],
      key_snippets: [],
      repository: "org/other-repo"
    )
  end

  test "search scope matches on ai_summary" do
    results = Commit.search("Lambda timeout")
    assert_includes results, @commit
    assert_not_includes results, @commit2
  end

  test "search scope matches on message" do
    results = Commit.search("README")
    assert_includes results, @commit2
  end

  test "around_spike scope returns commits within window" do
    results = Commit.around_spike(@now, window: 2.hours)
    assert_includes results, @commit
    assert_not_includes results, @commit2
  end

  test "high_risk scope filters by risk_score" do
    results = Commit.high_risk(threshold: 7)
    assert_includes results, @commit
    assert_not_includes results, @commit2
  end

  test "by_file scope matches file in files_changed" do
    results = Commit.by_file("app/services/foo.rb")
    assert_includes results, @commit
    assert_not_includes results, @commit2
  end

  test "by_tag scope matches tag in tags" do
    results = Commit.by_tag("infrastructure")
    assert_includes results, @commit
    assert_not_includes results, @commit2
  end

  test "recent scope returns commits from last N days" do
    results = Commit.recent(days: 2)
    assert_includes results, @commit
    assert_not_includes results, @commit2
  end

  test "by_repo scope filters by repository" do
    results = Commit.by_repo("org/repo")
    assert_includes results, @commit
    assert_not_includes results, @commit2
  end

  test "unanalyzed scope returns commits without analyzed_at" do
    results = Commit.unanalyzed
    assert_not_includes results, @commit
    assert_includes results, @commit2
  end

  test "compact_view excludes full_diff" do
    view = @commit.compact_view
    assert_not view.key?("full_diff")
    assert view.key?("ai_summary")
    assert view.key?("sha")
  end

  test "full_view includes everything" do
    view = @commit.full_view
    assert view.key?("full_diff")
    assert view.key?("ai_summary")
    assert view.key?("sha")
  end
end
