# Acceptance evidence

Command outputs captured on 2026-12-07 against the live deployment. Console screenshots and the video cover the rest.

| Check | Status | Evidence |
|---|---|---|
| Budget alerts in both clouds | ✅ | [AWS](screenshots/aws-budgets.jpg) ($5 monthly + $1 zero-spend), [Azure](screenshots/azure-budget.jpg) ($5 monthly) |
| Entra sign-in; API rejects calls without a token | ✅ | below |
| Feature that writes/reads DynamoDB | ✅ | post an item → board lists it (video) |
| Upload → processor Lambda → tags on screen | ✅ | below |
| S3 bucket not public | ✅ | below |
| Secret only in Secrets Manager; gitleaks clean | ✅ | below |
| GA4 `upload_photo` in Realtime | ✅ | [Realtime report](screenshots/ga4-realtime.jpg), property `lostfound` (`G-QJQB02524V`) |
| Plan on PR, deploy on merge | ✅ | [PR #1](https://github.com/tahircan2/lostfound/pull/1), [deploy run](https://github.com/tahircan2/lostfound/actions/runs/47841547663) |
| Everything in Terraform; manual steps in README | ✅ | `infra/`, README "Done by hand" |
| Real cost screenshot | ✅ | [AWS](screenshots/aws-cost.jpg) USD 0.00, [Azure](screenshots/azure-cost.jpg) < $0.01 |
| Demo video | ✅ | https://youtu.be/DTFLhHguCTI |
| Destroy | after recording | `terraform destroy` aws → azure → bootstrap (README, Deploy step 4) |

## API without a token

```
$ curl -s -o /dev/null -w "%{http_code}\n" https://nnu7pdjqff.execute-api.eu-central-1.amazonaws.com/items
401
```

## Processor Lambda (S3 event → Azure AI Vision → DynamoDB)

CloudWatch log group `/aws/lambda/lostfound-processor`:

```
de60a546-…: ['accessory', 'eyewear', 'laptop', 'indoor', 'computer', 'glasses', 'table', 'vision care']
6872b1ba-…: ['indoor', 'furniture', 'textile']
0d3008e9-…: ['indoor', 'electronic device', 'cable', 'electronics', 'gadget', 'floor', 'computer', 'peripheral']
```

## Uploads bucket is private

```
$ aws s3api get-public-access-block --bucket lostfound-uploads-553270075178
BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: true, RestrictPublicBuckets: true
```

The bucket policy also denies any request that does not use TLS. Photos are uploaded with a presigned POST that limits size (5 MB) and content type, and they are read with presigned GETs that expire after 5 minutes.

## Secrets

- Azure AI Vision key: only in AWS Secrets Manager (`lostfound/vision-key`), read by the processor role at runtime.
- No cloud access keys in GitHub: both workflows sign in with OIDC. PRs use read-only identities.
- The SWA deploy token is fetched during each deploy run, masked in the log and never stored.
- gitleaks on PR #1: `no leaks found`.

## Pipeline

- PR #1: `checks` (gitleaks, ruff, pytest, web build) and `plan` (read-only identities) passed; the plan summary was posted as a PR comment (`azure: No changes`, `aws: 3 to change`).
- Merge to main → `deploy`: `apply azure` 0 changed, `apply aws` 3 changed, SWA `Deployment Complete`, 2 min 13 s.

## Analytics

Posting an item sends `upload_photo` with `item_kind` and `file_type` parameters (`web/src/PostDialog.jsx`). The hit (`en=upload_photo&ep.item_kind=found&ep.file_type=image/jpeg`) showed up in the GA4 Realtime report of the `lostfound` property within a minute.
