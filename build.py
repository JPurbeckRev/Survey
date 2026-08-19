#!/usr/bin/env python3
"""Inline assets/ into a single portable file.

    python3 build.py              -> survey-standalone.html  (full document)
    python3 build.py --artifact   -> survey-artifact.html    (body content only)

The standalone file has no local dependencies, so it can be emailed, dropped
on a USB stick, or opened straight from the filesystem. The --artifact form
strips the document skeleton for hosts that supply their own.
"""
import io, os, re, sys

ROOT = os.path.dirname(os.path.abspath(__file__))

def read(p):
    with io.open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return f.read()

def main():
    html = read("index.html")
    css  = read("assets/styles.css")
    js   = read("assets/content.js") + "\n\n" + read("assets/app.js")

    html = html.replace(
        '<link rel="stylesheet" href="assets/styles.css">',
        "<style>\n" + css + "\n</style>")

    html = re.sub(
        r'<script src="assets/content\.js"></script>\s*<script src="assets/app\.js"></script>',
        lambda _m: "<script>\n" + js.replace("</script>", "<\\/script>") + "\n</script>",
        html)

    if "assets/" in html:
        sys.exit("build failed: an assets/ reference survived inlining")

    if "--artifact" in sys.argv:
        head = re.search(r"<head>(.*?)</head>", html, re.S).group(1)
        body = re.search(r"<body>(.*?)</body>", html, re.S).group(1)
        keep = [re.search(r"<title>.*?</title>", head, re.S).group(0)]
        keep += re.findall(r'<link rel="(?:preconnect|stylesheet)"[^>]*>', head)
        keep.append(re.search(r"<style>.*?</style>", head, re.S).group(0))
        html = "\n".join(keep) + "\n" + body
        name = "survey-artifact.html"
    else:
        name = "survey-standalone.html"

    out = os.path.join(ROOT, name)
    with io.open(out, "w", encoding="utf-8") as f:
        f.write(html)
    print("wrote %s (%.0f KB)" % (name, os.path.getsize(out) / 1024.0))

if __name__ == "__main__":
    main()
