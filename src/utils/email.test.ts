import { validateEmail, suggestEmailDomain, normalizeEmail } from "./email";

describe("normalizeEmail", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  Jane.Doe@Example.COM  ")).toBe("jane.doe@example.com");
  });
});

describe("validateEmail", () => {
  it("accepts well-formed emails", () => {
    expect(validateEmail("jane.doe@example.com")).toEqual({ valid: true });
    expect(validateEmail("  jane+tag@sub.example.co.uk  ")).toEqual({ valid: true });
  });

  it("rejects missing @ or domain", () => {
    expect(validateEmail("notanemail")).toMatchObject({ valid: false, reason: "format" });
    expect(validateEmail("jane@")).toMatchObject({ valid: false, reason: "format" });
    expect(validateEmail("jane@example")).toMatchObject({ valid: false, reason: "format" });
    expect(validateEmail("@example.com")).toMatchObject({ valid: false, reason: "format" });
  });

  it("rejects spaces inside the address", () => {
    expect(validateEmail("jane doe@example.com")).toMatchObject({ valid: false, reason: "format" });
  });

  it("rejects known disposable domains, case-insensitively", () => {
    expect(validateEmail("someone@mailinator.com")).toMatchObject({ valid: false, reason: "disposable" });
    expect(validateEmail("someone@Guerrillamail.com")).toMatchObject({ valid: false, reason: "disposable" });
    expect(validateEmail("someone@10minutemail.com")).toMatchObject({ valid: false, reason: "disposable" });
  });

  it("accepts legitimate common providers", () => {
    expect(validateEmail("someone@gmail.com")).toEqual({ valid: true });
    expect(validateEmail("someone@icloud.com")).toEqual({ valid: true });
  });
});

describe("suggestEmailDomain", () => {
  it("suggests a correction for a one-letter typo of a common domain", () => {
    expect(suggestEmailDomain("someone@gmial.com")).toBe("gmail.com");
    expect(suggestEmailDomain("someone@yahooo.com")).toBe("yahoo.com");
    expect(suggestEmailDomain("someone@hotmai.com")).toBe("hotmail.com");
  });

  it("returns null for an already-correct common domain", () => {
    expect(suggestEmailDomain("someone@gmail.com")).toBeNull();
  });

  it("returns null when the domain is not close to any known provider", () => {
    expect(suggestEmailDomain("someone@example.com")).toBeNull();
  });
});
