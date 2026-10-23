import type { LlmAttachmentsQuery } from "@comexposium_vas/graphql";
import { getApiBase } from "@/lib/api-base";

export type LlmAttachmentRow = LlmAttachmentsQuery["llmAttachments"][number];

export type AttachmentLanguage = "FR" | "EN";

export function appLocaleToAttachmentLanguage(locale: string): AttachmentLanguage {
  return locale === "en" ? "EN" : "FR";
}

export type AttachmentIconKind = "pdf" | "txt";

export function attachmentIconKind(
  filename: string,
  mimetype?: string | null,
): AttachmentIconKind {
  if (
    mimetype === "application/pdf" ||
    filename.toLowerCase().endsWith(".pdf")
  ) {
    return "pdf";
  }
  return "txt";
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  const text = await res.text();
  if (!text) return fallback;
  try {
    const body = JSON.parse(text) as { message?: string | string[] };
    const msg = body.message;
    if (typeof msg === "string") return msg;
    if (Array.isArray(msg)) return msg.join(", ");
  } catch {
    /* not JSON */
  }
  return text.length > 200 ? fallback : text;
}

export async function uploadLlmAttachment(
  sessionId: string,
  file: File,
  language: AttachmentLanguage,
): Promise<LlmAttachmentRow> {
  const base = getApiBase();
  const form = new FormData();
  form.append("file", file);
  form.append("language", language);
  form.append("sessionId", sessionId);
  const res = await fetch(`${base}/api/admin/attachments`, {
    method: "POST",
    body: form,
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Upload failed (${res.status})`),
    );
  }
  return (await res.json()) as LlmAttachmentRow;
}

export async function fetchLlmAttachmentOcr(
  sessionId: string,
  id: string,
): Promise<string> {
  const base = getApiBase();
  const res = await fetch(
    `${base}/api/admin/attachments/${id}/ocr?sessionId=${encodeURIComponent(sessionId)}`,
    {
      credentials: "include",
    },
  );
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `OCR download failed (${res.status})`),
    );
  }
  return res.text();
}

export function downloadTextAsFile(
  content: string,
  filename: string,
  mime = "text/markdown;charset=utf-8",
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ocrDownloadFilename(originalFilename: string): string {
  const safe = originalFilename.replace(/"/g, "");
  return `${safe}.md`;
}
