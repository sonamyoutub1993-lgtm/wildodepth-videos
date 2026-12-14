import soundfile as sf
from kokoro_onnx import Kokoro

kokoro = Kokoro("onnx/model.onnx", "voices/am_michael.bin")
text = "Welcome to Wildodepth. Deep beneath the ocean surface, bioluminescent creatures light up the darkness."
samples, sample_rate = kokoro.create(text, voice="am_michael", speed=1.0, lang="en-us")
sf.write("voice.wav", samples, sample_rate)
