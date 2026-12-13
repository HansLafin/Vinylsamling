import { describe, expect, it } from 'vitest';
import { toCsv } from '../src/lib/account';

describe('CSV-export', () => {
  it('semikolon, citat runt specialtecken, BOM för å ä ö', () => {
    const t = toCsv([{ artist: 'Kent', titel: 'Hagnesta Hill', 'år': '1999' }, { artist: 'A; "B"', titel: 'Rad\nny', 'år': null }]);
    expect(t.startsWith('﻿')).toBe(true);
    expect(t.slice(1).split('\r\n')).toEqual(['artist;titel;år', 'Kent;Hagnesta Hill;1999', '"A; ""B""";"Rad\nny";']);
  });
});
