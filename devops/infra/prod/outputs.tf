output "alb_dns_name" {
  value = module.alb.alb_dns_name
}

output "alb_url" {
  value = "http://${module.alb.alb_dns_name}"
}

output "test_url" {
  value = "http://${module.alb.alb_dns_name}:8080"
}

output "ecs_cluster_name" {
  value = module.ecs.cluster_name
}

output "web_service_name" {
  value = module.ecs.web_service_name
}

output "api_service_name" {
  value = module.ecs.api_service_name
}

output "web_task_family" {
  value = module.ecs.web_task_family
}

output "codedeploy_app_name" {
  value = module.codedeploy.app_name
}

output "codedeploy_dg_name" {
  value = module.codedeploy.deployment_group_name
}

output "codedeploy_config_name" {
  value = module.codedeploy.deployment_config_name
}

output "blue_tg_name" {
  value = module.alb.blue_tg_name
}

output "green_tg_name" {
  value = module.alb.green_tg_name
}

output "prod_listener_arn" {
  value = module.alb.prod_listener_arn
}

output "test_listener_arn" {
  value = module.alb.test_listener_arn
}

output "alarm_names" {
  value = module.alarms.alarm_names
}

output "sns_topic_arn" {
  value = module.alarms.sns_topic_arn
}

output "public_subnet_ids" {
  value = module.network.public_subnet_ids
}

output "ecs_tasks_sg_id" {
  value = module.network.ecs_tasks_sg_id
}

output "ecs_execution_role_arn" {
  value = module.ecs.ecs_execution_role_arn
}

output "ecs_task_role_arn" {
  value = module.ecs.ecs_task_role_arn
}

output "smoke_hook_arn" {
  value = module.lambdas.smoke_hook_arn
}

output "smoke_hook_name" {
  value = module.lambdas.smoke_hook_name
}

output "notifier_name" {
  value = module.lambdas.notifier_name
}

output "dashboard_name" {
  value = module.dashboard.dashboard_name
}
