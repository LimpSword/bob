class ResourceTagSyncService
  class AwsError < StandardError; end

  RESOURCE_TYPE_MAP = {
    "lambda" => "lambda:function",
    "ec2" => "ec2:instance",
    "s3" => "s3",
    "rds" => "rds:db",
    "dynamodb" => "dynamodb:table"
  }.freeze

  def initialize(region: nil, client: nil)
    @region = region || Aws.config[:region] || "us-east-1"
    @client = client
  end

  def sync(resource_type_filters: nil)
    params = {}
    if resource_type_filters
      params[:resource_type_filters] = resource_type_filters
    end

    records = []
    pagination_token = nil

    loop do
      params[:pagination_token] = pagination_token if pagination_token
      response = client.get_resources(**params)

      response.resource_tag_mapping_list.each do |mapping|
        arn = mapping.resource_arn
        resource_type = extract_resource_type(arn)
        account_id = extract_account_id(arn)

        mapping.tags.each do |tag|
          record = ResourceTag.find_or_initialize_by(
            resource_id: arn,
            tag_key: tag.key
          )

          record.assign_attributes(
            tag_value: tag.value,
            resource_type: resource_type,
            region: @region,
            account_id: account_id,
            last_synced_at: Time.current
          )

          record.save!
          records << record
        end
      end

      pagination_token = response.pagination_token
      break if pagination_token.blank?
    end

    records
  rescue Aws::ResourceGroupsTaggingAPI::Errors::ServiceError => e
    raise AwsError, "Resource Tagging API error: #{e.message}"
  end

  private

  def extract_resource_type(arn)
    parts = arn.split(":")
    return nil if parts.length < 6
    service = parts[2]
    resource = parts[5]&.split("/")&.first || parts[5]
    "#{service}:#{resource}"
  end

  def extract_account_id(arn)
    parts = arn.split(":")
    parts[4] if parts.length >= 5
  end

  def client
    @client ||= Aws::ResourceGroupsTaggingAPI::Client.new(region: @region)
  end
end
