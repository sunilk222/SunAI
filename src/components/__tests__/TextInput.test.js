import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import TextInput from "../TextInput";

describe("TextInput", () => {
  test("renders textarea with placeholder", () => {
    render(<TextInput value="" onChange={() => {}} />);
    expect(screen.getByPlaceholderText(/type or paste your text here/i)).toBeInTheDocument();
  });

  test("displays the current value", () => {
    render(<TextInput value="Hello world" onChange={() => {}} />);
    expect(screen.getByDisplayValue("Hello world")).toBeInTheDocument();
  });

  test("calls onChange when text is typed", () => {
    const handleChange = jest.fn();
    render(<TextInput value="" onChange={handleChange} />);
    fireEvent.change(screen.getByPlaceholderText(/type or paste/i), {
      target: { value: "new text" },
    });
    expect(handleChange).toHaveBeenCalledWith("new text");
  });

  test("shows word count", () => {
    render(<TextInput value="Hello" onChange={() => {}} />);
    expect(screen.getByText("1 / 5,000 words")).toBeInTheDocument();
  });

  test("shows 0 word count for empty input", () => {
    render(<TextInput value="" onChange={() => {}} />);
    expect(screen.getByText("0 / 5,000 words")).toBeInTheDocument();
  });

  test("counts the full 5000-word input", () => {
    const text = Array(5000).fill("निबंध").join(" ");
    render(<TextInput value={text} onChange={() => {}} />);
    expect(screen.getByText("5,000 / 5,000 words")).toBeInTheDocument();
  });

  test("accepts the provided Hindi sample text", () => {
    const sample = "प्रभावी निबंध लिखने के लिए उस विषय के बारे में बहुत अभ्यास और गहन ज्ञान की आवश्यकता होती है जिसे आपने निबंध लेखन प्रतियोगिता या बोर्ड परीक्षा के लिए चुना है। छात्रों को वर्तमान में हो रही स्थितियों और हिंदी में निबंध लिखने से पहले विषय के बारे में कुछ महत्वपूर्ण बिंदुओं के बारे में जानना चाहिए। हिंदी में पावरफुल निबन्ध लिखने के लिए सभी को कुछ प्रमुख नियमों और युक्तियों का पालन करना होगा।\n\nहिंदी निबन्ध लिखने के लिए आप सभी को जो प्राथमिक कदम उठाने चाहिए उनमें से एक सही विषय का चयन करना है। इस स्थिति में आपकी सहायता करने के लिए, हमने सभी प्रकार के हिंदी निबंध विषयों पर शोध किया है और नीचे सूचीबद्ध किया है। एक बार जब हम सही विषय चुन लेते हैं तो विषय के बारे में सभी सामान्य और तथ्यों को एकत्र करते हैं और अपने पाठकों को संलग्न करने के लिए उन्हें अपने निबंध में लिखते हैं।";
    const handleChange = jest.fn();
    render(<TextInput value="" onChange={handleChange} />);
    const textarea = screen.getByPlaceholderText(/type or paste/i);
    fireEvent.change(textarea, { target: { value: sample } });
    expect(handleChange).toHaveBeenCalledWith(sample);
    expect(textarea).not.toHaveAttribute("maxLength");
  });

  test("has a label", () => {
    render(<TextInput value="" onChange={() => {}} />);
    expect(screen.getByLabelText(/your text/i)).toBeInTheDocument();
  });

  test("shows the translate action for the selected target language", () => {
    render(
      <TextInput
        value="Hello"
        onChange={() => {}}
        targetLanguage="hi-IN"
        targetLanguageLabel="Hindi"
        onTranslate={jest.fn()}
      />
    );
    expect(screen.getByRole("button", { name: /translate to hindi/i })).toBeEnabled();
    expect(screen.getByText(/sends your text to mymemory/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/translation · hindi/i)).not.toBeInTheDocument();
  });

  test("passes the selected source language and target to translation", () => {
    const onTranslate = jest.fn();
    render(
      <TextInput
        value="माझी शाळा"
        onChange={() => {}}
        targetLanguage="hi-IN"
        targetLanguageLabel="Hindi"
        sourceLanguage="mr-IN"
        onTranslate={onTranslate}
      />
    );

    expect(screen.getByLabelText(/translate from/i)).toHaveValue("mr-IN");
    fireEvent.click(screen.getByRole("button", { name: /translate to hindi/i }));
    expect(onTranslate).toHaveBeenCalledWith("hi-IN", "mr-IN");
  });

  test("shows a compact translation and audio language choice after translation", () => {
    render(
      <TextInput
        value="Bonjour"
        translatedText="नमस्कार"
        onChange={() => {}}
        targetLanguage="mr-IN"
        targetLanguageLabel="Marathi"
        onTranslate={jest.fn()}
        audioMode="original"
        onAudioModeChange={jest.fn()}
        originalLanguageLabel="French"
      />
    );
    expect(screen.getByLabelText(/translation · marathi/i)).toHaveValue("नमस्कार");
    expect(screen.getByLabelText(/original \(french\)/i)).toBeChecked();
    expect(screen.getByLabelText(/translation \(marathi\)/i)).not.toBeChecked();
  });
});
