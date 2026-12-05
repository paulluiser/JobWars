/** Record the composited game stage, including both Pixi and the DOM HUD. */
type CropSource = { fromElement(element: Element): Promise<unknown> };
type RegionTrack = MediaStreamTrack & { cropTo?(target: unknown): Promise<void> };

type GameAudio = { track: MediaStreamTrack; disconnect(): void };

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
  const stopTracks = () => {
    stream.getTracks().forEach(track => track.stop());
    audio?.disconnect();
    audio = undefined;
  };
  try {
    const track = stream.getVideoTracks()[0] as RegionTrack | undefined;
    if (!track?.cropTo || track.getSettings().displaySurface !== 'browser') {
      throw new Error('Choose this game tab in the share picker.');
    }
    await track.cropTo(await cropSource.fromElement(stage));

    audio = captureAudio();
    if (!audio) throw new Error('The game audio could not be recorded.');
    stream.addTrack(audio.track);
    const mimeType = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']
      .find(type => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_000_000, audioBitsPerSecond: 128_000 });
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
      start: () => recorder.start(1000),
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
