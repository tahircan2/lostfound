terraform {
  required_version = ">= 1.10"
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 6.0" }
    archive = { source = "hashicorp/archive", version = "~> 2.7" }
  }
  backend "s3" {
    bucket       = "lostfound-tfstate-553270075178"
    key          = "aws/terraform.tfstate"
    region       = "eu-central-1"
    use_lockfile = true
    encrypt      = true
  }
}

provider "aws" {
  region = var.region
  default_tags { tags = { project = var.project } }
}

# Cross-cloud: tenant/app ids come from the bootstrap stack, the Vision
# endpoint/key and the site URL from the Azure stack's state.
data "terraform_remote_state" "bootstrap" {
  backend = "s3"
  config = {
    bucket = "lostfound-tfstate-553270075178"
    key    = "bootstrap/terraform.tfstate"
    region = "eu-central-1"
  }
}

data "terraform_remote_state" "azure" {
  backend = "azurerm"
  config = {
    resource_group_name  = "rg-lostfound-ops"
    storage_account_name = "lostfoundtfiukyxn"
    container_name       = "tfstate"
    key                  = "azure.tfstate"
    use_azuread_auth     = true
  }
}

locals {
  boot    = data.terraform_remote_state.bootstrap.outputs
  az      = data.terraform_remote_state.azure.outputs
  origins = ["https://${local.az.swa_hostname}", "http://localhost:5173"]
}

data "aws_caller_identity" "me" {}
