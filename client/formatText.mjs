/**
 * Fills in `{{name}}` placeholders in text from the server, such as prompt titles
 * (`{ text: 'Choose {{amount}} cards', values: { amount: 2 } }`).
 * A placeholder with no value is left as it is. Missing text gives an empty string.
 * @param {string} text
 * @param {Object} [values]
 * @returns {string}
 */
export function formatText(text, values) {
    if (text === undefined || text === null) {
        return '';
    }

    if (typeof text !== 'string' || !values) {
        return text;
    }

    return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (placeholder, name) =>
        values[name] === undefined || values[name] === null ? placeholder : String(values[name])
    );
}
