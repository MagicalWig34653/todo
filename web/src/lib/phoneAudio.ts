import { fromPCM16Base64, toPCM16Base64 } from './phoneCall.js';

/**
 * Microphone and loudspeaker of a conversation (card C40D42B2). The microphone goes out as PCM16 24 kHz chunks; the brain's
 * voice comes in as PCM16 24 kHz chunks and is queued gap-free. `stop()` drops everything at once (barge-in, concept 1.4:
 * the voice stops within 0.3 s). ScriptProcessor instead of an AudioWorklet: one file, works in every browser the PWA supports.
 */
export class PhoneAudio {
	private ctx: AudioContext | null = null;
	private stream: MediaStream | null = null;
	private processor: ScriptProcessorNode | null = null;
	private sources = new Set<AudioBufferSourceNode>();
	private nextTime = 0;
	muted = false;

	constructor(private readonly onPlaying: (playing: boolean) => void) {}

	get playing() {
		return this.sources.size > 0;
	}

	/** Throws when the microphone is not allowed or missing. */
	async start(onChunk: (base64: string) => void) {
		this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
		const ctx = new AudioContext();
		this.ctx = ctx;
		await ctx.resume().catch(() => undefined);
		const source = ctx.createMediaStreamSource(this.stream);
		const processor = ctx.createScriptProcessor(4096, 1, 1);
		processor.onaudioprocess = (e) => {
			if (!this.muted) onChunk(toPCM16Base64(e.inputBuffer.getChannelData(0), ctx.sampleRate));
		};
		source.connect(processor);
		// Chromium only runs a ScriptProcessor that is connected; its output stays silent.
		processor.connect(ctx.destination);
		this.processor = processor;
	}

	play(base64: string) {
		const ctx = this.ctx;
		if (!ctx) return;
		const samples = fromPCM16Base64(base64);
		if (samples.length === 0) return;
		const buffer = ctx.createBuffer(1, samples.length, 24000);
		buffer.getChannelData(0).set(samples);
		const node = ctx.createBufferSource();
		node.buffer = buffer;
		node.connect(ctx.destination);
		const at = Math.max(ctx.currentTime + 0.02, this.nextTime);
		node.start(at);
		this.nextTime = at + buffer.duration;
		const was = this.playing;
		this.sources.add(node);
		node.onended = () => {
			this.sources.delete(node);
			if (!this.playing) this.onPlaying(false);
		};
		if (!was) this.onPlaying(true);
	}

	stop() {
		const was = this.playing;
		for (const node of this.sources) {
			node.onended = null;
			try {
				node.stop();
			} catch {
				/* not started yet */
			}
		}
		this.sources.clear();
		this.nextTime = 0;
		if (was) this.onPlaying(false);
	}

	close() {
		this.stop();
		this.processor?.disconnect();
		this.stream?.getTracks().forEach((t) => t.stop());
		void this.ctx?.close().catch(() => undefined);
		this.ctx = null;
		this.stream = null;
		this.processor = null;
	}
}
