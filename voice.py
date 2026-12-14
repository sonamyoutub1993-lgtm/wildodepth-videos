import soundfile as sf
from kokoro import KPipeline

pipeline = KPipeline(lang_code='a')
text = "Welcome to Wild-o-depth. Deep beneath the ocean surface, bioluminescent creatures light up the darkness."
audio = next(pipeline(text, voice='am_michael'))[2]
sf.write("voice.wav", audio, 24000)
