#!/usr/bin/env python3
"""
extract_speaker.py — Extract speaker codes from audio for OuteTTS voice cloning.

Usage:
    python3 extract_speaker.py <input.wav> <output.json> [model.gguf]

The output JSON follows the OuteTTS speaker format:
{
  "version": "0.2",
  "words": [
    {"word": "hello", "codes": [257, 740, ...], "duration": 0.5},
    ...
  ]
}

Requirements:
    - WavTokenizer checkpoint (.ckpt) for proper voice cloning
    - torch, scipy (for audio loading)
    - ffmpeg (for non-WAV formats)
"""

import sys
import os
import json
import struct
import subprocess
import tempfile

# Default English speaker profile (extracted from tts.cpp hardcoded tokens)
DEFAULT_SPEAKER = {
    "version": "0.2",
    "words": [
        {"word": "the", "codes": [257, 740, 636, 913, 788, 1703], "duration": 0.08},
        {"word": "overall", "codes": [127, 201, 191, 774, 700, 532, 1056, 557, 798, 298, 1741, 747, 1662, 1617, 1702, 1527, 368, 1588, 1049, 1008, 1625, 747, 1576, 728, 1019, 1696, 1765], "duration": 0.36},
        {"word": "package", "codes": [935, 584, 1319, 627, 1016, 1491, 1344, 1117, 1526, 1040, 239, 1435, 951, 498, 723, 1180, 535, 789, 1649, 1637, 78, 465, 1668, 901, 595, 1675, 117, 1009, 1667, 320, 840, 79, 507, 1762, 1508, 1228, 1768, 802, 1450, 1457, 232, 639], "duration": 0.56},
        {"word": "from", "codes": [604, 782, 1682, 872, 1532, 1600, 1036, 1761, 647, 1554, 1371, 653, 1595, 950], "duration": 0.19},
        {"word": "just", "codes": [1782, 1670, 317, 786, 1748, 631, 599, 1155, 1364, 1524, 36, 1591, 889, 1535, 541, 440, 1532, 50, 870], "duration": 0.25},
        {"word": "two", "codes": [1681, 1510, 673, 799, 805, 1342, 330, 519, 62, 640, 1138, 565, 1552, 1497, 1552, 572, 1715, 1732], "duration": 0.24},
        {"word": "people", "codes": [593, 274, 136, 740, 691, 633, 1484, 1061, 1138, 1485, 344, 428, 397, 1562, 645, 917, 1035, 1449, 1669, 487, 442, 1484, 1329, 1832, 1704, 600, 761, 653, 269], "duration": 0.39},
        {"word": "is", "codes": [566, 583, 1755, 646, 1337, 709, 802, 1008, 485, 1583, 652, 10], "duration": 0.16},
        {"word": "pretty", "codes": [1818, 1747, 692, 733, 1010, 534, 406, 1697, 1053, 1521, 1355, 1274, 816, 1398, 211, 1218, 817, 1472, 1703, 686, 13, 822, 445, 1068], "duration": 0.32},
        {"word": "remarkable", "codes": [230, 1048, 1705, 355, 706, 1149, 1535, 1787, 1356, 1396, 835, 1583, 486, 1249, 286, 937, 1076, 1150, 614, 42, 1058, 705, 681, 798, 934, 490, 514, 1399, 572, 1446, 1703, 1346, 1040, 1426, 1304, 664, 171, 1530, 625, 64, 1708, 1830, 1030, 443, 1509, 1063, 1605, 1785, 721, 1440, 923], "duration": 0.68},
        {"word": "sure", "codes": [792, 1780, 923, 1640, 265, 261, 1525, 567, 1491, 1250, 1730, 362, 919, 1766, 543, 1, 333, 113, 970, 252, 1606, 133, 302, 1810, 1046, 1190, 1675], "duration": 0.36},
        {"word": "i", "codes": [123, 439, 1074, 705, 1799, 637], "duration": 0.08},
        {"word": "have", "codes": [1509, 599, 518, 1170, 552, 1029, 1267, 864, 419, 143, 1061, 0], "duration": 0.16},
        {"word": "some", "codes": [619, 400, 1270, 62, 1370, 1832, 917, 1661, 167, 269, 1366, 1508], "duration": 0.16},
        {"word": "critiques", "codes": [559, 584, 1163, 1129, 1313, 1728, 721, 1146, 1093, 577, 928, 27, 630, 1080, 1346, 1337, 320, 1382, 1175, 1682, 1556, 990, 1683, 860, 1721, 110, 786, 376, 1085, 756, 1523, 234, 1334, 1506, 1578, 659, 612, 1108, 1466, 1647, 308, 1470, 746, 556, 1061], "duration": 0.60},
        {"word": "about", "codes": [26, 1649, 545, 1367, 1263, 1728, 450, 859, 1434, 497, 1220, 1285, 179, 755, 1154, 779, 179, 1229, 1213, 922, 1774, 1408], "duration": 0.29},
        {"word": "some", "codes": [986, 28, 1649, 778, 858, 1519, 1, 18, 26, 1042, 1174, 1309, 1499, 1712, 1692, 1516, 1574], "duration": 0.23},
        {"word": "of", "codes": [197, 716, 1039, 1662, 64], "duration": 0.07},
        {"word": "the", "codes": [1811, 1568, 569, 886, 1025, 1374], "duration": 0.08},
        {"word": "gameplay", "codes": [1269, 1092, 933, 1362, 1762, 1700, 1675, 215, 781, 1086, 461, 838, 1022, 759, 649, 1416, 1004, 551, 909, 787, 343, 830, 1391, 1040, 1622, 1779, 1360, 1231, 1187, 1317, 76, 997, 989, 978, 737, 189], "duration": 0.48},
        {"word": "aspects", "codes": [1423, 797, 1316, 1222, 147, 719, 1347, 386, 1390, 1558, 154, 440, 634, 592, 1097, 1718, 712, 763, 1118, 1721, 1311, 868, 580, 362, 1435, 868, 247, 221, 886, 1145, 1274, 1284, 457, 1043, 1459, 1818, 62, 599, 1035, 62, 1649, 778], "duration": 0.56},
        {"word": "but", "codes": [780, 1825, 1681, 1007, 861, 710, 702, 939, 1669, 1491, 613, 1739, 823, 1469, 648], "duration": 0.20},
        {"word": "its", "codes": [92, 688, 1623, 962, 1670, 527, 599], "duration": 0.09},
        {"word": "still", "codes": [636, 10, 1217, 344, 713, 957, 823, 154, 1649, 1286, 508, 214, 1760, 1250, 456, 1352, 1368, 921, 615, 5], "duration": 0.27},
        {"word": "really", "codes": [55, 420, 1008, 1659, 27, 644, 1266, 617, 761, 1712, 109, 1465, 1587, 503, 1541, 619, 197, 1019, 817, 269, 377, 362, 1381, 507, 1488, 4, 1695], "duration": 0.36},
        {"word": "enjoyable", "codes": [678, 501, 864, 319, 288, 1472, 1341, 686, 562, 1463, 619, 1563, 471, 911, 730, 1811, 1006, 520, 861, 1274, 125, 1431, 638, 621, 153, 876, 1770, 437, 987, 1653, 1109, 898, 1285, 80, 593, 1709, 843], "duration": 0.49},
        {"word": "and", "codes": [1285, 987, 303, 1037, 730, 1164, 502, 120, 1737, 1655, 1318], "duration": 0.15},
        {"word": "it", "codes": [848, 1366, 395, 1601, 1513, 593, 1302], "duration": 0.09},
        {"word": "looks", "codes": [1281, 1266, 1755, 572, 248, 1751, 1257, 695, 1380, 457, 659, 585, 1315, 1105, 1776, 736, 24, 736, 654, 1027], "duration": 0.27},
        {"word": "lovely", "codes": [634, 596, 1766, 1556, 1306, 1285, 1481, 1721, 1123, 438, 1246, 1251, 795, 659, 1381, 1658, 217, 1772, 562, 952, 107, 1129, 1112, 467, 550, 1079, 840, 1615, 1469, 1380, 168, 917, 836, 1827, 437, 583, 67, 595, 1087, 1646, 1493, 1677], "duration": 0.56},
    ]
}


