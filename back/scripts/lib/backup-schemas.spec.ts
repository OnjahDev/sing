import {
  ATTACHMENTS_BACKUP_VERSION,
  anyAttachmentsBackupSchema,
  attachmentsBackupSchema,
} from './attachments-backup.schema';
import {
  PROMPTS_BACKUP_VERSION,
  anyPromptsBackupSchema,
  promptsBackupSchema,
} from './prompts-backup.schema';

describe('attachments backup schema (v2 + tolérance v1)', () => {
  // Élément sans salon (forme v1) ; la forme v2 = ce socle + sessionId.
  const attachmentBase = {
    mistralFileId: 'file-abc',
    filename: 'doc.pdf',
    mimetype: 'application/pdf',
    bytes: 1234,
    enabled: true,
    language: 'FR' as const,
    ocrMarkdown: '# titre',
    createdAt: '2026-06-20T08:00:00.000Z',
  };
  const v2 = {
    version: 2 as const,
    exportedAt: '2026-06-25T10:00:00.000Z',
    attachments: [{ sessionId: 'silmo-paris-2026', ...attachmentBase }],
  };

  it('exporte/valide un backup v2 (sessionId par pièce jointe)', () => {
    expect(ATTACHMENTS_BACKUP_VERSION).toBe(2);
    expect(() => attachmentsBackupSchema.parse(v2)).not.toThrow();
  });

  it('rejette un élément v2 sans sessionId', () => {
    const bad = { ...v2, attachments: [attachmentBase] };
    expect(() => attachmentsBackupSchema.parse(bad)).toThrow();
  });

  it("accepte un backup v1 legacy (sans salon) via l'union tolérante", () => {
    const v1 = {
      version: 1,
      exportedAt: v2.exportedAt,
      attachments: [attachmentBase],
    };
    const parsed = anyAttachmentsBackupSchema.parse(v1);
    expect(parsed.version).toBe(1);
    expect('sessionId' in parsed.attachments[0]).toBe(false);
  });

  it('discrimine correctement un backup v2 via la version', () => {
    const parsed = anyAttachmentsBackupSchema.parse(v2);
    expect(parsed.version).toBe(2);
    if (parsed.version === 2) {
      expect(parsed.attachments[0].sessionId).toBe('silmo-paris-2026');
    }
  });
});

describe('prompts backup schema (v2 par salon + tolérance v1)', () => {
  // Prompt sans salon (forme v1) ; la forme v2 = ce socle + sessionId.
  const promptBase = {
    type: 'SYSTEM' as const,
    name: 'Custom system',
    description: null,
    content: 'tu es un assistant',
    createdAt: '2026-06-20T08:00:00.000Z',
  };
  const v2 = {
    version: 2 as const,
    exportedAt: '2026-06-25T10:00:00.000Z',
    prompts: [{ sessionId: 'silmo-paris-2026', ...promptBase }],
    settings: {
      llmMode: 'LIVE',
      sessions: [
        {
          sessionId: 'silmo-paris-2026',
          activeSystemPrompt: {
            type: 'SYSTEM' as const,
            name: 'Custom system',
          },
          activeUserBrief1Prompt: null,
          activeUserBrief2Prompt: null,
          activeUserPitchPrompt: null,
          activeUserMailPrompt: null,
        },
      ],
    },
  };

  it('exporte/valide un backup v2 (sessionId par prompt + settings par salon)', () => {
    expect(PROMPTS_BACKUP_VERSION).toBe(2);
    expect(() => promptsBackupSchema.parse(v2)).not.toThrow();
  });

  it('rejette un prompt v2 sans sessionId', () => {
    const bad = { ...v2, prompts: [promptBase] };
    expect(() => promptsBackupSchema.parse(bad)).toThrow();
  });

  it("accepte un backup v1 legacy (settings globaux) via l'union tolérante", () => {
    const v1 = {
      version: 1,
      exportedAt: v2.exportedAt,
      prompts: [
        {
          type: 'USER_CONTEXT',
          name: 'legacy',
          description: null,
          content: 'x',
          createdAt: v2.exportedAt,
        },
      ],
      settings: {
        llmMode: 'MOCK',
        activeSystemPrompt: null,
        activeUserBrief1Prompt: null,
        activeUserBrief2Prompt: null,
        activeUserPitchPrompt: null,
      },
    };
    const parsed = anyPromptsBackupSchema.parse(v1);
    expect(parsed.version).toBe(1);
    if (parsed.version === 1) {
      expect(parsed.settings).not.toHaveProperty('sessions');
    }
  });

  it('discrimine un backup v2 et expose settings.sessions', () => {
    const parsed = anyPromptsBackupSchema.parse(v2);
    expect(parsed.version).toBe(2);
    if (parsed.version === 2) {
      expect(parsed.settings.sessions[0].sessionId).toBe('silmo-paris-2026');
    }
  });
});
