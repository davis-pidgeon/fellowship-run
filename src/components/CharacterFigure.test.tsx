import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { CharacterFigure } from "./CharacterFigure";

describe("CharacterFigure", () => {
  it("renders base only with no equipment", () => {
    const { container } = render(<CharacterFigure characterKey="gandalf" />);
    const imgs = container.querySelectorAll("img");
    expect(imgs).toHaveLength(1);
    expect(imgs[0].getAttribute("src")).toBe("/sprites/gandalf.png");
    expect((imgs[0] as HTMLImageElement).style.clipPath).toBe("");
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
  it("applies crown clipPath only to the base layer when rohan-helm is equipped on non-eowyn heroes", () => {
    const { container } = render(
      <CharacterFigure characterKey="aragorn" equipped={{ head: "rohan-helm", body: "elven-cloak" }} />
    );
    const baseImg = container.querySelector(".char-figure-base") as HTMLImageElement;
    const bodyImg = container.querySelector(".char-figure-body") as HTMLImageElement;
    const headImg = container.querySelector(".char-figure-head") as HTMLImageElement;
    expect(baseImg.style.clipPath).toMatch(/^polygon\(/);
    expect(bodyImg.style.clipPath).toBe("");
    expect(headImg.style.clipPath).toBe("");
  });
  it("does not clip the base layer for eowyn in rohan-helm or aragorn in dwarven-helm", () => {
    const { container: eowynDom } = render(
      <CharacterFigure characterKey="eowyn" equipped={{ head: "rohan-helm" }} />
    );
    const { container: dwarvenDom } = render(
      <CharacterFigure characterKey="aragorn" equipped={{ head: "dwarven-helm" }} />
    );
    expect((eowynDom.querySelector(".char-figure-base") as HTMLImageElement).style.clipPath).toBe("");
    expect((dwarvenDom.querySelector(".char-figure-base") as HTMLImageElement).style.clipPath).toBe("");
  });
});
