import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Avatar } from "@astryxdesign/core/Avatar";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Switch } from "@astryxdesign/core/Switch";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Timestamp } from "@astryxdesign/core/Timestamp";
import { Banner } from "@astryxdesign/core/Banner";
import { PlusIcon, MapPinIcon, InboxIcon, SparklesIcon } from "@heroicons/react/24/outline";
import { signOut } from "./auth";
import { listItems } from "./api";
import Logo from "./Logo";
import PostDialog from "./PostDialog";
import ItemDialog from "./ItemDialog";

const STALE_SECONDS = 120; // a photo that never arrived stays pending; stop waiting for it
export const iso = (seconds) => new Date(seconds * 1000).toISOString();

function matchesQuery(item, q) {
  if (!q) return true;
  return [item.title, item.place, ...item.tags].some((s) => s?.toLowerCase().includes(q));
}

export default function Board({ account }) {
  const [items, setItems] = useState(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [mine, setMine] = useState(false);
  const [error, setError] = useState("");
  const [posting, setPosting] = useState(false);
  const [openId, setOpenId] = useState(null);

  // Every list call signs fresh photo URLs; keep the ones already shown so images don't download again.
  const load = useCallback(() => listItems().then(
    (next) => setItems((prev) => next.map((n) => {
      const old = prev?.find((p) => p.id === n.id)?.photoUrl;
      return old && n.photoUrl ? { ...n, photoUrl: old } : n;
    })),
    (e) => setError(e.message),
  ), []);
  useEffect(() => { load(); }, [load]);

  // Tagging runs in the background; refresh while a fresh upload is still pending.
  const now = Date.now() / 1000;
  const waiting = items?.some((i) => i.status === "pending" && now - i.createdAt < STALE_SECONDS);
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(load, 2500);
    return () => clearTimeout(t);
  }, [waiting, items, load]);

  const all = items ?? [];
  const q = query.trim().toLowerCase();
  const shown = all.filter((i) =>
    (kind === "all" || i.kind === kind) && (!mine || i.mine) && matchesQuery(i, q));

  const topTags = useMemo(() => {
    const counts = {};
    for (const i of all) for (const t of i.tags) counts[t] = (counts[t] || 0) + 1;
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t]) => t);
  }, [all]);

  const stats = [
    { label: "Items on the board", value: all.length },
    { label: "Reported lost", value: all.filter((i) => i.kind === "lost").length },
    { label: "Handed in as found", value: all.filter((i) => i.kind === "found").length },
    { label: "Tags from AI Vision", value: new Set(all.flatMap((i) => i.tags)).size },
  ];
  const open = all.find((i) => i.id === openId);

  return (
    <>
      <nav className="nav glass">
        <div className="nav-inner">
          <div className="brand"><Logo size={28} /><span>Lost &amp; Found</span></div>
          <div className="nav-actions">
            <Button variant="primary" label="Post an item" icon={<PlusIcon className="hi" />} onClick={() => setPosting(true)} />
            <DropdownMenu
              renderTrigger={(p) => (
                <button {...p} className="user-chip" aria-label={`Account: ${account.name}`}>
                  <Avatar name={account.name} size="sm" tooltip={false} />
                  <span className="user-name">{account.name}</span>
                </button>
              )}
              items={[
                { type: "section", title: account.username, items: [{ label: "Sign out", onClick: signOut }] },
              ]}
            />
          </div>
        </div>
      </nav>

      <main className="board">
        <header className="intro">
          <p className="eyebrow">Campus board</p>
          <h1>Lost &amp; found items</h1>
          <p className="lead">Browse what has been reported, or search by what an item looks like.</p>
          <dl className="stats">
            {stats.map((s) => (
              <div key={s.label} className="stat glass">
                <dt>{s.label}</dt>
                <dd>{items ? s.value : <Skeleton width={40} height={28} />}</dd>
              </div>
            ))}
          </dl>
        </header>

        {error && <Banner status="error" title={error} isDismissable onDismiss={() => setError("")} collapsible={false} />}

        <section className="toolbar glass" aria-label="Filters">
          <div className="search">
            <TextInput
              label="Search" isLabelHidden startIcon="search" hasClear size="lg" width="100%"
              placeholder="Search items, places or tags"
              value={query} onChange={setQuery}
            />
          </div>
          <SegmentedControl label="Kind" value={kind} onChange={setKind}>
            <SegmentedControlItem value="all" label="All" />
            <SegmentedControlItem value="lost" label="Lost" />
            <SegmentedControlItem value="found" label="Found" />
          </SegmentedControl>
          <Switch label="Only mine" value={mine} onChange={setMine} />
          {topTags.length > 0 && (
            <div className="chips" role="group" aria-label="Popular tags">
              <SparklesIcon className="hi chips-icon" aria-hidden="true" />
              {topTags.map((t) => (
                <button key={t} className="chip" aria-pressed={q === t} onClick={() => setQuery(q === t ? "" : t)}>{t}</button>
              ))}
            </div>
          )}
        </section>

        <div className="results-head">
          <h2>{q ? `Results for “${query.trim()}”` : "Recent posts"}</h2>
          {items && <span className="count">{shown.length} {shown.length === 1 ? "item" : "items"}</span>}
        </div>

        {!items ? (
          <div className="grid">{[0, 1, 2, 3, 4, 5].map((n) => <SkeletonCard key={n} index={n} />)}</div>
        ) : shown.length ? (
          <div className="grid">
            {shown.map((i) => (
              <ItemCard key={i.id} item={i} stale={now - i.createdAt >= STALE_SECONDS} onOpen={() => setOpenId(i.id)} />
            ))}
          </div>
        ) : (
          <div className="glass empty">
            <EmptyState
              icon={<InboxIcon className="hi-lg" />}
              title={all.length ? "No items match" : "The board is empty"}
              description={all.length ? "Try another word or clear the filters." : "Be the first to post something you lost or found."}
              actions={all.length
                ? <Button label="Clear filters" onClick={() => { setQuery(""); setKind("all"); setMine(false); }} />
                : <Button variant="primary" label="Post an item" onClick={() => setPosting(true)} />}
            />
          </div>
        )}
      </main>

      <footer className="foot">Akdeniz University · Faculty of Engineering · Photos are deleted after 30 days · Tags by Azure AI Vision</footer>

      <PostDialog isOpen={posting} onOpenChange={setPosting} onPosted={load} />
      <ItemDialog item={open} onClose={() => setOpenId(null)} onSearch={(t) => { setOpenId(null); setQuery(t); }} />
    </>
  );
}

