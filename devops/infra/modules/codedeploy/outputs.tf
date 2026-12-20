output "app_name" {
  value = aws_codedeploy_app.web.name
}

output "deployment_group_name" {
  value = aws_codedeploy_deployment_group.web.deployment_group_name
}

output "deployment_config_name" {
  value = aws_codedeploy_deployment_config.canary_20.deployment_config_name
}

output "codedeploy_role_arn" {
  value = aws_iam_role.codedeploy.arn
}
