output "sns_topic_arn" {
  value = aws_sns_topic.alarms.arn
}

output "alarm_names" {
  value = [
    aws_cloudwatch_metric_alarm.alb_5xx.alarm_name,
    aws_cloudwatch_metric_alarm.web_unhealthy.alarm_name,
    aws_cloudwatch_metric_alarm.alb_p95_latency.alarm_name,
    aws_cloudwatch_metric_alarm.api_error_logs.alarm_name,
  ]
}
