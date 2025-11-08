// src/pages/DocumentEditor.tsx
import { useEffect, useMemo, useState, useCallback } from "react";
import { Link, useParams } from "react-router-dom";
import {
  addSubsection, fetchDocument, fetchDocumentByReportId, setOrder, updateDocument, updateSubsection, deleteSubsection,
  DocumentBlock, DocumentSubsection, BlockType
} from "../../api";
import RichEditor from "../../Components/RichEditor";
import { useNotification } from "../../contexts/NotificationContext";

export default function DocumentEditor() {
  const { showNotification } = useNotification();
  const { report_id } = useParams<{ report_id?: string }>();
  const reportId = report_id ? Number(report_id) : null;
  const [doc, setDoc] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New subsection form
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [newImages, setNewImages] = useState<string[]>([]);

  const load = useCallback(async () => {
    if (!reportId) {
      setError("Report ID is required");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDocumentByReportId(reportId);
      setDoc(data);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [reportId]);

  useEffect(() => { if (reportId) load(); }, [reportId, load]);

  const blocks = useMemo<DocumentBlock[]>(() => doc?.blocks ?? [], [doc]);

  function move(idx: number, dir: -1 | 1) {
    if (!doc) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= blocks.length) return;
    const clone = [...blocks];
    [clone[idx], clone[nextIdx]] = [clone[nextIdx], clone[idx]];
    // Reassign positions locally
    const normalized = clone.map((b, i) => ({ ...b, position: i }));
    setDoc({ ...doc, blocks: normalized });
  }

  async function persistOrder() {
    if (!doc) return;
    setSaving(true);
    try {
      const payload = doc.blocks.map((b: DocumentBlock) => ({
        type: b.block_type as BlockType,
        subsection_id: b.block_type === "subsection" ? b.subsection_id : undefined,
      }));
      const updated = await setOrder(doc.id, payload);
      setDoc(updated);
    } catch (e: any) {
      showNotification(e?.message ?? "Failed to save order", 'error');
    } finally {
      setSaving(false);
    }
  }

  async function addNewSubsection() {
    if (!newContent.trim() || !doc) return;
    setSaving(true);
    try {
      await addSubsection(doc.id, {
        title: newTitle || null,
        content_html: newContent,
        images: newImages,
        is_published: true,
      });
      setNewTitle("");
      setNewContent("");
      setNewImages([]);
      await load();
    } catch (e: any) {
      showNotification(e?.message ?? "Failed to add subsection", 'error');
    } finally {
      setSaving(false);
    }
  }

  async function onEditSubsection(sub: DocumentSubsection) {
    if (!doc) return;
    const title = prompt("New title (leave empty for none)", sub.title ?? "") ?? sub.title ?? "";
    setSaving(true);
    try {
      await updateSubsection(doc.id, sub.id, { title });
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function onDeleteSubsection(sub: DocumentSubsection) {
    if (!doc) return;
   // if (!confirm("Delete this subsection? It will also be removed from blocks order.")) return;
    setSaving(true);
    try {
      await deleteSubsection(doc.id, sub.id);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function onDocMetaSave() {
    if (!doc) return;
    const title = prompt("Document title", doc.title) ?? doc.title;
    const status = prompt("Status (draft/published/archived)", doc.status) ?? doc.status;
    setSaving(true);
    try {
      await updateDocument(doc.id, { title, status });
      await load();
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p>Loading…</p>;
  if (error) return <p className="text-red-600">{error}</p>;
  if (!doc) return <p>Not found.</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold">{doc.title}</h1>
          <div className="text-sm text-gray-600">Document #{doc.id} • Report #{doc.report_id} • {doc.status}</div>
        </div>
        <div className="space-x-2">
          <button onClick={onDocMetaSave} className="px-3 py-1 bg-slate-200 rounded">Edit meta</button>
          <Link to={`/documents/${doc.id}/preview`} className="px-3 py-1 bg-slate-200 rounded">Preview</Link>
        </div>
      </div>

      {/* Blocks ordering */}
      <div className="mb-6 border rounded p-4">
        <h2 className="font-semibold mb-3">Blocks Order</h2>
        <ul className="space-y-2">
          {blocks.map((b, i) => (
            <li key={b.id} className="flex items-center justify-between border rounded p-2">
              <div>
                <div className="font-medium">{labelForBlock(b)}</div>
                {b.block_type === "subsection" && (
                  <div className="text-sm text-gray-600">Subsection #{b.subsection_id} — {b.subsection?.title ?? "Untitled"}</div>
                )}
              </div>
              <div className="space-x-2">
                <button className="px-2 py-1 bg-slate-200 rounded" onClick={()=>move(i,-1)}>↑</button>
                <button className="px-2 py-1 bg-slate-200 rounded" onClick={()=>move(i,1)}>↓</button>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3">
          <button disabled={saving} onClick={persistOrder} className="px-4 py-2 bg-blue-600 text-white rounded">
            {saving ? "Saving…" : "Save Order"}
          </button>
        </div>
      </div>

      {/* Existing subsections quick actions */}
      <div className="mb-6 border rounded p-4">
        <h2 className="font-semibold mb-3">Subsections</h2>
        {doc.subsections?.length ? (
          <div className="space-y-2">
            {doc.subsections.map((s: DocumentSubsection)=>(
              <div key={s.id} className="border rounded p-2 flex items-center justify-between">
                <div>
                  <div className="font-medium">#{s.id} {s.title ?? "Untitled"}</div>
                  <div className="text-sm text-gray-600">Position {s.position} • {s.is_published ? "Published" : "Hidden"}</div>
                </div>
                <div className="space-x-2">
                  <button onClick={()=>onEditSubsection(s)} className="px-3 py-1 bg-slate-200 rounded">Rename</button>
                  <button onClick={()=>onDeleteSubsection(s)} className="px-3 py-1 bg-red-600 text-white rounded">Delete</button>
                </div>
              </div>
            ))}
          </div>
        ) : <p className="text-gray-600">No subsections yet.</p>}
      </div>

      {/* Add new subsection */}
      <div className="border rounded p-4">
        <h2 className="font-semibold mb-3">Add Subsection</h2>
        <div className="grid gap-3">
          <input className="border p-2 rounded" placeholder="Title (optional)" value={newTitle} onChange={e=>setNewTitle(e.target.value)} />
          <RichEditor
            value={newContent}
            onChange={setNewContent}
            onImagesSelected={(imgs)=> setNewImages(prev => [...prev, ...imgs])}
          />
          <div className="text-sm text-gray-600">
            Images captured: {newImages.length}
          </div>
          <button disabled={saving} onClick={addNewSubsection} className="px-4 py-2 bg-green-600 text-white rounded">
            {saving ? "Adding…" : "Add Subsection"}
          </button>
        </div>
      </div>
    </div>
  );
}

function labelForBlock(b: DocumentBlock) {
  if (b.block_type !== "subsection") return b.block_type[0].toUpperCase() + b.block_type.slice(1);
  return `Subsection`;
}
