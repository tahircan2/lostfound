"""Runs on S3 ObjectCreated: sends the photo to Azure AI Vision and stores
the returned tags on the item. Only stdlib + boto3 (both in the runtime)."""

import json
import os
import urllib.error
import urllib.parse
import urllib.request

import boto3

TABLE = os.environ["TABLE_NAME"]
SECRET_ARN = os.environ["VISION_SECRET_ARN"]
ENDPOINT = os.environ["VISION_ENDPOINT"].rstrip("/")
MIN_CONFIDENCE = 0.7
MAX_TAGS = 8

s3 = boto3.client("s3")
secrets = boto3.client("secretsmanager")
table = boto3.resource("dynamodb").Table(TABLE)
_key_cache = None


def vision_key():
    global _key_cache
    if _key_cache is None:
        _key_cache = secrets.get_secret_value(SecretId=SECRET_ARN)["SecretString"]
    return _key_cache


def item_id_from_key(key):
    # uploads/<owner>/<item-id>.<ext>
    parts = key.split("/")
    if len(parts) != 3 or parts[0] != "uploads":
        return None
    return parts[2].rsplit(".", 1)[0]


def pick_tags(result):
    values = result.get("tagsResult", {}).get("values", [])
    good = [v["name"].lower() for v in values if v.get("confidence", 0) >= MIN_CONFIDENCE]
    return good[:MAX_TAGS]


def analyze(image):
    url = f"{ENDPOINT}/computervision/imageanalysis:analyze?api-version=2023-10-01&features=tags"
    req = urllib.request.Request(url, data=image, method="POST", headers={
        "Ocp-Apim-Subscription-Key": vision_key(),
        "Content-Type": "application/octet-stream",
    })
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.load(resp)


def set_status(item_id, status, tags):
    table.update_item(
        Key={"id": item_id},
        UpdateExpression="SET #s = :s, tags = :t REMOVE expiresAt",
        ConditionExpression="attribute_exists(id)",
        ExpressionAttributeNames={"#s": "status"},
        ExpressionAttributeValues={":s": status, ":t": tags},
    )


def lambda_handler(event, context):
    for record in event["Records"]:
        bucket = record["s3"]["bucket"]["name"]
        key = urllib.parse.unquote_plus(record["s3"]["object"]["key"])
        item_id = item_id_from_key(key)
        if not item_id:
            print(f"skip unexpected key {key}")
            continue
        image = s3.get_object(Bucket=bucket, Key=key)["Body"].read()
        try:
            tags = pick_tags(analyze(image))
            set_status(item_id, "ready", tags)
            print(f"{item_id}: {tags}")
        except urllib.error.HTTPError as e:
            if e.code == 429 or e.code >= 500:
                raise  # rate limit / outage: let Lambda retry the async event
            # Bad image etc.: keep the item visible without tags rather than losing it.
            print(f"vision failed for {item_id}: {e.code} {e.read()[:300]}")
            set_status(item_id, "ready", [])
