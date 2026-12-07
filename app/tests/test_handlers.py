import importlib.util
import os
from pathlib import Path

os.environ.update(
    TABLE_NAME="t", BUCKET_NAME="b", VISION_SECRET_ARN="arn", VISION_ENDPOINT="https://x/",
    AWS_DEFAULT_REGION="eu-central-1",
    # dummy creds so tests never pick up a real profile
    AWS_ACCESS_KEY_ID="test", AWS_SECRET_ACCESS_KEY="test", AWS_CONFIG_FILE=os.devnull,
)
root = Path(__file__).resolve().parents[1]

def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


api = load("api_handler", root / "api" / "handler.py")
proc = load("proc_handler", root / "processor" / "handler.py")


def test_validate_accepts_good_item():
    item, err = api.validate_new_item(
        {"title": " Blue umbrella ", "place": "Library", "kind": "found", "contentType": "image/png"})
    assert err is None and item["title"] == "Blue umbrella"


def test_validate_rejects_bad_input():
    base = {"title": "x", "kind": "lost", "contentType": "image/jpeg"}
    assert api.validate_new_item({**base, "title": ""})[1]
    assert api.validate_new_item({**base, "title": "a" * 81})[1]
    assert api.validate_new_item({**base, "kind": "stolen"})[1]
    assert api.validate_new_item({**base, "contentType": "application/pdf"})[1]


def test_matches_filters_by_tag_and_owner():
    it = {"owner": "u1", "tags": ["bag", "black"]}
    assert api.matches(it, "", False, "u2")
    assert api.matches(it, "bag", True, "u1")
    assert not api.matches(it, "bag", True, "u2")
    assert not api.matches(it, "phone", False, "u1")


def test_unknown_route_is_404():
    assert api.lambda_handler({"routeKey": "DELETE /items"}, None)["statusCode"] == 404


def test_item_id_from_key():
    assert proc.item_id_from_key("uploads/oid/abc-123.jpg") == "abc-123"
    assert proc.item_id_from_key("other/abc.jpg") is None
    assert proc.item_id_from_key("uploads/abc.jpg") is None


def test_pick_tags_keeps_confident_lowercase_top8():
    values = [{"name": f"T{i}", "confidence": 0.9} for i in range(10)]
    values.append({"name": "blurry", "confidence": 0.3})
    tags = proc.pick_tags({"tagsResult": {"values": values}})
    assert tags == [f"t{i}" for i in range(8)]
    assert proc.pick_tags({}) == []
