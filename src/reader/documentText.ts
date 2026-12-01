import { unzipSync } from 'fflate';

function decodeXml(value: string): string {
  return value
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, decimal: string) => String.fromCodePoint(Number(decimal)))
    .replace(/&#x([\da-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)));
}

function cleanText(value: string): string {
  return decodeXml(value)
    .replace(/<\s*(br|\/p|\/div|\/h[1-6]|\/li|\/tr|\/section|\/article)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/[\t\f\v ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function pathJoin(baseFile: string, relativePath: string): string {
  const parts = `${baseFile.split('/').slice(0, -1).join('/')}/${relativePath.split('#')[0].split('?')[0]}`
    .split('/');
  const normalized: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') normalized.pop();
    else normalized.push(decodeURIComponent(part));
  }
  return normalized.join('/');
}

function decodeEntry(files: Record<string, Uint8Array<ArrayBufferLike>>, path: string): string {
  const entry = files[path];
  if (!entry) throw new Error(`El documento comprimido no contiene ${path}.`);
  return new TextDecoder('utf-8').decode(entry);
}

export async function readDocumentText(uri: string, format: 'txt' | 'epub' | 'docx'): Promise<string> {
  if (format === 'txt') {
    const { File } = await import('expo-file-system');
    return new File(uri).text();
  }

  let bytes: Uint8Array;
  if (uri.startsWith('blob:') || uri.startsWith('http')) {
    const response = await fetch(uri);
    if (!response.ok) throw new Error('No se pudo leer el archivo seleccionado.');
    bytes = new Uint8Array(await response.arrayBuffer());
  } else {
    const { File } = await import('expo-file-system');
    bytes = await new File(uri).bytes();
  }

  let files: Record<string, Uint8Array<ArrayBufferLike>>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error(`El archivo ${format.toUpperCase()} está dañado o no es un documento válido.`);
  }

  if (format === 'docx') {
    const documentXml = decodeEntry(files, 'word/document.xml');
    const paragraphs = [...documentXml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)].map(([paragraph]) => {
      const withBreaks = paragraph.replace(/<w:(?:tab|br)\b[^>]*\/?\s*>/g, '\t');
      return cleanText(withBreaks.replace(/<\/w:(?:t|tab|br)>/g, ''));
    }).filter(Boolean);
    if (!paragraphs.length) throw new Error('El DOCX no contiene texto que VBook pueda mostrar.');
    return paragraphs.join('\n\n');
  }

  const container = decodeEntry(files, 'META-INF/container.xml');
  const rootFile = container.match(/<rootfile\b[^>]*full-path=["']([^"']+)["']/i)?.[1];
  if (!rootFile) throw new Error('Este EPUB no incluye un archivo de navegación válido.');
  const packageXml = decodeEntry(files, rootFile);
  const manifest = [...packageXml.matchAll(/<item\b([^>]+?)\/?\s*>/gi)].map(([, attributes]) => {
    const id = attributes.match(/\bid=["']([^"']+)["']/i)?.[1];
    const href = attributes.match(/\bhref=["']([^"']+)["']/i)?.[1];
    return id && href ? { id, href } : null;
  }).filter((item): item is { id: string; href: string } => Boolean(item));
  const byId = new Map(manifest.map((item) => [item.id, item.href]));
  const spine = [...packageXml.matchAll(/<itemref\b[^>]*\bidref=["']([^"']+)["'][^>]*\/?\s*>/gi)]
    .map(([, id]) => byId.get(id))
    .filter((href): href is string => Boolean(href));
  const chapters = spine.map((href) => cleanText(decodeEntry(files, pathJoin(rootFile, href)))).filter(Boolean);
  if (!chapters.length) throw new Error('Este EPUB no contiene capítulos que VBook pueda mostrar.');
  return chapters.join('\n\n\n');
}
