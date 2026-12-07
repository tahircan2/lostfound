# One-time bootstrap, applied from the laptop. Creates remote-state stores,
# CI identities (OIDC, no stored keys) and the Entra app registration.

terraform {
  required_version = ">= 1.10"
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 6.0" }
    azurerm = { source = "hashicorp/azurerm", version = "~> 5.0" }
    azuread = { source = "hashicorp/azuread", version = "~> 3.0" }
    random  = { source = "hashicorp/random", version = "~> 3.6" }
  }
}

provider "aws" {
  region = var.aws_region
  default_tags { tags = { project = var.project } }
}

provider "azurerm" {
  features {}
  subscription_id = var.azure_subscription_id
  # AzureRM 5.x registers nothing by default; register only what the project uses.
  resource_provider_registrations = "none"
  resource_providers_to_register = [
    "Microsoft.Web",
    "Microsoft.CognitiveServices",
    "Microsoft.Storage",
    "Microsoft.ManagedIdentity",
  ]
}

provider "azuread" {}

data "aws_caller_identity" "me" {}
data "azurerm_client_config" "me" {}
data "azuread_client_config" "me" {}

locals {
  gh_subjects = {
    main = "${var.github_sub_prefix}:ref:refs/heads/main"
    pr   = "${var.github_sub_prefix}:pull_request"
  }
}

# ---------- AWS: Terraform state bucket ----------
resource "aws_s3_bucket" "tfstate" {
  bucket = "${var.project}-tfstate-${data.aws_caller_identity.me.account_id}"
}

resource "aws_s3_bucket_versioning" "tfstate" {
  bucket = aws_s3_bucket.tfstate.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "tfstate" {
  bucket = aws_s3_bucket.tfstate.id
  rule {
    apply_server_side_encryption_by_default { sse_algorithm = "AES256" }
  }
}

resource "aws_s3_bucket_public_access_block" "tfstate" {
  bucket                  = aws_s3_bucket.tfstate.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# ---------- AWS: GitHub OIDC + deploy role ----------
resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

data "aws_iam_policy_document" "gh_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = [local.gh_subjects.main]
    }
  }
}

resource "aws_iam_role" "gh_deploy" {
  name               = "${var.project}-gh-deploy"
  assume_role_policy = data.aws_iam_policy_document.gh_trust.json
}

# PowerUser covers S3/Lambda/DynamoDB/API GW/Secrets Manager; IAM is limited below.
resource "aws_iam_role_policy_attachment" "gh_poweruser" {
  role       = aws_iam_role.gh_deploy.name
  policy_arn = "arn:aws:iam::aws:policy/PowerUserAccess"
}

data "aws_iam_policy_document" "gh_iam" {
  statement {
    sid = "ProjectRolesOnly"
    actions = [
      "iam:CreateRole", "iam:DeleteRole", "iam:GetRole", "iam:UpdateRole",
      "iam:TagRole", "iam:UntagRole", "iam:UpdateAssumeRolePolicy",
      "iam:PutRolePolicy", "iam:GetRolePolicy", "iam:DeleteRolePolicy",
      "iam:ListRolePolicies", "iam:ListAttachedRolePolicies",
      "iam:AttachRolePolicy", "iam:DetachRolePolicy",
      "iam:ListInstanceProfilesForRole", "iam:PassRole",
    ]
    resources = ["arn:aws:iam::${data.aws_caller_identity.me.account_id}:role/${var.project}-*"]
  }
}

resource "aws_iam_role_policy" "gh_iam" {
  name   = "project-iam"
  role   = aws_iam_role.gh_deploy.id
  policy = data.aws_iam_policy_document.gh_iam.json
}

resource "aws_s3_bucket_policy" "tfstate_tls" {
  bucket = aws_s3_bucket.tfstate.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "DenyInsecureTransport"
      Effect    = "Deny"
      Principal = "*"
      Action    = "s3:*"
      Resource  = [aws_s3_bucket.tfstate.arn, "${aws_s3_bucket.tfstate.arn}/*"]
      Condition = { Bool = { "aws:SecureTransport" = "false" } }
    }]
  })
  depends_on = [aws_s3_bucket_public_access_block.tfstate]
}

# ---------- AWS: read-only plan role for pull requests ----------
# PR code is untrusted until merged, so PR runs can read and plan but never change anything.
data "aws_iam_policy_document" "gh_plan_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = [local.gh_subjects.pr]
    }
  }
}

resource "aws_iam_role" "gh_plan" {
  name               = "${var.project}-gh-plan"
  assume_role_policy = data.aws_iam_policy_document.gh_plan_trust.json
}

resource "aws_iam_role_policy_attachment" "gh_plan_readonly" {
  role       = aws_iam_role.gh_plan.name
  policy_arn = "arn:aws:iam::aws:policy/ReadOnlyAccess"
}

# ReadOnlyAccess excludes secret values; refreshing the Vision secret version needs it.
resource "aws_iam_role_policy" "gh_plan_secret" {
  name = "project-secret-read"
  role = aws_iam_role.gh_plan.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["secretsmanager:GetSecretValue"]
      Resource = "arn:aws:secretsmanager:${var.aws_region}:${data.aws_caller_identity.me.account_id}:secret:${var.project}/*"
    }]
  })
}

# ---------- Azure: state storage ----------
resource "azurerm_resource_group" "ops" {
  name     = "rg-${var.project}-ops"
  location = var.azure_location
}

