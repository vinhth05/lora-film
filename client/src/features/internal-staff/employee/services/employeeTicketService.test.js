import { describe, expect, it } from 'vitest';
import { normalizeTicketReference } from './employeeTicketService';

describe('normalizeTicketReference', () => {
  it('keeps a plain ticket code', () => {
    expect(normalizeTicketReference('  TK-LORAFILM-001-A1  ')).toBe('TK-LORAFILM-001-A1');
  });

  it('extracts the ticket code from a QR URL', () => {
    expect(normalizeTicketReference('https://lorafilm.vn/tickets/abc?code=TK-100'))
      .toBe('TK-100');
  });

  it('extracts a known reference from JSON scanner payloads', () => {
    expect(normalizeTicketReference('{"ticketCode":"TK-JSON-1"}'))
      .toBe('TK-JSON-1');
  });

  it('uses the last URL path segment when no query reference exists', () => {
    expect(normalizeTicketReference('https://lorafilm.vn/tickets/550e8400-e29b-41d4-a716-446655440000'))
      .toBe('550e8400-e29b-41d4-a716-446655440000');
  });
});
