// Folds Arabic and Latin text to one plain form, so a name matches however the customer or the model wrote it.

// Arabic-Indic (٠) and Persian (۰) digits as ASCII digits.
export function asciiDigits(text) {
  return text.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf));
}

// Lower case, without accents, tashkeel or tatweel. NFKD splits é into e and an accent, and أ إ آ ؤ ئ into their
// bare letter and a hamza or madda, so removing the marks folds both scripts. What is not a letter or a digit
// becomes a space.
export function fold(text) {
  return asciiDigits(String(text))
    .normalize('NFKD')
    .replace(/[\p{M}ـ]/gu, '')
    .toLowerCase()
    .replace(/ٱ/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
