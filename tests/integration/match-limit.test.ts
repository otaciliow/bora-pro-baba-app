import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMatchLimit } from "../../src/lib/match-limit";

const STORAGE_KEY = "bpb-match-limit";
const CHANGE_EVENT = "bpb-match-limit-change";

describe("persistência do limite de participantes", () => {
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

  it("persiste o limite ajustado e emite evento de atualização", () => {
    setMatchLimit(2.6);

    expect(storage.get(STORAGE_KEY)).toBe("4");
    expect(dispatchedEvents).toEqual([CHANGE_EVENT]);

    setMatchLimit(100);

    expect(storage.get(STORAGE_KEY)).toBe("40");
    expect(dispatchedEvents).toEqual([CHANGE_EVENT, CHANGE_EVENT]);
  });
});
