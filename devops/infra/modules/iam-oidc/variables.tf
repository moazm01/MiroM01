variable "aws_region" {
  description = "AWS region for scoped IAM resource ARNs"
  type        = string
  default     = "us-east-1"
}

variable "account_id" {
  description = "AWS account ID"
  type        = string
}

variable "github_repo" {
  description = "GitHub repository in owner/name format"
  type        = string
}

variable "github_immutable_sub_prefix" {
  description = "Optional immutable GitHub OIDC subject prefix (owner@id/repo@id)"
  type        = string
  default     = "repo:moazm01@249240045/MiroM01@1476014759"
}

variable "create_oidc_provider" {
  description = "Whether to create the GitHub Actions OIDC provider or look up an existing one"
  type        = bool
  default     = true
}

variable "ecr_repository_arns" {
  description = "List of ECR repository ARNs accessible to CI/CD roles"
  type        = list(string)
}

variable "tfstate_bucket_name" {
  description = "S3 bucket name storing Terraform remote state"
  type        = string
}

variable "tags" {
  description = "Tags applied to IAM resources"
  type        = map(string)
  default     = {}
}
