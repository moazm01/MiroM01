data "archive_file" "smoke_hook" {
  type        = "zip"
  source_file = "${path.module}/src/smoke_hook.py"
  output_path = "${path.module}/.build/smoke_hook.zip"
}

data "archive_file" "notifier" {
  type        = "zip"
  source_file = "${path.module}/src/notifier.py"
  output_path = "${path.module}/.build/notifier.zip"
}

data "aws_iam_policy_document" "lambda_assume" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

# --- smoke-hook Lambda (CodeDeploy AfterAllowTestTraffic) ---
resource "aws_iam_role" "smoke_hook" {
  name               = "${var.name_prefix}-smoke-hook-role"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
  tags               = var.tags
}

resource "aws_iam_role_policy_attachment" "smoke_hook_logs" {
  role       = aws_iam_role.smoke_hook.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

data "aws_iam_policy_document" "smoke_hook_cd" {
  statement {
    effect    = "Allow"
    actions   = ["codedeploy:PutLifecycleEventHookExecutionStatus"]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "smoke_hook_cd" {
  name   = "${var.name_prefix}-smoke-hook-codedeploy"
  role   = aws_iam_role.smoke_hook.id
  policy = data.aws_iam_policy_document.smoke_hook_cd.json
}

resource "aws_cloudwatch_log_group" "smoke_hook" {
  name              = "/aws/lambda/${var.name_prefix}-smoke-hook"
  retention_in_days = 7
  tags              = var.tags
}

resource "aws_lambda_function" "smoke_hook" {
  function_name    = "${var.name_prefix}-smoke-hook"
  role             = aws_iam_role.smoke_hook.arn
  runtime          = "python3.12"
  handler          = "smoke_hook.handler"
  filename         = data.archive_file.smoke_hook.output_path
  source_code_hash = data.archive_file.smoke_hook.output_base64sha256
  timeout          = 30
  memory_size      = 128

  environment {
    variables = {
      TEST_URL = var.test_url
    }
  }

  depends_on = [aws_cloudwatch_log_group.smoke_hook]
  tags       = var.tags
}

# --- notifier Lambda (EventBridge -> CloudWatch logs + optional Discord) ---
resource "aws_iam_role" "notifier" {
  name               = "${var.name_prefix}-notifier-role"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
  tags               = var.tags
}

resource "aws_iam_role_policy_attachment" "notifier_logs" {
  role       = aws_iam_role.notifier.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_cloudwatch_log_group" "notifier" {
  name              = "/aws/lambda/${var.name_prefix}-notifier"
  retention_in_days = 7
  tags              = var.tags
}

resource "aws_lambda_function" "notifier" {
  function_name    = "${var.name_prefix}-notifier"
  role             = aws_iam_role.notifier.arn
  runtime          = "python3.12"
  handler          = "notifier.handler"
  filename         = data.archive_file.notifier.output_path
  source_code_hash = data.archive_file.notifier.output_base64sha256
  timeout          = 15
  memory_size      = 128

  environment {
    variables = {
      DISCORD_WEBHOOK_URL = var.discord_webhook_url
    }
  }

  depends_on = [aws_cloudwatch_log_group.notifier]
  tags       = var.tags
}

# EventBridge rule: CodeDeploy deployment state changes
resource "aws_cloudwatch_event_rule" "codedeploy_events" {
  name        = "${var.name_prefix}-codedeploy-events"
  description = "Captures CodeDeploy deployment start, success, failure, and rollback events"

  event_pattern = jsonencode({
    source      = ["aws.codedeploy"]
    detail-type = ["CodeDeploy Deployment State-change Notification"]
    detail = {
      application = [var.codedeploy_app_name]
    }
  })

  tags = var.tags
}

resource "aws_cloudwatch_event_target" "codedeploy_notifier" {
  rule = aws_cloudwatch_event_rule.codedeploy_events.name
  arn  = aws_lambda_function.notifier.arn
}

resource "aws_lambda_permission" "allow_eventbridge_cd" {
  statement_id  = "AllowExecutionFromEventBridgeCodeDeploy"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.notifier.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.codedeploy_events.arn
}

# EventBridge rule: CloudWatch Alarm state changes
resource "aws_cloudwatch_event_rule" "alarm_events" {
  name        = "${var.name_prefix}-alarm-events"
  description = "Captures CloudWatch alarm transitions for MiroM01"

  event_pattern = jsonencode({
    source      = ["aws.cloudwatch"]
    detail-type = ["CloudWatch Alarm State Change"]
    detail = {
      alarmName = [{ prefix = "${var.name_prefix}-" }]
    }
  })

  tags = var.tags
}

resource "aws_cloudwatch_event_target" "alarm_notifier" {
  rule = aws_cloudwatch_event_rule.alarm_events.name
  arn  = aws_lambda_function.notifier.arn
}

resource "aws_lambda_permission" "allow_eventbridge_alarm" {
  statement_id  = "AllowExecutionFromEventBridgeAlarms"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.notifier.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.alarm_events.arn
}
