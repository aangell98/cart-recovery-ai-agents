variable "name_prefix" {
  type = string
}

variable "region" {
  type = string
}

variable "profile" {
  type    = string
  default = "economy"
  validation {
    condition     = contains(["economy", "parity"], var.profile)
    error_message = "profile must be economy or parity."
  }
}

variable "container_image" {
  type = string
}

variable "bedrock_model_id" {
  type = string
}

variable "frontend_origin" {
  type = string
}

variable "subnet_ids" {
  type    = list(string)
  default = []
}

variable "security_group_ids" {
  type    = list(string)
  default = []
}

variable "vpc_id" {
  type    = string
  default = ""
}

variable "alb_subnet_ids" {
  type    = list(string)
  default = []
}

variable "alb_security_group_ids" {
  type    = list(string)
  default = []
}

variable "acm_certificate_arn" {
  type    = string
  default = ""
}

variable "api_hostname" {
  type    = string
  default = ""
}

variable "route53_zone_id" {
  type    = string
  default = ""
}

variable "messaging_gateway_token" {
  type      = string
  default   = null
  nullable  = true
  sensitive = true
}
