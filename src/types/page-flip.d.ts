declare module "page-flip" {
  export class PageFlip {
    constructor(element: HTMLElement, settings: Record<string, string | number | boolean>);
    loadFromHTML(pages: HTMLElement[]): void;
    on(event: "flip", callback: (event: { data: number }) => void): void;
    flipNext(corner?: "top" | "bottom"): void;
    flipPrev(corner?: "top" | "bottom"): void;
    turnToPage(page: number): void;
    destroy(): void;
  }
}
