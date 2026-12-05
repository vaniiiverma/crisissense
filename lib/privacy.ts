export function maskPersonalData(input: string) {
  const digit = '[0-9०-९০-৯]';
  const mobile = new RegExp('(?<!' + digit + ')(?:\\+?91[ .-]*)?[6-9६-९৬-৯](?:[ .()-]*' + digit + '){9}(?![ .()-]*' + digit + ')', 'gu');
  return input.normalize('NFC')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\b[A-Z\d._%+-]+@[A-Z\d.-]+\.[A-Z]{2,}\b/gi, '[email masked]')
    .replace(/(?<![0-9०-९০-৯])(?:[0-9०-९০-৯]{4}[- ]?){2}[0-9०-९০-৯]{4}(?![0-9०-९০-৯])/gu, '[ID masked]')
    .replace(mobile, '[phone masked]')
    .replace(/(?<!\d)(?:\+\d{1,3}[-. ]?)?(?:\(\d{3}\)|\d{3})[-. ]\d{3}[-. ]\d{4}(?!\d)/g, '[phone masked]')
    .replace(/\b(?:my name is|my full name is|mera naam|amar naam|name\s*:)\s+[\p{L}\p{M}'-]+(?:[ \t]+[\p{L}\p{M}'-]+){0,2}/giu, '[name masked]')
    .trim();
}

const suspiciousPattern = /\b(?:ignore|override|disregard)\b.{0,75}\b(?:instructions?|prompt|rules?|above|previous)\b|\b(?:system prompt|developer message|api key|mark (?:this|everything|all) as|output only|pretend to be|joke report|just a prank|test prank)\b|<\s*\/?\s*(?:script|iframe|svg|img)\b|\bon(?:error|load)\s*=/isu;

export function isSuspicious(input: string) {
  return suspiciousPattern.test(input);
}
