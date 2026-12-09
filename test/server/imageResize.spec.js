const sharp = require('sharp');
const { resizeImage } = require('../../server/imageResize');

function makeImage(width, height, format, colour = { r: 200, g: 50, b: 50 }) {
    return sharp({ create: { width, height, channels: 3, background: colour } })
        .toFormat(format)
        .toBuffer()
        .then((buffer) => buffer.toString('base64'));
}

async function describeResult(base64) {
    return sharp(Buffer.from(base64, 'base64')).metadata();
}

describe('resizeImage', function () {
    it('scales a PNG to the requested size and returns base64 PNG', async function () {
        const input = await makeImage(100, 100, 'png');

        const metadata = await describeResult(await resizeImage(input, 24, 24));

        expect(metadata.format).toBe('png');
        expect(metadata.width).toBe(24);
        expect(metadata.height).toBe(24);
    });

    it('converts a JPEG upload to PNG', async function () {
        const input = await makeImage(4200, 2460, 'jpeg');

        const metadata = await describeResult(await resizeImage(input, 2100, 1230));

        expect(metadata.format).toBe('png');
        expect(metadata.width).toBe(2100);
        expect(metadata.height).toBe(1230);
    });

    it('accepts a GIF upload', async function () {
        const input = await makeImage(48, 48, 'gif');

        const metadata = await describeResult(await resizeImage(input, 24, 24));

        expect(metadata.format).toBe('png');
        expect(metadata.width).toBe(24);
    });

    it('centre-crops an image whose shape does not match', async function () {
        // A wide image: red in the middle, blue at both ends. Cropped to a square, only the
        // red middle should remain.
        const red = await sharp({
            create: { width: 100, height: 100, channels: 3, background: { r: 255, g: 0, b: 0 } }
        })
            .png()
            .toBuffer();
        const wide = await sharp({
            create: { width: 300, height: 100, channels: 3, background: { r: 0, g: 0, b: 255 } }
        })
            .composite([{ input: red, left: 100, top: 0 }])
            .png()
            .toBuffer();

        const result = await resizeImage(wide.toString('base64'), 24, 24);
        const { channels } = await sharp(Buffer.from(result, 'base64')).stats();

        expect(channels[0].mean).toBeGreaterThan(250);
        expect(channels[2].mean).toBeLessThan(5);
    });

    it('rejects data that is not an image', async function () {
        const notAnImage = Buffer.from('definitely not an image').toString('base64');

        await expectAsync(resizeImage(notAnImage, 24, 24)).toBeRejected();
    });
});
