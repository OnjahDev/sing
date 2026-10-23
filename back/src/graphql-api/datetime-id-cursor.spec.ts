import {
  decodeDatetimeIdCursor,
  encodeDatetimeIdCursor,
  datetimeIdCursorWhere,
} from './datetime-id-cursor';

describe('datetime-id-cursor', () => {
  it('encode puis decode', () => {
    const createdAt = new Date('2026-05-19T12:00:00.000Z');
    const cursor = encodeDatetimeIdCursor(createdAt, 'gen-1');
    expect(decodeDatetimeIdCursor(cursor)).toEqual({
      createdAt,
      id: 'gen-1',
    });
  });

  it('retourne null pour un curseur invalide', () => {
    expect(decodeDatetimeIdCursor('not-valid')).toBeNull();
  });

  it('datetimeIdCursorWhere pour pagination descendante', () => {
    const createdAt = new Date('2026-05-19T12:00:00.000Z');
    expect(datetimeIdCursorWhere({ createdAt, id: 'b' })).toEqual({
      OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lt: 'b' } }],
    });
  });
});
