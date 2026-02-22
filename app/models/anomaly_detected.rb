class AnomalyDetected < ApplicationRecord
  self.table_name = "anomalies_detected"

  scope :open, -> { where(status: "open") }
  scope :resolved, -> { where(status: "resolved") }
  scope :by_severity, ->(s) { where(severity: s) }
  scope :recent, -> { order(detected_at: :desc).limit(20) }
end
