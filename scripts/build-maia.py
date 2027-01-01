"""
Wandelt ein Maia-Netz (https://github.com/CSSLab/maia-chess, GPL-3.0) in eine kleine Datei für die App um:
nur der Teil, der Züge vorhersagt, Gewichte auf 8 Bit gerundet, Normierung in die Gewichte eingerechnet.

  curl -LO https://raw.githubusercontent.com/CSSLab/maia-chess/master/maia_weights/maia-1100.pb.gz
  python3 scripts/build-maia.py maia-1100.pb.gz public/maia/maia-1100.bin

Aufbau der Datei, alles little-endian, in der Reihenfolge, in der src/play/maia.ts rechnet:
je Faltung ein Maßstab und ein Versatz pro Ausgabekanal (float32), dann die Gewichte (int8);
je Gewichtungsblock (Squeeze-Excitation) Matrix, Versatz, Matrix, Versatz (float32).
"""
import gzip
import struct
import sys

import numpy as np


def fields(b):
    i = 0

    def varint():
        nonlocal i
        v = shift = 0
        while True:
            x = b[i]
            i += 1
            v |= (x & 127) << shift
            shift += 7
            if x < 128:
                return v

    while i < len(b):
        key = varint()
        kind = key & 7
        if kind == 0:
            v = varint()
        elif kind == 2:
            n = varint()
            v, i = b[i:i + n], i + n
        elif kind == 5:
            v, i = struct.unpack('<f', b[i:i + 4])[0], i + 4
        else:
            raise ValueError(kind)
        yield key >> 3, v


def group(b):
    out = {}
    for f, v in fields(b):
        out.setdefault(f, []).append(v)
    return out


def layer(b):
    f = group(b)
    lo, hi = f.get(1, [0.0])[0], f.get(2, [0.0])[0]
    return np.frombuffer(f[3][0], dtype='<u2').astype(np.float64) / 65535 * (hi - lo) + lo


def conv(b, inputs, outputs):
    f = {k: layer(v[0]) for k, v in group(b).items()}
    w = f[1].reshape(outputs, inputs, 3, 3)
    if 3 not in f:
        return w, f[2]
    gain = f.get(5, np.ones(outputs)) / np.sqrt(f[4] + 1e-5)
    return w * gain[:, None, None, None], f.get(6, np.zeros(outputs)) - f[3] * gain


def write_conv(out, w, bias):
    scale = np.abs(w).reshape(len(w), -1).max(axis=1) / 127
    out.write(scale.astype('<f4').tobytes())
    out.write(bias.astype('<f4').tobytes())
    out.write(np.round(w / scale[:, None, None, None]).astype(np.int8).tobytes())


source, target = sys.argv[1:]
net = group(group(gzip.open(source).read())[10][0])
with open(target, 'wb') as out:
    write_conv(out, *conv(net[1][0], 112, 64))
    for block in net[2]:
        r = group(block)
        write_conv(out, *conv(r[1][0], 64, 64))
        write_conv(out, *conv(r[2][0], 64, 64))
        for v in group(r[3][0]).values():
            out.write(layer(v[0]).astype('<f4').tobytes())
    write_conv(out, *conv(net[11][0], 64, 64))
    write_conv(out, *conv(net[3][0], 64, 80))
print(target, open(target, 'rb').seek(0, 2), 'Bytes')
