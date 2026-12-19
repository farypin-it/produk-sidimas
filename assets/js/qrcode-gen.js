/* ============================================================
   SiDiMAS QR Code Generator (Pure JS ISO-18004 EC Level M + PNG)
   Offline-capable, zero external dependencies, Browser & Node.
   ============================================================ */
(function (globalScope) {
    // Reed-Solomon Galois Field GF(256), poly 0x11D
    const EXP_TABLE = new Array(256);
    const LOG_TABLE = new Array(256);
    for (let i = 0; i < 8; i++) EXP_TABLE[i] = 1 << i;
    for (let i = 8; i < 256; i++) {
        EXP_TABLE[i] = EXP_TABLE[i - 4] ^ EXP_TABLE[i - 5] ^ EXP_TABLE[i - 6] ^ EXP_TABLE[i - 8];
    }
    for (let i = 0; i < 255; i++) LOG_TABLE[EXP_TABLE[i]] = i;

    function glog(n) {
        if (n < 1) throw new Error('glog(' + n + ')');
        return LOG_TABLE[n];
    }
    function gexp(n) {
        let v = n;
        while (v < 0) v += 255;
        while (v >= 256) v -= 255;
        return EXP_TABLE[v];
    }

    function polyMul(a, b) {
        const res = new Array(a.length + b.length - 1).fill(0);
        for (let i = 0; i < a.length; i++) {
            for (let j = 0; j < b.length; j++) {
                res[i + j] ^= gexp(glog(a[i]) + glog(b[j]));
            }
        }
        return res;
    }

    function polyMod(dividend, divisor) {
        let res = dividend.slice();
        while (res.length >= divisor.length) {
            if (res[0] !== 0) {
                const ratio = glog(res[0]) - glog(divisor[0]);
                for (let i = 0; i < divisor.length; i++) {
                    res[i] ^= gexp(glog(divisor[i]) + ratio);
                }
            }
            res.shift();
        }
        return res;
    }

    function getErrorCorrectPoly(ecLen) {
        let p = [1];
        for (let i = 0; i < ecLen; i++) {
            p = polyMul(p, [1, gexp(i)]);
        }
        return p;
    }

    // EC Level M RS Blocks: [count, totalCodewords, dataCodewords, ...] for versions 1..14
    const RS_BLOCKS_M = {
        1:  [[1, 26, 16]],
        2:  [[1, 44, 28]],
        3:  [[1, 70, 44]],
        4:  [[2, 50, 32]],
        5:  [[2, 67, 43]],
        6:  [[4, 43, 27]],
        7:  [[4, 49, 31]],
        8:  [[2, 60, 38], [2, 61, 39]],
        9:  [[3, 58, 36], [2, 59, 37]],
        10: [[4, 69, 43], [1, 70, 44]],
        11: [[1, 80, 50], [4, 81, 51]],
        12: [[6, 58, 36], [2, 59, 37]],
        13: [[8, 59, 37], [1, 60, 38]],
        14: [[4, 64, 40], [5, 65, 41]]
    };

    const PATTERN_POSITION_TABLE = {
        1: [],
        2: [6, 18],
        3: [6, 22],
        4: [6, 26],
        5: [6, 30],
        6: [6, 34],
        7: [6, 22, 38],
        8: [6, 24, 42],
        9: [6, 26, 46],
        10: [6, 28, 50],
        11: [6, 30, 54],
        12: [6, 32, 58],
        13: [6, 34, 62],
        14: [6, 26, 46, 66]
    };

    function getRSBlocks(typeNumber) {
        const spec = RS_BLOCKS_M[typeNumber];
        if (!spec) throw new Error('QR payload exceeds supported version 14');
        const list = [];
        for (const [count, total, data] of spec) {
            for (let i = 0; i < count; i++) list.push({ totalCount: total, dataCount: data });
        }
        return list;
    }

    function utf8Bytes(str) {
        if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(str));
        const utf8 = unescape(encodeURIComponent(str));
        const arr = new Array(utf8.length);
        for (let i = 0; i < utf8.length; i++) arr[i] = utf8.charCodeAt(i);
        return arr;
    }

    function chooseVersion(byteLen) {
        for (let v = 1; v <= 14; v++) {
            const blocks = getRSBlocks(v);
            const dataCapBytes = blocks.reduce((acc, b) => acc + b.dataCount, 0);
            const headerBits = 4 + (v < 10 ? 8 : 16);
            if (headerBits + byteLen * 8 <= dataCapBytes * 8) return v;
        }
        throw new Error('Data terlalu panjang untuk QR Code (maks ~355 byte).');
    }

    function getBCHTypeInfo(data) {
        const G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | 1;
        let d = data << 10;
        while (digitCount(d) - digitCount(G15) >= 0) {
            d ^= (G15 << (digitCount(d) - digitCount(G15)));
        }
        return ((data << 10) | d) ^ 0x5412;
    }

    function getBCHTypeNumber(data) {
        const G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | 1;
        let d = data << 12;
        while (digitCount(d) - digitCount(G18) >= 0) {
            d ^= (G18 << (digitCount(d) - digitCount(G18)));
        }
        return (data << 12) | d;
    }

    function digitCount(n) {
        let c = 0;
        let x = n;
        while (x !== 0) { c++; x >>>= 1; }
        return c;
    }

    function getMask(maskPattern, i, j) {
        switch (maskPattern) {
            case 0: return (i + j) % 2 === 0;
            case 1: return i % 2 === 0;
            case 2: return j % 3 === 0;
            case 3: return (i + j) % 3 === 0;
            case 4: return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
            case 5: return (i * j) % 2 + (i * j) % 3 === 0;
            case 6: return ((i * j) % 2 + (i * j) % 3) % 2 === 0;
            case 7: return ((i * j) % 3 + (i + j) % 2) % 2 === 0;
            default: return false;
        }
    }

    function createBytes(bytes, version) {
        const rsBlocks = getRSBlocks(version);
        const bits = [];
        const pushBits = (val, len) => {
            for (let i = len - 1; i >= 0; i--) bits.push(((val >>> i) & 1) === 1);
        };
        pushBits(4, 4); // Byte mode
        pushBits(bytes.length, version < 10 ? 8 : 16);
        for (const b of bytes) pushBits(b, 8);

        const totalDataCount = rsBlocks.reduce((acc, blk) => acc + blk.dataCount, 0);
        if (bits.length + 4 <= totalDataCount * 8) pushBits(0, 4);
        while (bits.length % 8 !== 0) bits.push(false);
        let padIdx = 0;
        while (bits.length < totalDataCount * 8) {
            pushBits((padIdx++ % 2 === 0) ? 0xEC : 0x11, 8);
        }

        const buffer = [];
        for (let i = 0; i < bits.length; i += 8) {
            let b = 0;
            for (let j = 0; j < 8; j++) if (bits[i + j]) b |= (0x80 >>> j);
            buffer.push(b);
        }

        let offset = 0;
        let maxDcCount = 0;
        let maxEcCount = 0;
        const dcdata = [];
        const ecdata = [];

        for (let r = 0; r < rsBlocks.length; r++) {
            const dcCount = rsBlocks[r].dataCount;
            const ecCount = rsBlocks[r].totalCount - dcCount;
            maxDcCount = Math.max(maxDcCount, dcCount);
            maxEcCount = Math.max(maxEcCount, ecCount);
            const dc = buffer.slice(offset, offset + dcCount);
            offset += dcCount;
            dcdata.push(dc);

            const rsPoly = getErrorCorrectPoly(ecCount);
            const rawPoly = dc.concat(new Array(rsPoly.length - 1).fill(0));
            const modPoly = polyMod(rawPoly, rsPoly);
            const ec = new Array(ecCount).fill(0);
            const padMod = ecCount - modPoly.length;
            for (let i = 0; i < modPoly.length; i++) ec[i + padMod] = modPoly[i];
            ecdata.push(ec);
        }

        const data = [];
        for (let i = 0; i < maxDcCount; i++) {
            for (let r = 0; r < rsBlocks.length; r++) {
                if (i < dcdata[r].length) data.push(dcdata[r][i]);
            }
        }
        for (let i = 0; i < maxEcCount; i++) {
            for (let r = 0; r < rsBlocks.length; r++) {
                if (i < ecdata[r].length) data.push(ecdata[r][i]);
            }
        }
        return data;
    }

    function buildMatrix(version, dataBytes, maskPattern) {
        const count = version * 4 + 17;
        const modules = Array.from({ length: count }, () => new Array(count).fill(null));

        const setupPositionProbe = (row, col) => {
            for (let r = -1; r <= 7; r++) {
                if (row + r < 0 || row + r >= count) continue;
                for (let c = -1; c <= 7; c++) {
                    if (col + c < 0 || col + c >= count) continue;
                    const dark = (0 <= r && r <= 6 && (c === 0 || c === 6)) ||
                        (0 <= c && c <= 6 && (r === 0 || r === 6)) ||
                        (2 <= r && r <= 4 && 2 <= c && c <= 4);
                    modules[row + r][col + c] = dark;
                }
            }
        };

        setupPositionProbe(0, 0);
        setupPositionProbe(count - 7, 0);
        setupPositionProbe(0, count - 7);

        const pos = PATTERN_POSITION_TABLE[version];
        for (let i = 0; i < pos.length; i++) {
            for (let j = 0; j < pos.length; j++) {
                const r0 = pos[i], c0 = pos[j];
                if (modules[r0][c0] !== null) continue;
                for (let r = -2; r <= 2; r++) {
                    for (let c = -2; c <= 2; c++) {
                        modules[r0 + r][c0 + c] = (Math.max(Math.abs(r), Math.abs(c)) !== 1);
                    }
                }
            }
        }

        for (let i = 8; i < count - 8; i++) {
            if (modules[i][6] === null) modules[i][6] = (i % 2 === 0);
            if (modules[6][i] === null) modules[6][i] = (i % 2 === 0);
        }

        // Format info (EC level M = 0b00)
        const fmtBits = getBCHTypeInfo((0 << 3) | maskPattern);
        for (let i = 0; i < 15; i++) {
            const mod = ((fmtBits >> i) & 1) === 1;
            if (i < 6) modules[i][8] = mod;
            else if (i < 8) modules[i + 1][8] = mod;
            else modules[count - 15 + i][8] = mod;

            if (i < 8) modules[8][count - i - 1] = mod;
            else if (i < 9) modules[8][15 - i] = mod;
            else modules[8][14 - i] = mod;
        }
        modules[count - 8][8] = true;

        if (version >= 7) {
            const verBits = getBCHTypeNumber(version);
            for (let i = 0; i < 18; i++) {
                const mod = ((verBits >> i) & 1) === 1;
                modules[Math.floor(i / 3)][i % 3 + count - 11] = mod;
                modules[i % 3 + count - 11][Math.floor(i / 3)] = mod;
            }
        }

        let inc = -1;
        let row = count - 1;
        let bitIndex = 7;
        let byteIndex = 0;
        for (let col = count - 1; col > 0; col -= 2) {
            if (col === 6) col--;
            while (true) {
                for (let c = 0; c < 2; c++) {
                    if (modules[row][col - c] === null) {
                        let dark = false;
                        if (byteIndex < dataBytes.length) {
                            dark = (((dataBytes[byteIndex] >>> bitIndex) & 1) === 1);
                        }
                        if (getMask(maskPattern, row, col - c)) dark = !dark;
                        modules[row][col - c] = dark;
                        bitIndex--;
                        if (bitIndex === -1) {
                            byteIndex++;
                            bitIndex = 7;
                        }
                    }
                }
                row += inc;
                if (row < 0 || row >= count) {
                    row -= inc;
                    inc = -inc;
                    break;
                }
            }
        }
        return modules;
    }

    function getLostPoint(modules) {
        const n = modules.length;
        let lostPoint = 0;
        for (let row = 0; row < n; row++) {
            for (let col = 0; col < n; col++) {
                let same = 0;
                const dark = modules[row][col];
                for (let r = -1; r <= 1; r++) {
                    if (row + r < 0 || row + r >= n) continue;
                    for (let c = -1; c <= 1; c++) {
                        if (col + c < 0 || col + c >= n || (r === 0 && c === 0)) continue;
                        if (dark === modules[row + r][col + c]) same++;
                    }
                }
                if (same > 5) lostPoint += (3 + same - 5);
            }
        }
        for (let row = 0; row < n - 1; row++) {
            for (let col = 0; col < n - 1; col++) {
                let c = 0;
                if (modules[row][col]) c++;
                if (modules[row + 1][col]) c++;
                if (modules[row][col + 1]) c++;
                if (modules[row + 1][col + 1]) c++;
                if (c === 0 || c === 4) lostPoint += 3;
            }
        }
        for (let row = 0; row < n; row++) {
            for (let col = 0; col < n - 6; col++) {
                if (modules[row][col] && !modules[row][col + 1] && modules[row][col + 2] && modules[row][col + 3] && modules[row][col + 4] && !modules[row][col + 5] && modules[row][col + 6]) {
                    lostPoint += 40;
                }
                if (modules[col][row] && !modules[col + 1][row] && modules[col + 2][row] && modules[col + 3][row] && modules[col + 4][row] && !modules[col + 5][row] && modules[col + 6][row]) {
                    lostPoint += 40;
                }
            }
        }
        let darkCount = 0;
        for (let row = 0; row < n; row++) {
            for (let col = 0; col < n; col++) if (modules[row][col]) darkCount++;
        }
        const ratio = Math.abs(100 * darkCount / (n * n) - 50) / 5;
        lostPoint += ratio * 10;
        return lostPoint;
    }

    function encodeMatrix(text) {
        const bytes = utf8Bytes(String(text || ''));
        const version = chooseVersion(bytes.length);
        const dataBytes = createBytes(bytes, version);
        let bestMask = 0;
        let minLoss = Infinity;
        let bestModules = null;
        for (let m = 0; m < 8; m++) {
            const mat = buildMatrix(version, dataBytes, m);
            const loss = getLostPoint(mat);
            if (loss < minLoss) {
                minLoss = loss;
                bestMask = m;
                bestModules = mat;
            }
        }
        return bestModules;
    }

    // Minimal pure-JS PNG encoder (grayscale 8-bit, stored zlib blocks -> works in Browser & Node)
    const CRC_TABLE = (() => {
        const t = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
            t[n] = c >>> 0;
        }
        return t;
    })();

    function crc32(bytes) {
        let c = 0xFFFFFFFF;
        for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    }

    function adler32(bytes) {
        let s1 = 1, s2 = 0;
        for (let i = 0; i < bytes.length; i++) {
            s1 = (s1 + bytes[i]) % 65521;
            s2 = (s2 + s1) % 65521;
        }
        return ((s2 << 16) | s1) >>> 0;
    }

    function u32be(n) {
        return [(n >>> 24) & 0xFF, (n >>> 16) & 0xFF, (n >>> 8) & 0xFF, n & 0xFF];
    }

    function pngChunk(type, dataArr) {
        const lenBytes = u32be(dataArr.length);
        const typeBytes = [type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3)];
        const crcInput = new Uint8Array(4 + dataArr.length);
        crcInput.set(typeBytes, 0);
        crcInput.set(dataArr, 4);
        const crcBytes = u32be(crc32(crcInput));
        const out = new Uint8Array(8 + dataArr.length + 4);
        out.set(lenBytes, 0);
        out.set(typeBytes, 4);
        out.set(dataArr, 8);
        out.set(crcBytes, 8 + dataArr.length);
        return out;
    }

    function deflateStored(raw) {
        const maxBlk = 65535;
        const blocks = [];
        for (let i = 0; i < raw.length; i += maxBlk) {
            const chunk = raw.subarray(i, Math.min(raw.length, i + maxBlk));
            const isLast = (i + maxBlk >= raw.length) ? 1 : 0;
            const len = chunk.length;
            const nlen = (~len) & 0xFFFF;
            const hdr = new Uint8Array([isLast, len & 0xFF, (len >>> 8) & 0xFF, nlen & 0xFF, (nlen >>> 8) & 0xFF]);
            blocks.push(hdr, chunk);
        }
        const totalBlkLen = blocks.reduce((a, b) => a + b.length, 0);
        const out = new Uint8Array(2 + totalBlkLen + 4);
        out[0] = 0x78;
        out[1] = 0x01;
        let off = 2;
        for (const b of blocks) { out.set(b, off); off += b.length; }
        const adl = u32be(adler32(raw));
        out.set(adl, off);
        return out;
    }

    function matrixToPngBytes(modules, targetPx = 220, marginModules = 2) {
        const n = modules.length;
        const totalMods = n + marginModules * 2;
        const scale = Math.max(2, Math.floor(targetPx / totalMods));
        const imgSize = totalMods * scale;

        const stride = 1 + imgSize;
        const raw = new Uint8Array(stride * imgSize);
        for (let y = 0; y < imgSize; y++) {
            const rowOff = y * stride;
            raw[rowOff] = 0; // filter None
            const modY = Math.floor(y / scale) - marginModules;
            for (let x = 0; x < imgSize; x++) {
                const modX = Math.floor(x / scale) - marginModules;
                const isDark = (modY >= 0 && modY < n && modX >= 0 && modX < n && modules[modY][modX]);
                raw[rowOff + 1 + x] = isDark ? 0x11 : 0xFF;
            }
        }

        const ihdr = new Uint8Array([...u32be(imgSize), ...u32be(imgSize), 8, 0, 0, 0, 0]);
        const idat = deflateStored(raw);
        const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
        const c1 = pngChunk('IHDR', ihdr);
        const c2 = pngChunk('IDAT', idat);
        const c3 = pngChunk('IEND', new Uint8Array(0));

        const png = new Uint8Array(sig.length + c1.length + c2.length + c3.length);
        let p = 0;
        png.set(sig, p); p += sig.length;
        png.set(c1, p); p += c1.length;
        png.set(c2, p); p += c2.length;
        png.set(c3, p);
        return png;
    }

    function bytesToBase64(bytes) {
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        if (typeof btoa === 'function') return btoa(bin);
        if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
        throw new Error('Base64 encoder unavailable');
    }

    function generatePngDataUrl(text, sizePx = 220, marginModules = 2) {
        const modules = encodeMatrix(text);
        const pngBytes = matrixToPngBytes(modules, sizePx, marginModules);
        return 'data:image/png;base64,' + bytesToBase64(pngBytes);
    }

    globalScope.SiDiMAS_QR = {
        encodeMatrix,
        matrixToPngBytes,
        generatePngDataUrl
    };
})(typeof window !== 'undefined' ? window : globalThis);
