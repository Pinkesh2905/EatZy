const mongoose = require('mongoose');
const { z } = require('zod');

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const fail = (status, message) => { throw new HttpError(status, message); };

// Validate a request body; unknown keys are dropped, so nobody can set fields we did not list.
function parse(schema, data) {
    const result = schema.safeParse(data ?? {});
    if (!result.success) {
        const issue = result.error.issues[0];
        const where = issue.path.join('.');
        fail(400, where ? `${where}: ${issue.message}` : issue.message);
    }
    return result.data;
}

const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid id');
const text = (max = 200) => z.string().trim().min(1, 'Required').max(max);
const optionalText = (max = 200) => z.string().trim().max(max).optional();
const imageUrl = z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(600)]).optional();

const checkId = (id) => (mongoose.isValidObjectId(id) ? id : fail(404, 'Not found'));

function errorHandler(err, req, res, next) {
    if (res.headersSent) return next(err);
    if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON' });
    if (err.name === 'ValidationError' || err.name === 'CastError') return res.status(400).json({ message: 'Invalid data' });
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ message: status >= 500 ? 'Something went wrong on our side' : err.message });
}

module.exports = { HttpError, fail, parse, objectId, text, optionalText, imageUrl, checkId, errorHandler };
