import { getPiperVoiceId, hasPiperVoice, getPiperLanguages, getPiperVoiceInfo } from "../piperTTS";

describe("hasPiperVoice", () => {
  test("returns true for supported Piper languages", () => {
    expect(hasPiperVoice("en-US")).toBe(true);
    expect(hasPiperVoice("en-GB")).toBe(true);
    expect(hasPiperVoice("hi-IN")).toBe(true);
    expect(hasPiperVoice("de-DE")).toBe(true);
    expect(hasPiperVoice("fr-FR")).toBe(true);
    expect(hasPiperVoice("ru-RU")).toBe(true);
  });

  test("returns true for newly added Piper locales", () => {
    ["bn-IN", "te-IN", "mr-IN", "ml-IN", "it-IT", "pt-BR", "pt-PT",
      "ko-KR", "vi-VN", "id-ID", "ne-NP",
      "ur-PK", "ar-SA", "ar-EG", "bg-BG", "da-DK", "nb-NO", "fi-FI",
      "el-GR", "cs-CZ", "ro-RO", "sk-SK", "sl-SI", "sr-RS",
      "lv-LV", "et-EE", "cy-GB", "eu-ES", "lb-LU", "sw-KE", "ko-KR", "ka-GE",
      "sv-SE", "tr-TR"].forEach((language) => {
      expect(hasPiperVoice(language)).toBe(true);
    });
  });

  test("returns false for languages without a suitable Piper model", () => {
    expect(hasPiperVoice("ta-IN")).toBe(false);
    expect(hasPiperVoice("gu-IN")).toBe(false);
    expect(hasPiperVoice("kn-IN")).toBe(false);
    expect(hasPiperVoice("ja-JP")).toBe(false);
    expect(hasPiperVoice("zh-CN")).toBe(false);
    expect(hasPiperVoice("th-TH")).toBe(false);
    expect(hasPiperVoice("lt-LT")).toBe(false);
    expect(hasPiperVoice("zh-HK")).toBe(false);
    expect(hasPiperVoice("xyz")).toBe(false);
  });

  test("returns false for empty/null input", () => {
    expect(hasPiperVoice("")).toBe(false);
    expect(hasPiperVoice(null)).toBe(false);
    expect(hasPiperVoice(undefined)).toBe(false);
  });
});

describe("getPiperVoiceId", () => {
  test("returns correct male voice ID for en-US", () => {
    expect(getPiperVoiceId("en-US", "male")).toBe("en_US-hfc_male-medium");
  });

  test("returns correct female voice ID for en-US", () => {
    expect(getPiperVoiceId("en-US", "female")).toBe("en_US-hfc_female-medium");
  });

  test("returns Hindi voice IDs", () => {
    expect(getPiperVoiceId("hi-IN", "male")).toBe("hi_IN-pratham-medium");
    expect(getPiperVoiceId("hi-IN", "female")).toBe("hi_IN-priyamvada-medium");
  });

  test("returns the same model for both options when the catalog has one voice", () => {
    expect(getPiperVoiceId("bn-IN", "male")).toBe("bn_BD-google-medium");
    expect(getPiperVoiceId("bn-IN", "female")).toBe("bn_BD-google-medium");
    expect(getPiperVoiceId("sk-SK", "male")).toBe("sk_SK-lili-medium");
    expect(getPiperVoiceId("sk-SK", "female")).toBe("sk_SK-lili-medium");
  });

  test("returns correct voice IDs for en-GB", () => {
    expect(getPiperVoiceId("en-GB", "male")).toBe("en_GB-alan-medium");
    expect(getPiperVoiceId("en-GB", "female")).toBe("en_GB-jenny_dioco-medium");
  });

  test("returns correct voice IDs for en-AU", () => {
    expect(getPiperVoiceId("en-AU", "male")).toBe("en_US-ryan-medium");
    expect(getPiperVoiceId("en-AU", "female")).toBe("en_US-amy-medium");
  });

  test("returns null for unsupported language", () => {
    expect(getPiperVoiceId("xyz", "female")).toBeNull();
  });

  test("returns null for invalid voice type", () => {
    expect(getPiperVoiceId("en-US", "other")).toBeNull();
  });

  test("returns null for null language", () => {
    expect(getPiperVoiceId(null, "male")).toBeNull();
  });
});

describe("getPiperLanguages", () => {
  test("returns an array of language codes", () => {
    const langs = getPiperLanguages();
    expect(Array.isArray(langs)).toBe(true);
    expect(langs.length).toBeGreaterThan(0);
  });

  test("includes expected languages", () => {
    const langs = getPiperLanguages();
    expect(langs).toContain("en-US");
    expect(langs).toContain("hi-IN");
    expect(langs).toContain("en-GB");
    expect(langs).toContain("de-DE");
    expect(langs).toContain("fr-FR");
    expect(langs).toContain("es-ES");
    expect(langs).toContain("ru-RU");
  });

  test("contains every configured app locale with a Piper model", () => {
    const langs = getPiperLanguages();
    expect(langs).toHaveLength(52);
    langs.forEach((language) => {
      expect(getPiperVoiceId(language, "male")).toBeTruthy();
      expect(getPiperVoiceId(language, "female")).toBeTruthy();
    });
  });
});

describe("getPiperVoiceInfo", () => {
  test("returns male and female names for supported language", () => {
    const info = getPiperVoiceInfo("en-US");
    expect(info).toEqual({ male: "James", female: "Emily" });
  });

  test("returns correct names for en-GB", () => {
    const info = getPiperVoiceInfo("en-GB");
    expect(info).toEqual({ male: "Alan", female: "Jenny" });
  });

  test("returns correct names for de-DE", () => {
    const info = getPiperVoiceInfo("de-DE");
    expect(info).toEqual({ male: "Thorsten", female: "Eva" });
  });

  test("returns Hindi voice names", () => {
    expect(getPiperVoiceInfo("hi-IN")).toEqual({ male: "Pratham", female: "Priyamvada" });
  });

  test("returns the label for a single-voice locale", () => {
    expect(getPiperVoiceInfo("bn-IN")).toEqual({
      male: null,
      female: null,
      single: "Bengali (Bangladesh)",
    });
  });

  test("returns null for unsupported language", () => {
    expect(getPiperVoiceInfo("xyz")).toBeNull();
  });

  test("returns null for null input", () => {
    expect(getPiperVoiceInfo(null)).toBeNull();
  });
});
