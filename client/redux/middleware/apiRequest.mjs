// Sends API requests with fetch, behaving the way $.ajax did for the API middleware:
// - `type` is the HTTP method (GET by default) and `data` is the payload. For GET, an object
//   becomes the query string (null and undefined as empty values, as jQuery.param did) and a
//   string is appended as it is. For other methods, `data` is the body.
// - `cache: false` stops the browser using a cached response.
// - Resolves with the parsed body: JSON when the response says it is JSON, otherwise text.
// - Rejects with an Error carrying `status` (0 when the request never got a response) when the
//   status is not 2xx or a JSON body cannot be parsed.
// - Sends X-Requested-With, which the lobby's error handler checks (req.xhr) before replying
//   with JSON.

let forbiddenHandler = null;

/**
 * Sets the function called whenever a request gets a 403 response, or clears it with null.
 * @param {(() => void) | null} handler
 */
export function setForbiddenHandler(handler) {
    forbiddenHandler = handler;
}

function addParams(pairs, key, value) {
    if (Array.isArray(value)) {
        // arrays of plain values become key[]=a&key[]=b, others key[0][x]=..., as in jQuery.param
        value.forEach((item, index) => {
            const nested = item !== null && typeof item === 'object';
            addParams(pairs, `${key}[${nested ? index : ''}]`, item);
        });
    } else if (value !== null && typeof value === 'object') {
        for (const [subKey, subValue] of Object.entries(value)) {
            addParams(pairs, `${key}[${subKey}]`, subValue);
        }
    } else {
        pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(value == null ? '' : value)}`);
    }
}

/**
 * Encodes query parameters as jQuery.param did: arrays and objects nest with brackets
 * (filter[0][name]=pb), which the lobby's query parser (qs) turns back into arrays and objects.
 * @param {Object<string, *>} data
 * @returns {string}
 */
export function toQueryString(data) {
    const pairs = [];
    for (const [key, value] of Object.entries(data)) {
        addParams(pairs, key, value);
    }

    return pairs.join('&');
}

function requestError(status, cause) {
    const error = new Error(`Request failed with status ${status}`, { cause });
    error.status = status;

    return error;
}

/**
 * @param {string} url
 * @param {{ type?: string, data?: *, headers?: Object<string, string>, contentType?: string, cache?: boolean }} [params]
 * @returns {Promise<*>}
 */
export async function apiRequest(url, params = {}) {
    const method = (params.type || 'GET').toUpperCase();
    const headers = { 'X-Requested-With': 'XMLHttpRequest', ...params.headers };
    let body;

    if (params.contentType) {
        headers['Content-Type'] = params.contentType;
    }

    if (params.data != null) {
        if (method === 'GET' || method === 'HEAD') {
            const query =
                typeof params.data === 'string' ? params.data : toQueryString(params.data);
            if (query) {
                url += (url.includes('?') ? '&' : '?') + query;
            }
        } else {
            body = typeof params.data === 'string' ? params.data : JSON.stringify(params.data);
        }
    }

    let response;
    try {
        response = await fetch(url, {
            method,
            headers,
            body,
            cache: params.cache === false ? 'no-store' : 'default'
        });
    } catch (error) {
        throw requestError(0, error);
    }

    if (!response.ok) {
        if (response.status === 403 && forbiddenHandler) {
            forbiddenHandler();
        }

        throw requestError(response.status);
    }

    if (response.status === 204 || method === 'HEAD') {
        return undefined;
    }

    const text = await response.text();
    if (!(response.headers.get('Content-Type') || '').includes('json')) {
        return text;
    }

    try {
        return JSON.parse(text);
    } catch (error) {
        throw requestError(response.status, error);
    }
}
