output "alb_arn" {
  value = aws_lb.main.arn
}

output "alb_arn_suffix" {
  value = aws_lb.main.arn_suffix
}

output "alb_dns_name" {
  value = aws_lb.main.dns_name
}

output "prod_listener_arn" {
  value = aws_lb_listener.prod.arn
}

output "test_listener_arn" {
  value = aws_lb_listener.test.arn
}

output "blue_tg_arn" {
  value = aws_lb_target_group.web_blue.arn
}

output "blue_tg_name" {
  value = aws_lb_target_group.web_blue.name
}

output "blue_tg_arn_suffix" {
  value = aws_lb_target_group.web_blue.arn_suffix
}

output "green_tg_arn" {
  value = aws_lb_target_group.web_green.arn
}

output "green_tg_name" {
  value = aws_lb_target_group.web_green.name
}

output "green_tg_arn_suffix" {
  value = aws_lb_target_group.web_green.arn_suffix
}

output "api_tg_arn" {
  value = aws_lb_target_group.api.arn
}

output "api_tg_arn_suffix" {
  value = aws_lb_target_group.api.arn_suffix
}
