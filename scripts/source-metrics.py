#!/usr/bin/env python3
"""Count tracked UTF-8 source lines; exclude dependency locks, generated build output and docs."""
import collections, pathlib, subprocess
extensions={".ts",".tsx",".js",".jsx",".css",".sql",".py",".cjs",".mjs",".ps1",".kt",".java",".gradle",".kts",".html",".yaml",".yml",".xml"}
paths=subprocess.check_output(["git","ls-files","-z"]).decode().split("\0")
counts=collections.defaultdict(lambda:[0,0,0])
for name in paths:
    if not name: continue
    p=pathlib.Path(name)
    if p.suffix not in extensions or name.endswith(".d.ts") or any(x in p.parts for x in ("node_modules",".next","dist","build","vendor")): continue
    lines=p.read_text(encoding="utf-8").splitlines()
    counts[p.suffix][0]+=1
    counts[p.suffix][1]+=len(lines)
    counts[p.suffix][2]+=sum(bool(line.strip()) for line in lines)
print("EXTENSION FILES PHYSICAL_LINES NONBLANK_LINES")
for ext,n in sorted(counts.items()): print(ext,*n)
print("TOTAL",*(sum(x[i] for x in counts.values()) for i in range(3)))
print("TRACKED_FILES",sum(bool(x) for x in paths))
