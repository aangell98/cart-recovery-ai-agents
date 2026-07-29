locals {
  cpu    = var.profile == "parity" ? 1024 : 256
  memory = var.profile == "parity" ? 2048 : 512
}

resource "aws_ecr_repository" "api" {
  name                 = "${var.name_prefix}/api"
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_ecs_cluster" "main" {
  name = "${var.name_prefix}-cluster"
}

data "aws_iam_policy_document" "task_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "execution" {
  name               = "${var.name_prefix}-execution"
  assume_role_policy = data.aws_iam_policy_document.task_assume.json
}

resource "aws_iam_role_policy_attachment" "execution" {
  role       = aws_iam_role.execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_iam_role" "task" {
  name               = "${var.name_prefix}-task"
  assume_role_policy = data.aws_iam_policy_document.task_assume.json
}

resource "aws_iam_role_policy" "bedrock" {
  name = "bedrock-invoke"
  role = aws_iam_role.task.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"]
      Resource = "*"
    }]
  })
}

resource "aws_secretsmanager_secret" "gateway_token" {
  count = var.messaging_gateway_token != null && var.messaging_gateway_token != "" ? 1 : 0
  name  = "${var.name_prefix}/public-messaging-gateway-token"
}

resource "aws_secretsmanager_secret_version" "gateway_token" {
  count         = length(aws_secretsmanager_secret.gateway_token)
  secret_id     = aws_secretsmanager_secret.gateway_token[0].id
  secret_string = var.messaging_gateway_token
}

resource "aws_iam_role_policy" "gateway_secret" {
  count = length(aws_secretsmanager_secret.gateway_token)
  name  = "gateway-token-read"
  role  = aws_iam_role.execution.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["secretsmanager:GetSecretValue"]
      Resource = aws_secretsmanager_secret.gateway_token[0].arn
    }]
  })
}

resource "aws_ecs_task_definition" "api" {
  family                   = "${var.name_prefix}-api"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = local.cpu
  memory                   = local.memory
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn
  container_definitions = jsonencode([{
    name      = "api"
    image     = var.container_image
    essential = true
    portMappings = [{
      containerPort = 8000
    }]
    environment = [{
      name  = "AI_PROVIDER"
      value = "bedrock"
      }, {
      name  = "AWS_REGION"
      value = var.region
      }, {
      name  = "BEDROCK_MODEL_ID"
      value = var.bedrock_model_id
      }, {
      name  = "FRONTEND_URL"
      value = var.frontend_origin
    }]
    secrets = length(aws_secretsmanager_secret.gateway_token) > 0 ? [{
      name      = "PUBLIC_MESSAGING_GATEWAY_TOKEN"
      valueFrom = aws_secretsmanager_secret.gateway_token[0].arn
    }] : []
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = "/ecs/${var.name_prefix}"
        awslogs-region        = var.region
        awslogs-stream-prefix = "api"
      }
    }
  }])
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/ecs/${var.name_prefix}"
  retention_in_days = var.profile == "parity" ? 30 : 7
}

locals {
  create_alb = var.vpc_id != "" && length(var.alb_subnet_ids) > 0 && var.acm_certificate_arn != ""
  create_dns = local.create_alb && var.api_hostname != "" && var.route53_zone_id != ""
}

resource "aws_lb" "api" {
  count              = local.create_alb ? 1 : 0
  name               = substr("${var.name_prefix}-api", 0, 32)
  internal           = false
  load_balancer_type = "application"
  security_groups    = var.alb_security_group_ids
  subnets            = var.alb_subnet_ids
}

resource "aws_lb_target_group" "api" {
  count       = local.create_alb ? 1 : 0
  name        = substr("${var.name_prefix}-api", 0, 32)
  port        = 8000
  protocol    = "HTTP"
  target_type = "ip"
  vpc_id      = var.vpc_id
  health_check {
    path = "/api/health"
  }
}

resource "aws_lb_listener" "api" {
  count             = local.create_alb ? 1 : 0
  load_balancer_arn = aws_lb.api[0].arn
  port              = 80
  protocol          = "HTTP"
  default_action {
    type = "redirect"
    redirect {
      port        = "443"
      protocol    = "HTTPS"
      status_code = "HTTP_301"
    }
  }
}

resource "aws_lb_listener" "api_https" {
  count             = local.create_alb ? 1 : 0
  load_balancer_arn = aws_lb.api[0].arn
  port              = 443
  protocol          = "HTTPS"
  certificate_arn   = var.acm_certificate_arn
  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api[0].arn
  }
}

resource "aws_route53_record" "api" {
  count   = local.create_dns ? 1 : 0
  zone_id = var.route53_zone_id
  name    = var.api_hostname
  type    = "A"
  alias {
    name                   = aws_lb.api[0].dns_name
    zone_id                = aws_lb.api[0].zone_id
    evaluate_target_health = true
  }
}

resource "aws_ecs_service" "api" {
  count           = length(var.subnet_ids) > 0 ? 1 : 0
  name            = "${var.name_prefix}-api"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.api.arn
  desired_count   = var.profile == "parity" ? 2 : 1
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = var.subnet_ids
    security_groups  = var.security_group_ids
    assign_public_ip = false
  }

  dynamic "load_balancer" {
    for_each = local.create_alb ? [1] : []
    content {
      target_group_arn = aws_lb_target_group.api[0].arn
      container_name   = "api"
      container_port   = 8000
    }
  }

  depends_on = [aws_lb_listener.api_https]
}
