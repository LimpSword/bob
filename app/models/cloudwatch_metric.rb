class CloudwatchMetric < ApplicationRecord
  scope :by_period, ->(start_time, end_time) { where(timestamp: start_time..end_time) }
  scope :by_namespace, ->(ns) { where(namespace: ns) }
  scope :by_metric, ->(name) { where(metric_name: name) }
end
