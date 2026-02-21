require "test_helper"

class ResourceTagTest < ActiveSupport::TestCase
  setup do
    @resource_id = "arn:aws:lambda:us-east-1:123:function:foo"
    ResourceTag.create!(resource_id: @resource_id, resource_type: "lambda",
      region: "us-east-1", account_id: "123456789012",
      tag_key: "Environment", tag_value: "production", last_synced_at: Time.current)
    ResourceTag.create!(resource_id: @resource_id, resource_type: "lambda",
      region: "us-east-1", account_id: "123456789012",
      tag_key: "Team", tag_value: "platform", last_synced_at: Time.current)
  end

  test "for_resource scope" do
    assert_equal 2, ResourceTag.for_resource(@resource_id).count
  end

  test "by_tag scope" do
    assert_equal 1, ResourceTag.by_tag("Environment", "production").count
  end

  test "unique index on resource_id and tag_key" do
    assert_raises(ActiveRecord::RecordNotUnique) do
      ResourceTag.create!(resource_id: @resource_id, resource_type: "lambda",
        region: "us-east-1", account_id: "123456789012",
        tag_key: "Environment", tag_value: "staging", last_synced_at: Time.current)
    end
  end
end
