import subprocess, sys, os, csv, shutil
R = sys.argv[1]; OUT = sys.argv[2]
FONT = "/System/Library/Fonts/SFNS.ttf"
BG = "#0b0c0e"; BAND = 92
SKIP = {"f04.png", "f10.png"}
HOLD = {"f00.png": 1.3, "f02.png": 1.3, "f14.png": 1.5, "f16.png": 1.7, "f07.png": 0.9, "f08.png": 1.1, "f11.png": 0.9}
shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
T = f"{OUT}/tmp"; os.makedirs(T)
def run(*a): subprocess.run(list(a), check=True)
def keycap(k, path, pressed):
    kh = 44
    w = int(subprocess.run(["magick", "-font", FONT, "-pointsize", "24", f"label:{k}", "-format", "%w", "info:"], capture_output=True, text=True).stdout)
    kw = max(kh, w + 26)
    fill, stroke = ("#2f3b52", "#7aa2f7") if pressed else ("#25272c", "#4b4f59")
    run("magick", "-size", f"{kw}x{kh}", "xc:none", "-fill", fill, "-stroke", stroke, "-strokewidth", "1.5",
        "-draw", f"roundrectangle 1,1 {kw-2},{kh-2} 10,10", "-stroke", "none", "-fill", "#eef0f4", "-font", FONT,
        "-pointsize", "24", "-gravity", "center", "-annotate", "+0+0", k, path)
def band(keys, caption, pressed, path):
    parts = []
    for n, k in enumerate(keys):
        p = f"{T}/k{n}.png"; keycap(k, p, pressed); parts += [p, "-size", "8x44", "xc:none"]
    if caption:
        if keys: parts += ["-size", "10x44", "xc:none"]
        cap = f"{T}/cap.png"
        run("magick", "-background", "none", "-fill", "#d4d7de" if keys else "#eef0f4", "-font", FONT, "-pointsize", "21" if keys else "23",
            f"label:{caption}", "-gravity", "center", "-extent", "x44", cap)
        parts.append(cap)
    run("magick", *parts, "-background", "none", "-gravity", "center", "+append", path)
def frame(src, dst, keys, caption, pressed):
    b = f"{T}/band.png"; band(keys, caption, pressed, b)
    run("magick", src, "-background", BG, "-gravity", "north", "-extent", f"1024x{681 + BAND}",
        b, "-gravity", "south", "-geometry", "+0+24", "-composite", dst)
rows = [r for r in csv.reader(open(f"{R}/manifest.tsv"), delimiter="\t") if r[0] not in SKIP]
seq = []; i = 0; prev = None
for f, keys, cap, dur in rows:
    k = keys.split() if keys else []
    if prev and k:
        p = f"{OUT}/s{i:03d}.png"; frame(f"{R}/{prev}", p, k, cap, True); seq.append((p, 200)); i += 1
    p = f"{OUT}/s{i:03d}.png"; frame(f"{R}/{f}", p, k, cap, False); seq.append((p, int(HOLD.get(f, min(float(dur), 0.8)) * 1000))); i += 1
    prev = f
shutil.rmtree(T)
with open(f"{OUT}/seq.tsv", "w") as fh:
    for p, ms in seq: fh.write(f"{p}\t{ms}\n")
print(len(seq), "frames,", sum(ms for _, ms in seq) / 1000, "s")
