import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { CharacterFigure } from "./CharacterFigure";

describe("CharacterFigure", () => {
  it("renders base only with no equipment", () => {
    const { container } = render(<CharacterFigure characterKey="gandalf" />);
    const imgs = container.querySelectorAll("img");
    expect(imgs).toHaveLength(1);
    expect(imgs[0].getAttribute("src")).toBe("/sprites/gandalf.png");
  });
  it("stacks base + overlays in z-order", () => {
    const { container } = render(
      <CharacterFigure characterKey="aragorn" equipped={{ weapon: "anduril", body: "gondor-mail" }} />
    );
    const srcs = [...container.querySelectorAll("img")].map((i) => i.getAttribute("src"));
    expect(srcs).toEqual([
      "/sprites/aragorn.png",
      "/collectables/overlays/aragorn/body__gondor-mail.png",
      "/collectables/overlays/aragorn/weapon__anduril.png",
    ]);
  });
  it("adds the silhouette class when silhouette", () => {
    const { container } = render(<CharacterFigure characterKey="frodo" silhouette />);
    expect(container.querySelector(".char-figure-silhouette")).not.toBeNull();
  });
});
