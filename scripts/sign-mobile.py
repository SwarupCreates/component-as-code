"""Validate the exact push artifacts, then sign only the two Android packages."""
import base64
import hashlib
import json
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import tempfile
import zipfile

env = os.environ
version = json.loads(Path("package.json").read_text())["version"]
sha = env["GITHUB_SHA"]
tools = Path(env["ANDROID_HOME"]) / "build-tools/36.0.0"
cert = "1b26c835c6749904332747c05af0525618bdd90aff8142b6b03798b6d88be421"
identifier = "com.swarupcreates.componentascode"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def run(*args, secret=False):
    child = {k: v for k, v in env.items() if not k.startswith("CAC_ANDROID_") and k != "GH_TOKEN"}
    if secret:
        child["CAC_ANDROID_PASS"] = env["CAC_ANDROID_PASS"]
    return subprocess.check_output(args, env=child, text=True, stderr=subprocess.DEVNULL)


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def verify_input(src):
    # GNU sha256sum ./*.apk includes ./ while shasum *.ipa emits a bare name.
    fields = (src.parent / "SHA256SUMS").read_text().split()
    require(len(fields) == 2 and fields[1] in (src.name, "./" + src.name),
            "Unexpected checksum filename or record count")
    require(fields[0] == digest(src), "Bad mobile digest")


def verify_ipa(file, build):
    with zipfile.ZipFile(file) as z:
        entries = z.namelist()
        require(len(set(entries)) == len(entries) and not z.testzip(), "Invalid IPA")
        require(not any("mobileprovision" in f or "_CodeSignature" in f for f in entries), "Provisioned IPA")
        root = "Payload/CAC.app/"
        info = plistlib.loads(z.read(root+"Info.plist"))
        require(info["CFBundleIdentifier"] == identifier and info["CFBundleVersion"] == str(build)
                and info["CFBundleShortVersionString"] == version.split("-")[0]
                and info["UIDeviceFamily"] == [2], "iPad metadata")
        binary = z.read(root+"CAC")
        require(binary[:8].hex() == "cffaedfe0c000001" and z.read(root+"Web/index.html"), "Expected arm64 editor")


def apk_info(file, abi, build):
    lines = run(tools/"aapt", "dump", "badging", file).splitlines()
    require(f"name='{identifier}'" in lines[0] and f"versionName='{version}'" in lines[0]
            and f"versionCode='{build}'" in lines[0] and f"native-code: '{abi}'" in lines, "APK metadata")


def sign(apk, out, key, aligned):
    run(tools/"zipalign", "-P", "16", "-f", "4", apk, aligned)
    signer = tools/("apksigner.bat" if os.name == "nt" else "apksigner")
    run(signer, "sign", "--ks", key, "--ks-pass", "env:CAC_ANDROID_PASS",
        "--out", out, aligned, secret=True)
    verify_signature(out)


def verify_signature(out):
    signer = tools/("apksigner.bat" if os.name == "nt" else "apksigner")
    run(tools/"zipalign", "-c", "-P", "16", "4", out)
    report = run(signer, "verify", "--verbose", "--print-certs", out).splitlines()
    require("Signer #1 certificate SHA-256 digest: "+cert in report and all(
        f"Verified using v{i} scheme (APK Signature Scheme v{i}): true" in report for i in (2, 3)), "Android signature")


def main():
    build = int(run("node", "scripts/mobile-version.mjs", "--print-code"))
    output = Path("signed-mobile")
    output.mkdir()
    require(env["RELEASE_TAG"] == "v"+version and env["CAC_ANDROID_PASS"], "Signing configuration")
    with tempfile.TemporaryDirectory() as tmp:
        key = Path(tmp)/"release.p12"
        key.write_bytes(base64.b64decode(env["CAC_ANDROID_P12"], validate=True))
        for label, abi in [("ipad", None), ("arm64", "arm64-v8a"), ("x86_64", "x86_64")]:
            folder = Path("incoming") / (f"android-{label}-unsigned" if abi else "ipad-unsigned")
            require(json.loads((folder/"revision.json").read_text()) ==
                    dict(revision=sha, dirty=False, signed=False), "Wrong mobile revision")
            name = f"CAC-{version}-"+(label+".apk" if abi else "ipad-unsigned.ipa")
            src = folder / ("app-universal-release-unsigned.apk" if abi else name)
            verify_input(src)
            dest = output/name
            if abi:
                apk_info(src, abi, build)
                sign(src, dest, key, Path(tmp)/"aligned.apk")
                apk_info(dest, abi, build)
            else:
                verify_ipa(src, build)
                shutil.copyfile(src, dest)
    (output/"mobile-revision.json").write_text(json.dumps(dict(sha=sha, version=version, dirty=False,
        run=int(env["MOBILE_RUN"]), build=build, ipad="unsigned - personal provisioning required")))
    sums = "".join(f"{digest(p)}  {p.name}\n" for p in sorted(output.iterdir()) if p.suffix != ".idsig")
    (output/"MOBILE-SHA256SUMS.txt").write_text(sums)
    for extra in output.glob("*.idsig"):
        extra.unlink()


if __name__ == "__main__":
    main()
