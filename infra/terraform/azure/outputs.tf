output "api_url" { value = "https://${azurerm_container_app.api.ingress[0].fqdn}" }
output "static_web_app_default_hostname" { value = azurerm_static_web_app.web.default_host_name }
output "api_user_assigned_identity_client_id" { value = azurerm_user_assigned_identity.api.client_id }
output "acr_login_server" { value = azurerm_container_registry.main.login_server }
