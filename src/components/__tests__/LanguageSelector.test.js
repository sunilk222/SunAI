import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import LanguageSelector from "../LanguageSelector";

test("keeps a detected language visible when no speech voice is available", () => {
  render(
    <LanguageSelector
      value="mr-IN"
      onChange={jest.fn()}
      availableLanguageCodes={new Set(["en-US"])}
    />
  );

  expect(screen.getByText("Marathi")).toBeInTheDocument();
});

test("renders the open language menu in a portal above surrounding content", () => {
  const { container } = render(
    <LanguageSelector value="en-US" onChange={jest.fn()} />
  );

  fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown", code: "ArrowDown" });

  const option = screen.getByText("English (UK)");
  expect(document.body.contains(option)).toBe(true);
  expect(container.contains(option)).toBe(false);
});
