import { getToken } from "./auth";
import { API_URL } from "./config";

async function call(path, options = {}) {
  const res = await fetch(API_URL + path, {
    ...options,
    headers: { ...options.headers, authorization: `Bearer ${await getToken()}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || body.message || `HTTP ${res.status}`);
  return body;
}

export function listItems({ tag = "", mine = false } = {}) {
  const qs = new URLSearchParams();
  if (tag) qs.set("tag", tag.trim().toLowerCase());
  if (mine) qs.set("mine", "1");
  return call(`/items?${qs}`).then((b) => b.items);
}

// Creates the record, then uploads the photo straight to S3 with the presigned POST.
export async function createItem({ title, place, kind, file }) {
  const { id, upload } = await call("/items", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title, place, kind, contentType: file.type }),
  });
  const form = new FormData();
  for (const [k, v] of Object.entries(upload.fields)) form.append(k, v);
  form.append("file", file); // S3 requires the file to be the last field
  const res = await fetch(upload.url, { method: "POST", body: form });
  if (!res.ok) throw new Error(`photo upload failed (HTTP ${res.status})`);
  return id;
}
