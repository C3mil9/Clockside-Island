// Panel labels use plain text. A pasted newline should never make the bar taller.
export function singleLine(value) {
    return typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : '';
}
