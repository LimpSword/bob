class CreateLogEvents < ActiveRecord::Migration[8.1]
  def change
    create_table :log_events do |t|
      t.string :resource_id
      t.string :log_group
      t.string :log_stream
      t.text :message
      t.string :severity
      t.datetime :ingested_at
      t.datetime :event_timestamp

      t.timestamps
    end

    add_index :log_events, [ :event_timestamp, :resource_id ]
    add_index :log_events, [ :severity, :event_timestamp ]
  end
end
