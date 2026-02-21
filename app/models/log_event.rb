class LogEvent < ApplicationRecord
  scope :by_period, ->(start_time, end_time) { where(event_timestamp: start_time..end_time) }
  scope :errors, -> { where(severity: "ERROR") }
  scope :by_resource, ->(id) { where(resource_id: id) }
end
