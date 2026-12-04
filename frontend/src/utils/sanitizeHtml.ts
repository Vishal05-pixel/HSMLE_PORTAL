const ALLOWED_TAGS = new Set([
  'A', 'BR', 'EM', 'H3', 'H4', 'LI', 'OL', 'P', 'STRONG', 'UL'
]);
const REMOVED_TAGS = new Set(['BASE', 'EMBED', 'FORM', 'IFRAME', 'IMG', 'LINK', 'META', 'OBJECT', 'SCRIPT', 'STYLE', 'SVG', 'TEMPLATE']);

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const isSafeHref = (href: string) => {
  const normalized = href
    .trim()
    .replace(/[\u0000-\u0020\u007f-\u009f]/g, '')
    .toLowerCase();
  return (normalized.startsWith('/') && !normalized.startsWith('//'))
    || normalized.startsWith('#')
    || normalized.startsWith('https://')
    || normalized.startsWith('mailto:');
};

/**
 * Sanitizes catalogue HTML before React inserts it into the document.
 * Product descriptions only need a small formatting subset, so disallowed
 * elements and event attributes are removed without adding a runtime package.
 */
export const sanitizeProductHtml = (html: string): string => {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') return escapeHtml(html);

  const documentFragment = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = documentFragment.body.firstElementChild;
  if (!root) return '';

  Array.from(root.querySelectorAll('*')).forEach((element) => {
    if (REMOVED_TAGS.has(element.tagName)) {
      element.remove();
      return;
    }

    if (!ALLOWED_TAGS.has(element.tagName)) {
      element.replaceWith(...Array.from(element.childNodes));
      return;
    }

    Array.from(element.attributes).forEach((attribute) => {
      const attributeName = attribute.name.toLowerCase();
      if (attributeName.startsWith('on') || attributeName === 'style' || attributeName === 'srcdoc') {
        element.removeAttribute(attribute.name);
      } else if (element.tagName === 'A' && attributeName === 'href') {
        if (!isSafeHref(attribute.value)) element.removeAttribute(attribute.name);
      } else if (element.tagName !== 'A' || !['href', 'title'].includes(attributeName)) {
        element.removeAttribute(attribute.name);
      }
    });

    if (element.tagName === 'A' && element.hasAttribute('href')) {
      element.setAttribute('rel', 'noopener noreferrer');
      element.setAttribute('target', '_blank');
    }
  });

  return root.innerHTML;
};
