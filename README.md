# Machine Learning React front-end

The face-swap example uses NASA portraits of
[Ellen Ochoa](https://images.nasa.gov/details/jsc2014e037863) and
[Christina Koch](https://images.nasa.gov/details/jsc2018e095073_alt).
The result image was generated from those portraits with the local Qwen Image
2.1 GGUF Q3 K XL face-swap model; it is a manipulated image.

The face-swap workspace accepts a portrait plus an image or video upload.
Image swapping offers the backend's image models; video swapping offers local
FaceFusion (the default) or experimental MiniMax H3 GGUF Q4 K M. Image and video
selections are independent. H3 processes chunks below 15 seconds and joins them
with the original audio; processing can be very slow and chunk seams may remain.
The completed video is available for playback and download.
Temporary video-progress stream disconnects reconnect to the same job automatically.
If recovery takes more than two minutes, or the stream closes permanently, an
error is shown. Reconnection never submits another prediction.

Face-swap requests use the shared processing overlay. Approximate remaining time
uses the last five successful request durations in localStorage, separately for
each backend URL, model and media type. This is not model progress; media size,
startup and server load can vary, and no estimate is shown without history.