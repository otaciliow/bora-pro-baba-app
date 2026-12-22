import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addGuest, removeGuest } from "../../src/lib/guests";

const STORAGE_KEY = "bpb-mock-guests";
const CHANGE_EVENT = "bpb-guests-change";

describe("persistência de visitantes", () => {
  let storage: Map<string, string>;
  let dispatchedEvents: string[];

  beforeEach(() => {
    storage = new Map();
    dispatchedEvents = [];
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
      },
      dispatchEvent: (event: Event) => {
        dispatchedEvents.push(event.type);
        return true;
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("adiciona e remove visitante do armazenamento e notifica as mudanças", () => {
    const guest = addGuest("  Zé  ", "Meia", "Rafael");

    expect(guest.name).toBe("Zé");
    expect(JSON.parse(storage.get(STORAGE_KEY) ?? "[]")).toEqual([guest]);
    expect(dispatchedEvents).toEqual([CHANGE_EVENT]);

    removeGuest(guest.id);

    expect(JSON.parse(storage.get(STORAGE_KEY) ?? "[]")).toEqual([]);
    expect(dispatchedEvents).toEqual([CHANGE_EVENT, CHANGE_EVENT]);
  });

  it("recupera o armazenamento quando os dados existentes estão malformados", () => {
    storage.set(STORAGE_KEY, "{invalid");

    const guest = addGuest("Zé", "Atacante", "Rafael");

    expect(JSON.parse(storage.get(STORAGE_KEY) ?? "[]")).toEqual([guest]);
    expect(dispatchedEvents).toEqual([CHANGE_EVENT]);
  });
});
