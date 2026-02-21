require "test_helper"

class ResourceTagSyncServiceTest < ActiveSupport::TestCase
  test "sync persists resource tags from AWS" do
    tag1 = OpenStruct.new(key: "Environment", value: "production")
    tag2 = OpenStruct.new(key: "Team", value: "platform")
    mapping = OpenStruct.new(
      resource_arn: "arn:aws:lambda:us-east-1:123456789012:function:my-func",
      tags: [ tag1, tag2 ]
    )
    mock_response = OpenStruct.new(resource_tag_mapping_list: [ mapping ], pagination_token: nil)

    mock_client = Object.new
    mock_client.define_singleton_method(:get_resources) { |**_| mock_response }

    svc = ResourceTagSyncService.new(client: mock_client)
    records = svc.sync

    assert_equal 2, records.size
    assert records.all?(&:persisted?)

    env_tag = records.find { |r| r.tag_key == "Environment" }
    assert_equal "production", env_tag.tag_value
    assert_equal "123456789012", env_tag.account_id
    assert_equal "lambda:function", env_tag.resource_type
  end

  test "sync is idempotent — updates existing tags" do
    tag = OpenStruct.new(key: "Environment", value: "production")
    mapping = OpenStruct.new(
      resource_arn: "arn:aws:lambda:us-east-1:123456789012:function:my-func",
      tags: [ tag ]
    )
    mock_response = OpenStruct.new(resource_tag_mapping_list: [ mapping ], pagination_token: nil)

    mock_client = Object.new
    mock_client.define_singleton_method(:get_resources) { |**_| mock_response }

    ResourceTagSyncService.new(client: mock_client).sync

    # Second sync with updated value
    updated_tag = OpenStruct.new(key: "Environment", value: "staging")
    updated_mapping = OpenStruct.new(
      resource_arn: "arn:aws:lambda:us-east-1:123456789012:function:my-func",
      tags: [ updated_tag ]
    )
    updated_response = OpenStruct.new(resource_tag_mapping_list: [ updated_mapping ], pagination_token: nil)

    mock_client2 = Object.new
    mock_client2.define_singleton_method(:get_resources) { |**_| updated_response }

    ResourceTagSyncService.new(client: mock_client2).sync

    arn = "arn:aws:lambda:us-east-1:123456789012:function:my-func"
    assert_equal 1, ResourceTag.where(resource_id: arn, tag_key: "Environment").count
    assert_equal "staging", ResourceTag.find_by(resource_id: arn, tag_key: "Environment").tag_value
  end

  test "sync handles pagination" do
    tag = OpenStruct.new(key: "Env", value: "prod")
    mapping1 = OpenStruct.new(
      resource_arn: "arn:aws:lambda:us-east-1:123:function:func1",
      tags: [ tag ]
    )
    mapping2 = OpenStruct.new(
      resource_arn: "arn:aws:lambda:us-east-1:123:function:func2",
      tags: [ tag ]
    )

    page1 = OpenStruct.new(resource_tag_mapping_list: [ mapping1 ], pagination_token: "token123")
    page2 = OpenStruct.new(resource_tag_mapping_list: [ mapping2 ], pagination_token: nil)

    pages = [ page1, page2 ]
    mock_client = Object.new
    mock_client.instance_variable_set(:@call_count, 0)
    mock_client.instance_variable_set(:@pages, pages)
    mock_client.define_singleton_method(:get_resources) do |**_|
      idx = @call_count
      @call_count += 1
      @pages[idx]
    end

    svc = ResourceTagSyncService.new(client: mock_client)
    records = svc.sync

    assert_equal 2, records.size
  end

  test "sync wraps AWS errors in AwsError" do
    mock_client = Object.new
    mock_client.define_singleton_method(:get_resources) do |**_|
      raise Aws::ResourceGroupsTaggingAPI::Errors::InternalServiceException.new(nil, "internal error")
    end

    svc = ResourceTagSyncService.new(client: mock_client)
    assert_raises(ResourceTagSyncService::AwsError) do
      svc.sync
    end
  end
end
