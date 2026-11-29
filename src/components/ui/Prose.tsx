import { Placeholder } from './Placeholder';

/** Shows paragraphs from the config, or a placeholder while there are none. */
export function Prose({ paragraphs, placeholder }: { paragraphs: string[]; placeholder: string }) {
  if (paragraphs.length === 0) return <Placeholder>{placeholder}</Placeholder>;
  return paragraphs.map((text, i) => <p key={i}>{text}</p>);
}
