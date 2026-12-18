"""Make a QR code PNG for the deployed site.  Usage: python make_qr.py https://your-app.onrender.com"""
import sys

import qrcode

url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
img = qrcode.make(url, box_size=14, border=3)
img.save("parksetu_qr.png")
print("Saved parksetu_qr.png for", url)
