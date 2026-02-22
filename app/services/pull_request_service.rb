class PullRequestService
  class Error < StandardError; end

  def initialize(repo: ENV["GITHUB_REPO"], client: nil)
    @repo = repo
    @client = client
  end

  def create(title:, body:, file_changes:)
    branch = "bob/fix-#{title.parameterize}-#{Time.current.strftime('%Y%m%d%H%M%S')}"

    base_sha = client.ref(@repo, "heads/main").object.sha
    client.create_ref(@repo, "refs/heads/#{branch}", base_sha)

    file_changes.each do |change|
      path = change[:path] || change["path"]
      content = change[:content] || change["content"]

      begin
        existing = client.contents(@repo, path: path, ref: branch)
        client.update_contents(@repo, path, "Update #{path}", existing.sha, content, branch: branch)
      rescue Octokit::NotFound
        client.create_contents(@repo, path, "Add #{path}", content, branch: branch)
      end
    end

    pr = client.create_pull_request(@repo, "main", branch, title, body)

    { pr_number: pr.number, pr_url: pr.html_url, branch: branch, title: title }
  rescue Octokit::Error => e
    raise Error, "GitHub API error: #{e.message}"
  end

  private

  def client
    @client ||= Octokit::Client.new(access_token: ENV["GITHUB_TOKEN"])
  end
end
