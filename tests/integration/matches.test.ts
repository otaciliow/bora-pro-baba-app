import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openMatch } from "../../src/lib/matches";

const STORAGE_KEY = "bpb-open-match";
const CHANGE_EVENT = "bpb-match-change";

describe("abertura de partidas", () => {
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
    vi.stubGlobal("crypto", { randomUUID: () => "match-id" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("valida, persiste e anuncia a partida aberta", () => {
    const match = openMatch({
      date: "2099-12-31",
      time: "20:30",
      location: "  Arena  ",
    });

    expect(match).toEqual({
      id: "match-id",
      date: "2099-12-31",
      time: "20:30",
      location: "Arena",
      isOpen: true,
    });
    expect(JSON.parse(storage.get(STORAGE_KEY) ?? "null")).toEqual(match);
    expect(dispatchedEvents).toEqual([CHANGE_EVENT]);
  });

  it("não persiste nem anuncia a partida quando a validação falha", () => {
    expect(() => openMatch({
      date: "2099-12-31",
      time: "25:30",
      location: "Arena",
    })).toThrow();

    expect(storage.has(STORAGE_KEY)).toBe(false);
    expect(dispatchedEvents).toEqual([]);
  });
});