def load_audio_scipy(audio_path: str, target_sr: int = 24000):
    """Load audio using scipy.io.wavfile. For non-WAV, uses ffmpeg."""
    import numpy as np

    ext = os.path.splitext(audio_path)[1].lower()

    if ext in ('.wav', '.wave'):
        from scipy.io import wavfile
        sr, data = wavfile.read(audio_path)
        # Convert to float32
        if data.dtype == np.int16:
            data = data.astype(np.float32) / 32768.0
        elif data.dtype == np.int32:
            data = data.astype(np.float32) / 2147483648.0
        elif data.dtype == np.float64:
            data = data.astype(np.float32)
        # Mono
        if len(data.shape) > 1:
            data = data.mean(axis=1)
        # Resample
        if sr != target_sr:
            duration = len(data) / sr
            target_len = int(duration * target_sr)
            indices = np.linspace(0, len(data) - 1, target_len)
            data = np.interp(indices, np.arange(len(data)), data).astype(np.float32)
            sr = target_sr
        return data, sr
    else:
        # Use ffmpeg for other formats
        with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tmp:
            tmp_path = tmp.name
        try:
            subprocess.run([
                'ffmpeg', '-y', '-i', audio_path,
                '-ar', str(target_sr), '-ac', '1', '-f', 'wav', tmp_path
            ], capture_output=True, check=True)
            from scipy.io import wavfile
            sr, data = wavfile.read(tmp_path)
            if data.dtype == np.int16:
                data = data.astype(np.float32) / 32768.0
            elif data.dtype == np.int32:
                data = data.astype(np.float32) / 2147483648.0
            elif data.dtype == np.float64:
                data = data.astype(np.float32)
            return data, sr
        finally:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)


