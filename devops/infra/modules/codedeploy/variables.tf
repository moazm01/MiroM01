variable "name_prefix" {
  type = string
}

variable "ecs_cluster_name" {
  type = string
}

variable "ecs_service_name" {
  type = string
}

variable "prod_listener_arn" {
  type = string
}

variable "test_listener_arn" {
  type = string
}

variable "blue_tg_name" {
  type = string
}

variable "green_tg_name" {
  type = string
}

variable "alarm_names" {
  type = list(string)
}

variable "bake_minutes" {
  type    = number
  default = 5
}

variable "blue_retention_minutes" {
  type    = number
  default = 5
}

variable "tags" {
  type    = map(string)
  default = {}
}
