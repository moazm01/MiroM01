variable "name_prefix" {
  type = string
}

variable "alb_arn_suffix" {
  type = string
}

variable "green_tg_arn_suffix" {
  type = string
}

variable "api_log_group_name" {
  type = string
}

variable "alarm_5xx_threshold" {
  type    = number
  default = 5
}

variable "alarm_p95_latency_seconds" {
  type    = number
  default = 2.0
}

variable "alarm_error_log_threshold" {
  type    = number
  default = 5
}

variable "tags" {
  type    = map(string)
  default = {}
}
