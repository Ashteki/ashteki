const sharp = require('sharp');

// Takes an uploaded image (PNG, JPEG or GIF, base64 without the data URL prefix), scales and
// centre-crops it to exactly width x height, and returns it as a base64 PNG. Rejects if the
// data is not an image sharp can read.
async function resizeImage(base64Image, width, height) {
    const output = await sharp(Buffer.from(base64Image, 'base64'))
        .resize(width, height, { fit: 'cover' })
        .png()
        .toBuffer();

    return output.toString('base64');
}

module.exports = { resizeImage };
