class CreateCommits < ActiveRecord::Migration[8.1]
  def change
    create_table :commits do |t|
      t.string :sha, null: false
      t.datetime :committed_at
      t.string :author
      t.text :message
      t.json :files_changed
      t.text :full_diff
      t.text :ai_summary
      t.json :concerns
      t.integer :risk_score
      t.json :tags
      t.json :key_snippets
      t.datetime :analyzed_at
      t.string :repository

      t.timestamps
    end

    add_index :commits, :sha, unique: true
    add_index :commits, :committed_at
    add_index :commits, :risk_score
    add_index :commits, :repository
  end
end
