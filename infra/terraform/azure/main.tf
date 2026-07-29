locals {
  parity = var.profile == "parity"
  cpu    = local.parity ? 1 : 0.25
  memory = local.parity ? "2Gi" : "0.5Gi"
  common_tags = merge(var.tags, {
    workload = "cart-recovery"
    profile  = var.profile
    topology = var.topology
  })
  secrets = {
    apim_subscription_key          = var.apim_subscription_key
    openai_compat_api_key          = var.openai_compat_api_key
    public_messaging_gateway_token = var.messaging_gateway_token
  }
  active_secrets = {
    for key, value in local.secrets : key => value if value != null && value != ""
  }
}

resource "azurerm_resource_group" "main" {
  name     = "rg-${var.name_prefix}"
  location = var.location
  tags     = local.common_tags
}

resource "azurerm_log_analytics_workspace" "main" {
  name                = "log-${var.name_prefix}"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  sku                 = "PerGB2018"
  retention_in_days   = 30
  tags                = local.common_tags
}

resource "azurerm_user_assigned_identity" "api" {
  name                = "id-${var.name_prefix}-api"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  tags                = local.common_tags
}

resource "azurerm_container_registry" "main" {
  name                = substr(replace("${var.name_prefix}acr", "/[^0-9A-Za-z]/", ""), 0, 50)
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  sku                 = local.parity ? "Standard" : "Basic"
  admin_enabled       = false
  tags                = local.common_tags
}

resource "azurerm_role_assignment" "api_pull" {
  scope                = azurerm_container_registry.main.id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_user_assigned_identity.api.principal_id
}

resource "azurerm_role_assignment" "api_openai" {
  count                = var.azure_openai_resource_id == null ? 0 : 1
  scope                = var.azure_openai_resource_id
  role_definition_name = "Cognitive Services OpenAI User"
  principal_id         = azurerm_user_assigned_identity.api.principal_id
}

resource "azurerm_container_app_environment" "main" {
  count                      = var.shared_container_app_environment_id == null ? 1 : 0
  name                       = "cae-${var.name_prefix}"
  location                   = azurerm_resource_group.main.location
  resource_group_name        = azurerm_resource_group.main.name
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id
  tags                       = local.common_tags
}

locals {
  environment_id = coalesce(var.shared_container_app_environment_id, one(azurerm_container_app_environment.main[*].id))
}

resource "azurerm_container_app" "api" {
  name                         = "ca-${var.name_prefix}-api"
  container_app_environment_id = local.environment_id
  resource_group_name          = azurerm_resource_group.main.name
  revision_mode                = "Single"
  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.api.id]
  }

  registry {
    server   = azurerm_container_registry.main.login_server
    identity = azurerm_user_assigned_identity.api.id
  }

  dynamic "secret" {
    for_each = local.active_secrets
    content {
      name  = replace(secret.key, "_", "-")
      value = secret.value
    }
  }

  ingress {
    external_enabled = true
    target_port      = 8000
    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }

  template {
    container {
      name   = "api"
      image  = var.container_image
      cpu    = local.cpu
      memory = local.memory

      env {
        name  = "AI_PROVIDER"
        value = var.ai_provider
      }
      env {
        name  = "AZURE_AUTH_MODE"
        value = "managed-identity"
      }
      env {
        name  = "AZURE_CLIENT_ID"
        value = azurerm_user_assigned_identity.api.client_id
      }
      env {
        name  = "AZURE_OPENAI_ENDPOINT"
        value = var.azure_openai_endpoint
      }
      env {
        name  = "AZURE_OPENAI_DEPLOYMENT"
        value = var.azure_openai_deployment
      }
      env {
        name  = "USE_APIM_GATEWAY"
        value = var.apim_gateway_url != "" ? "true" : "false"
      }
      env {
        name  = "APIM_GATEWAY_URL"
        value = var.apim_gateway_url
      }
      env {
        name  = "FRONTEND_URL"
        value = var.frontend_origin
      }
      env {
        name  = "PUBLIC_BASE_URL"
        value = var.public_base_url
      }
      dynamic "env" {
        for_each = local.active_secrets
        content {
          name        = upper(replace(env.key, "-", "_"))
          secret_name = replace(env.key, "_", "-")
        }
      }
    }

    min_replicas = local.parity ? 1 : 0
    max_replicas = local.parity ? 10 : 2
  }

  tags = local.common_tags
}

resource "azurerm_static_web_app" "web" {
  name                = "swa-${var.name_prefix}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  sku_tier            = var.static_web_app_sku_tier
  sku_size            = var.static_web_app_sku_size
  tags                = local.common_tags
}
