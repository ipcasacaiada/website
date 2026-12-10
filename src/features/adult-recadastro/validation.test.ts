import { describe, expect, it } from "vitest";
import { emptyAdultRecadastroForm } from "./types";
import {
  classifyPastoralAssigneeChoice,
  computeConferenceDueAt,
  isConferenceOverdue,
  isValidAdultBirthDate,
  isValidCpf,
  normalizeBrazilMobile,
  normalizeCpf,
  validateAdultRecadastroForm,
} from "./validation";

describe("regras de validação do recadastro adulto", () => {
  const fixedNow = new Date("2026-12-10T15:00:00Z"); // 12:00 Recife

  it("valida fronteira de maioridade (18 anos) e datas de calendário", () => {
    expect(isValidAdultBirthDate("2008-12-10", fixedNow)).toBe(true);
    expect(isValidAdultBirthDate("2008-12-11", fixedNow)).toBe(false);
    expect(isValidAdultBirthDate("2015-01-01", fixedNow)).toBe(false);
    expect(isValidAdultBirthDate("2020-02-30", fixedNow)).toBe(false);
    expect(isValidAdultBirthDate("2027-01-01", fixedNow)).toBe(false);
  });

  it("valida CPF opcional e rejeita dígitos repetidos ou verificadores inválidos", () => {
    expect(normalizeCpf("")).toEqual({ ok: true, value: null });
    expect(normalizeCpf("   ")).toEqual({ ok: true, value: null });
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(normalizeCpf("529.982.247-25")).toEqual({ ok: true, value: "52998224725" });
    expect(normalizeCpf("529.982.247-26")).toEqual({ ok: false });
    expect(normalizeCpf("5299822472a")).toEqual({ ok: false });
  });

  it("aceita somente celular brasileiro com DDD válido da Anatel e nono dígito", () => {
    expect(normalizeBrazilMobile("(81) 99988-7766")).toEqual({ ok: true, value: "81999887766" });
    expect(normalizeBrazilMobile("+55 81 99988-7766")).toEqual({
      ok: true,
      value: "81999887766",
    });
    // Fixo sem 9º dígito
    expect(normalizeBrazilMobile("(81) 3456-7890")).toEqual({ ok: false });
    // DDD inexistente (20)
    expect(normalizeBrazilMobile("20999887766")).toEqual({ ok: false });
    // Número estrangeiro
    expect(normalizeBrazilMobile("+1 555 123 4567")).toEqual({ ok: false });
  });

  it("diferencia rascunho parcial de envio obrigatório e preserva zero filhos vs omitido", () => {
    const partial = { ...emptyAdultRecadastroForm, fullName: "Ana Fictícia" };
    expect(validateAdultRecadastroForm(partial, false, fixedNow).payload).toMatchObject({
      fullName: "Ana Fictícia",
      birthDate: null,
      sex: null,
      cpf: null,
      mobile: null,
      noPhone: false,
      maritalStatus: null,
      childrenCount: null,
    });

    const submitMissing = validateAdultRecadastroForm(partial, true, fixedNow);
    expect(submitMissing.payload).toBeNull();
    expect(submitMissing.errors).toHaveProperty("birthDate");
    expect(submitMissing.errors).toHaveProperty("sex");
    expect(submitMissing.errors).toHaveProperty("mobile");
    expect(submitMissing.errors).toHaveProperty("maritalStatus");

    const validNoPhone = validateAdultRecadastroForm(
      {
        ...partial,
        birthDate: "1990-05-15",
        sex: "Feminino",
        noPhone: true,
        maritalStatus: "Casado(a)",
        childrenCount: "0",
      },
      true,
      fixedNow,
    );
    expect(validNoPhone.payload).toMatchObject({
      cpf: null,
      mobile: null,
      noPhone: true,
      childrenCount: 0,
    });

    const conflictPhone = validateAdultRecadastroForm(
      {
        ...partial,
        birthDate: "1990-05-15",
        sex: "Feminino",
        mobile: "81999887766",
        noPhone: true,
        maritalStatus: "Solteiro(a)",
      },
      false,
      fixedNow,
    );
    expect(conflictPhone.payload).toBeNull();
    expect(conflictPhone.errors).toHaveProperty("mobile");
  });

  it("calcula prazo informativo de 60 dias desde o primeiro envio", () => {
    const first = "2026-11-10T12:00:00.000Z";
    const due = computeConferenceDueAt(first);
    expect(due).toBe("2027-01-09T12:00:00.000Z");
    expect(isConferenceOverdue(first, Date.parse("2027-01-09T12:00:00.000Z"))).toBe(false);
    expect(isConferenceOverdue(first, Date.parse("2027-01-09T12:00:00.001Z"))).toBe(true);
  });

  it("classifica ambiguidade no catálogo de responsáveis pastorais", () => {
    const items = [
      {
        accountUuid: "00000000-0000-4000-8000-000000000001",
        displayName: "João Fictício",
        roles: ["elder" as const],
      },
      {
        accountUuid: "00000000-0000-4000-8000-000000000002",
        displayName: "joão   fictício",
        roles: ["elder" as const],
      },
      {
        accountUuid: "00000000-0000-4000-8000-000000000003",
        displayName: "Pedro Fictício",
        roles: ["pastor" as const],
      },
      {
        accountUuid: "00000000-0000-4000-8000-000000000004",
        displayName: null,
        roles: ["pastor" as const],
      },
    ];
    expect(classifyPastoralAssigneeChoice(items, "00000000-0000-4000-8000-000000000001")).toBe(
      "ambiguous",
    );
    expect(classifyPastoralAssigneeChoice(items, "00000000-0000-4000-8000-000000000003")).toBe(
      "available",
    );
    expect(classifyPastoralAssigneeChoice(items, "00000000-0000-4000-8000-000000000004")).toBe(
      "missing_name",
    );
    expect(classifyPastoralAssigneeChoice(items, "00000000-0000-4000-8000-000000000099")).toBe(
      "not_found",
    );
  });
});
