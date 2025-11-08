// src/components/RichEditor.tsx
import { useRef } from "react";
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

  return (
    <ReactQuill
      ref={quillRef}
      theme="snow"
      value={value}
      onChange={onChange}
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
