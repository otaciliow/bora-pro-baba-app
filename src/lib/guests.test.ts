import { describe, expect, it } from "vitest";
import { GUEST_POSITIONS, GUEST_RATING, hostFromToken, inviteLink, makeGuest } from "./guests";

describe("visitantes", () => {
  it("lista as posições disponíveis", () => {
    expect(GUEST_POSITIONS).toEqual(["Goleiro", "Defensor", "Meia", "Atacante"]);
  });

  it("todo visitante entra com nota 5.0", () => {
    expect(GUEST_RATING).toBe(5);
    expect(makeGuest("Zé", "Meia", "Rafael").rating).toBe(5);
  });

  it("remove espaços do nome", () => {
    expect(makeGuest("  Zé  ", "Atacante", "Rafael").name).toBe("Zé");
  });

  it("cria visitante com posição e anfitrião informados e identificador", () => {
    expect(makeGuest("Zé", "Goleiro", "Rafael")).toMatchObject({
      name: "Zé",
      position: "Goleiro",
      rating: GUEST_RATING,
      invitedBy: "Rafael",
    });
    expect(makeGuest("Zé", "Goleiro", "Rafael").id).toBeTruthy();
  });

  it("codifica e recupera o anfitrião", () => {
    const link = inviteLink("https://baba.test", "João & Silva");
    const token = link.split("/").at(-1) ?? "";
    expect(hostFromToken(token)).toBe("João & Silva");
  });

  it("retorna null para token inválido", () => {
    expect(hostFromToken("%%%")).toBeNull();
  });
});
