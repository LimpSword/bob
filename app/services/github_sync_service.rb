class GithubSyncService
  class Error < StandardError; end

  def initialize(repo: ENV["GITHUB_REPO"], client: nil)
    @repo = repo
    @client = client
  end

  def sync(since: 7.days.ago)
    commits = client.commits(@repo, since: since.iso8601)

    commits.map do |commit_data|
      full = client.commit(@repo, commit_data.sha)

      record = Commit.find_or_initialize_by(sha: commit_data.sha)
      record.assign_attributes(
        committed_at: commit_data.commit.author.date,
        author: commit_data.commit.author.name,
        message: commit_data.commit.message,
        repository: @repo,
        files_changed: full.files.map { |f| f.filename },
        full_diff: full.files.map { |f| "#{f.filename}\n#{f.patch}" }.join("\n\n")
      )
      record.save!
      record
    end
  rescue Octokit::Error => e
    raise Error, "GitHub API error: #{e.message}"
  end

  private

  def client
    @client ||= Octokit::Client.new(access_token: ENV["GITHUB_TOKEN"])
  end
end
