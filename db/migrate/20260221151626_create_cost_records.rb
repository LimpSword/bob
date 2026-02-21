class CreateCostRecords < ActiveRecord::Migration[8.1]
  def change
    create_table :cost_records do |t|
      t.string :resource_id
      t.string :service
      t.string :usage_type
      t.integer :amount_cents
      t.string :currency, default: "USD"
      t.string :granularity
      t.datetime :period_start
      t.datetime :period_end
      t.json :tags

      t.timestamps
    end

    add_index :cost_records, [ :period_start, :resource_id ]
    add_index :cost_records, [ :service, :period_start ]
  end
end
