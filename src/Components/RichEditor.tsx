// src/components/RichEditor.tsx
import { useRef, useEffect, useState } from "react";
import ReactQuill from "react-quill";
import 'react-quill/dist/quill.snow.css';

export default function RichEditor({
  value, onChange, onImagesSelected,
}: {
  value: string;
  onChange: (val: string) => void;
  onImagesSelected?: (base64s: string[]) => void;
}) {
  const quillRef = useRef<ReactQuill>(null);
  const lastExternalValueRef = useRef<string>(value || '');
  const isInternalChangeRef = useRef(false);
  const isMountedRef = useRef(false);
  // Use state for the value ReactQuill sees - only update when syncing from external changes
  // Ensure it's always a string, never undefined or null
  const [editorValue, setEditorValue] = useState<string>(value || '');

  const handleImageUpload = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = true;
    input.onchange = async () => {
      if (!input.files || input.files.length === 0) return;
      const files = Array.from(input.files);
      const base64s = await Promise.all(files.map(f => fileToBase64(f)));
      // Insert first one into editor; store all into images[] if provided
      if (quillRef.current) {
        const q = quillRef.current.getEditor();
        const range = q.getSelection(true);
        base64s.forEach((b64, idx) => {
          q.insertEmbed(range ? range.index + idx : 0, "image", b64);
        });
      }
      onImagesSelected?.(base64s);
    };
    input.click();
  };

  const modules = {
    toolbar: {
      container: [
        [{ header: [1,2,3,false] }, { font: [] }],
        [{ list: "ordered" }, { list: "bullet" }],
        ["bold", "italic", "underline"],
        [{ color: [] }, { background: [] }],
        ["link", "image"],
        ["clean"],
      ],
      handlers: { image: handleImageUpload },
    },
  };

  // Initialize on mount
  useEffect(() => {
    isMountedRef.current = true;
    const initialValue = value || '';
    lastExternalValueRef.current = initialValue;
    setEditorValue(initialValue);
    return () => {
      isMountedRef.current = false;
    };
  }, [value]);

  // Handle onChange - update parent state but DON'T update editorValue state
  // This prevents ReactQuill from resetting when user types
  // ReactQuill manages its own internal state, so we don't need to update editorValue
  const handleChange = (content: string) => {
    if (!isMountedRef.current) return;
    isInternalChangeRef.current = true;
    const normalizedContent = content || '';
    lastExternalValueRef.current = normalizedContent;
    onChange(normalizedContent);
    // DO NOT update editorValue here - let ReactQuill manage its own state
    // This prevents ReactQuill from resetting on every keystroke
    // Reset flag after state update
    setTimeout(() => {
      isInternalChangeRef.current = false;
    }, 0);
  };

  // Sync with external value changes (e.g., when editing existing subsection)
  // Only update if the value prop changed from outside (not from our own onChange)
  useEffect(() => {
    if (!isMountedRef.current) return;
    
    // Skip if this is from our own onChange
    if (isInternalChangeRef.current) return;
    
    // Only update if the value prop changed from outside
    const normalizedValue = value || '';
    if (normalizedValue !== lastExternalValueRef.current) {
      // Update the editor directly instead of updating state
      // This avoids ReactQuill's componentDidUpdate delta comparison issues
      if (quillRef.current) {
        const editor = quillRef.current.getEditor();
        const currentContent = editor.root.innerHTML || '';
        // Only update if actually different (normalize for comparison)
        const normalizedCurrent = currentContent.replace(/\s+/g, ' ').trim();
        const normalizedValueForCompare = normalizedValue.replace(/\s+/g, ' ').trim();
        
        if (normalizedCurrent !== normalizedValueForCompare) {
          const selection = editor.getSelection();
          // Use a small delay to ensure editor is ready
          setTimeout(() => {
            if (quillRef.current && isMountedRef.current) {
              const e = quillRef.current.getEditor();
              try {
                e.clipboard.dangerouslyPasteHTML(normalizedValue);
                // Restore selection if it existed
                if (selection) {
                  try {
                    e.setSelection(selection);
                  } catch (err) {
                    // Selection might be invalid, ignore
                  }
                }
              } catch (err) {
                // If paste fails, try updating the state as fallback
                console.warn('Failed to update editor directly, using state update:', err);
                setEditorValue(normalizedValue);
              }
            }
          }, 10);
        }
      } else {
        // Editor not ready yet, update state so it will be set when editor mounts
        setEditorValue(normalizedValue);
      }
      lastExternalValueRef.current = normalizedValue;
    }
  }, [value]);

  return (
    <ReactQuill
      ref={quillRef}
      theme="snow"
      value={editorValue}
      onChange={handleChange}
      modules={modules}
      placeholder=""
      className="bg-white"
    />
  );
}

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
