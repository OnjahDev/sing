import { Injectable, Logger } from '@nestjs/common';
import { MistralConfigService } from './mistral.config';
import {
  MistralApiError,
  MistralHttpError,
  MistralResponseParseError,
  MistralTimeoutError,
} from './mistral.client';

export type MistralUploadedFile = {
  id: string;
  filename: string;
  bytes: number | null;
  mimetype: string | null;
};

type RawFileObject = {
  id?: unknown;
  filename?: unknown;
  bytes?: unknown;
  mimetype?: unknown;
};

type RawSignedUrl = { url?: unknown };

type RawOcrResponse = {
  pages?: Array<{ markdown?: unknown }>;
};

/**
 * Client de la Files API Mistral (`/v1/files`, `/v1/ocr`). Utilisé par la gestion
 * des pièces jointes : upload (purpose=ocr), URL signée, OCR (markdown), suppression.
 * Même style que {@link MistralClient} : `fetch` natif + `AbortController` + classes
 * d'erreur réutilisées. Timeout dédié (`filesTimeoutMs`) car upload/OCR sont plus lents.
 */
@Injectable()
export class MistralFilesClient {
  private readonly logger = new Logger(MistralFilesClient.name);

  constructor(private readonly config: MistralConfigService) {}

  /** Upload d'un fichier (multipart, purpose=ocr) → métadonnées Mistral dont le file_id. */
  async upload(
    filename: string,
    buffer: Buffer,
    mimetype: string | undefined,
  ): Promise<MistralUploadedFile> {
    const form = new FormData();
    form.append('purpose', 'ocr');
    form.append(
      'file',
      new Blob([new Uint8Array(buffer)], {
        type: mimetype || 'application/octet-stream',
      }),
      filename,
    );

    const raw = (await this.request('/files', {
      method: 'POST',
      body: form,
    })) as RawFileObject;

    const id = asString(raw.id);
    if (!id) {
      throw new MistralResponseParseError(
        'Upload Mistral sans champ id',
        JSON.stringify(raw).slice(0, 500),
      );
    }
    return {
      id,
      filename: asString(raw.filename) ?? filename,
      bytes: asNumber(raw.bytes),
      mimetype: asString(raw.mimetype) ?? mimetype ?? null,
    };
  }

  /** URL signée temporaire pour référencer le fichier en `document_url`. */
  async getSignedUrl(fileId: string, expiryHours = 24): Promise<string> {
    const raw = (await this.request(
      `/files/${encodeURIComponent(fileId)}/url?expiry=${expiryHours}`,
      { method: 'GET' },
    )) as RawSignedUrl;
    const url = asString(raw.url);
    if (!url) {
      throw new MistralResponseParseError(
        `URL signée absente pour le fichier ${fileId}`,
        JSON.stringify(raw).slice(0, 500),
      );
    }
    return url;
  }

  /** OCR du fichier → markdown concaténé page par page (modèle mistral-ocr-latest). */
  async ocr(fileId: string): Promise<string> {
    const signedUrl = await this.getSignedUrl(fileId);
    const raw = (await this.request('/ocr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'mistral-ocr-latest',
        document: { type: 'document_url', document_url: signedUrl },
      }),
    })) as RawOcrResponse;

    const pages = Array.isArray(raw.pages) ? raw.pages : [];
    return pages
      .map((p) => (typeof p?.markdown === 'string' ? p.markdown : ''))
      .join('\n\n')
      .trim();
  }

  /** Suppression du fichier côté Mistral. Idempotent : un 404 est ignoré. */
  async delete(fileId: string): Promise<void> {
    try {
      await this.request(`/files/${encodeURIComponent(fileId)}`, {
        method: 'DELETE',
      });
    } catch (err) {
      if (err instanceof MistralHttpError && err.status === 404) {
        this.logger.warn(
          `Fichier ${fileId} déjà absent côté Mistral (404 ignoré)`,
        );
        return;
      }
      throw err;
    }
  }

  private async request(
    path: string,
    init: { method: string; headers?: Record<string, string>; body?: BodyInit },
  ): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      this.config.filesTimeoutMs,
    );

    let response: Response;
    try {
      response = await fetch(`${this.config.baseUrl}${path}`, {
        method: init.method,
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          ...(init.headers ?? {}),
        },
        body: init.body,
        signal: controller.signal,
      });
    } catch (err) {
      if (isAbortError(err)) {
        throw new MistralTimeoutError(this.config.filesTimeoutMs);
      }
      throw new MistralApiError(
        `Échec réseau lors de l'appel Files Mistral : ${describeError(err)}`,
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      const body = await safeReadText(response);
      throw new MistralHttpError(response.status, truncate(body, 500));
    }

    const text = await safeReadText(response);
    if (text.length === 0) {
      return {};
    }
    try {
      return JSON.parse(text);
    } catch (err) {
      throw new MistralResponseParseError(
        `Réponse Files Mistral non-JSON : ${describeError(err)}`,
        truncate(text, 500),
      );
    }
  }
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function isAbortError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === 'AbortError' || err.name === 'TimeoutError')
  );
}

function describeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

async function safeReadText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return '';
  }
}

function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max)}…`;
}
