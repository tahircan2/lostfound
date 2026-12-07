import { useState } from "react";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Lightbox } from "@astryxdesign/core/Lightbox";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Timestamp } from "@astryxdesign/core/Timestamp";
import { MapPinIcon, SparklesIcon, ArrowsPointingOutIcon } from "@heroicons/react/24/outline";
import { iso } from "./Board";

export default function ItemDialog({ item, onClose, onSearch }) {
  const [zoom, setZoom] = useState(false);
  if (!item) return null;
  const name = item.mine ? "You" : item.ownerName;

  return (
    <>
      <Dialog isOpen onOpenChange={(o) => !o && onClose()} width={640} maxHeight="90dvh">
        <DialogHeader title={item.title} subtitle={item.kind === "lost" ? "Reported lost" : "Handed in as found"} onOpenChange={onClose} />
        <div className="detail">
          {item.photoUrl && (
            <button className="detail-media" onClick={() => setZoom(true)} aria-label="View photo full size">
              <img src={item.photoUrl} alt={item.title} />
              <span className="zoom-hint"><ArrowsPointingOutIcon className="hi-sm" />View full size</span>
            </button>
          )}
          <dl className="facts">
            {item.place && <div><dt>Where</dt><dd><MapPinIcon className="hi-sm" />{item.place}</dd></div>}
            <div><dt>Posted</dt><dd><Timestamp value={iso(item.createdAt)} format="date_time" type="body" color="primary" /></dd></div>
            <div><dt>By</dt><dd><Avatar name={name} size="xsm" tooltip={false} />{name}</dd></div>
          </dl>
          {item.tags.length > 0 && (
            <section>
              <h4 className="section-label"><SparklesIcon className="hi-sm" />Detected by Azure AI Vision</h4>
              <div className="chips">
                {item.tags.map((t) => <button key={t} className="chip" onClick={() => onSearch(t)}>{t}</button>)}
              </div>
              <p className="hint">Select a tag to find similar items.</p>
            </section>
          )}
        </div>
      </Dialog>
      {item.photoUrl && (
        <Lightbox isOpen={zoom} onOpenChange={setZoom} hasZoom media={{ src: item.photoUrl, alt: item.title, caption: item.title }} />
      )}
    </>
  );
}