resource "random_string" "sa" {
  length  = 6
  special = false
  upper   = false
}

resource "azurerm_storage_account" "tfstate" {
  name                            = "${replace(var.project, "-", "")}tf${random_string.sa.result}"
  resource_group_name             = azurerm_resource_group.ops.name
  location                        = azurerm_resource_group.ops.location
  account_tier                    = "Standard"
  account_replication_type        = "LRS"
  min_tls_version                 = "TLS1_2"
  allow_nested_items_to_be_public = false
  shared_access_key_enabled       = false # Entra-only access, no account keys
  blob_properties { versioning_enabled = true }
}

resource "azurerm_storage_container" "tfstate" {
  name               = "tfstate"
  storage_account_id = azurerm_storage_account.tfstate.id
}

resource "azurerm_role_assignment" "me_state" {
  scope                = azurerm_storage_account.tfstate.id
  role_definition_name = "Storage Blob Data Contributor"
  principal_id         = data.azurerm_client_config.me.object_id
}

# ---------- Azure: GitHub OIDC identity ----------
resource "azurerm_user_assigned_identity" "gh" {
  name                = "id-${var.project}-gh"
  resource_group_name = azurerm_resource_group.ops.name
  location            = azurerm_resource_group.ops.location
}

resource "azurerm_federated_identity_credential" "gh" {
  name                      = "github-main"
  user_assigned_identity_id = azurerm_user_assigned_identity.gh.id
  issuer                    = "https://token.actions.githubusercontent.com"
  audience                  = ["api://AzureADTokenExchange"]
  subject                   = local.gh_subjects.main
}

resource "azurerm_role_assignment" "gh_contrib" {
  scope                = "/subscriptions/${var.azure_subscription_id}"
  role_definition_name = "Contributor"
  principal_id         = azurerm_user_assigned_identity.gh.principal_id
}

resource "azurerm_role_assignment" "gh_state" {
  scope                = azurerm_storage_account.tfstate.id
  role_definition_name = "Storage Blob Data Contributor"
  principal_id         = azurerm_user_assigned_identity.gh.principal_id
}

# ---------- Azure: read-only plan identity for pull requests ----------
resource "azurerm_user_assigned_identity" "gh_plan" {
  name                = "id-${var.project}-gh-plan"
  resource_group_name = azurerm_resource_group.ops.name
  location            = azurerm_resource_group.ops.location
}

resource "azurerm_federated_identity_credential" "gh_plan" {
  name                      = "github-pr"
  user_assigned_identity_id = azurerm_user_assigned_identity.gh_plan.id
  issuer                    = "https://token.actions.githubusercontent.com"
  audience                  = ["api://AzureADTokenExchange"]
  subject                   = local.gh_subjects.pr
}

# Reader plus the key/settings list actions the azurerm provider calls while refreshing.
resource "azurerm_role_definition" "plan" {
  name  = "${var.project}-plan-reader"
  scope = "/subscriptions/${var.azure_subscription_id}"
  permissions {
    actions = [
      "*/read",
      "Microsoft.CognitiveServices/accounts/listKeys/action",
      "Microsoft.Web/staticSites/listSecrets/action",
      "Microsoft.Web/staticSites/listAppSettings/action",
    ]
  }
  assignable_scopes = ["/subscriptions/${var.azure_subscription_id}"]
}

resource "azurerm_role_assignment" "gh_plan_read" {
  scope              = "/subscriptions/${var.azure_subscription_id}"
  role_definition_id = azurerm_role_definition.plan.role_definition_resource_id
  principal_id       = azurerm_user_assigned_identity.gh_plan.principal_id
}

resource "azurerm_role_assignment" "gh_plan_state" {
  scope                = azurerm_storage_account.tfstate.id
  role_definition_name = "Storage Blob Data Reader"
  principal_id         = azurerm_user_assigned_identity.gh_plan.principal_id
}

# ---------- Entra: app registration (SPA + API scope) ----------
resource "random_uuid" "scope" {}

resource "azuread_application" "app" {
  display_name     = var.project
  owners           = [data.azuread_client_config.me.object_id]
  sign_in_audience = "AzureADMyOrg"

  single_page_application {
    redirect_uris = var.spa_redirect_uris
  }

  api {
    # v2 tokens: issuer .../v2.0 and aud = client id, which the API Gateway JWT authorizer expects.
    requested_access_token_version = 2
    oauth2_permission_scope {
      id                         = random_uuid.scope.result
      value                      = "access_as_user"
      type                       = "User"
      enabled                    = true
      admin_consent_display_name = "Access ${var.project} API"
      admin_consent_description  = "Lets the web app call the ${var.project} API as the signed-in user."
      user_consent_display_name  = "Access ${var.project} API"
      user_consent_description   = "Lets the web app call the ${var.project} API for you."
    }
  }

  lifecycle { ignore_changes = [identifier_uris] }
}

resource "azuread_application_identifier_uri" "app" {
  application_id = azuread_application.app.id
  identifier_uri = "api://${azuread_application.app.client_id}"
}

resource "azuread_service_principal" "app" {
  client_id = azuread_application.app.client_id
  owners    = [data.azuread_client_config.me.object_id]
}

moved {
  from = azurerm_federated_identity_credential.gh["main"]
  to   = azurerm_federated_identity_credential.gh
}
