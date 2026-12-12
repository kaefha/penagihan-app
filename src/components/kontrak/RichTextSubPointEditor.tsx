"use client";

import { useEffect, useRef } from "react";
import { Bold, Italic, RemoveFormatting, Underline } from "lucide-react";
import { Button } from "@/components/ui/button";

function sanitizeInlineHtml(rawHtml: string): string {
  if (!rawHtml) return "";
  if (typeof window === "undefined") return rawHtml;

  const doc = new DOMParser().parseFromString(rawHtml, "text/html");

  function walk(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === "br") return "<br/>";

    const children = Array.from(el.childNodes).map(walk).join("");
    if (!children) return "";

    if (tag === "b" || tag === "strong") return `<b>${children}</b>`;
    if (tag === "i" || tag === "em") return `<i>${children}</i>`;
    if (tag === "u") return `<u>${children}</u>`;
    if (tag === "div" || tag === "p") {
      return el.previousSibling ? `<br/>${children}` : children;
    }

    // Handle inline font-weight/style from pasted content or browser quirks
    let wrapped = children;
    const fw = el.style?.fontWeight;
    if (fw === "bold" || Number(fw) >= 600) wrapped = `<b>${wrapped}</b>`;
    if (el.style?.fontStyle === "italic") wrapped = `<i>${wrapped}</i>`;
    if (el.style?.textDecoration?.includes("underline")) wrapped = `<u>${wrapped}</u>`;
    return wrapped;
  }

  return Array.from(doc.body.childNodes)
    .map(walk)
    .join("")
    .replace(/(<br\/>)+$/g, "");
}

function toEditorHtml(val: string): string {
  if (!val) return "";
  // Jika sudah berisi tag inline HTML, pertahankan; jika teks polos berisi \n, ubah ke <br/>
  if (/<\/?(b|strong|i|em|u|br)\b[^>]*>/i.test(val)) {
    return val;
  }
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r?\n/g, "<br/>");
}

interface RichTextSubPointEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
}

export function RichTextSubPointEditor({
  value,
  onChange,
  placeholder = "Isi sub-poin...",
}: RichTextSubPointEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastCommittedRef = useRef<string>(value);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastCommittedRef.current && document.activeElement !== el) {
      el.innerHTML = toEditorHtml(value);
      lastCommittedRef.current = value;
    }
  }, [value]);

  useEffect(() => {
    const el = editorRef.current;
    if (el && !el.innerHTML && value) {
      el.innerHTML = toEditorHtml(value);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function emitChange() {
    const el = editorRef.current;
    if (!el) return;
    const clean = sanitizeInlineHtml(el.innerHTML);
    lastCommittedRef.current = clean;
    onChange(clean);
  }

  function applyCommand(cmd: "bold" | "italic" | "underline" | "removeFormat") {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(cmd, false);
    emitChange();
  }

  return (
    <div className="flex-1 overflow-hidden rounded-lg border border-input bg-background focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
      <div className="flex items-center gap-0.5 border-b bg-muted/30 px-1.5 py-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title="Tebal (Ctrl+B)"
          onMouseDown={(e) => {
            e.preventDefault();
            applyCommand("bold");
          }}
        >
          <Bold className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title="Miring (Ctrl+I)"
          onMouseDown={(e) => {
            e.preventDefault();
            applyCommand("italic");
          }}
        >
          <Italic className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title="Garis Bawah (Ctrl+U)"
          onMouseDown={(e) => {
            e.preventDefault();
            applyCommand("underline");
          }}
        >
          <Underline className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          title="Hapus Format"
          onMouseDown={(e) => {
            e.preventDefault();
            applyCommand("removeFormat");
          }}
        >
          <RemoveFormatting className="h-3.5 w-3.5" />
        </Button>
        <span className="ml-auto pr-1 text-[10px] text-muted-foreground">
          Ctrl+B / Ctrl+I / Ctrl+U
        </span>
      </div>

      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={emitChange}
        onBlur={emitChange}
        onKeyDown={(e) => {
          if (e.ctrlKey || e.metaKey) {
            const k = e.key.toLowerCase();
            if (k === "b") {
              e.preventDefault();
              e.stopPropagation();
              applyCommand("bold");
            } else if (k === "i") {
              e.preventDefault();
              e.stopPropagation();
              applyCommand("italic");
            } else if (k === "u") {
              e.preventDefault();
              e.stopPropagation();
              applyCommand("underline");
            }
          }
        }}
        className="min-h-12 w-full px-2.5 py-2 text-xs leading-relaxed outline-none empty:before:pointer-events-none empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)]"
      />
    </div>
  );
}
