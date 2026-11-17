// Check only denials about our own implemented record system, never external account creation.
export function deniesRecordCapabilities(message:string) {
  return /(?:don['’]t|do not|no|without|lack)\s+(?:have\s+)?(?:direct\s+)?access to (?:your |the )?(?:goal management|heisenberg|goal tracking) system/i.test(message)
    || /(?:can['’]t|cannot|unable to|don['’]t have the capability to|do not have the capability to)\s+(?:actually\s+)?(?:create|save|add|update)(?:\s+(?:a|the|your|saved|new|actual|these|those|my|nested|existing|any))*\s+(?:goals?\b|mini[- ]?goals?\b|tasks?\b)/i.test(message)
    || /(?:don['’]t|do not) have[\s\S]{0,100}(?:capability|access)[\s\S]{0,100}(?:create the goal|create goals|goal management system)/i.test(message);
}
