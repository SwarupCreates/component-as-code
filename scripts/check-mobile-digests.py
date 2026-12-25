import os
from pathlib import Path
import runpy
import tempfile

os.environ.setdefault("GITHUB_SHA", "test")
os.environ.setdefault("ANDROID_HOME", ".")
module = runpy.run_path("scripts/sign-mobile.py")
verify = module["verify_input"]

with tempfile.TemporaryDirectory() as tmp:
    for filename in ("app-universal-release-unsigned.apk", "CAC-ipad-unsigned.ipa"):
        src = Path(tmp)/filename
        src.write_bytes(b"fixture")
        sums = Path(tmp)/"SHA256SUMS"
        record = module["digest"](src)+"  "
        for name in (filename, "./"+filename):
            sums.write_text(record+name+"\n")
            verify(src)
        for bad in ("../"+filename, "other", "dir/"+filename, filename+"\n"+record+filename, ""):
            sums.write_text(record+bad)
            try:
                verify(src)
            except ValueError:
                continue
            raise AssertionError(bad)
        sums.write_text(record+filename)
        src.write_bytes(b"modified")
        try:
            verify(src)
        except ValueError:
            continue
        raise AssertionError("Accepted altered package")
print("Mobile checksum fixtures passed")
