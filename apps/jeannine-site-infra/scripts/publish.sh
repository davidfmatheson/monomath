#!/usr/bin/env bash
# Uploads a jeannine-site build to the bucket created by the JeannineSite stack
# and invalidates CloudFront. Usage: publish.sh <build-dir>
set -euo pipefail

build_dir="${1:?usage: publish.sh <build-dir>}"
stack="JeannineSite"
region="us-east-1"

output() {
  aws cloudformation describe-stacks --region "$region" --stack-name "$stack" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}

bucket="$(output BucketName)"
distribution="$(output DistributionId)"

# Hashed bundles never change content under the same name: cache for a year.
aws s3 sync "$build_dir" "s3://$bucket" --delete \
  --exclude index.html \
  --cache-control "public, max-age=31536000, immutable"

# index.html must be revalidated so new deploys are picked up immediately.
aws s3 cp "$build_dir/index.html" "s3://$bucket/index.html" \
  --cache-control "no-cache"

aws cloudfront create-invalidation --distribution-id "$distribution" \
  --paths "/*" --query "Invalidation.Id" --output text