def extract_with_wavtokenizer(ckpt_path: str, audio_path: str, max_seconds: float = 10.0) -> dict:
    """Extract speaker codes using WavTokenizer checkpoint."""
    import torch

    print(f"Loading WavTokenizer from {ckpt_path}...")

    # Add WavTokenizer-repo to path
    script_dir = os.path.dirname(os.path.abspath(__file__))
    project_root = os.path.dirname(script_dir)
    wavtokenizer_dir = os.path.join(project_root, "third_party", "oul-c", "WavTokenizer-repo")

    if wavtokenizer_dir not in sys.path:
        sys.path.insert(0, wavtokenizer_dir)

    from encoder.modules.seanet import SEANetEncoder
    from encoder.quantization.vq import ResidualVectorQuantizer

    # Build encoder with WavTokenizer-large-speech parameters
    # ratios=[8,5,4,2] -> reversed to [2,4,5,8] -> kernel sizes [4,8,10,16]
    encoder = SEANetEncoder(
        causal=False, n_residual_layers=1, norm='weight_norm', pad_mode='reflect',
        lstm=2, dimension=512, channels=1, n_filters=32, ratios=[8, 5, 4, 2],
        activation='ELU', kernel_size=7, residual_kernel_size=3, last_kernel_size=7,
        dilation_base=2, true_skip=False, compress=2,
    )

    # Build quantizer
    quantizer = ResidualVectorQuantizer(dimension=512, n_q=1, bins=4096)

    # Load checkpoint
    ckpt = torch.load(ckpt_path, map_location='cpu', weights_only=False)
    sd = ckpt.get('state_dict', ckpt)

    # Load encoder weights
    encoder_state = {}
    for k, v in sd.items():
        if k.startswith('feature_extractor.encodec.encoder.model.'):
            new_key = k.replace('feature_extractor.encodec.encoder.model.', 'model.')
            encoder_state[new_key] = v
    encoder.load_state_dict(encoder_state)

    # Load quantizer weights
    quantizer_state = {}
    for k, v in sd.items():
        if k.startswith('feature_extractor.encodec.quantizer.'):
            new_key = k.replace('feature_extractor.encodec.quantizer.', '')
            quantizer_state[new_key] = v
    quantizer.load_state_dict(quantizer_state)

    encoder.eval()
    quantizer.eval()
    print("WavTokenizer encoder loaded OK")

    # Load audio
    print(f"Loading audio from {audio_path}...")
    audio, sr = load_audio_scipy(audio_path, target_sr=24000)

    # Trim to max_seconds
    max_samples = int(24000 * max_seconds)
    if len(audio) > max_samples:
        audio = audio[:max_samples]
        print(f"Trimmed to {max_seconds}s")

    print(f"Audio: {len(audio)} samples, {sr}Hz, {len(audio)/sr:.2f}s")

    # Encode
    with torch.no_grad():
        x = torch.from_numpy(audio).unsqueeze(0).unsqueeze(0)  # (1, 1, T)
        emb = encoder(x)
        print(f"Encoder output: {emb.shape}")

        # Frame rate = 24000 / (2*4*5*8) = 24000/320 = 75 Hz
        codes = quantizer.encode(emb, frame_rate=75, bandwidth=1.5)
        codes = codes.squeeze(0).squeeze(0).tolist()  # (T,)
        print(f"Extracted {len(codes)} codes")

    # Build speaker JSON
    duration = len(audio) / 24000.0
    speaker = {
        "version": "0.2",
        "words": [
            {
                "word": "speaker",
                "codes": codes,
                "duration": round(duration, 2)
            }
        ]
    }

    return speaker


