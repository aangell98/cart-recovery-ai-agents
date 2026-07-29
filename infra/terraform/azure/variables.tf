variable "name_prefix" {
  type = string
}

variable "location" {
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

variable "topology" {
  type    = string
  default = "standalone"
  validation {
    condition     = contains(["standalone", "shared"], var.topology)
    error_message = "topology must be standalone or shared."
  }
}

variable "shared_container_app_environment_id" {
  type     = string
  default  = null
  nullable = true
}

variable "azure_openai_resource_id" {
  type        = string
  default     = null
  nullable    = true
  description = "Existing Azure OpenAI resource scope for the API managed identity."
}

variable "container_image" {
  type    = string
  default = "mcr.microsoft.com/azuredocs/containerapps-helloworld:latest"
}

variable "ai_provider" {
  type    = string
  default = "azure-openai"
}

variable "azure_openai_endpoint" {
  type    = string
  default = ""
}

variable "azure_openai_deployment" {
  type    = string
  default = ""
}

variable "apim_gateway_url" {
  type    = string
  default = ""
}

variable "frontend_origin" {
  type    = string
  default = ""
}

variable "public_base_url" {
  type    = string
  default = ""
}

variable "apim_subscription_key" {
  type      = string
  default   = null
  nullable  = true
  sensitive = true
}

variable "openai_compat_api_key" {
  type      = string
  default   = null
  nullable  = true
  sensitive = true
}

variable "messaging_gateway_token" {
  type      = string
  default   = null
  nullable  = true
  sensitive = true
}

variable "static_web_app_sku_tier" {
  type    = string
  default = "Free"
}

variable "static_web_app_sku_size" {
  type    = string
  default = "Free"
}

variable "tags" {
  type    = map(string)
  default = {}
}
