class CostRecord < ApplicationRecord
  scope :by_period, ->(start_time, end_time) { where(period_start: start_time..end_time) }
  scope :by_service, ->(name) { where(service: name) }
  scope :daily, -> { where(granularity: "daily") }
  scope :hourly, -> { where(granularity: "hourly") }
end
