from fastapi import FastAPI, UploadFile, File, Request, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.concurrency import run_in_threadpool
from pathlib import Path
import uuid
import json
import shutil

from features import extract_audio_features, extract_tapping_features
from model import predict_audio_score, predict_tapping_score
from utils.clean import DataCleaner
from contextlib import asynccontextmanager


# ================= 数据目录 =================
DATA_DIR = Path("../data")
AUDIO_DIR = DATA_DIR / "audio"
TAPPING_DIR = DATA_DIR / "tapping"
SCORE_DIR = DATA_DIR / "scores"

AUDIO_DIR.mkdir(parents=True, exist_ok=True)
TAPPING_DIR.mkdir(parents=True, exist_ok=True)
SCORE_DIR.mkdir(parents=True, exist_ok=True)


# ================= DataCleaner =================
cleaner = DataCleaner(
    folders=[AUDIO_DIR, TAPPING_DIR, SCORE_DIR],
    expiration_minutes=15,
    interval_seconds=60
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    cleaner.start()
    print("[Lifespan] DataCleaner started")
    yield
    print("[Lifespan] App shutting down")


app = FastAPI(lifespan=lifespan)


# ================= CORS =================
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ================= 注册用户 =================
@app.get("/api/register_user")
def register_user():
    user_id = str(uuid.uuid4())

    score_path = SCORE_DIR / f"{user_id}.json"
    with open(score_path, "w") as f:
        json.dump({"tapping": None, "audio": None}, f)

    return {"user_id": user_id}


# ================= 更新状态 =================
@app.post("/api/status/{user_id}")
def update_status(user_id: str, status: str = Form("testing")):
    score_path = SCORE_DIR / f"{user_id}.json"
    if not score_path.exists():
        return {"error": "User not found"}

    with open(score_path, "r") as f:
        data = json.load(f)

    data["status"] = status

    with open(score_path, "w") as f:
        json.dump(data, f)

    return {"ok": True}


# ================= 获取状态 =================
@app.get("/api/status/{user_id}")
def get_status(user_id: str):
    score_path = SCORE_DIR / f"{user_id}.json"
    if score_path.exists():
        with open(score_path, "r") as f:
            data = json.load(f)
        return {"status": data.get("status", "waiting")}
    return {"status": "unknown"}


# ================= TAPPING =================
@app.post("/api/tapping")
async def tapping_api(request: Request):
    data = await request.json()

    user_id = data.get("user_id")
    tap_json = data.get("tapData", [])

    if not user_id:
        return {"error": "user_id required"}

    # ✅ 防止覆盖
    tapping_file = TAPPING_DIR / f"{user_id}_{uuid.uuid4()}.json"

    with open(tapping_file, "w") as f:
        json.dump(tap_json, f, indent=2)

    # ✅ 线程池执行
    features = await run_in_threadpool(extract_tapping_features, tapping_file)
    score = await run_in_threadpool(predict_tapping_score, features)

    score_path = SCORE_DIR / f"{user_id}.json"
    score_data = {}

    if score_path.exists():
        with open(score_path, "r") as f:
            score_data = json.load(f)

    score_data["tapping"] = score
    score_data["status"] = "completed"

    with open(score_path, "w") as f:
        json.dump(score_data, f)

    return {"score": score}


# ================= 获取分数 =================
@app.get("/api/score/{user_id}")
def get_score(user_id: str):
    score_path = SCORE_DIR / f"{user_id}.json"
    if score_path.exists():
        with open(score_path, "r") as f:
            return json.load(f)
    return {"tapping": None, "audio": None}


# ================= AUDIO =================
@app.post("/api/audio")
async def audio_api(file: UploadFile = File(...), user_id: str = Form(...)):
    if not user_id:
        return {"error": "user_id required"}

    score_path = SCORE_DIR / f"{user_id}.json"
    if not score_path.exists():
        return {"error": "User not found"}

    audio_filename = f"{user_id}.wav"
    audio_path = AUDIO_DIR / audio_filename

    with open(audio_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    # ✅ 线程池执行
    features = await run_in_threadpool(extract_audio_features, audio_path)
    score = await run_in_threadpool(predict_audio_score, features)

    with open(score_path, "r") as f:
        data = json.load(f)

    data["audio"] = score

    with open(score_path, "w") as f:
        json.dump(data, f)

    return {"score": score}