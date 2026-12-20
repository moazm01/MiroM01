variable "name_prefix" {
  type = string
}

variable "aws_region" {
  type = string
}

variable "public_subnet_ids" {
  type = list(string)
}

variable "ecs_tasks_sg_id" {
  type = string
}

variable "blue_tg_arn" {
  type = string
}

variable "api_tg_arn" {
  type = string
}

variable "web_image" {
  type = string
}

variable "api_image" {
  type = string
}

variable "app_version" {
  type    = string
  default = "initial"
}

variable "web_desired_count" {
  type    = number
  default = 1
}

variable "tags" {
  type    = map(string)
  default = {}
}
