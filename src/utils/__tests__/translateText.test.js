import { translateText, toTranslationLanguageCode } from "../translateText";
import { SUPPORTED_LANGUAGES } from "../../constants";

describe("translateText", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("translates detected source text into the requested target language", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: "Hola" },
      }),
    });

    await expect(translateText("Hello", "es-ES")).resolves.toBe("Hola");
    const [url] = global.fetch.mock.calls[0];
    expect(url).toContain("langpair=autodetect%7Ces");
    expect(url).toContain("q=Hello");
  });

  test("requests French text in Marathi", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: "तुम्ही जगात प्रवेश कराल." },
      }),
    });

    const result = await translateText("Vous allez entrer dans le monde.", "mr-IN");
    expect(result).toBe("तुम्ही जगात प्रवेश कराल.");
    expect(global.fetch.mock.calls[0][0]).toContain("langpair=autodetect%7Cmr");
  });

  test("translates the provided Marathi school essay from Marathi to Hindi", async () => {
    const text = "माझी शाळा ही केवळ शिकण्याचे ठिकाण नाही, तर ते शिक्षणाचे मंदिर आहे, जिथे विद्यार्थी, शिक्षक आणि कर्मचारी शैक्षणिक आणि वैयक्तिक वाढीसाठी एक समृद्ध वातावरण तयार करण्यासाठी एकत्र येतात. माझ्या शाळेचे नाव “सरस्वती विद्यालय” आहे, माझ्या शाळेचा अत्याधुनिक सुविधा असलेला आणि नयनरम्य आहे.\n\nमाझ्या शाळेचे एक निश्चित वैशिष्ट्य म्हणजे प्रत्येक विद्यार्थ्याच्या क्षमतेचे बारकाईने निरीक्षण करणारे शिक्षक. शिकवण्याच्या त्यांच्या उत्कटतेने आणि उत्कृष्टतेची वचनबद्धता. ते प्रत्येक धडा आकर्षक आणि अर्थपूर्ण बनवतात. वर्गात परस्परसंवादी चर्चा, विज्ञान प्रयोगशाळेतील प्रयोग किंवा कलात्मक अभिव्यक्ती असोत, ते आयुष्यभर टिकणारे शिक्षणाचे प्रेम प्रज्वलित करतात.\n\nमाझ्या शळेत शिस्तीला फार महत्व आहे, शाळेत वेळेवर येण्यापासून तर घरचा आभ्यास करण्यापर्यंतची शिस्त. आमचे शिक्षक यावरून आम्हाला एक सुविचार हि सांगतात “हसा खेळा पण शिस्त पाळा”.";
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: "अनुवादित" },
      }),
    });

    await expect(translateText(text, "hi-IN", "mr-IN")).resolves.toMatch(/^अनुवादित/);
    const chunks = global.fetch.mock.calls.map(([url]) => {
      const parsed = new URL(url);
      expect(parsed.searchParams.get("langpair")).toBe("mr|hi");
      return parsed.searchParams.get("q");
    });
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join(" ").replace(/\s+/g, " ")).toBe(text.replace(/\s+/g, " "));
  });

  test("rejects identical source and target translation languages before calling the provider", async () => {
    global.fetch = jest.fn();
    await expect(translateText("नमस्ते", "hi-IN", "hi-IN"))
      .rejects.toThrow("Choose two different languages to translate.");
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("maps every supported app locale to a translation language code", () => {
    const codes = SUPPORTED_LANGUAGES.map(({ code }) => toTranslationLanguageCode(code));
    expect(codes).toHaveLength(SUPPORTED_LANGUAGES.length);
    expect(codes.every(Boolean)).toBe(true);
    expect(toTranslationLanguageCode("zh-HK")).toBe("zh-TW");
    expect(toTranslationLanguageCode("zh-CN")).toBe("zh-CN");
    expect(toTranslationLanguageCode("fil-PH")).toBe("fil");
  });

  test("preserves paragraph breaks while splitting large translations into safe chunks", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: "traduit" },
      }),
    });

    const sourceText = `${"a".repeat(450)}\n\nSecond paragraph.`;
    await expect(translateText(sourceText, "fr-FR")).resolves.toBe("traduit\n\ntraduit");
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  test("splits at sentence boundaries when possible", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: "traduit" },
      }),
    });

    await translateText(`First sentence. ${"word ".repeat(100)}`, "mr-IN");
    const firstChunk = new URL(global.fetch.mock.calls[0][0]).searchParams.get("q");
    expect(firstChunk).toBe("First sentence.");
  });

  test("reports provider failures", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        responseStatus: 403,
        responseDetails: "Translation quota exceeded.",
      }),
    });

    await expect(translateText("Hello", "es-ES")).rejects.toThrow("Translation quota exceeded.");
  });

  test("rejects source text over the provider limit", async () => {
    await expect(translateText("a".repeat(5001), "es-ES"))
      .rejects.toThrow("Translate up to 5,000 characters at a time.");
  });
});
