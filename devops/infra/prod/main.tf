locals {
  tags = {
    project    = "miro-m01"
    env        = "prod"
    managed_by = "terraform"
  }
}

module "network" {
  source = "../modules/network"

  name_prefix = var.name_prefix
  tags        = local.tags
}

module "alb" {
  source = "../modules/alb"

  name_prefix               = var.name_prefix
  vpc_id                    = module.network.vpc_id
  public_subnet_ids         = module.network.public_subnet_ids
  alb_sg_id                 = module.network.alb_sg_id
  canary_stickiness_seconds = var.canary_stickiness_seconds
  tags                      = local.tags
}

module "ecs" {
  source = "../modules/ecs"

  name_prefix       = var.name_prefix
  aws_region        = var.aws_region
  public_subnet_ids = module.network.public_subnet_ids
  ecs_tasks_sg_id   = module.network.ecs_tasks_sg_id
  blue_tg_arn       = module.alb.blue_tg_arn
  api_tg_arn        = module.alb.api_tg_arn
  web_image         = var.web_image
  api_image         = var.api_image
  app_version       = var.app_version
  web_desired_count = var.web_desired_count
  tags              = local.tags
}

module "alarms" {
  source = "../modules/alarms"

  name_prefix         = var.name_prefix
  alb_arn_suffix      = module.alb.alb_arn_suffix
  green_tg_arn_suffix = module.alb.green_tg_arn_suffix
  api_log_group_name  = module.ecs.api_log_group_name
  tags                = local.tags
}

module "codedeploy" {
  source = "../modules/codedeploy"

  name_prefix            = var.name_prefix
  ecs_cluster_name       = module.ecs.cluster_name
  ecs_service_name       = module.ecs.web_service_name
  prod_listener_arn      = module.alb.prod_listener_arn
  test_listener_arn      = module.alb.test_listener_arn
  blue_tg_name           = module.alb.blue_tg_name
  green_tg_name          = module.alb.green_tg_name
  alarm_names            = module.alarms.alarm_names
  bake_minutes           = var.bake_minutes
  blue_retention_minutes = var.blue_retention_minutes
  tags                   = local.tags
}

module "lambdas" {
  source = "../modules/lambdas"

  name_prefix         = var.name_prefix
  test_url            = "http://${module.alb.alb_dns_name}:8080"
  codedeploy_app_name = module.codedeploy.app_name
  codedeploy_dg_name  = module.codedeploy.deployment_group_name
  discord_webhook_url = var.discord_webhook_url
  tags                = local.tags
}

module "dashboard" {
  source = "../modules/dashboard"

  name_prefix      = var.name_prefix
  aws_region       = var.aws_region
  alb_arn_suffix   = module.alb.alb_arn_suffix
  ecs_cluster_name = module.ecs.cluster_name
  web_service_name = module.ecs.web_service_name
  smoke_hook_name  = module.lambdas.smoke_hook_name
  notifier_name    = module.lambdas.notifier_name
}
