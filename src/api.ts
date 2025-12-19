// src/api.ts
import axios from "axios";
import { getAuthToken, removeAuthToken } from "./utils/auth";
import { getApiUrl } from "./utils/apiConfig";

export const api = axios.create({
  baseURL: getApiUrl(),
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
export type SubsectionType = "text" | "images" | "pdf";
export type SectionType = "fixed" | "dynamic";

export interface Document {
  id: number;
  report_id: number;
  title: string;
  status: "draft" | "published" | "archived";
  created_at?: string;
  updated_at?: string;
}

export interface DocumentSection {
  id: number;
  document_id: number;
  title: string;
  section_type: SectionType;
  fixed_type?: string | null; // 'summary', 'introduction', 'abbreviations', 'tariffs', 'bills'
  position: number;
  created_by?: number | null;
  updated_by?: number | null;
  subsections?: DocumentSubsection[];
  created_at?: string;
  updated_at?: string;
}

export interface DocumentSubsection {
  id: number;
  document_id: number;
  section_id?: number | null;
  title?: string | null;
  slug?: string | null;
  subsection_type: SubsectionType;
  content_html: string;
  analysis_intro?: string | null;
  analysis_outro?: string | null;
  images: string[] | null;
  pdf_file?: string | null;
  position: number;
  is_published: boolean;
  section?: DocumentSection;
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
  sections: DocumentSection[];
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

// ---- Sections
export async function listSections(documentId: number) {
  const res = await api.get(`/documents/${documentId}/sections`);
  return res.data as DocumentSection[];
}

export async function createSection(documentId: number, payload: { title: string; section_type?: SectionType }) {
  const res = await api.post(`/documents/${documentId}/sections`, payload);
  return res.data as DocumentSection;
}

export async function updateSection(documentId: number, sectionId: number, payload: { title: string }) {
  const res = await api.put(`/documents/${documentId}/sections/${sectionId}`, payload);
  return res.data as DocumentSection;
}

export async function deleteSection(documentId: number, sectionId: number) {
  await api.delete(`/documents/${documentId}/sections/${sectionId}`);
}

export async function setSectionOrder(documentId: number, sectionIds: number[]) {
  const res = await api.put(`/documents/${documentId}/sections/order`, { sections: sectionIds });
  return res.data as DocumentSection[];
}

// Helper function to resize image to A4 width (600px) while maintaining aspect ratio
function resizeImageForA4(file: File, maxWidth: number = 600): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        // Calculate new dimensions maintaining aspect ratio
        let width = img.width;
        let height = img.height;
        
        // Only resize if image is larger than max width
        if (width > maxWidth) {
          const ratio = maxWidth / width;
          width = maxWidth;
          height = height * ratio;
        }
        
        // Create canvas and resize
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        
        if (!ctx) {
          reject(new Error('Could not get canvas context'));
          return;
        }
        
        // Use high-quality image rendering
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        
        // Draw resized image
        ctx.drawImage(img, 0, 0, width, height);
        
        // Convert to base64 with good quality (0.92 is a good balance between quality and size)
        const base64 = canvas.toDataURL('image/jpeg', 0.92);
        resolve(base64);
      };
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Helper function to convert File to base64 (with resizing for images)
function fileToBase64(file: File): Promise<string> {
  // Check if it's an image file
  if (file.type.startsWith('image/')) {
    return resizeImageForA4(file);
  }
  
  // For non-image files, convert directly
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ---- Subsections
export async function addSubsection(documentId: number, payload: {
  section_id: number;
  title?: string | null;
  slug?: string | null;
  subsection_type: SubsectionType;
  content_html?: string;
  images?: Array<{ file: File; caption?: string }>;
  pdf_file?: File;
  is_published?: boolean;
}) {
  const formData = new FormData();
  formData.append('section_id', payload.section_id.toString());
  if (payload.title) formData.append('title', payload.title);
  if (payload.slug) formData.append('slug', payload.slug);
  formData.append('subsection_type', payload.subsection_type);
  if (payload.content_html) formData.append('content_html', payload.content_html);
  
  // Convert images to base64 and send as JSON
  if (payload.images && payload.images.length > 0) {
    const imagesBase64 = await Promise.all(
      payload.images.map(async (imageData) => {
        const base64 = await fileToBase64(imageData.file);
        return {
          base64: base64,
          caption: imageData.caption || null
        };
      })
    );
    formData.append('images', JSON.stringify(imagesBase64));
  } else if (payload.images !== undefined) {
    // Send empty array if images is explicitly set to empty array
    formData.append('images', JSON.stringify([]));
  }
  
  if (payload.pdf_file) formData.append('pdf_file', payload.pdf_file);
  if (payload.is_published !== undefined) formData.append('is_published', payload.is_published.toString());

  const res = await api.post(`/documents/${documentId}/subsections`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  return res.data as DocumentSubsection;
}

export async function updateSubsection(documentId: number, subsectionId: number, payload: Partial<{
  title: string | null;
  slug: string | null;
  subsection_type: SubsectionType;
  content_html: string;
  images: Array<{ file: File; caption?: string }>;
  pdf_file: File;
  section_id: number;
}>) {
  const formData = new FormData();
  if (payload.title !== undefined) formData.append('title', payload.title || '');
  if (payload.slug !== undefined) formData.append('slug', payload.slug || '');
  if (payload.subsection_type) formData.append('subsection_type', payload.subsection_type);
  if (payload.content_html !== undefined) formData.append('content_html', payload.content_html);
  
  // Convert images to base64 and send as JSON
  if (payload.images !== undefined) {
    if (payload.images.length > 0) {
      const imagesBase64 = await Promise.all(
        payload.images.map(async (imageData) => {
          const base64 = await fileToBase64(imageData.file);
          return {
            base64: base64,
            caption: imageData.caption || null
          };
        })
      );
      formData.append('images', JSON.stringify(imagesBase64));
    } else {
      // Send empty array if images is explicitly set to empty array
      formData.append('images', JSON.stringify([]));
    }
  }
  
  if (payload.pdf_file) formData.append('pdf_file', payload.pdf_file);
  if (payload.section_id !== undefined) formData.append('section_id', payload.section_id.toString());

  const res = await api.put(`/documents/${documentId}/subsections/${subsectionId}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  return res.data as DocumentSubsection;
}

export async function moveSubsectionSection(documentId: number, subsectionId: number, sectionId: number) {
  const res = await api.put(`/documents/${documentId}/subsections/${subsectionId}/section`, {
    section_id: sectionId,
  });
  return res.data as DocumentSubsection;
}

export async function analyzeDeviceCategoryAnalysis(documentId: number, subsectionId: number) {
  const res = await api.post(`/documents/${documentId}/subsections/${subsectionId}/device-analysis/analyze`);
  return res.data as { analysis: { intro: string; outro: string } };
}

export async function storeDeviceCategoryAnalysis(
  documentId: number,
  subsectionId: number,
  payload: { analysis_intro: string; analysis_outro: string }
) {
  const res = await api.post(
    `/documents/${documentId}/subsections/${subsectionId}/device-analysis/store`,
    payload
  );
  return res.data as { subsection: DocumentSubsection };
}

export async function deleteSubsection(documentId: number, subsectionId: number) {
  await api.delete(`/documents/${documentId}/subsections/${subsectionId}`);
}

export async function setSubsectionOrder(documentId: number, subsectionIds: number[]) {
  const res = await api.put(`/documents/${documentId}/subsections/order`, { subsections: subsectionIds });
  return res.data;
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

// ---- Tariffs
export interface Tariff {
  id: number;
  report_id: number;
  source_id: number;
  unit_cost: number;
  created_at?: string;
  updated_at?: string;
  source?: {
    id: number;
    name: string;
    unit: string;
  };
  report?: {
    id: number;
    report_title: string;
  };
}

export async function listTariffs(reportId?: number) {
  const params = reportId ? { report_id: reportId } : {};
  const res = await api.get('/tariffs', { params });
  return res.data as Tariff[];
}

export async function fetchTariff(id: number) {
  const res = await api.get(`/tariffs/${id}`);
  return res.data as Tariff;
}

export async function createTariff(payload: { report_id: number; source_id: number; unit_cost: number }) {
  const res = await api.post('/tariffs', payload);
  return res.data as Tariff;
}

export async function updateTariff(id: number, payload: Partial<Pick<Tariff, 'report_id' | 'source_id' | 'unit_cost'>>) {
  const res = await api.put(`/tariffs/${id}`, payload);
  return res.data as Tariff;
}

export async function deleteTariff(id: number) {
  await api.delete(`/tariffs/${id}`);
}

export async function bulkStoreTariffs(payload: { report_id: number; tariffs: Array<{ source_id: number; unit_cost: number }> }) {
  const res = await api.post('/tariffs-bulk', payload);
  return res.data;
}
