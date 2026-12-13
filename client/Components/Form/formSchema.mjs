import * as yup from 'yup';

/**
 * Builds the yup schema for a form from its field definitions in formFields.json.
 *
 * Each field's `validation` can have:
 * - `required`: the message shown when the field is empty
 * - `length`: `{ min, max, message }`, either bound optional
 * - `pattern`: `{ regex, message }`; the regex is tested against non-empty values
 * - `sameAs`: `{ field, message }`; the value must equal the named field's value
 *
 * @param {{ name: string, validation?: Object }[]} fields
 * @param {(key: string) => string} [t] translates the messages
 */
export function buildFormSchema(fields, t = (message) => message) {
    const shape = {};

    for (const field of fields) {
        const rules = field.validation || {};
        let schema = yup.string();

        if (rules.required) {
            schema = schema.required(t(rules.required));
        }

        if (rules.length) {
            const { min, max, message } = rules.length;
            if (min !== undefined) {
                schema = schema.min(min, t(message));
            }

            if (max !== undefined) {
                schema = schema.max(max, t(message));
            }
        }

        if (rules.pattern) {
            schema = schema.matches(new RegExp(rules.pattern.regex), {
                message: t(rules.pattern.message),
                excludeEmptyString: true
            });
        }

        if (rules.sameAs) {
            schema = schema.oneOf([yup.ref(rules.sameAs.field)], t(rules.sameAs.message));
        }

        shape[field.name] = schema;
    }

    return yup.object(shape);
}
