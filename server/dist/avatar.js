import { BadRequestException } from '@nestjs/common';
export function avatarValue(value) {
    if (value === '')
        return '';
    const invalid = () => new BadRequestException('Choose a PNG, JPEG or WebP avatar smaller than 60 KB');
    if (typeof value !== 'string' || value.length > 85_000)
        throw invalid();
    const match = /^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(value);
    if (!match)
        throw invalid();
    const bytes = Buffer.from(match[2], 'base64');
    if (!bytes.length ||
        bytes.length > 60_000 ||
        bytes.toString('base64') !== match[2])
        throw invalid();
    const isPng = bytes.length >= 24 &&
        bytes
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
        bytes.toString('ascii', 12, 16) === 'IHDR';
    const isJpeg = bytes.length >= 4 &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff &&
        bytes[bytes.length - 2] === 0xff &&
        bytes[bytes.length - 1] === 0xd9;
    const isWebp = bytes.length >= 20 &&
        bytes.toString('ascii', 0, 4) === 'RIFF' &&
        bytes.toString('ascii', 8, 12) === 'WEBP' &&
        bytes.readUInt32LE(4) === bytes.length - 8;
    if (!(match[1] === 'png' ? isPng : match[1] === 'jpeg' ? isJpeg : isWebp))
        throw invalid();
    return value;
}
//# sourceMappingURL=avatar.js.map