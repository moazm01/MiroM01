output "cluster_name" {
  value = aws_ecs_cluster.main.name
}

output "cluster_arn" {
  value = aws_ecs_cluster.main.arn
}

output "web_service_name" {
  value = aws_ecs_service.web.name
}

output "api_service_name" {
  value = aws_ecs_service.api.name
}

output "web_task_family" {
  value = aws_ecs_task_definition.web.family
}

output "api_task_family" {
  value = aws_ecs_task_definition.api.family
}

output "web_log_group_name" {
  value = aws_cloudwatch_log_group.web.name
}

output "api_log_group_name" {
  value = aws_cloudwatch_log_group.api.name
}

output "ecs_execution_role_arn" {
  value = aws_iam_role.ecs_execution.arn
}

output "ecs_task_role_arn" {
  value = aws_iam_role.ecs_task.arn
}
