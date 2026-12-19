output "oidc_provider_arn" {
  description = "ARN of the GitHub Actions OIDC identity provider"
  value       = local.oidc_provider_arn
}

output "gha_deploy_role_arn" {
  description = "ARN of the GitHub Actions OIDC deploy role"
  value       = aws_iam_role.gha_deploy.arn
}

output "gha_infra_role_arn" {
  description = "ARN of the GitHub Actions OIDC infra role"
  value       = aws_iam_role.gha_infra.arn
}
