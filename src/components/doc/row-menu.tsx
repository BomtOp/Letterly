"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Copy, Download, Ellipsis, Share, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Menu, MenuItem, MenuLine } from "../ui/menu";
import { sharePdf, useCanShare } from "@/lib/share";
import { deleteDocument, duplicateDocument } from "@/lib/actions/documents";

export function RowMenu({ id, canDelete }: { id: string; canDelete: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const canShare = useCanShare();
  const [ask, setAsk] = useState(false);
  return (
    <>
      <Menu trigger={<Button variant="ghost" size="icon-sm" aria-label="More" busy={busy}>{!busy && <Ellipsis />}</Button>}>
        <MenuItem asChild><a href={`/api/documents/${id}/pdf`} download><Download />Download PDF</a></MenuItem>
        {canShare && <MenuItem onSelect={() => void sharePdf(id)}><Share />Share the PDF</MenuItem>}
        <MenuItem onSelect={async () => { setBusy(true); const r = await duplicateDocument({ id }); if (r.ok) router.push(`/documents/${r.data}`); else { toast.error(r.error); setBusy(false); } }}><Copy />Write another like this</MenuItem>
        {canDelete && <><MenuLine /><MenuItem danger onSelect={() => setAsk(true)}><Trash2 />Delete draft</MenuItem></>}
      </Menu>
      <Dialog open={ask} onOpenChange={setAsk} title="Delete this draft?" description="It goes for good, with its versions, photographs and signed copies."
        footer={<><Button onClick={() => setAsk(false)}>Keep it</Button><Button variant="danger" busy={busy} onClick={async () => { setBusy(true); const r = await deleteDocument({ id }); setBusy(false); setAsk(false); if (r.ok) toast("Draft deleted"); else toast.error(r.error); }}>Delete draft</Button></>} />
    </>
  );
}
