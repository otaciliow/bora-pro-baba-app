import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => {
  const handlers = new Map<string, (payload: unknown, filters: Array<[string, unknown]>) => unknown>();
  const setHandler = (table: string, operation: string, handler: (payload: unknown, filters: Array<[string, unknown]>) => unknown) => {
    handlers.set(`${table}:${operation}`, handler);
  };
  const from = (table: string) => {
    let operation = "select";
    let payload: unknown = null;
    const filters: Array<[string, unknown]> = [];
    const execute = () => Promise.resolve(
      handlers.get(`${table}:${operation}`)?.(payload, filters) ?? { data: null, error: null },
    );
    const chain: any = {
      select: vi.fn(() => { operation = "select"; return chain; }),
      insert: vi.fn((value: unknown) => { operation = "insert"; payload = value; return chain; }),
      update: vi.fn((value: unknown) => { operation = "update"; payload = value; return chain; }),
      delete: vi.fn(() => { operation = "delete"; return chain; }),
      eq: vi.fn((column: string, value: unknown) => { filters.push([column, value]); return chain; }),
      neq: vi.fn((column: string, value: unknown) => { filters.push([column, value]); return chain; }),
      order: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      maybeSingle: vi.fn(async () => execute()),
      single: vi.fn(async () => execute()),
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
        execute().then(resolve, reject),
    };
    return chain;
  };
  return { supabase: { auth: {}, from, rpc: vi.fn() }, setHandler };
});

vi.mock("../../src/integrations/supabase/client", () => ({
  supabase: mock.supabase,
}));

import { cancelPresence, confirmPresence, fetchMatchParticipants, fetchNextMatch } from "../../src/lib/queries";

describe("integração dos serviços de partidas", () => {
  beforeEach(() => {
    mock.setHandler("matches", "select", () => ({
      data: { id: "match-1", is_open: true, match_date: "2026-12-10T20:30:00Z" },
      error: null,
    }));
  });

  it("busca a próxima partida aberta", async () => {
    await expect(fetchNextMatch()).resolves.toMatchObject({ id: "match-1", is_open: true });
  });

  it("retorna presenças e convidados", async () => {
    mock.setHandler("match_presences", "select", () => ({
      data: [{ id: "presence-1", user_id: "user-1" }],
      error: null,
    }));
    mock.setHandler("match_guests", "select", () => ({
      data: [{ id: "guest-1", name: "Visitante", status: "approved" }],
      error: null,
    }));

    await expect(fetchMatchParticipants("match-1")).resolves.toEqual({
      presences: [{ id: "presence-1", user_id: "user-1" }],
      guests: [{ id: "guest-1", name: "Visitante", status: "approved" }],
    });
  });

  it("confirma presença com os dois identificadores", async () => {
    mock.setHandler("match_presences", "insert", () => ({ data: null, error: null }));
    await expect(confirmPresence("match-1", "user-1")).resolves.toBeUndefined();
  });

  it("propaga erro ao confirmar presença", async () => {
    mock.setHandler("match_presences", "insert", () => ({ data: null, error: new Error("presença recusada") }));
    await expect(confirmPresence("match-1", "user-1")).rejects.toThrow("presença recusada");
  });

  it("cancela presença usando partida e usuário", async () => {
    mock.setHandler("match_presences", "delete", () => ({ data: null, error: null }));
    await expect(cancelPresence("match-1", "user-1")).resolves.toBeUndefined();
  });
});
