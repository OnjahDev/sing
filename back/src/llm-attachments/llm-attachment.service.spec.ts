import { NotFoundException } from '@nestjs/common';
import type { LlmAttachment } from '@prisma/client';
import { LlmAttachmentService } from './llm-attachment.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { MistralFilesClient } from '../mistral/mistral-files.client';

const SESSION_ID = 'silmo-paris-2026';

function makeRow(over: Partial<LlmAttachment> = {}): LlmAttachment {
  return {
    id: 'att1',
    sessionId: SESSION_ID,
    mistralFileId: 'file-1',
    filename: 'catalogue.pdf',
    mimetype: 'application/pdf',
    bytes: 1234,
    enabled: false,
    ocrMarkdown: null,
    language: 'FR',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...over,
  };
}

type Delegate = {
  findMany: jest.Mock;
  findUnique: jest.Mock;
  findFirst: jest.Mock;
  create: jest.Mock;
  update: jest.Mock;
  delete: jest.Mock;
};

function setup(over: Partial<Delegate> = {}) {
  const delegate: Delegate = {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    ...over,
  };
  const prisma = { llmAttachment: delegate } as unknown as PrismaService;
  const files = {
    upload: jest.fn(),
    getSignedUrl: jest.fn(),
    ocr: jest.fn(),
    delete: jest.fn(),
  };
  const service = new LlmAttachmentService(
    prisma,
    files as unknown as MistralFilesClient,
  );
  return { service, delegate, files };
}

describe('LlmAttachmentService', () => {
  it('upload : envoie à Mistral puis crée la ligne désactivée, scopée par session', async () => {
    const { service, delegate, files } = setup();
    files.upload.mockResolvedValue({
      id: 'file-9',
      filename: 'plaquette.pdf',
      bytes: 999,
      mimetype: 'application/pdf',
    });
    delegate.create.mockResolvedValue(
      makeRow({
        id: 'att9',
        mistralFileId: 'file-9',
        filename: 'plaquette.pdf',
      }),
    );

    const view = await service.upload(
      SESSION_ID,
      'plaquette.pdf',
      Buffer.from('x'),
      'application/pdf',
    );

    expect(files.upload).toHaveBeenCalledWith(
      'plaquette.pdf',
      expect.any(Buffer),
      'application/pdf',
    );
    expect(delegate.create).toHaveBeenCalledWith({
      data: {
        sessionId: SESSION_ID,
        mistralFileId: 'file-9',
        filename: 'plaquette.pdf',
        mimetype: 'application/pdf',
        bytes: 999,
        enabled: false,
        language: 'FR',
      },
    });
    expect(view.id).toBe('att9');
    expect(view.enabled).toBe(false);
    expect(view.hasOcrCache).toBe(false);
  });

  it('list : ne renvoie que les pièces jointes de la session', async () => {
    const { service, delegate } = setup();
    delegate.findMany.mockResolvedValue([makeRow()]);

    await service.list(SESSION_ID);

    expect(delegate.findMany).toHaveBeenCalledWith({
      where: { sessionId: SESSION_ID },
      orderBy: { createdAt: 'asc' },
    });
  });

  it('delete : supprime côté Mistral puis la ligne', async () => {
    const { service, delegate, files } = setup();
    delegate.findFirst.mockResolvedValue(makeRow());
    delegate.delete.mockResolvedValue(makeRow());

    await service.delete(SESSION_ID, 'att1');

    expect(delegate.findFirst).toHaveBeenCalledWith({
      where: { id: 'att1', sessionId: SESSION_ID },
    });
    expect(files.delete).toHaveBeenCalledWith('file-1');
    expect(delegate.delete).toHaveBeenCalledWith({ where: { id: 'att1' } });
  });

  it('delete : 404 si la pièce jointe est introuvable dans la session', async () => {
    const { service, delegate, files } = setup();
    delegate.findFirst.mockResolvedValue(null);
    await expect(service.delete(SESSION_ID, 'nope')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(files.delete).not.toHaveBeenCalled();
  });

  it('delete : 404 si la pièce jointe appartient à un autre salon (deny cross-session)', async () => {
    const { service, delegate, files } = setup();
    // findFirst({ id, sessionId }) ne matche pas → comme introuvable.
    delegate.findFirst.mockResolvedValue(null);
    await expect(
      service.delete('autre-salon-2026', 'att1'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(files.delete).not.toHaveBeenCalled();
  });

  it('getOcrMarkdown : sert le cache sans rappeler Mistral', async () => {
    const { service, delegate, files } = setup();
    delegate.findFirst.mockResolvedValue(
      makeRow({ ocrMarkdown: '# déjà en cache' }),
    );

    const out = await service.getOcrMarkdown(SESSION_ID, 'att1');

    expect(out).toEqual({
      filename: 'catalogue.pdf',
      markdown: '# déjà en cache',
    });
    expect(files.ocr).not.toHaveBeenCalled();
    expect(delegate.update).not.toHaveBeenCalled();
  });

  it('getOcrMarkdown : OCR puis mise en cache si absent', async () => {
    const { service, delegate, files } = setup();
    delegate.findFirst.mockResolvedValue(makeRow({ ocrMarkdown: null }));
    files.ocr.mockResolvedValue('# texte ocr');
    delegate.update.mockResolvedValue(makeRow({ ocrMarkdown: '# texte ocr' }));

    const out = await service.getOcrMarkdown(SESSION_ID, 'att1');

    expect(files.ocr).toHaveBeenCalledWith('file-1');
    expect(delegate.update).toHaveBeenCalledWith({
      where: { id: 'att1' },
      data: { ocrMarkdown: '# texte ocr' },
    });
    expect(out.markdown).toBe('# texte ocr');
  });

  it('getEnabledSignedUrls : filtre par session et ignore les pièces jointes en échec', async () => {
    const { service, delegate, files } = setup();
    delegate.findMany.mockResolvedValue([
      makeRow({ id: 'a', mistralFileId: 'f-a' }),
      makeRow({ id: 'b', mistralFileId: 'f-b' }),
    ]);
    files.getSignedUrl
      .mockResolvedValueOnce('https://signed/a')
      .mockRejectedValueOnce(new Error('gone'));

    const urls = await service.getEnabledSignedUrls(SESSION_ID, 'FR');

    expect(delegate.findMany).toHaveBeenCalledWith({
      where: { sessionId: SESSION_ID, enabled: true, language: 'FR' },
      orderBy: { createdAt: 'asc' },
    });
    expect(urls).toEqual(['https://signed/a']);
  });
});
