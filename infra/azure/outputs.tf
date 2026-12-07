output "swa_hostname" { value = azurerm_static_web_app.web.default_host_name }
output "swa_name" { value = azurerm_static_web_app.web.name }
output "resource_group" { value = azurerm_resource_group.app.name }
output "vision_endpoint" { value = azurerm_cognitive_account.vision.endpoint }

# Read by the AWS stack and stored in Secrets Manager; never printed.
output "vision_key" {
  value     = azurerm_cognitive_account.vision.primary_access_key
  sensitive = true
}
