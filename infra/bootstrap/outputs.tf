# None of these are secrets; they go into GitHub repo *variables*.
output "AWS_ROLE_ARN" { value = aws_iam_role.gh_deploy.arn }
output "AWS_STATE_BUCKET" { value = aws_s3_bucket.tfstate.bucket }
output "AZURE_CLIENT_ID" { value = azurerm_user_assigned_identity.gh.client_id }
output "AZURE_TENANT_ID" { value = data.azurerm_client_config.me.tenant_id }
output "AZURE_SUBSCRIPTION_ID" { value = var.azure_subscription_id }
output "AZURE_STATE_ACCOUNT" { value = azurerm_storage_account.tfstate.name }
output "AZURE_STATE_RG" { value = azurerm_resource_group.ops.name }
output "ENTRA_APP_CLIENT_ID" { value = azuread_application.app.client_id }
output "ENTRA_API_SCOPE" { value = "api://${azuread_application.app.client_id}/access_as_user" }
output "AWS_PLAN_ROLE_ARN" { value = aws_iam_role.gh_plan.arn }
output "AZURE_PLAN_CLIENT_ID" { value = azurerm_user_assigned_identity.gh_plan.client_id }
