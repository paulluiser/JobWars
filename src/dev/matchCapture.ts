/** Record the composited game stage, including both Pixi and the DOM HUD. */
type CropSource = { fromElement(element: Element): Promise<unknown> };
type RegionTrack = MediaStreamTrack & { cropTo?(target: unknown): Promise<void> };

type GameAudio = { track: MediaStreamTrack; disconnect(): void };

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;
const VIDEO_BITRATE = 12_000_000;

export async function captureMatch(stage: HTMLElement, mode: string, captureAudio: () => GameAudio | undefined) {
  const cropSource = (window as Window & { CropTarget?: CropSource }).CropTarget;
  if (!cropSource || !navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder) {
    throw new Error('Match recording needs a desktop browser with tab Region Capture, such as Chrome.');
  }

  // Request capture from the Export button's user gesture; nothing is recorded until the game stage is cropped.
  const stream = await navigator.mediaDevices.getDisplayMedia({
    audio: false,
    video: { frameRate: { ideal: 30, max: 30 } },
    preferCurrentTab: true,
  } as DisplayMediaStreamOptions);
  let audio: GameAudio | undefined;
  let frameRequest = 0;
  let output: MediaStream | undefined;
  let video: HTMLVideoElement | undefined;
  const stopTracks = () => {
    cancelAnimationFrame(frameRequest);
    output?.getTracks().forEach(track => track.stop());
    stream.getTracks().forEach(track => track.stop());
    if (video) video.srcObject = null;
    audio?.disconnect();
    audio = undefined;
  };
  try {
    const track = stream.getVideoTracks()[0] as RegionTrack | undefined;
    if (!track?.cropTo || track.getSettings().displaySurface !== 'browser') {
      throw new Error('Choose this game tab in the share picker.');
    }
    await track.cropTo(await cropSource.fromElement(stage));

    video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();
    if (!video.videoWidth) await new Promise<void>(resolve => video!.addEventListener('loadedmetadata', () => resolve(), { once: true }));

    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Could not initialize the video encoder canvas.');
    const drawFrame = () => {
      if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      const sourceWidth = video.videoWidth;
      const sourceHeight = video.videoHeight;
      let sx = 0, sy = 0, sw = sourceWidth, sh = sourceHeight;
      if (sourceWidth / sourceHeight > WIDTH / HEIGHT) {
        sw = sourceHeight * WIDTH / HEIGHT;
        sx = (sourceWidth - sw) / 2;
      } else {
        sh = sourceWidth * HEIGHT / WIDTH;
      }
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, WIDTH, HEIGHT);
    };
    output = canvas.captureStream(FPS);

    audio = captureAudio();
    if (!audio) throw new Error('The game audio could not be recorded.');
    output.addTrack(audio.track);
    const mimeType = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']
      .find(type => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(output, { mimeType, videoBitsPerSecond: VIDEO_BITRATE, audioBitsPerSecond: 128_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.onstop = () => {
      stopTracks();
      if (!chunks.length) return;
      const blob = new Blob(chunks, { type: recorder.mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `jobwars-${mode}-${Date.now()}.${recorder.mimeType.includes('mp4') ? 'mp4' : 'webm'}`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    };
    recorder.onerror = () => stopTracks();
    return {
      start: () => {
        drawFrame();
        recorder.start(1000);
        const draw = () => {
          if (recorder.state === 'inactive') return;
          drawFrame();
          frameRequest = requestAnimationFrame(draw);
        };
        frameRequest = requestAnimationFrame(draw);
      },
      finish: () => {
        if (recorder.state !== 'inactive') recorder.stop();
        else stopTracks();
      },
    };
  } catch (error) {
    stopTracks();
    throw error;
  }
}
