require "test_helper"

class PullRequestServiceTest < ActiveSupport::TestCase
  setup do
    @ref = OpenStruct.new(object: OpenStruct.new(sha: "base123"))
    @pr = OpenStruct.new(number: 42, html_url: "https://github.com/org/repo/pull/42")

    ref = @ref
    pr = @pr
    @created_ref = nil
    @created_contents = []
    @updated_contents = []
    @created_pr = nil

    test_instance = self

    @mock_client = Object.new
    @mock_client.define_singleton_method(:ref) { |_repo, _ref| ref }
    @mock_client.define_singleton_method(:create_ref) do |repo, ref_name, sha|
      test_instance.instance_variable_set(:@created_ref, { repo: repo, ref: ref_name, sha: sha })
    end
    @mock_client.define_singleton_method(:contents) { |_repo, **_opts| raise Octokit::NotFound.new }
    @mock_client.define_singleton_method(:create_contents) do |repo, path, message, content, **opts|
      test_instance.instance_variable_get(:@created_contents) << { repo: repo, path: path, content: content, branch: opts[:branch] }
    end
    @mock_client.define_singleton_method(:update_contents) do |repo, path, message, sha, content, **opts|
      test_instance.instance_variable_get(:@updated_contents) << { repo: repo, path: path, content: content, branch: opts[:branch] }
    end
    @mock_client.define_singleton_method(:create_pull_request) do |_repo, _base, _head, _title, _body|
      pr
    end
  end

  test "create creates branch, commits files, and opens PR" do
    svc = PullRequestService.new(repo: "org/repo", client: @mock_client)
    result = svc.create(
      title: "Reduce EC2 costs",
      body: "Limits max instances",
      file_changes: [ { path: "config/scaling.yml", content: "max: 10" } ]
    )

    assert_equal 42, result[:pr_number]
    assert_equal "https://github.com/org/repo/pull/42", result[:pr_url]
    assert result[:branch].start_with?("bob/fix-reduce-ec2-costs-")

    assert_equal "base123", @created_ref[:sha]
    assert_equal 1, @created_contents.size
    assert_equal "config/scaling.yml", @created_contents.first[:path]
    assert_equal "max: 10", @created_contents.first[:content]
  end

  test "create updates existing files instead of creating" do
    existing = OpenStruct.new(sha: "file123")
    @mock_client.define_singleton_method(:contents) { |_repo, **_opts| existing }

    svc = PullRequestService.new(repo: "org/repo", client: @mock_client)
    svc.create(
      title: "Update config",
      body: "body",
      file_changes: [ { path: "config.yml", content: "new content" } ]
    )

    assert_equal 0, @created_contents.size
    assert_equal 1, @updated_contents.size
    assert_equal "config.yml", @updated_contents.first[:path]
  end

  test "create handles multiple file changes" do
    svc = PullRequestService.new(repo: "org/repo", client: @mock_client)
    result = svc.create(
      title: "Multi file fix",
      body: "body",
      file_changes: [
        { path: "file1.yml", content: "content1" },
        { path: "file2.yml", content: "content2" }
      ]
    )

    assert_equal 2, @created_contents.size
    assert_equal 42, result[:pr_number]
  end

  test "create wraps Octokit errors in Error" do
    error_client = Object.new
    error_client.define_singleton_method(:ref) { |_repo, _ref| raise Octokit::Error.new }

    svc = PullRequestService.new(repo: "org/repo", client: error_client)
    assert_raises(PullRequestService::Error) do
      svc.create(title: "Test", body: "body", file_changes: [ { path: "f.yml", content: "c" } ])
    end
  end
end