def create_speaker_from_audio(audio_path: str, output_path: str, model_path: str = None):
    """Create speaker JSON from audio file."""
    script_dir = os.path.dirname(os.path.abspath(__file__))
    project_root = os.path.dirname(script_dir)

    ckpt_paths = [
        os.path.join(project_root, "third_party/oul-c/WavTokenizer-large-speech-75token/wavtokenizer_large_speech_320_v2.ckpt"),
        os.path.join(project_root, "models/WavTokenizer-large-speech-75token/wavtokenizer_large_speech_320_v2.ckpt"),
    ]

    for ckpt_path in ckpt_paths:
        if os.path.exists(ckpt_path):
            try:
                result = extract_with_wavtokenizer(ckpt_path, audio_path)
                if result:
                    with open(output_path, 'w') as f:
                        json.dump(result, f, indent=2)
                    print(f"Speaker JSON saved to {output_path}")
                    return True
            except Exception as e:
                print(f"WavTokenizer extraction failed: {e}")
                import traceback
                traceback.print_exc()

    # Fallback: use default English speaker profile
    print("WARNING: WavTokenizer extraction failed or checkpoint not found.")
    print("Using default English speaker profile (no voice cloning).")
    print(f"Expected checkpoint: {ckpt_paths[0]}")

    with open(output_path, 'w') as f:
        json.dump(DEFAULT_SPEAKER, f, indent=2)
    print(f"Default speaker JSON saved to {output_path}")
    return True


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(f"Usage: {sys.argv[0]} <input.wav> <output.json> [model.gguf]")
        sys.exit(1)

    input_path = sys.argv[1]
    output_path = sys.argv[2]
    model_path = sys.argv[3] if len(sys.argv) > 3 else None

    if not os.path.exists(input_path):
        print(f"Error: Input file not found: {input_path}")
        sys.exit(1)

    success = create_speaker_from_audio(input_path, output_path, model_path)
    sys.exit(0 if success else 1)