function ItemCard({ item, stale, onOpen }) {
  const extra = item.tags.length - 3;
  return (
    <article className="card glass">
      <button className="card-hit" onClick={onOpen} aria-label={`Open ${item.title}`} />
      <div className="card-media">
        {item.photoUrl
          ? <img src={item.photoUrl} alt="" loading="lazy" decoding="async" onLoad={(e) => e.currentTarget.classList.add("ready")} />
          : <div className="ph">{stale ? "Photo unavailable" : <><span className="pulse" />Tagging photo…</>}</div>}
        <span className={`pill ${item.kind}`}>{item.kind === "lost" ? "Lost" : "Found"}</span>
      </div>
      <div className="card-body">
        <h3>{item.title}</h3>
        {item.place && <p className="meta"><MapPinIcon className="hi-sm" aria-hidden="true" />{item.place}</p>}
        {item.tags.length > 0 && (
          <div className="tags">
            {item.tags.slice(0, 3).map((t) => <span key={t} className="tag">{t}</span>)}
            {extra > 0 && <span className="tag more">+{extra}</span>}
          </div>
        )}
        <div className="card-foot">
          <span className="by">{item.mine ? "Posted by you" : item.ownerName}</span>
          <Timestamp value={iso(item.createdAt)} format="relative_short" hasTooltip={false} />
        </div>
      </div>
    </article>
  );
}

function SkeletonCard({ index }) {
  return (
    <div className="card glass" aria-hidden="true">
      <div className="card-media"><Skeleton radius="none" index={index} /></div>
      <div className="card-body">
        <Skeleton height={18} width="70%" index={index} />
        <Skeleton height={14} width="45%" index={index} />
        <Skeleton height={22} width="85%" index={index} />
      </div>
    </div>
  );
}
