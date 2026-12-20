output "smoke_hook_arn" {
  value = aws_lambda_function.smoke_hook.arn
}

output "smoke_hook_name" {
  value = aws_lambda_function.smoke_hook.function_name
}

output "notifier_arn" {
  value = aws_lambda_function.notifier.arn
}

output "notifier_name" {
  value = aws_lambda_function.notifier.function_name
}
