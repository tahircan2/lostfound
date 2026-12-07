"""HTTP API behind API Gateway. The JWT authorizer has already validated the
Entra token, so the caller's identity is read straight from the claims."""

import json
import os
import time
import uuid

import boto3
from botocore.config import Config

TABLE = os.environ["TABLE_NAME"]
BUCKET = os.environ["BUCKET_NAME"]
URL_TTL = 300
PENDING_TTL = 24 * 3600
MAX_BYTES = 5 * 1024 * 1024
IMAGE_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}

# Virtual-hosted style keeps presigned URLs on the regional endpoint; the global
# one redirects for non us-east-1 buckets and the browser drops the redirect (CORS).
s3 = boto3.client("s3", config=Config(signature_version="s3v4", s3={"addressing_style": "virtual"}))
table = boto3.resource("dynamodb").Table(TABLE)


def respond(status, body):
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json"},
        "body": json.dumps(body, default=str),
    }


def caller(event):
    claims = event["requestContext"]["authorizer"]["jwt"]["claims"]
    return claims["oid"], claims.get("name") or claims.get("preferred_username", "")


def validate_new_item(body):
    """Returns (clean_item, error)."""
    title = str(body.get("title", "")).strip()
    place = str(body.get("place", "")).strip()
    kind = body.get("kind")
    ctype = body.get("contentType")
    if not 1 <= len(title) <= 80:
        return None, "title must be 1-80 characters"
    if len(place) > 80:
        return None, "place must be at most 80 characters"
    if kind not in ("lost", "found"):
        return None, "kind must be 'lost' or 'found'"
    if ctype not in IMAGE_TYPES:
        return None, "contentType must be jpeg, png or webp"
    return {"title": title, "place": place, "kind": kind, "contentType": ctype}, None


def create_item(event):
    try:
        body = json.loads(event.get("body") or "{}")
    except json.JSONDecodeError:
        return respond(400, {"error": "body must be JSON"})
    if not isinstance(body, dict):
        return respond(400, {"error": "body must be a JSON object"})
    item, err = validate_new_item(body)
    if err:
        return respond(400, {"error": err})

    owner, owner_name = caller(event)
    item_id = str(uuid.uuid4())
    key = f"uploads/{owner}/{item_id}.{IMAGE_TYPES[item['contentType']]}"
    table.put_item(Item={
        "id": item_id,
        "owner": owner,
        "ownerName": owner_name,
        "title": item["title"],
        "place": item["place"],
        "kind": item["kind"],
        "photoKey": key,
        "status": "pending",
        "tags": [],
        "createdAt": int(time.time()),
        # TTL drops records whose photo never arrives; the processor clears it.
        "expiresAt": int(time.time()) + PENDING_TTL,
    })
    # Presigned POST (not PUT) so S3 itself enforces size and content type.
    upload = s3.generate_presigned_post(
        BUCKET, key,
        Fields={"Content-Type": item["contentType"]},
        Conditions=[
            {"Content-Type": item["contentType"]},
            ["content-length-range", 1, MAX_BYTES],
        ],
        ExpiresIn=URL_TTL,
    )
    return respond(201, {"id": item_id, "upload": upload})


def matches(item, tag, mine, owner):
    if mine and item["owner"] != owner:
        return False
    return not tag or tag in item.get("tags", [])


def list_items(event):
    owner, _ = caller(event)
    qs = event.get("queryStringParameters") or {}
    tag = (qs.get("tag") or "").strip().lower()
    mine = qs.get("mine") == "1"

    # shortcut: full Scan is fine for a demo-sized board; add a GSI on tags if it grows.
    page = table.scan()
    items = page["Items"]
    while "LastEvaluatedKey" in page:
        page = table.scan(ExclusiveStartKey=page["LastEvaluatedKey"])
        items += page["Items"]
    out = []
    for it in sorted(items, key=lambda i: i["createdAt"], reverse=True):
        if not matches(it, tag, mine, owner):
            continue
        if it["status"] == "ready":
            it["photoUrl"] = s3.generate_presigned_url(
                "get_object", Params={"Bucket": BUCKET, "Key": it["photoKey"]},
                ExpiresIn=URL_TTL)
        it.pop("photoKey", None)
        it["mine"] = it.pop("owner") == owner
        out.append(it)
    return respond(200, {"items": out})


def lambda_handler(event, context):
    route = event.get("routeKey")
    if route == "POST /items":
        return create_item(event)
    if route == "GET /items":
        return list_items(event)
    return respond(404, {"error": "not found"})
