import { ReactNode } from "react";
// A deliberately small, text-only Markdown renderer. Raw HTML is never parsed.
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    return link ? <a key={index} href={link[2]} target="_blank" rel="noopener noreferrer">{link[1]}</a> : part;
  });
}
export function SafeMarkdown({ text }: { text: string }) {
  return <div className="message-content">{text.split(/(```[\s\S]*?```)/g).map((section, index) => {
    if (section.startsWith("```")) return <pre key={index}><code>{section.slice(3, -3).replace(/^\w*\n/, "")}</code></pre>;
    return <div key={index}>{section.split(/\n\s*\n/).filter(Boolean).map((block, line) => {
      if (/^#{1,6} /.test(block)) return <h4 key={line}>{inline(block.replace(/^#{1,6} /, ""))}</h4>;
      const items = block.split("\n");
      if (items.every(item => /^(?:[-*]|\d+\.) /.test(item))) return <ul key={line}>{items.map((item, itemIndex) => <li key={itemIndex}>{inline(item.replace(/^(?:[-*]|\d+\.) /, ""))}</li>)}</ul>;
      return <p key={line}>{inline(block)}</p>;
    })}</div>;
  })}</div>;
}
