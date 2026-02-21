class CreateCloudwatchMetrics < ActiveRecord::Migration[8.1]
  def change
    create_table :cloudwatch_metrics do |t|
      t.string :resource_id
      t.string :namespace
      t.string :metric_name
      t.json :dimensions
      t.string :stat
      t.float :value
      t.string :unit
      t.datetime :timestamp
      t.string :granularity

      t.timestamps
    end

    add_index :cloudwatch_metrics, [ :timestamp, :resource_id ]
    add_index :cloudwatch_metrics, [ :namespace, :metric_name, :timestamp ]
  end
end
