variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "name_prefix" {
  type    = string
  default = "miro-m01"
}

variable "web_image" {
  type        = string
  description = "Immutable digest-pinned ECR URI for miro-m01-web"
}

variable "api_image" {
  type        = string
  description = "Immutable digest-pinned ECR URI for miro-m01-api"
}

variable "app_version" {
  type    = string
  default = "sha-d1ed7c6"
}

variable "web_desired_count" {
  type    = number
  default = 1
}

variable "bake_minutes" {
  type        = number
  default     = 5
  description = "Canary bake window in minutes at 20% traffic (demo: 3-5, real-world: 60)"
}

variable "blue_retention_minutes" {
  type        = number
  default     = 5
  description = "Keep blue tasks alive after 100% promotion for instant traffic-flip rollback"
}

variable "canary_stickiness_seconds" {
  type    = number
  default = 3600
}

variable "discord_webhook_url" {
  type      = string
  default   = ""
  sensitive = true
}
