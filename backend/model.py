import numpy as np
from pyexpat import features


def predict_audio_score(features):
    print("🤖 audio model...")
    voice_score = 2058.4304 * features['ppq5Jitter'] + 3.8110259
    voice_score = np.clip(voice_score, 0.0, 64.0)
    return int(voice_score * 0.5)

def predict_tapping_score(features):
    print("🤖 tapping model...")
    tapping_score = 28.2 - 5.04 * features['driftR_entropy'] - 0.0580 * abs(features['xL_kurt']) + 0.0221 * features['intertap_skew'] + 0.00272 * abs(
        features['driftR_tk_energy']) - 0.00154 * features['driftR_cvar'] + 0.00123 * abs(
        features['xR_tk_energy']) - 0.000678 * features['xR_tk_energy'] - 5.42e-5 * features['xR_max']
    tapping_score = np.clip(tapping_score, 0.0, 64.0)
    return int(tapping_score * 0.5)