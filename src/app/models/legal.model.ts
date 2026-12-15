/** A link at the end of a paragraph of the terms or the privacy policy: the key of its text, and where it leads. */
interface LegalLink {
  readonly label: string;
  readonly url: string;
}

/** One paragraph of the terms or the privacy policy: the key of its text, and the link that ends it, if any. */
interface LegalParagraph {
  readonly text: string;
  readonly link?: LegalLink;
}

/** One part of the terms and privacy sheet: the key of its title, and its paragraphs. */
export interface LegalSection {
  readonly title: string;
  readonly paragraphs: readonly LegalParagraph[];
}
