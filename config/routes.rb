Rails.application.routes.draw do
  # Define your application routes per the DSL in https://guides.rubyonrails.org/routing.html

  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  # Can be used by load balancers and uptime monitors to verify that the app is live.
  get "up" => "rails/health#show", as: :rails_health_check

  post "github/sync", to: "github_sync#create"
  post "costs/sync", to: "costs#create"
  post "cloudwatch/sync", to: "cloudwatch#create"
  post "logs/sync", to: "logs#create"
  post "resource_tags/sync", to: "resource_tags#create"
  post "github/pull_requests", to: "pull_requests#create"

  # Agent chat (SSE streaming) — replaces Python FastAPI /chat
  post "chat", to: "chat#create"

  # Background analysis alerts (SSE) — replaces Python FastAPI /stream/alerts
  get "stream/alerts", to: "stream#alerts"

  scope "api" do
    get "costs",     to: "api#costs"
    get "metrics",   to: "api#metrics"
    get "logs",      to: "api#logs"
    get "logs/recent", to: "api#logs_recent"
    get "commits",   to: "api#commits"
    get "resource_tags", to: "api#resource_tags"
    get "anomalies", to: "api#anomalies"
    patch "anomalies/:id/resolve", to: "api#resolve_anomaly"
    delete "anomalies/resolved", to: "api#clear_resolved"
    get "resources", to: "api#resources"
    get "dashboard_summary", to: "api#dashboard_summary"
    get "metrics_summary", to: "api#metrics_summary"
    get "lambda_metrics", to: "api#lambda_metrics"
    get "filters", to: "api#filters"
  end

  # Render dynamic PWA files from app/views/pwa/* (remember to link manifest in application.html.erb)
  # get "manifest" => "rails/pwa#manifest", as: :pwa_manifest
  # get "service-worker" => "rails/pwa#service_worker", as: :pwa_service_worker

  # Defines the root path route ("/")
  # root "posts#index"
end
