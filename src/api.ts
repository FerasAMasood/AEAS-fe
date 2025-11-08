// src/api.ts
import axios from "axios";
import { getAuthToken, removeAuthToken } from "./utils/auth";

export const api = axios.create({
  baseURL: "http://localhost:8000/api",
  withCredentials: true, // if you use Sanctum on same domain; remove otherwise
});

// Add request interceptor to include auth token
api.interceptors.request.use(
  (config) => {
    const token = getAuthToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Add response interceptor to handle 401 errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid, clear auth and redirect to login
      removeAuthToken();
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

export type BlockType = "introduction" | "abbreviations" | "summary" | "tariffs" | "subsection";

export interface Document {
  id: number;
  report_id: number;
  title: string;
  status: "draft" | "published" | "archived";
  created_at?: string;
  updated_at?: string;
}

export interface DocumentSubsection {
  id: number;
  document_id: number;
  title?: string | null;
  slug?: string | null;
  content_html: string;
  images: string[] | null;
  position: number;
  is_published: boolean;
}

export interface DocumentBlock {
  id: number;
  document_id: number;
  block_type: BlockType;
  subsection_id?: number | null;
  position: number;
  subsection?: DocumentSubsection;
}

export interface DocumentWithRels extends Document {
  blocks: DocumentBlock[];
  subsections: DocumentSubsection[];
}

// ---- Documents
export async function listDocuments(q?: string, page = 1, perPage = 20) {
  const res = await api.get(`/documents`, { params: { search: q, page, per_page: perPage } });
  return res.data;
}

export async function createDocument(payload: { report_id: number; title: string; status?: Document["status"]; initial_blocks?: BlockType[] }) {
  const res = await api.post(`/documents`, payload);
  return res.data as DocumentWithRels;
}

export async function fetchDocument(id: number) {
  const res = await api.get(`/documents/${id}`);
  return res.data as DocumentWithRels;
}

export async function fetchDocumentByReportId(reportId: number) {
  const res = await api.get(`/documents/by-report/${reportId}`);
  return res.data as DocumentWithRels;
}

export async function updateDocument(id: number, payload: Partial<Pick<Document, "title" | "status">>) {
  const res = await api.put(`/documents/${id}`, payload);
  return res.data as Document;
}

export async function deleteDocument(id: number) {
  await api.delete(`/documents/${id}`);
}

// ---- Subsections
export async function addSubsection(documentId: number, payload: {
  title?: string | null;
  slug?: string | null;
  content_html: string;
  images?: string[];
  is_published?: boolean;
}) {
  const res = await api.post(`/documents/${documentId}/subsections`, payload);
  return res.data as DocumentSubsection;
}

export async function updateSubsection(documentId: number, subsectionId: number, payload: Partial<Omit<DocumentSubsection, "id" | "document_id" | "position">>) {
  const res = await api.put(`/documents/${documentId}/subsections/${subsectionId}`, payload);
  return res.data as DocumentSubsection;
}

export async function deleteSubsection(documentId: number, subsectionId: number) {
  await api.delete(`/documents/${documentId}/subsections/${subsectionId}`);
}

// ---- Ordering
export async function setOrder(documentId: number, blocks: Array<{ type: BlockType; subsection_id?: number }>) {
  const res = await api.put(`/documents/${documentId}/order`, { blocks });
  return res.data as DocumentWithRels;
}

// ---- Render
export async function fetchDocumentHtml(documentId: number) {
  const res = await api.get(`/documents/${documentId}/html`, { responseType: "text" });
  return res.data as string;
}
