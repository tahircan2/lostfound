output "api_url" { value = aws_apigatewayv2_api.http.api_endpoint }
output "uploads_bucket" { value = aws_s3_bucket.uploads.bucket }
output "items_table" { value = aws_dynamodb_table.items.name }
