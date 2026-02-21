require "test_helper"

class PullRequestsControllerTest < ActionDispatch::IntegrationTest
  test "POST github/pull_requests creates a PR and returns metadata" do
    mock_service = Object.new
    mock_service.define_singleton_method(:create) do |title:, body:, file_changes:|
      { pr_number: 1, pr_url: "https://github.com/org/repo/pull/1", branch: "bob/fix-test-123" }
    end

    original_new = PullRequestService.method(:new)
    PullRequestService.define_singleton_method(:new) { |**_| mock_service }

    begin
      post "/github/pull_requests",
        params: { title: "Fix thing", body: "Details", file_changes: [ { path: "f.yml", content: "c" } ] },
        as: :json
    ensure
      PullRequestService.define_singleton_method(:new, original_new)
    end

    assert_response :created
    body = JSON.parse(response.body)
    assert_equal 1, body["pr_number"]
    assert_equal "https://github.com/org/repo/pull/1", body["pr_url"]
    assert_equal "bob/fix-test-123", body["branch"]
  end

  test "POST github/pull_requests returns 422 when title is missing" do
    post "/github/pull_requests",
      params: { file_changes: [ { path: "f.yml", content: "c" } ] },
      as: :json

    assert_response :unprocessable_entity
    body = JSON.parse(response.body)
    assert_includes body["error"], "required"
  end

  test "POST github/pull_requests returns 422 when file_changes is missing" do
    post "/github/pull_requests",
      params: { title: "Fix thing" },
      as: :json

    assert_response :unprocessable_entity
    body = JSON.parse(response.body)
    assert_includes body["error"], "required"
  end

  test "POST github/pull_requests returns 422 on service error" do
    mock_service = Object.new
    mock_service.define_singleton_method(:create) do |**_|
      raise PullRequestService::Error, "GitHub API error: Not Found"
    end

    original_new = PullRequestService.method(:new)
    PullRequestService.define_singleton_method(:new) { |**_| mock_service }

    begin
      post "/github/pull_requests",
        params: { title: "Fix", body: "b", file_changes: [ { path: "f.yml", content: "c" } ] },
        as: :json
    ensure
      PullRequestService.define_singleton_method(:new, original_new)
    end

    assert_response :unprocessable_entity
    body = JSON.parse(response.body)
    assert_includes body["error"], "GitHub API error"
  end
end
