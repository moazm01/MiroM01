output "tfstate_bucket" {
  description = "S3 bucket name for Terraform remote state"
  value       = aws_s3_bucket.tfstate.id
}

output "ecr_repository_urls" {
  description = "ECR repository URLs for MiroM01 services"
  value       = module.ecr.repository_urls
}

output "oidc_provider_arn" {
  description = "GitHub Actions OIDC provider ARN"
  value       = module.iam_oidc.oidc_provider_arn
}

output "gha_deploy_role_arn" {
  description = "IAM role ARN assumed by release and rollback workflows"
  value       = module.iam_oidc.gha_deploy_role_arn
}

output "gha_infra_role_arn" {
  description = "IAM role ARN assumed by infra workflow"
  value       = module.iam_oidc.gha_infra_role_arn
}
