import numpy as np
from pathlib import Path
from utils.mhealthx.extractors.tapping import compute_tap_features
import pandas as pd
from surfboard.sound import Waveform


def extract_audio_features(audio_path):
    feats = {"file": audio_path.name}
    try:
        wf = Waveform(path=str(audio_path))

        # ===== 能量 =====
        feats["log_energy"] = wf.log_energy()
        feats["rms_mean"] = np.mean(wf.rms())
        feats["intensity_mean"] = np.mean(wf.intensity())

        # ===== 频谱 =====
        feats["spec_centroid"] = np.mean(wf.spectral_centroid())
        feats["spec_spread"] = np.mean(wf.spectral_spread())
        feats["spec_skew"] = np.mean(wf.spectral_skewness())
        feats["spec_kurt"] = np.mean(wf.spectral_kurtosis())
        feats["spec_flatness"] = np.mean(wf.spectral_flatness())
        feats["spec_rolloff"] = np.mean(wf.spectral_rolloff())

        # ===== 动态频谱 =====
        feats["spec_flux"] = np.mean(wf.spectral_flux())
        feats["spec_entropy"] = np.mean(wf.spectral_entropy())

        # ===== pitch =====
        f0 = wf.f0_statistics()
        try:
            feats["f0_mean"] = f0.get("f0_mean", np.nan)
            feats["f0_std"] = f0.get("f0_std", np.nan)
        except Exception:
            feats["f0_mean"] = np.nan
            feats["f0_std"] = np.nan

        feats["hnr"] = wf.hnr()

        # ===== jitter（全部）=====
        try:
            jit = wf.jitters()
            for k, v in jit.items():
                feats[f"{k}"] = v
        except:
            for k in ["localJitter", "localabsoluteJitter", "rapJitter", "ppq5Jitter", "ddpJitter"]:
                feats[f"{k}"] = np.nan

        # ===== shimmer（全部）=====
        try:
            shim = wf.shimmers()
            for k, v in shim.items():
                feats[f"{k}"] = v
        except:
            for k in ["localShimmer", "localdbShimmer", "apq3Shimmer", "apq5Shimmer", "apq11Shimmer"]:
                feats[f"{k}"] = np.nan

        # ===== 高级 =====
        feats["dfa"] = wf.dfa()
        feats["ppe"] = wf.ppe()

        # 如果 F0 是 NaN，标记为空
        if np.isnan(feats["f0_mean"]):
            print(f"⚠️ {audio_path.name} F0 is NaN, skipping detailed pitch stats")

    except Exception as e:
        print(f"❌ Error: {audio_path.name} | {e}")
        return None

    return feats


def extract_tapping_features(file_path, threshold=20):
    feats = {"file": file_path.name}

    if file_path.suffix == ".json":
        df = pd.read_json(file_path, orient="records")
    else:
        df = pd.read_csv(file_path)

    # 拆 TapCoordinate
    if 'TapCoordinate' in df.columns:
        coords = df['TapCoordinate'].astype(str).str.strip("{}").str.split(",", expand=True)
        df['x'] = coords[0].astype(float)
        df['y'] = coords[1].astype(float)

    # 时间戳
    if 'TapTimeStamp' in df.columns:
        t = df['TapTimeStamp'].to_numpy()
    else:
        t = np.linspace(1, len(df), len(df)) / 5.0

    x = df['x'].to_numpy()
    y = df['y'].to_numpy()

    # ===== 核心改动 =====
    T_obj = compute_tap_features(x, y, t, threshold)
    feats.update(T_obj.__dict__)  # 转字典再更新

    return feats