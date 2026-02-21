require "test_helper"

class GithubSyncServiceTest < ActiveSupport::TestCase
  setup do
    commit_author = OpenStruct.new(date: Time.current, name: "Dev")
    commit_info = OpenStruct.new(author: commit_author, message: "Fix bug")
    @commit_data = OpenStruct.new(sha: "abc123", commit: commit_info)

    file = OpenStruct.new(filename: "app/foo.rb", patch: "@@ -1 +1 @@\n-old\n+new")
    @full_commit = OpenStruct.new(files: [ file ])

    commit_data = @commit_data
    full_commit = @full_commit

    @mock_client = Object.new
    @mock_client.define_singleton_method(:commits) { |_repo, **_opts| [ commit_data ] }
    @mock_client.define_singleton_method(:commit) { |_repo, _sha| full_commit }
  end

  test "sync creates commit records" do
    svc = GithubSyncService.new(repo: "org/repo", client: @mock_client)
    records = svc.sync(since: 1.day.ago)

    assert_equal 1, records.size
    record = records.first
    assert_equal "abc123", record.sha
    assert_equal "Dev", record.author
    assert_equal "Fix bug", record.message
    assert_equal "org/repo", record.repository
    assert record.persisted?
  end

  test "sync is idempotent" do
    svc = GithubSyncService.new(repo: "org/repo", client: @mock_client)
    svc.sync(since: 1.day.ago)
    svc.sync(since: 1.day.ago)

    assert_equal 1, Commit.where(sha: "abc123").count
  end

  test "sync wraps Octokit errors in Error" do
    error_client = Object.new
    error_client.define_singleton_method(:commits) { |_repo, **_opts| raise Octokit::Error.new }

    svc = GithubSyncService.new(repo: "org/repo", client: error_client)
    assert_raises(GithubSyncService::Error) { svc.sync }
  end
end
