class GithubSyncController < ApplicationController
  skip_forgery_protection

  def create
    commits = GithubSyncService.new.sync

    Commit.unanalyzed.find_each do |commit|
      CommitAnalysisService.new.analyze(commit)
    end

    render json: { synced: commits.size, analyzed: Commit.where.not(analyzed_at: nil).count }, status: :ok
  rescue GithubSyncService::Error, CommitAnalysisService::Error => e
    render json: { error: e.message }, status: :service_unavailable
  end
end
