class CreateAnomaliesDetected < ActiveRecord::Migration[8.1]
  def change
    create_table :anomalies_detected do |t|
      t.string :resource_id
      t.string :anomaly_type
      t.string :severity
      t.string :status
      t.string :title
      t.text :description
      t.datetime :detected_at
      t.datetime :resolved_at
      t.float :expected_value
      t.float :actual_value
      t.float :deviation_pct
      t.json :evidence

      t.timestamps
    end

    add_index :anomalies_detected, :detected_at
    add_index :anomalies_detected, [ :status, :detected_at ]
    add_index :anomalies_detected, [ :resource_id, :detected_at ]
  end
end
