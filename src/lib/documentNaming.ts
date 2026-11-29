export const DOCUMENT_TYPES = [
  { id: 'excel', label: 'Excel and CSV', extensions: ['xlsx', 'xls', 'xlsm', 'csv'] },
  { id: 'word', label: 'Word documents', extensions: ['docx', 'doc'] },
  { id: 'presentation', label: 'Presentations', extensions: ['pptx', 'ppt'] },
  { id: 'pdf', label: 'PDF files', extensions: ['pdf'] },
  { id: 'image', label: 'Images', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp'] },
] as const;

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function patternError(pattern: string) {
  if (!pattern) return '';
  const tokens = [...pattern.matchAll(/\{([^{}]+)\}/g)];
  const stripped = pattern.replace(/\{[^{}]+\}/g, '');
  if (!tokens.length || /[{}]/.test(stripped)) return 'Use named parts in braces, for example {schoolName}_{teacherName}.';
  if (tokens.some((token) => !token[1].trim())) return 'Each naming part needs a name inside its braces.';
  return '';
}

export function validateDocumentFile(file: File, pattern: string, acceptedTypes: string[]) {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (acceptedTypes.length) {
    const allowed: readonly string[] = DOCUMENT_TYPES.filter((type) => acceptedTypes.includes(type.id)).flatMap((type) => type.extensions);
    if (!allowed.includes(extension)) return 'This folder accepts ' + DOCUMENT_TYPES.filter((type) => acceptedTypes.includes(type.id)).map((type) => type.label).join(', ') + '.';
  }
  if (!pattern) return '';
  const tokens = [...pattern.matchAll(/\{([^{}]+)\}/g)];
  let expression = '^';
  let cursor = 0;
  for (const [index, token] of tokens.entries()) {
    const start = token.index ?? 0;
    const separator = pattern.slice(cursor, start);
    expression += escapeRegex(separator) + '([^' + [...new Set(separator)].map(escapeRegex).join('') + ']+)';
    cursor = start + token[0].length;
    if (index === tokens.length - 1) expression += escapeRegex(pattern.slice(cursor));
  }
  const baseName = file.name.replace(/\.[^.]+$/, '');
  if (!new RegExp(expression + '$', 'i').test(baseName)) return 'Name must follow ' + pattern + ' (without the file extension).';
  return '';
}
