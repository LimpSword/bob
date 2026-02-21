class CreateResourceTags < ActiveRecord::Migration[8.1]
  def change
    create_table :resource_tags do |t|
      t.string :resource_id
      t.string :resource_type
      t.string :region
      t.string :account_id
      t.string :tag_key
      t.string :tag_value
      t.datetime :last_synced_at

      t.timestamps
    end

    add_index :resource_tags, [ :resource_id, :tag_key ], unique: true
    add_index :resource_tags, [ :tag_key, :tag_value ]
  end
end
