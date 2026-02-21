class Commit < ApplicationRecord
  scope :search, ->(keyword) {
    pattern = "%#{keyword}%"
    where("ai_summary LIKE :q OR message LIKE :q OR concerns LIKE :q OR tags LIKE :q", q: pattern)
  }
  scope :around_spike, ->(timestamp, window: 2.hours) {
    where(committed_at: (timestamp - window)..(timestamp + window))
  }
  scope :high_risk, ->(threshold: 7) { where("risk_score >= ?", threshold) }
  scope :by_file, ->(path) {
    where("EXISTS (SELECT 1 FROM json_each(files_changed) WHERE json_each.value = ?)", path)
  }
  scope :by_tag, ->(tag) {
    where("EXISTS (SELECT 1 FROM json_each(tags) WHERE json_each.value = ?)", tag)
  }
  scope :recent, ->(days: 7) { where(committed_at: days.days.ago..) }
  scope :by_repo, ->(repo) { where(repository: repo) }
  scope :unanalyzed, -> { where(analyzed_at: nil) }

  def compact_view
    attributes.except("full_diff")
  end

  def full_view
    attributes
  end
end
