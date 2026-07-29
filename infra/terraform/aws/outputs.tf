output "ecr_repository_url" { value = aws_ecr_repository.api.repository_url }
output "ecs_cluster_name" { value = aws_ecs_cluster.main.name }
output "task_definition_arn" { value = aws_ecs_task_definition.api.arn }
output "api_endpoint" {
  value = length(aws_route53_record.api) > 0 ? "https://${var.api_hostname}" : null
}
