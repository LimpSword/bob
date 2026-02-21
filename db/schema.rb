# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_02_21_160925) do
  create_table "anomalies_detected", force: :cascade do |t|
    t.float "actual_value"
    t.string "anomaly_type"
    t.datetime "created_at", null: false
    t.text "description"
    t.datetime "detected_at"
    t.float "deviation_pct"
    t.json "evidence"
    t.float "expected_value"
    t.datetime "resolved_at"
    t.string "resource_id"
    t.string "severity"
    t.string "status"
    t.string "title"
    t.datetime "updated_at", null: false
    t.index ["detected_at"], name: "index_anomalies_detected_on_detected_at"
    t.index ["resource_id", "detected_at"], name: "index_anomalies_detected_on_resource_id_and_detected_at"
    t.index ["status", "detected_at"], name: "index_anomalies_detected_on_status_and_detected_at"
  end

  create_table "cloudwatch_metrics", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.json "dimensions"
    t.string "granularity"
    t.string "metric_name"
    t.string "namespace"
    t.string "resource_id"
    t.string "stat"
    t.datetime "timestamp"
    t.string "unit"
    t.datetime "updated_at", null: false
    t.float "value"
    t.index ["namespace", "metric_name", "timestamp"], name: "idx_on_namespace_metric_name_timestamp_e4f3f52e33"
    t.index ["timestamp", "resource_id"], name: "index_cloudwatch_metrics_on_timestamp_and_resource_id"
  end

  create_table "commits", force: :cascade do |t|
    t.text "ai_summary"
    t.datetime "analyzed_at"
    t.string "author"
    t.datetime "committed_at"
    t.json "concerns"
    t.datetime "created_at", null: false
    t.json "files_changed"
    t.text "full_diff"
    t.json "key_snippets"
    t.text "message"
    t.string "repository"
    t.integer "risk_score"
    t.string "sha", null: false
    t.json "tags"
    t.datetime "updated_at", null: false
    t.index ["committed_at"], name: "index_commits_on_committed_at"
    t.index ["repository"], name: "index_commits_on_repository"
    t.index ["risk_score"], name: "index_commits_on_risk_score"
    t.index ["sha"], name: "index_commits_on_sha", unique: true
  end

  create_table "cost_records", force: :cascade do |t|
    t.integer "amount_cents"
    t.datetime "created_at", null: false
    t.string "currency", default: "USD"
    t.string "granularity"
    t.datetime "period_end"
    t.datetime "period_start"
    t.string "resource_id"
    t.string "service"
    t.json "tags"
    t.datetime "updated_at", null: false
    t.string "usage_type"
    t.index ["period_start", "resource_id"], name: "index_cost_records_on_period_start_and_resource_id"
    t.index ["service", "period_start"], name: "index_cost_records_on_service_and_period_start"
  end

  create_table "log_events", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.datetime "event_timestamp"
    t.datetime "ingested_at"
    t.string "log_group"
    t.string "log_stream"
    t.text "message"
    t.string "resource_id"
    t.string "severity"
    t.datetime "updated_at", null: false
    t.index ["event_timestamp", "resource_id"], name: "index_log_events_on_event_timestamp_and_resource_id"
    t.index ["severity", "event_timestamp"], name: "index_log_events_on_severity_and_event_timestamp"
  end

  create_table "resource_tags", force: :cascade do |t|
    t.string "account_id"
    t.datetime "created_at", null: false
    t.datetime "last_synced_at"
    t.string "region"
    t.string "resource_id"
    t.string "resource_type"
    t.string "tag_key"
    t.string "tag_value"
    t.datetime "updated_at", null: false
    t.index ["resource_id", "tag_key"], name: "index_resource_tags_on_resource_id_and_tag_key", unique: true
    t.index ["tag_key", "tag_value"], name: "index_resource_tags_on_tag_key_and_tag_value"
  end
end
