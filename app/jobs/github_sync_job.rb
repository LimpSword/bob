class GithubSyncJob < ApplicationJob
  queue_as :default

  def perform
    GithubSyncService.new.sync

    Commit.unanalyzed.find_each do |commit|
      CommitAnalysisJob.perform_later(commit.id)
    end
  end
end
