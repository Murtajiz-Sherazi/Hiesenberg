export function appendTextAttachment(draft: string, filename: string, content: string, bytes: number): string {
  if (!/\.(txt|md|csv|json)$/i.test(filename)) throw new Error("Choose a TXT, Markdown, CSV or JSON file. PDF, images and Office documents are not supported here yet.");
  if (bytes <= 0 || bytes > 65536) throw new Error("Choose a non-empty text file smaller than 64 KB.");
  if (!content.trim() || content.includes("\u0000")) throw new Error("This file does not contain readable plain text.");
  const name=filename.replace(/[\r\n\u0000-\u001f]/g," ").slice(0,120);
  const next=`${draft}${draft?"\n\n":""}Attached text — ${name}:\n${content}`;
  if (next.length > 8000) throw new Error("The file and message exceed 8,000 characters. Use a smaller excerpt; nothing has been truncated or sent.");
  return next;
}
