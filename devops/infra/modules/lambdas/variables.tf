variable "name_prefix" {
  type = string
}

variable "test_url" {
  type = string
}

variable "codedeploy_app_name" {
  type = string
}

variable "codedeploy_dg_name" {
  type = string
}

variable "discord_webhook_url" {
  type      = string
  default   = ""
  sensitive = true
}

variable "tags" {
  type    = map(string)
  default = {}
}
