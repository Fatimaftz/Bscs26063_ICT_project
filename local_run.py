import os
import sys

PROJECT = r"C:\Users\IT ZONE\Desktop\Bscs26063_ICT_project"

os.chdir(PROJECT)          # so .env and public/ are found
sys.path.insert(0, PROJECT)

import uvicorn
from fastapi.staticfiles import StaticFiles
from main import app       # your backend, untouched

# Added after the existing routes, so "/" and "/chat" still work as before
app.mount("/", StaticFiles(directory="public"), name="static")

uvicorn.run(app, host="127.0.0.1", port=8000)