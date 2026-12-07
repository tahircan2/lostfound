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
  type = list(string)
  # The SWA hostname is added after Faz 2 creates it.
  default = ["http://localhost:5173/"]
}
