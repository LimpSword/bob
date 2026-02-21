class CommitAnalysisJob < ApplicationJob
  queue_as :default

  def perform(commit_id)
    commit = Commit.find(commit_id)
    CommitAnalysisService.new.analyze(commit)
  end
end
