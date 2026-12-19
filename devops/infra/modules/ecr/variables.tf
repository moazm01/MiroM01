variable "repositories" {
  description = "List of ECR repository names to manage"
  type        = list(string)
  default     = ["miro-m01-web", "miro-m01-api", "miro-m01-mcp"]
}

variable "keep_count" {
  description = "Number of most recent images to retain per repository"
  type        = number
  default     = 15
}

variable "tags" {
  description = "Tags applied to ECR repositories"
  type        = map(string)
  default     = {}
}
