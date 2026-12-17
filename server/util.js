function escapeRegex(regex) {
    return regex.replace(/[-[\]/{}()*+?.\\^$|]/g, '\\$&');
}

// GETs url and resolves with the body as a string, or as a Buffer when
// options.encoding is null. Rejects with err.statusCode set on a non-200 response.
async function httpRequest(url, options = {}) {
    const res = await fetch(url);

    if (res.status !== 200) {
        let err = new Error('Request failed');
        err.statusCode = res.status;

        throw err;
    }

    if (options.encoding === null) {
        return Buffer.from(await res.arrayBuffer());
    }

    return res.text();
}

function wrapAsync(fn) {
    return function (req, res, next) {
        return fn(req, res, next).catch((error) => {
            return next(error);
        });
    };
}

function detectBinary(state, path = '', results = []) {
    const allowedTypes = ['Array', 'Boolean', 'Date', 'Number', 'Object', 'String'];

    if (!state) {
        return results;
    }

    let type = state.constructor.name;

    if (!allowedTypes.includes(type)) {
        results.push({ path: path, type: type });
    }

    if (type === 'Object') {
        for (let key in state) {
            detectBinary(state[key], `${path}.${key}`, results);
        }
    } else if (type === 'Array') {
        for (let i = 0; i < state.length; ++i) {
            detectBinary(state[i], `${path}[${i}]`, results);
        }
    }

    return results;
}

function capitalize(input) {
    return input.charAt(0).toUpperCase() + input.slice(1);
}

module.exports = {
    detectBinary: detectBinary,
    escapeRegex: escapeRegex,
    httpRequest: httpRequest,
    wrapAsync: wrapAsync,
    capitalize: capitalize
};
