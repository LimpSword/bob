class ResourceTag < ApplicationRecord
  scope :for_resource, ->(id) { where(resource_id: id) }
  scope :by_tag, ->(key, value) { where(tag_key: key, tag_value: value) }
end
