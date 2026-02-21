class PullRequestsController < ApplicationController
  skip_forgery_protection

  def create
    title = params[:title]
    body = params[:body]
    file_changes = params[:file_changes]

    if title.blank? || file_changes.blank?
      return render json: { error: "title and file_changes are required" }, status: :unprocessable_entity
    end

    result = PullRequestService.new.create(title: title, body: body, file_changes: file_changes.map(&:to_unsafe_h))

    render json: result, status: :created
  rescue PullRequestService::Error => e
    render json: { error: e.message }, status: :unprocessable_entity
  end
end
