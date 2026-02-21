Aws.config.update(
  region: ENV.fetch("AWS_REGION", "us-east-1"),
  retry_limit: 3,
  retry_backoff: ->(context) { sleep(2**context.retries) }
)
