"use client";
import { useState } from "react";
import { MessageSquare, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Textarea } from "../ui/field";
import { addComment } from "@/lib/actions/collab";
import { ago } from "@/lib/utils";

export type CommentItem = { id: string; author_name: string; body: string; created_at: string };

export function CommentsPanel({ documentId, initial }: { documentId: string; initial: CommentItem[] }) {
  const [list, setList] = useState<CommentItem[]>(initial);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    const r = await addComment({ document_id: documentId, body: body.trim() });
    setBusy(false);
    if (r.ok && r.data) {
      setList((old) => [...old, r.data as unknown as CommentItem]);
      setBody("");
    } else if (!r.ok) {
      toast.error(r.error);
    }
  };

  return (
    <div className="grid gap-4 p-5">
      {list.length ? (
        <ul className="grid gap-3">
          {list.map((c) => (
            <li key={c.id} className="rounded-control border border-line bg-ground p-3.5 text-sm">
              <div className="mb-1 flex items-center justify-between gap-2">
                <b className="font-semibold text-ink">{c.author_name}</b>
                <span className="text-xs text-mute">{ago(c.created_at)}</span>
              </div>
              <p className="whitespace-pre-wrap text-ink-soft">{c.body}</p>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-control border border-dashed border-line p-5 text-center text-sm text-mute">
          <MessageSquare className="mx-auto mb-2 size-5" />
          No comments yet. Leave a note for yourself or reviewers.
        </div>
      )}
      <form onSubmit={post} className="grid gap-2.5">
        <Textarea
          aria-label="Add a comment"
          rows={3}
          maxLength={2000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Add a comment or note…"
        />
        <Button type="submit" size="sm" variant="solid" busy={busy} disabled={!body.trim()} className="justify-self-end">
          <Send />Post comment
        </Button>
      </form>
    </div>
  );
}
