import { useEffect, useState } from "react";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Button } from "@astryxdesign/core/Button";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextInput } from "@astryxdesign/core/TextInput";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Banner } from "@astryxdesign/core/Banner";
import { useToast } from "@astryxdesign/core/Toast";
import { createItem } from "./api";
import { track } from "./analytics";

const MAX_BYTES = 5 * 1024 * 1024;

// Akdeniz University, Faculty of Engineering rooms offered as suggestions; free text still allowed.
// Phone photos are often 4000px+; a smaller copy uploads faster and keeps the board light.
async function shrink(file, max = 1600) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size < 1_500_000) { bmp.close(); return file; }
  const canvas = new OffscreenCanvas(Math.round(bmp.width * scale), Math.round(bmp.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // JPEG has no alpha; transparent PNGs would turn black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
  return new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
}

const ROOMS = ["BB04", "BZ01", "D205", "D206", "Amfi II", "Amfi IV", "Yazılım Lab I", "Yazılım Lab II"];

export default function PostDialog({ isOpen, onOpenChange, onPosted }) {
  const [kind, setKind] = useState("found");
  const [title, setTitle] = useState("");
  const [place, setPlace] = useState("");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const showToast = useToast();

  useEffect(() => {
    if (!file) return setPreview("");
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function reset() {
    setTitle(""); setPlace(""); setFile(null); setError(""); setKind("found");
  }

  async function submit(e) {
    e.preventDefault();
    if (!title.trim()) return setError("Give the item a short title.");
    if (!file) return setError("Add a photo so others can recognise it.");
    if (file.size > MAX_BYTES) return setError("The photo must be 5 MB or smaller.");
    setBusy(true);
    setError("");
    try {
      await createItem({ title: title.trim(), place: place.trim(), kind, file: await shrink(file) });
      track("upload_photo", { item_kind: kind, file_type: file.type });
      showToast({ body: "Posted. The photo is being tagged — it will appear in a few seconds." });
      reset();
      onOpenChange(false);
      onPosted();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} width={520} maxHeight="90dvh" purpose="form">
      <DialogHeader title="Post an item" subtitle="It appears on the board for everyone on campus." onOpenChange={onOpenChange} />
      <form className="post-form" onSubmit={submit}>
        <SegmentedControl label="Lost or found" value={kind} onChange={setKind} layout="fill">
          <SegmentedControlItem value="found" label="I found something" />
          <SegmentedControlItem value="lost" label="I lost something" />
        </SegmentedControl>
        <TextInput label="Title" placeholder="e.g. Black umbrella with wooden handle" value={title} onChange={setTitle} isRequired />
        <TextInput label="Where" placeholder="e.g. Yazılım Lab II · Mühendislik Fakültesi" value={place} onChange={setPlace} isOptional list="rooms" />
        <datalist id="rooms">
          {ROOMS.map((r) => <option key={r} value={`${r} · Mühendislik Fakültesi`} />)}
        </datalist>
        <FileInput
          label="Photo" description="JPEG, PNG or WebP, up to 5 MB." isRequired
          accept="image/jpeg,image/png,image/webp" maxSize={MAX_BYTES} value={file} onChange={setFile}
        />
        {preview && <img className="preview" src={preview} alt="Selected photo preview" />}
        {error && <Banner status="error" title={error} collapsible={false} />}
        <div className="form-actions">
          <Button label="Cancel" variant="ghost" onClick={() => onOpenChange(false)} />
          <Button type="submit" variant="primary" label="Post item" isLoading={busy} />
        </div>
      </form>
    </Dialog>
  );
}
