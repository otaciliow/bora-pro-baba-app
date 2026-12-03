import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => {
  const handlers = new Map<string, (payload: unknown) => unknown>();
  const auth = {
    getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
    signInWithPassword: vi.fn(async () => ({ data: { session: null, user: null }, error: null })),
    signUp: vi.fn(async () => ({ data: { user: null }, error: null })),
    signOut: vi.fn(async () => ({ error: null })),
  };
  const rpc = vi.fn(async () => ({ data: null, error: null }));
  const setHandler = (table: string, operation: string, handler: (payload: unknown) => unknown) => {
    handlers.set(`${table}:${operation}`, handler);
  };
  const from = (table: string) => {
    let operation = "select";
    let payload: unknown = null;
    const chain: any = {
      select: vi.fn(() => chain),
      insert: vi.fn((value: unknown) => { operation = "insert"; payload = value; return chain; }),
      update: vi.fn((value: unknown) => { operation = "update"; payload = value; return chain; }),
      eq: vi.fn(() => chain),
      maybeSingle: vi.fn(async () => handlers.get(`${table}:${operation}`)?.(payload) ?? { data: null, error: null }),
      single: vi.fn(async () => handlers.get(`${table}:${operation}`)?.(payload) ?? { data: null, error: null }),
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve(handlers.get(`${table}:${operation}`)?.(payload) ?? { data: null, error: null }).then(resolve, reject),
    };
    return chain;
  };
  return { supabase: { auth, from, rpc }, auth, setHandler };
});

vi.mock("../../src/integrations/supabase/client", () => ({
  supabase: mock.supabase,
}));

import { getSessionUser, signInWithPassword, signOut, signUpWithGroup } from "../../src/lib/auth-actions";

describe("integração simulada da autenticação", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("falha no login e não oculta o erro do Supabase", async () => {
    mock.auth.signInWithPassword.mockResolvedValueOnce({
      data: { session: null, user: null },
      error: new Error("credenciais inválidas"),
    });
    await expect(signInWithPassword("user@example.test", "senha")).rejects.toThrow("credenciais inválidas");
  });

  it("executa logout", async () => {
    await expect(signOut()).resolves.toBeUndefined();
    expect(mock.auth.signOut).toHaveBeenCalledOnce();
  });

  it("retorna usuário da sessão ou null", async () => {
    const user = { id: "user-1", email: "user@example.test" };
    mock.auth.getSession.mockResolvedValueOnce({ data: { session: { user } }, error: null });
    await expect(getSessionUser()).resolves.toEqual(user);

    mock.auth.getSession.mockResolvedValueOnce({ data: { session: null }, error: null });
    await expect(getSessionUser()).resolves.toBeNull();
  });

  it("encerra onboarding com perfil e RPC", async () => {
    mock.auth.signUp.mockResolvedValueOnce({
      data: { user: { id: "user-1" } },
      error: null,
    });
    mock.setHandler("profiles", "update", () => ({ data: null, error: null }));
    mock.supabase.rpc.mockResolvedValueOnce({ data: null, error: null });

    await expect(signUpWithGroup({
      email: "user@example.test",
      password: "senha",
      name: "Atleta",
      position: "midfielder",
      mode: "create",
      groupName: "Baba Teste",
    })).resolves.toEqual({ id: "user-1" });
  });
});
