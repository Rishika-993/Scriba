"use client";

import { useEffect, useMemo, useState } from "react";
import PDFAnnotator from "@/components/PDFAnnotator";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Home() {
  const [pdfUrl, setPdfUrl] = useState(
    "https://mozilla.github.io/pdf.js/web/compressed.tracemonkey-pldi-09.pdf"
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string>("");
  const [uploadKey, setUploadKey] = useState<string>("");
  const [busy, setBusy] = useState(false);

  // Mock dev login for the demo APIs (matches server mock user id:1)
  const devLogin = () => {
    localStorage.setItem("bearer_token", "dev-token");
    alert("Dev token set. API calls will be authenticated.");
  };

  const devLogout = () => {
    localStorage.removeItem("bearer_token");
    alert("Dev token cleared.");
  };

  const onPickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    setSelectedFile(f);
  };

  const uploadToS3 = async () => {
    if (!selectedFile) return;
    try {
      setBusy(true);
      const ext = selectedFile.name.split(".").pop() || "pdf";
      const key = `uploads/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

      const presignRes = await fetch("/api/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("bearer_token") || "dev"}`,
        },
        body: JSON.stringify({ key, contentType: selectedFile.type || "application/pdf" }),
      });
      if (!presignRes.ok) {
        const err = await presignRes.json().catch(() => ({}));
        throw new Error(err.error || "Failed to get presigned URL");
      }
      const { uploadUrl, viewUrl, key: savedKey } = await presignRes.json();

      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": selectedFile.type || "application/pdf" },
        body: selectedFile,
      });
      if (!putRes.ok) throw new Error("S3 upload failed");

      setUploadedUrl(viewUrl);
      setUploadKey(savedKey);
      setPdfUrl(viewUrl);
      alert("Upload complete! Viewer updated to the uploaded PDF.");
    } catch (e: any) {
      alert(e?.message || "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container mx-auto max-w-6xl py-8 space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>PDF Document Viewer + Annotation Tool</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Demo: open a PDF, draw rectangle highlights, and persist annotations to the backend. Use the
            Dev Login button once to enable authenticated API calls.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={devLogin}>Dev Login</Button>
            <Button variant="secondary" onClick={devLogout}>Clear Dev Token</Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="pdfUrl">PDF URL</Label>
              <Input id="pdfUrl" value={pdfUrl} onChange={(e) => setPdfUrl(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="file">Upload PDF to S3 (presigned)</Label>
              <div className="flex items-center gap-2">
                <Input id="file" type="file" accept="application/pdf" onChange={onPickFile} />
                <Button disabled={!selectedFile || busy} onClick={uploadToS3}>
                  {busy ? "Uploading..." : "Upload"}
                </Button>
              </div>
              {uploadedUrl ? (
                <p className="text-xs text-muted-foreground break-all">
                  Uploaded: {uploadedUrl}
                  <br />Key: {uploadKey}
                </p>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      <PDFAnnotator initialUrl={pdfUrl} documentId={1} />

      <Card>
        <CardHeader>
          <CardTitle>How to run locally</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <ul className="list-disc pl-5 text-sm">
            <li>Copy .env values for Turso from the repo state (already present in this project).</li>
            <li>Create and add AWS creds for S3: AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, S3_BUCKET.</li>
            <li>Install deps: bun install or npm install.</li>
            <li>Start dev server: bun dev or npm run dev.</li>
            <li>Click "Dev Login" to set a bearer token for the demo (matches mock backend user id 1).</li>
            <li>Use the default sample PDF URL or upload your own via the S3 uploader.</li>
            <li>Draw rectangles to create annotations; they will POST to /api/annotations.</li>
            <li>APIs available: /api/documents, /api/annotations, /api/upload, /api/sse.</li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Deploy + Backend Notes</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <ul className="list-disc pl-5">
            <li>Replace mock auth in src/lib/auth.ts with real Better Auth session validation already scaffolded.</li>
            <li>Point the DB to your managed Postgres or keep Turso/SQLite; schema is in drizzle.</li>
            <li>S3 writes are namespaced per-user under users/{`{userId}`}/key.</li>
            <li>SSE at /api/sse?document_id=1 streams live annotation events.</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}