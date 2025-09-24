"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Configure worker from CDN to avoid bundling issues
pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.js`;

export type Rect = { x: number; y: number; width: number; height: number };
export type Annotation = {
  id?: number;
  documentId?: number;
  pageNumber: number;
  type: "highlight" | "note" | "rect";
  rect?: Rect;
  color?: string;
  comment?: string | null;
};

export default function PDFAnnotator({
  initialUrl,
  documentId,
}: {
  initialUrl: string;
  documentId?: number;
}) {
  const [fileUrl, setFileUrl] = useState(initialUrl);
  const [numPages, setNumPages] = useState<number>(0);
  const [scale, setScale] = useState(1.2);
  const [color, setColor] = useState("#ffff00");
  const [mode, setMode] = useState<"select" | "rect">("rect");
  const [annotations, setAnnotations] = useState<Annotation[]>([]);

  // For drawing
  const [isDrawing, setIsDrawing] = useState(false);
  const startPoint = useRef<{ x: number; y: number } | null>(null);
  const currentPageRef = useRef<number>(1);

  const containerRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const loadAnnotations = async () => {
    if (!documentId) return;
    try {
      const res = await fetch(`/api/annotations?document_id=${documentId}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("bearer_token") || "dev"}` },
      });
      if (res.ok) {
        const data = await res.json();
        setAnnotations(
          data.map((a: any) => ({
            id: a.id,
            documentId: a.documentId,
            pageNumber: a.pageNumber,
            type: a.type,
            rect: a.rect ? JSON.parse(a.rect) : undefined,
            color: a.color ?? undefined,
            comment: a.comment ?? undefined,
          }))
        );
      }
    } catch (e) {
      // ignore for demo
    }
  };

  useEffect(() => {
    loadAnnotations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId]);

  function onDocumentLoadSuccess({ numPages }: { numPages: number }) {
    setNumPages(numPages);
  }

  const onMouseDown = (e: React.MouseEvent, pageNumber: number) => {
    if (mode !== "rect") return;
    const container = containerRefs.current.get(pageNumber);
    if (!container) return;
    const rect = container.getBoundingClientRect();
    startPoint.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    currentPageRef.current = pageNumber;
    setIsDrawing(true);
  };

  const onMouseMove = (e: React.MouseEvent, pageNumber: number) => {
    if (!isDrawing || mode !== "rect") return;
    const container = containerRefs.current.get(pageNumber);
    if (!container || currentPageRef.current !== pageNumber || !startPoint.current) return;
    const rect = container.getBoundingClientRect();
    const x = Math.min(startPoint.current.x, e.clientX - rect.left);
    const y = Math.min(startPoint.current.y, e.clientY - rect.top);
    const width = Math.abs(e.clientX - rect.left - startPoint.current.x);
    const height = Math.abs(e.clientY - rect.top - startPoint.current.y);

    // Draw a preview rectangle by setting a data attribute
    const preview = container.querySelector<HTMLDivElement>(".preview-rect");
    if (preview) {
      preview.style.left = `${x}px`;
      preview.style.top = `${y}px`;
      preview.style.width = `${width}px`;
      preview.style.height = `${height}px`;
      preview.style.background = `${color}55`;
      preview.style.border = `2px solid ${color}`;
      preview.style.display = width > 2 && height > 2 ? "block" : "none";
    }
  };

  const onMouseUp = async (e: React.MouseEvent, pageNumber: number) => {
    if (!isDrawing || mode !== "rect") return;
    setIsDrawing(false);
    const container = containerRefs.current.get(pageNumber);
    if (!container || !startPoint.current) return;

    const rect = container.getBoundingClientRect();
    const x0 = startPoint.current.x;
    const y0 = startPoint.current.y;
    const x1 = e.clientX - rect.left;
    const y1 = e.clientY - rect.top;

    const ann: Annotation = {
      pageNumber,
      type: "rect",
      rect: {
        x: Math.min(x0, x1),
        y: Math.min(y0, y1),
        width: Math.abs(x1 - x0),
        height: Math.abs(y1 - y0),
      },
      color,
      comment: null,
      documentId,
    };

    setAnnotations((prev) => [...prev, ann]);

    // Persist if documentId present
    if (documentId) {
      try {
        await fetch("/api/annotations", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("bearer_token") || "dev"}`,
          },
          body: JSON.stringify({
            documentId,
            pageNumber,
            type: "rect",
            rect: ann.rect,
            color,
            comment: null,
          }),
        });
      } catch {}
    }

    // Hide preview
    const preview = container.querySelector<HTMLDivElement>(".preview-rect");
    if (preview) preview.style.display = "none";
    startPoint.current = null;
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>PDF Viewer & Annotator</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex gap-2 items-center">
            <Input
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
              placeholder="Enter PDF URL"
            />
            <Select value={mode} onValueChange={(v: any) => setMode(v)}>
              <SelectTrigger className="w-[160px]"><SelectValue placeholder="Mode" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="select">Select</SelectItem>
                <SelectItem value="rect">Rectangle</SelectItem>
              </SelectContent>
            </Select>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              title="Annotation color"
              className="h-9 w-12 rounded border"
            />
            <Button onClick={() => setScale((s) => Math.max(0.5, s - 0.1))}>-</Button>
            <div className="w-10 text-center">{(scale * 100).toFixed(0)}%</div>
            <Button onClick={() => setScale((s) => Math.min(2, s + 0.1))}>+</Button>
          </div>

          <Document file={fileUrl} onLoadSuccess={onDocumentLoadSuccess} loading={<div>Loading PDF…</div>}>
            {Array.from(new Array(numPages), (_el, idx) => (
              <div key={idx} className="relative mb-4 border rounded" ref={(el) => el && containerRefs.current.set(idx + 1, el)}
                   onMouseDown={(e) => onMouseDown(e, idx + 1)}
                   onMouseMove={(e) => onMouseMove(e, idx + 1)}
                   onMouseUp={(e) => onMouseUp(e, idx + 1)}>
                <Page pageNumber={idx + 1} scale={scale} renderAnnotationLayer renderTextLayer />
                {/* Preview rectangle */}
                <div className="preview-rect absolute hidden" />
                {/* Saved rectangles for this page */}
                {annotations
                  .filter((a) => a.pageNumber === idx + 1 && a.rect)
                  .map((a, i) => (
                    <div
                      key={`${a.id ?? "local"}-${i}`}
                      className="absolute pointer-events-none"
                      style={{
                        left: a.rect!.x,
                        top: a.rect!.y,
                        width: a.rect!.width,
                        height: a.rect!.height,
                        background: `${a.color || "#ffff00"}55`,
                        border: `2px solid ${a.color || "#ffff00"}`,
                      }}
                      title={a.comment || ""}
                    />
                  ))}
              </div>
            ))}
          </Document>
        </CardContent>
      </Card>
    </div>
  );
}