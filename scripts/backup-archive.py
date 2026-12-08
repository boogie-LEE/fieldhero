"""Local encrypted backup packaging and verification. Python 3.12+, GnuPG.
No cloud upload, network access, production restore, or secret logging.
"""
import argparse, hashlib, json, os, re, subprocess, tarfile, tempfile
from pathlib import Path

def sha256(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""): h.update(chunk)
    return h.hexdigest()

def inventory(root):
    files={}
    for p in sorted(root.rglob("*")):
        if p.is_symlink(): raise ValueError("Symlinks not permitted in backup")
        rel=p.relative_to(root).as_posix()
        if any(c in rel for c in ("\\\\",":","\x00")): raise ValueError("Unsafe cross-platform path")
        if p.is_file(): files[p.relative_to(root).as_posix()]=sha256(p)
    return files

def pack(source, output, fingerprint):
    source=source.resolve();output=output.resolve()
    if not source.is_dir() or output.exists() or output.is_relative_to(source):
        raise ValueError("Use existing source and a new archive outside it")
    if not re.fullmatch(r"[0-9a-fA-F]{40,64}",fingerprint): raise ValueError("Use the verified full encryption-key fingerprint")
    if (source/"manifest.json").exists(): raise ValueError("Reserved manifest filename")
    manifest={"format":1,"files":inventory(source)}
    if not manifest["files"]: raise ValueError("Empty backup")
    output.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent,prefix="fh-encrypted-volume-") as tmp:
        temp=Path(tmp); plain=temp/"backup.tar"; encrypted=temp/"backup.gpg"
        with tarfile.open(plain,"w") as t:
            for rel in manifest["files"]: t.add(source/rel,arcname=rel,recursive=False)
            mf=temp/"manifest.json";mf.write_text(json.dumps(manifest,sort_keys=True),encoding="utf-8");t.add(mf,arcname="manifest.json")
        subprocess.run(["gpg","--batch","--trust-model","always","--recipient",fingerprint,"--output",str(encrypted),"--encrypt",str(plain)],check=True)
        if encrypted.stat().st_size==0: raise RuntimeError("Empty encrypted archive")
        # Refuse overwrite even when another backup completed concurrently.
        with output.open("xb") as out, encrypted.open("rb") as inp:
            try:
                for chunk in iter(lambda:inp.read(1024*1024),b""):out.write(chunk)
            except BaseException:
                out.close();output.unlink(missing_ok=True);raise
    print("Encrypted backup created. Verify it before copying offsite.")

def verify(archive, destination):
    archive=archive.resolve();destination=destination.resolve()
    if destination.exists(): raise ValueError("Verification destination must not exist")
    destination.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination.parent,prefix="fh-verify-") as tmp:
        temp=Path(tmp);plain=temp/"backup.tar";root=temp/"restored";root.mkdir()
        subprocess.run(["gpg","--output",str(plain),"--decrypt",str(archive)],check=True)
        with tarfile.open(plain,"r") as t:
            members=t.getmembers()
            names=[m.name for m in members]
            if len(names)!=len(set(names)) or len(names)!=len({n.casefold() for n in names}) or any(not m.isfile() or Path(m.name).is_absolute() or ".." in Path(m.name).parts or any(c in m.name for c in ("\\\\",":","\x00")) for m in members):
                raise ValueError("Unsafe or duplicate archive member")
            t.extractall(root,filter="data")
        mf=root/"manifest.json";manifest=json.loads(mf.read_text(encoding="utf-8"));mf.unlink()
        if not isinstance(manifest,dict) or not isinstance(manifest.get("files"),dict): raise ValueError("Invalid backup manifest")
        if manifest.get("format")!=1 or inventory(root)!=manifest.get("files"): raise ValueError("Backup manifest mismatch")
        root.rename(destination)
    print("Archive decryption and file hashes verified. Database recovery is a separate test.")

if __name__=="__main__":
    parser=argparse.ArgumentParser();sub=parser.add_subparsers(dest="command",required=True)
    p=sub.add_parser("pack");p.add_argument("source",type=Path);p.add_argument("archive",type=Path);p.add_argument("fingerprint")
    v=sub.add_parser("verify");v.add_argument("archive",type=Path);v.add_argument("destination",type=Path)
    a=parser.parse_args()
    if a.command=="pack":pack(a.source,a.archive,a.fingerprint)
    else:verify(a.archive,a.destination)
