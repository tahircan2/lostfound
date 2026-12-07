variable "project" {
  type    = string
  default = "lostfound"
}

variable "github_repo" {
  type        = string
  description = "owner/name of the GitHub repo allowed to deploy via OIDC"
  default     = "tahircan2/lostfound"
}

variable "aws_region" {
  type    = string
  default = "eu-central-1"
}

variable "azure_location" {
  type    = string
  default = "northeurope"
}

variable "azure_subscription_id" {
  type = string
}

variable "spa_redirect_uris" {
  type    = list(string)
  default = ["http://localhost:5173/", "https://nice-dune-01df9570f.3.azurestaticapps.net/"]
}

# GitHub issues immutable OIDC subjects (owner@id/repo@id) for this repo;
# read it with: gh api repos/OWNER/REPO/actions/oidc/customization/sub
variable "github_sub_prefix" {
  type    = string
  default = "repo:tahircan2@150054935/lostfound@1487055638"
}
