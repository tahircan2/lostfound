terraform {
  required_version = ">= 1.10"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = "~> 5.0" }
    random  = { source = "hashicorp/random", version = "~> 3.6" }
  }
  backend "azurerm" {
    resource_group_name  = "rg-lostfound-ops"
    storage_account_name = "lostfoundtfiukyxn"
    container_name       = "tfstate"
    key                  = "azure.tfstate"
    use_azuread_auth     = true
  }
}

provider "azurerm" {
  features {}
  subscription_id                 = var.azure_subscription_id
  resource_provider_registrations = "none" # registered once in bootstrap
}

resource "azurerm_resource_group" "app" {
  name     = "rg-${var.project}"
  location = var.location
}

# SWA is only offered in a few regions and westeurope is closed for trial
# subscriptions, so it lives in eastus2. Content is served from the global edge anyway.
resource "azurerm_static_web_app" "web" {
  name                = "swa-${var.project}"
  resource_group_name = azurerm_resource_group.app.name
  location            = var.swa_location
  sku_tier            = "Free"
  sku_size            = "Free"

  lifecycle { ignore_changes = [repository_branch, repository_url] }
}

resource "random_string" "suffix" {
  length  = 5
  special = false
  upper   = false
}

resource "azurerm_cognitive_account" "vision" {
  name                  = "cv-${var.project}-${random_string.suffix.result}"
  resource_group_name   = azurerm_resource_group.app.name
  location              = azurerm_resource_group.app.location
  kind                  = "ComputerVision"
  sku_name              = "F0"
  custom_subdomain_name = "cv-${var.project}-${random_string.suffix.result}"
}
