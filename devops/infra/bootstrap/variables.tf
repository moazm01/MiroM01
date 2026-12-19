variable "aws_region" {
  description = "AWS region for bootstrap resources"
  type        = string
  default     = "us-east-1"
}

variable "account_id" {
  description = "AWS account ID"
  type        = string
  default     = "119826413226"
}

variable "github_repo" {
  description = "GitHub repository in owner/name format"
  type        = string
  default     = "moazm01/MiroM01"
}

variable "tfstate_bucket_name" {
  description = "S3 bucket name for Terraform remote state"
  type        = string
  default     = "miro-m01-tfstate-119826413226"
}

variable "create_oidc_provider" {
  description = "Set to false if token.actions.githubusercontent.com OIDC provider already exists in account"
  type        = bool
  default     = true
}

variable "bootstrap_tags" {
  description = "Tags applied to persistent bootstrap resources"
  type        = map(string)
  default = {
    project    = "miro-m01-bootstrap"
    managed_by = "terraform"
  }
}
