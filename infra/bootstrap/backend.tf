# After the first local apply: rename to backend.tf, put the bucket output in,
# then `terraform init -migrate-state`. The bucket is created by this stack,
# so it cannot be the backend on the very first run.
terraform {
  backend "s3" {
    bucket       = "lostfound-tfstate-553270075178"
    key          = "bootstrap/terraform.tfstate"
    region       = "eu-central-1"
    use_lockfile = true
    encrypt      = true
  }
}
