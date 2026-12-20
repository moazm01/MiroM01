resource "aws_lb" "main" {
  name               = "${var.name_prefix}-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [var.alb_sg_id]
  subnets            = var.public_subnet_ids

  drop_invalid_header_fields = true
  idle_timeout               = 120

  tags = merge(var.tags, {
    Name = "${var.name_prefix}-alb"
  })
}

resource "aws_lb_target_group" "web_blue" {
  name                 = "${var.name_prefix}-web-blue"
  port                 = 3100
  protocol             = "HTTP"
  vpc_id               = var.vpc_id
  target_type          = "ip"
  deregistration_delay = 15

  health_check {
    enabled             = true
    path                = "/api/health"
    protocol            = "HTTP"
    matcher             = "200"
    interval            = 15
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 2
  }

  tags = merge(var.tags, {
    Name = "${var.name_prefix}-web-blue"
  })
}

resource "aws_lb_target_group" "web_green" {
  name                 = "${var.name_prefix}-web-green"
  port                 = 3100
  protocol             = "HTTP"
  vpc_id               = var.vpc_id
  target_type          = "ip"
  deregistration_delay = 15

  health_check {
    enabled             = true
    path                = "/api/health"
    protocol            = "HTTP"
    matcher             = "200"
    interval            = 15
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 2
  }

  tags = merge(var.tags, {
    Name = "${var.name_prefix}-web-green"
  })
}

# Single-writer stateful API target group (SQLite safe fallback for 20% web canary)
resource "aws_lb_target_group" "api" {
  name                 = "${var.name_prefix}-api-tg"
  port                 = 3101
  protocol             = "HTTP"
  vpc_id               = var.vpc_id
  target_type          = "ip"
  deregistration_delay = 15

  stickiness {
    enabled         = true
    type            = "lb_cookie"
    cookie_duration = 3600
  }

  health_check {
    enabled             = true
    path                = "/readyz"
    protocol            = "HTTP"
    matcher             = "200"
    interval            = 15
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 2
  }

  tags = merge(var.tags, {
    Name = "${var.name_prefix}-api-tg"
  })
}

# Production listener (:80) with weighted forward + sticky canary so users stay on one version during bake
resource "aws_lb_listener" "prod" {
  load_balancer_arn = aws_lb.main.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type = "forward"

    forward {
      target_group {
        arn    = aws_lb_target_group.web_blue.arn
        weight = 100
      }
      target_group {
        arn    = aws_lb_target_group.web_green.arn
        weight = 0
      }
      stickiness {
        enabled  = true
        duration = var.canary_stickiness_seconds
      }
    }
  }

  lifecycle {
    ignore_changes = [default_action]
  }

  tags = merge(var.tags, {
    Name = "${var.name_prefix}-prod-listener"
  })
}

# Pre-traffic test listener (:8080) -> green only (0% real users) for CodeDeploy AfterAllowTestTraffic hook
resource "aws_lb_listener" "test" {
  load_balancer_arn = aws_lb.main.arn
  port              = 8080
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.web_green.arn
  }

  lifecycle {
    ignore_changes = [default_action]
  }

  tags = merge(var.tags, {
    Name = "${var.name_prefix}-test-listener"
  })
}

# API / WebSocket path routing (max 5 path patterns per ALB rule)
resource "aws_lb_listener_rule" "prod_api_1" {
  listener_arn = aws_lb_listener.prod.arn
  priority     = 10

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }

  condition {
    path_pattern {
      values = ["/api/boards*", "/api/users*", "/api/workspaces*", "/api/session*", "/api/spaces*"]
    }
  }
}

resource "aws_lb_listener_rule" "prod_api_2" {
  listener_arn = aws_lb_listener.prod.arn
  priority     = 11

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }

  condition {
    path_pattern {
      values = ["/api/search*", "/api/blueprints*", "/api/trash*", "/api/assets*", "/api/backup*"]
    }
  }
}

resource "aws_lb_listener_rule" "prod_api_3" {
  listener_arn = aws_lb_listener.prod.arn
  priority     = 12

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }

  condition {
    path_pattern {
      values = ["/healthz", "/readyz", "/metrics", "/ws"]
    }
  }
}

resource "aws_lb_listener_rule" "test_api_1" {
  listener_arn = aws_lb_listener.test.arn
  priority     = 20

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }

  condition {
    path_pattern {
      values = ["/api/boards*", "/api/users*", "/api/workspaces*", "/api/session*", "/api/spaces*"]
    }
  }
}

resource "aws_lb_listener_rule" "test_api_2" {
  listener_arn = aws_lb_listener.test.arn
  priority     = 21

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }

  condition {
    path_pattern {
      values = ["/api/search*", "/api/blueprints*", "/api/trash*", "/api/assets*", "/api/backup*"]
    }
  }
}

resource "aws_lb_listener_rule" "test_api_3" {
  listener_arn = aws_lb_listener.test.arn
  priority     = 22

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }

  condition {
    path_pattern {
      values = ["/healthz", "/readyz", "/metrics", "/ws"]
    }
  }
}
