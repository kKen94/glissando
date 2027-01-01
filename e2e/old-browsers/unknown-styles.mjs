/**
 * The style rules of the page that the browser does not understand, read where it still has them whole: in the text of
 * the style sheets. Runs inside the page, so it uses nothing from outside itself.
 *
 * A declaration counts as understood when the browser takes it, or takes one before it for the same property: that is
 * how a page gives an old browser something simpler, or the same thing under the name it had then (`-webkit-`).
 *
 * @returns {Promise<string[]>} One line for each, such as `.card { color: color-mix(…) }`.
 */
export const unknownStyles = async () => {
  const root = getComputedStyle(document.documentElement);
  const links = [...document.querySelectorAll('link[rel="stylesheet"]')].map(link => link.href);
  const sheets = [
    ...[...document.querySelectorAll('style')].map(style => style.textContent),
    ...(await Promise.all(links.map(async link => (await fetch(link)).text()))),
  ];
  const unknown = [];

  /** Cuts a text at a separator, except inside parentheses, brackets, braces and quotes. */
  const cut = (text, separator) => {
    const parts = [''];
    let depth = 0;
    let quote = '';
    for (const letter of text) {
      if (quote) {
        quote = letter === quote ? '' : quote;
      } else if (letter === '"' || letter === "'") {
        quote = letter;
      } else if ('([{'.includes(letter)) {
        depth += 1;
      } else if (')]}'.includes(letter)) {
        depth -= 1;
      }
      if (letter === separator && depth === 0 && !quote) {
        parts.push('');
      } else {
        parts[parts.length - 1] += letter;
      }
    }
    return parts.map(part => part.trim()).filter(Boolean);
  };

  /** A value with its variables replaced: by what the page sets on its root, by the spare value, or by a color. */
  const filled = value => {
    const start = value.lastIndexOf('var(');
    if (start < 0) {
      return value;
    }
    const end = value.indexOf(')', start);
    const [name, ...spare] = value.slice(start + 4, end).split(',');
    const found = root.getPropertyValue(name.trim()).trim() || spare.join(',').trim() || 'gray';
    return filled(value.slice(0, start) + found + value.slice(end + 1));
  };

  const readDeclarations = (selector, body) => {
    const understood = new Set();
    for (const declaration of cut(body, ';')) {
      const colon = declaration.indexOf(':');
      const property = declaration.slice(0, colon).trim();
      const value = filled(declaration.slice(colon + 1).replace(/!\s*important/, ''));
      const name = property.replace(/^-(webkit|moz)-/, '');
      if (property.startsWith('--') || CSS.supports(property, value.trim())) {
        understood.add(name);
      } else if (name === property && !understood.has(name)) {
        unknown.push(`${selector} { ${declaration} }`);
      }
    }
  };

  const readRules = text => {
    let rest = text.replace(/\/\*[\s\S]*?\*\//g, '');
    while (rest.includes('{')) {
      const open = rest.indexOf('{');
      const head = rest.slice(0, open).trim();
      let close = open + 1;
      for (let depth = 1; depth > 0 && close < rest.length; close += 1) {
        depth += { '{': 1, '}': -1 }[rest[close]] ?? 0;
      }
      const body = rest.slice(open + 1, close - 1);
      rest = rest.slice(close);
      if (head.startsWith('@media')) {
        const query = head.slice('@media'.length).trim();
        if (matchMedia(query).media === 'not all') {
          unknown.push(head);
        }
        readRules(body);
      } else if (head.startsWith('@keyframes')) {
        for (const frame of cut(body, '}')) {
          readDeclarations(head, frame.slice(frame.indexOf('{') + 1));
        }
      } else if (head.startsWith('@')) {
        unknown.push(head);
      } else {
        for (const selector of cut(head, ',')) {
          if (!CSS.supports(`selector(${selector})`)) {
            unknown.push(selector);
          }
        }
        readDeclarations(head, body);
      }
    }
  };

  sheets.forEach(readRules);
  return unknown;
};
