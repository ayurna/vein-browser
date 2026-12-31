import os
import struct
import sys
import zlib

REPLACEMENTS = {
    "chrome/en-US/locale/branding/brand.properties": (
        "\nbrandShorterName=Vein\nbrandShortName=Vein\nbrandFullName=Vein\n"
    ),
    "localization/en-US/branding/brand.ftl": (
        "\n-brand-shorter-name = Vein\n"
        "-brand-short-name = Vein\n"
        "-brand-shortcut-name = Vein\n"
        "-brand-full-name = Vein\n"
        "-brand-product-name = Vein\n"
        "-vendor-short-name = expel.lol\n"
        "trademarkInfo = Vein is made for developers by expel.lol.\n"
    ),
}

def patch_jar(jar_path):
    if not os.path.exists(jar_path):
        print(f"Skipping missing {jar_path}")
        return
    data = bytearray(open(jar_path, "rb").read())
    eocd = data.rfind(b"PK\x05\x06")
    if eocd < 0:
        raise RuntimeError("Missing EOCD")
    cd_size, cd_off = struct.unpack_from("<II", data, eocd + 12)
    pos = cd_off
    cd_end = cd_off + cd_size
    patched = 0
    while pos < cd_end and data[pos:pos + 4] == b"PK\x01\x02":
        sig, vmade, vneed, fl, meth, mt, md, crc, csz, usz, nlen, elen, clen, disk, iattr, eattr, loff = struct.unpack_from(
            "<4sHHHHHHIIIHHHHHII", data, pos
        )
        nm_start = pos + 46
        nm = data[nm_start:nm_start + nlen].decode("utf-8", "replace")
        if nm in REPLACEMENTS:
            if meth != 0:
                raise RuntimeError(f"Expected stored entry for {nm}, got method {meth}")
            raw_new = REPLACEMENTS[nm].encode("utf-8")
            if len(raw_new) > usz:
                raise RuntimeError(f"Replacement too long for {nm}: {len(raw_new)} > {usz}")
            padded = raw_new + (b"\n" * (usz - len(raw_new)))
            new_crc = zlib.crc32(padded) & 0xFFFFFFFF
            lsig, lv, lfl, lm, lmt, lmd, lcrc, lcsz, lusz, lnlen, lelen = struct.unpack_from(
                "<4sHHHHHIIIHH", data, loff
            )
            if lsig != b"PK\x03\x04":
                raise RuntimeError(f"Bad local header for {nm}")
            body_off = loff + 30 + lnlen + lelen
            data[body_off:body_off + usz] = padded
            struct.pack_into("<I", data, loff + 14, new_crc)
            struct.pack_into("<I", data, pos + 16, new_crc)
            patched += 1
            print(f"Patched {nm} in {jar_path} (len={usz}, crc={hex(new_crc)})")
        pos = nm_start + nlen + elen + clen
    if patched:
        open(jar_path, "wb").write(data)
    print(f"Done {jar_path}: {patched} branding file(s) patched")

if __name__ == "__main__":
    targets = sys.argv[1:] or [r"c:\Users\THIS PC\vein\runtime\browser\omni.ja"]
    for t in targets:
        patch_jar(t)
