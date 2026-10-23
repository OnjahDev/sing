import fs from 'node:fs';
import path from 'node:path';

export type ImportRowError = {
  file: string;
  row: number;
  reason: string;
  data?: unknown;
};

export class ImportReport {
  readonly startedAt = new Date().toISOString();
  private readonly errors: ImportRowError[] = [];
  /** Erreurs comptées sans détail (au-delà d'un plafond fixé par l'appelant). */
  private omittedErrorCount = 0;
  private counts: Record<string, { ok: number; ko: number }> = {};

  recordOk(file: string): void {
    this.bucket(file).ok += 1;
  }

  recordError(error: ImportRowError): void {
    this.errors.push(error);
    this.bucket(error.file).ko += 1;
  }

  /**
   * Compte une erreur sans en garder le détail : borne la mémoire et la taille du
   * rapport quand un fichier volumineux contient beaucoup de lignes invalides.
   */
  recordOmittedError(file: string): void {
    this.omittedErrorCount += 1;
    this.bucket(file).ko += 1;
  }

  hasErrors(): boolean {
    return this.errorCount() > 0;
  }

  errorCount(): number {
    return this.errors.length + this.omittedErrorCount;
  }

  /** Écrit un rapport JSON si au moins une erreur. Retourne le chemin écrit ou null. */
  writeIfAny(outDir: string): string | null {
    if (!this.hasErrors()) return null;
    fs.mkdirSync(outDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filePath = path.join(outDir, `import-report-${stamp}.json`);
    const payload = {
      startedAt: this.startedAt,
      finishedAt: new Date().toISOString(),
      counts: this.counts,
      errors: this.errors,
      // Champ absent quand rien n'est omis : rapports des autres imports inchangés.
      ...(this.omittedErrorCount > 0
        ? { omittedErrorCount: this.omittedErrorCount }
        : {}),
    };
    fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8');
    return filePath;
  }

  private bucket(file: string): { ok: number; ko: number } {
    if (!this.counts[file]) this.counts[file] = { ok: 0, ko: 0 };
    return this.counts[file];
  }
}
